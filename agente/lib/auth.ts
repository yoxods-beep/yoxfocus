import 'server-only'
import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'
import { env } from './env'
import { store } from './store'

const secret = () => createHash('sha256').update(`agente:${env.accessCode}:${env.redisToken}:${env.cronSecret}`).digest()
const mac = (s: string) => createHmac('sha256', secret()).update(s).digest('base64url')
const same = (a: string, b: string) => { const x = createHash('sha256').update(a).digest(), y = createHash('sha256').update(b).digest(); return timingSafeEqual(x, y) }

const COOKIE = 'sesion', DAYS = 60

/** Sin código solo se puede entrar en local. Publicada, la app no se abre hasta que lo configures. */
export async function authed(): Promise<boolean> {
  if (!env.accessCode) return !env.onVercel
  const [exp, sig] = ((await cookies()).get(COOKIE)?.value ?? '').split('.')
  return Boolean(exp && sig) && Number(exp) > Date.now() && same(sig, mac(`s:${exp}`))
}

export async function login(code: string): Promise<'ok' | 'no' | 'limit'> {
  // Contador global: la app es de una sola persona, así que frena igual aunque cambien de dirección.
  if ((await store.incr('login:tries', 900)) > 12) return 'limit'
  if (!env.accessCode || !same(code.trim(), env.accessCode)) return 'no'
  await store.del('login:tries')
  const exp = String(Date.now() + DAYS * 86400_000)
  ;(await cookies()).set(COOKIE, `${exp}.${mac(`s:${exp}`)}`, { httpOnly: true, secure: env.onVercel, sameSite: 'lax', maxAge: DAYS * 86400, path: '/' })
  return 'ok'
}

export const signInternal = (body: string) => mac(`i:${body}`)
export function internal(body: string, sign: string | null) {
  return Boolean(sign) && same(sign!, signInternal(body)) && Math.abs(Date.now() - JSON.parse(body).at) < 60_000
}
