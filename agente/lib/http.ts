import 'server-only'
import { after } from 'next/server'
import { work } from './agent/run'
import { authed } from './auth'
import type { Event } from './types'

export const json = (v: unknown, status = 200) => Response.json(v, { status, headers: { 'Cache-Control': 'no-store' } })
export const fail = (message: string, status = 400) => json({ error: message }, status)

type Handler<C> = (req: Request, ctx: C) => Promise<Response>
/** Toda la API pasa por aquí: sesión abierta y, si cambia algo, que la petición venga de la propia app. */
export const guard = <C>(h: Handler<C>): Handler<C> => async (req, ctx) => {
  if (!(await authed())) return fail('Sesión cerrada', 401)
  if (req.method !== 'GET') {
    const from = req.headers.get('origin')
    if (from && new URL(from).host !== (req.headers.get('x-forwarded-host') ?? req.headers.get('host'))) return fail('Origen no válido', 403)
  }
  try { return await h(req, ctx) } catch (e) {
    console.error(e)
    return fail(e instanceof Error ? e.message : 'Algo ha fallado', 500)
  }
}

/** Pone al agente a trabajar y emite lo que hace. Si cierras la app, sigue. */
export function stream(): Response {
  const enc = new TextEncoder()
  let open = true
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      const send = (s: string) => { if (open) try { c.enqueue(enc.encode(s)) } catch { open = false } }
      const ping = setInterval(() => send(': \n\n'), 15_000)
      const done = work((e: Event) => send(`data: ${JSON.stringify(e)}\n\n`))
        .catch((e) => console.error(e))
        .finally(() => { clearInterval(ping); if (open) { open = false; try { c.close() } catch {} } })
      after(done)
    },
    cancel() { open = false },
  })
  return new Response(body, { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no' } })
}
