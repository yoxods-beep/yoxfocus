import { shutdown, viewer, visit } from '@/lib/computer'
import { fail, guard, json } from '@/lib/http'
import { store } from '@/lib/store'

export const maxDuration = 300

/** Enciende la pantalla si hace falta y da acceso a verla. */
export const GET = guard(async () => json(await viewer()))

export const POST = guard(async (req) => {
  const { action, url } = (await req.json()) as { action: 'take' | 'off' | 'visit'; url?: string }
  if (action === 'take') await store.set('control', 'user')
  if (action === 'off') await shutdown()
  if (action === 'visit') {
    const u = new URL(/^https?:/.test(url ?? '') ? url! : `https://${url}`)
    if (!u.hostname.includes('.')) return fail('Escribe una web, por ejemplo amazon.es')
    await visit(u.href)
    await store.set('control', 'user')
  }
  return json({ ok: true })
})
