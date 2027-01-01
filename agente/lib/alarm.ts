import 'server-only'
import { getTasks } from './data'
import { env } from './env'
import { store } from './store'

/** Dirección pública de la app; se aprende en la primera visita. */
export const origin = async () =>
  process.env.APP_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : ((await store.get<string>('origin')) ?? `http://localhost:${process.env.PORT ?? 3000}`))

/** Pone el despertador para la próxima rutina. Sin QStash queda el repaso diario y la comprobación al abrir la app. */
export async function arm() {
  if (!env.qstashToken) return
  const next = Math.min(...(await getTasks()).filter((t) => t.enabled && t.next).map((t) => t.next))
  if (!Number.isFinite(next)) return
  // QStash admite hasta 7 días en el plan gratuito: si falta más, se vuelve a poner al sonar.
  const at = Math.ceil(Math.min(next, Date.now() + 6.5 * 86400_000) / 1000)
  if ((await store.get<number>('alarm')) === at) return
  const r = await fetch(`${process.env.QSTASH_URL ?? 'https://qstash.upstash.io'}/v2/publish/${await origin()}/api/tick`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.qstashToken}`, 'Upstash-Not-Before': String(at), 'Upstash-Forward-Authorization': `Bearer ${env.cronSecret}`, 'Upstash-Method': 'GET' },
  })
  if (r.ok) await store.set('alarm', at, 7 * 86400)
  else console.error('QStash', r.status, await r.text())
}
