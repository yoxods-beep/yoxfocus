import 'server-only'
import webpush, { type PushSubscription } from 'web-push'
import { getProfile } from './data'
import { origin } from './alarm'
import { store } from './store'

type Keys = { publicKey: string; privateKey: string }
export async function keys(): Promise<Keys> {
  const k = await store.get<Keys>('push:keys')
  if (k) return k
  await store.claim('push:keys', webpush.generateVAPIDKeys(), 10 * 365 * 86400)
  return (await store.get<Keys>('push:keys'))!
}

export const subscribe = async (s: PushSubscription) => store.hset('push:subs', s.endpoint, s)

/** Avisa en el móvil, salvo que tengas la app delante. */
export async function notify(text: string) {
  try {
    const subs = Object.values(await store.hall<PushSubscription>('push:subs'))
    if (!subs.length || (await store.get('watching'))) return
    const [k, p, site] = await Promise.all([keys(), getProfile(), origin()])
    const body = JSON.stringify({ title: p?.name ?? 'Tu agente', body: text.replace(/[*_#`]/g, '').slice(0, 180) })
    await Promise.all(subs.map((s) =>
      webpush.sendNotification(s, body, { vapidDetails: { subject: site.startsWith('https') ? site : 'https://example.com', ...k }, TTL: 3600 })
        .catch(async (e: { statusCode?: number }) => { if (e.statusCode === 404 || e.statusCode === 410) await store.hdel('push:subs', [s.endpoint]) }),
    ))
  } catch (e) { console.error('aviso', e) }
}
