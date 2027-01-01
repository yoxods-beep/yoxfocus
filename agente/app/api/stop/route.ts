import { abandon, stop } from '@/lib/agent/run'
import { getRun, putItem, setRun } from '@/lib/data'
import { guard, json } from '@/lib/http'
import { store } from '@/lib/store'

export const POST = guard(async () => {
  const run = await getRun()
  if (run.status === 'running') await stop()
  if (run.status === 'waiting') {
    // Nadie trabajando: basta con olvidar lo pendiente. La conversación vuelve al último punto cerrado.
    await abandon()
    await store.set('control', 'agent')
    await putItem({ kind: 'notice', text: 'Detenido' })
    await setRun({ status: 'idle' })
  }
  return json({ ok: true })
})
