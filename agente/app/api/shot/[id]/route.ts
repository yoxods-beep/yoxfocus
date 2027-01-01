import { guard } from '@/lib/http'
import { store } from '@/lib/store'

export const GET = guard(async (_req, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params
  const b = /^[a-z0-9]+$/.test(id) ? await store.get<string>(`shot:${id}`) : null
  if (!b) return new Response(null, { status: 404 })
  return new Response(new Uint8Array(Buffer.from(b, 'base64')), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=604800, immutable' } })
})
