import { after } from 'next/server'
import { work } from '@/lib/agent/run'
import { internal } from '@/lib/auth'

export const maxDuration = 300

/** Relevo entre funciones para los encargos largos. */
export async function POST(req: Request) {
  const body = await req.text()
  if (!internal(body, req.headers.get('x-sign'))) return new Response(null, { status: 403 })
  after(() => work())
  return new Response(null, { status: 202 })
}
