import { power } from '@/lib/computer'
import { getControl, getItems, getProfile, getRun } from '@/lib/data'
import { guard, json } from '@/lib/http'
import { store } from '@/lib/store'
import type { State } from '@/lib/types'

export const GET = guard(async (req) => {
  const url = new URL(req.url)
  const since = Number(url.searchParams.get('since') ?? 0)
  const seen = url.searchParams.has('visible')
  const [feed, run, profile, control, computer, lock] = await Promise.all([
    getItems(since), getRun(), getProfile(), getControl(), power(), store.get('lock'),
    seen ? store.set('watching', 1, 20) : null,
  ])
  // Si el trabajador murió sin despedirse (un corte, un despliegue), no se queda «trabajando» para siempre.
  const alive = run.status !== 'running' || lock || Date.now() - (feed.items.at(-1)?.at ?? 0) < 20_000
  return json({ ...feed, run: alive ? run : { status: 'idle' }, profile, control, computer } satisfies State)
})
