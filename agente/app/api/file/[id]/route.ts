import { guard } from '@/lib/http'
import { store } from '@/lib/store'

export const GET = guard(async (_req, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params
  const f = /^[a-z0-9]+$/.test(id) ? await store.get<{ name: string; data: string }>(`file:${id}`) : null
  if (!f) return new Response('Este fichero ya no está disponible', { status: 404 })
  // Siempre como descarga: lo ha creado el agente y no debe ejecutarse con tu sesión abierta.
  return new Response(new Uint8Array(Buffer.from(f.data, 'base64')), {
    headers: { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(f.name)}`, 'Content-Security-Policy': 'sandbox' },
  })
})
