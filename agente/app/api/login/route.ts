import { login } from '@/lib/auth'
import { fail, json } from '@/lib/http'

export async function POST(req: Request) {
  const { code } = (await req.json()) as { code?: string }
  const r = await login(String(code ?? ''))
  if (r === 'limit') return fail('Demasiados intentos. Espera 15 minutos.', 429)
  return r === 'ok' ? json({ ok: true }) : fail('Ese código no es correcto.', 401)
}
