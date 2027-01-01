import * as apps from '@/lib/apps'
import { origin } from '@/lib/alarm'
import { fail, guard, json } from '@/lib/http'

export const GET = guard(async (req) => {
  if (!apps.enabled()) return json({ enabled: false, apps: [] })
  const q = new URL(req.url).searchParams
  return json({ enabled: true, ...(await apps.list({ search: q.get('q') ?? '', cursor: q.get('cursor') ?? '', connected: q.has('connected') ? true : undefined })) })
})
export const POST = guard(async (req) => {
  const { app } = (await req.json()) as { app: string }
  if (!/^[a-z0-9_-]{1,64}$/i.test(app ?? '')) return fail('App no válida')
  return json({ url: await apps.connect(app, `${await origin()}/?conectada=${encodeURIComponent(app)}`) })
})
