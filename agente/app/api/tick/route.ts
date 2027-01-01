import { after } from 'next/server'
import { EVENTS } from '@/lib/agent/prompt'
import { enqueue, work } from '@/lib/agent/run'
import { arm } from '@/lib/alarm'
import { authed } from '@/lib/auth'
import { getProfile, getRun, getTasks, setTasks } from '@/lib/data'
import { env } from '@/lib/env'
import { json } from '@/lib/http'
import { nextRun } from '@/lib/schedule'
import { store } from '@/lib/store'

export const maxDuration = 300

/** Despertador: lo llaman el cron diario, QStash a la hora exacta y la propia app al abrirse. */
export async function GET(req: Request) {
  const cron = Boolean(env.cronSecret) && req.headers.get('authorization') === `Bearer ${env.cronSecret}`
  if (!cron && !(await authed())) return new Response(null, { status: 401 })
  const p = await getProfile()
  if (!p || !(await store.claim('tick', 1, 20))) return json({ ran: 0 })
  // Sin avisos puntuales, el repaso diario se adelanta un poco para no dejar pasar lo que toca enseguida.
  const horizon = Date.now() + (cron && !env.qstashToken ? 45 * 60_000 : 0)
  const tasks = await getTasks()
  const due = tasks.filter((t) => t.enabled && t.next && t.next <= horizon)
  if (due.length) {
    const when = new Date().toLocaleTimeString('es', { timeZone: p.timezone, hour: '2-digit', minute: '2-digit' })
    await setTasks(tasks.map((t) => {
      if (!due.includes(t)) return t
      const next = nextRun(t.schedule, p.timezone, Math.max(Date.now(), t.next))
      return { ...t, last: Date.now(), next, enabled: Boolean(next) }
    }))
    for (const t of due) await enqueue({ text: EVENTS.task(t.title, t.prompt, when), event: true })
    // Si está esperando una respuesta tuya, la rutina queda en cola hasta que la des.
    if ((await getRun()).status !== 'waiting') after(() => work())
  }
  await arm()
  return json({ ran: due.length })
}
