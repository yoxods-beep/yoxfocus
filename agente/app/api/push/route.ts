import { keys, subscribe } from '@/lib/push'
import { fail, guard, json } from '@/lib/http'

export const GET = guard(async () => json({ key: (await keys()).publicKey }))
export const POST = guard(async (req) => {
  const s = await req.json()
  if (!/^https:\/\//.test(s?.endpoint ?? '') || !s.keys?.p256dh || !s.keys?.auth) return fail('Suscripción no válida')
  await subscribe(s)
  return json({ ok: true })
})
