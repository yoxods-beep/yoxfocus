import { arm } from '@/lib/alarm'
import { getProfile, getTasks, setTasks, uid } from '@/lib/data'
import { fail, guard, json } from '@/lib/http'
import { nextRun, validate } from '@/lib/schedule'
import type { Task } from '@/lib/types'

export const GET = guard(async () => json(await getTasks()))

export const POST = guard(async (req) => {
  const b = (await req.json()) as Partial<Task>
  const all = await getTasks()
  const old = all.find((t) => t.id === b.id)
  const schedule = b.schedule ?? old?.schedule
  const title = String(b.title ?? old?.title ?? '').trim().slice(0, 80)
  if (!schedule || !title) return fail('Falta el nombre o la hora')
  const bad = validate(schedule)
  if (bad) return fail('Revisa la hora')
  const next = nextRun(schedule, (await getProfile())?.timezone ?? 'Europe/Madrid')
  const enabled = b.enabled ?? old?.enabled ?? true
  if (enabled && !next) return fail('Esa hora ya ha pasado')
  const task: Task = { ...old, id: old?.id ?? uid().slice(-6), title, prompt: String(b.prompt ?? old?.prompt ?? title).slice(0, 4000), schedule, next, enabled }
  const list = old ? all.map((t) => (t.id === task.id ? task : t)) : [...all, task]
  await setTasks(list)
  await arm()
  return json(list)
})

export const DELETE = guard(async (req) => {
  const { id } = (await req.json()) as { id: string }
  const list = (await getTasks()).filter((t) => t.id !== id)
  await setTasks(list)
  return json(list)
})
