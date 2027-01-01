import { EVENTS } from '@/lib/agent/prompt'
import { saveShot } from '@/lib/agent/convo'
import { enqueue, type Decision } from '@/lib/agent/run'
import { getItem, getItems, getProfile, getRun, putItem } from '@/lib/data'
import { fail, guard, json, stream } from '@/lib/http'
import { store } from '@/lib/store'

export const maxDuration = 300

type Body =
  | { type: 'message'; text: string; images?: string[]; files?: string[] }
  | { type: 'decide'; id: string; ok: boolean }
  | { type: 'release' }
  | { type: 'wake' }

/** Horas de silencio tras las que, al abrir la app, escribe él primero. */
const QUIET = { mucho: 2, normal: 6, poco: 20 }

async function decide(d: Decision, id?: string) {
  const paused = await store.get<{ itemId?: string; wait: string }>('paused')
  if (!paused || (id && paused.itemId !== id)) return false
  // El primero que responde decide, aunque haya dos dispositivos abiertos.
  if (!(await store.claim('decision', d, 3600))) return false
  const item = paused.itemId ? await getItem(paused.itemId) : null
  if (item?.kind === 'approval') await putItem({ ...item, state: d.ok ? 'yes' : d.note ? 'reply' : 'no' })
  if (item?.kind === 'takeover') await putItem({ ...item, state: 'done' })
  return true
}

export const POST = guard(async (req) => {
  const b = (await req.json()) as Body
  const profile = await getProfile()
  if (!profile) return fail('Primero ponle un nombre')

  if (b.type === 'message') {
    const text = String(b.text ?? '').trim().slice(0, 20_000)
    if (!text && !b.files?.length && !b.images?.length) return fail('Mensaje vacío')
    const images = await Promise.all((b.images ?? []).slice(0, 4).filter((x) => /^[A-Za-z0-9+/=]+$/.test(x) && x.length < 2_500_000).map(saveShot))
    const files = (b.files ?? []).slice(0, 8).map(String)
    await putItem({ kind: 'user', text, files })
    const full = [text, files.length ? `<evento>Ha adjuntado, ya en tu ordenador: ${files.map((f) => `~/Descargas/${f}`).join(', ')}</evento>` : ''].filter(Boolean).join('\n')
    const run = await getRun()
    // Responder por escrito a una petición de permiso no es un sí: se le pasa como respuesta y no se ejecuta.
    if (run.status === 'waiting' && (await decide({ ok: false, note: full }))) await store.set('control', 'agent')
    else await enqueue({ text: full || 'Te paso esta imagen.', images })
    return stream()
  }
  if (b.type === 'decide') return (await decide({ ok: Boolean(b.ok) }, b.id)) ? stream() : json({ stale: true })
  if (b.type === 'release') {
    await store.set('control', 'agent')
    return (await store.get<{ wait: string }>('paused'))?.wait === 'takeover' && (await decide({ ok: true })) ? stream() : json({ ok: true })
  }
  if (b.type === 'wake') {
    const [{ items }, run] = await Promise.all([getItems(), getRun()])
    if (run.status !== 'idle') return json({ awake: true })
    const last = items.at(-1)
    if (last && Date.now() - last.at < QUIET[profile.proactivity] * 3600_000) return json({ awake: true })
    if (!(await store.claim('waking', 1, 60))) return json({ awake: true })
    const when = new Date().toLocaleString('es', { timeZone: profile.timezone, dateStyle: 'full', timeStyle: 'short' })
    await enqueue({ text: items.some((i) => i.kind === 'agent') ? EVENTS.open(when) : EVENTS.birth(profile), event: true })
    return stream()
  }
  return fail('Petición no válida')
})
