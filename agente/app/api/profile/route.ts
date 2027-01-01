import { MORNING } from '@/lib/agent/prompt'
import { note } from '@/lib/agent/run'
import { arm } from '@/lib/alarm'
import { getProfile, setProfile, setTasks } from '@/lib/data'
import { setup } from '@/lib/env'
import { fail, guard, json } from '@/lib/http'
import { nextRun } from '@/lib/schedule'
import type { Profile, Schedule } from '@/lib/types'

const one = <T extends string>(v: unknown, of: readonly T[], d: T) => (of.includes(v as T) ? (v as T) : d)
const zone = (v: unknown) => { try { new Intl.DateTimeFormat('es', { timeZone: String(v) }); return String(v) } catch { return 'Europe/Madrid' } }

export const GET = guard(async () => json({ profile: await getProfile(), setup: setup() }))

export const POST = guard(async (req) => {
  const b = (await req.json()) as Partial<Profile>
  const old = await getProfile()
  const name = String(b.name ?? old?.name ?? '').trim().slice(0, 24)
  if (!name) return fail('Necesita un nombre')
  const p: Profile = {
    name,
    userName: String(b.userName ?? old?.userName ?? '').trim().slice(0, 40),
    timezone: zone(b.timezone ?? old?.timezone),
    proactivity: one(b.proactivity, ['mucho', 'normal', 'poco'], old?.proactivity ?? 'normal'),
    approvals: one(b.approvals, ['siempre', 'importante'], old?.approvals ?? 'siempre'),
    effort: one(b.effort, ['low', 'medium', 'high'], old?.effort ?? 'medium'),
    style: String(b.style ?? old?.style ?? '').trim().slice(0, 500),
    createdAt: old?.createdAt ?? Date.now(),
  }
  await setProfile(p)
  if (!old) {
    const schedule: Schedule = { kind: 'daily', time: '08:30' }
    await setTasks([{ id: 'manana', ...MORNING, schedule, next: nextRun(schedule, p.timezone), enabled: true }])
    await arm()
  } else if (old.name !== name || old.style !== p.style || old.userName !== p.userName) {
    await note(`La persona ha cambiado tus ajustes: te llamas ${name}; ella se llama ${p.userName || '(sin decir)'}; estilo: ${p.style || '(normal)'}.`)
  }
  return json({ profile: p })
})
