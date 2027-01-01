import { note } from '@/lib/agent/run'
import { getMemory, setMemory, uid } from '@/lib/data'
import { guard, json } from '@/lib/http'

export const GET = guard(async () => json(await getMemory()))
export const POST = guard(async (req) => {
  const { text } = (await req.json()) as { text: string }
  const t = String(text ?? '').trim().slice(0, 400)
  const m = await getMemory()
  if (t) { m.push({ id: uid().slice(-6), text: t, at: Date.now() }); await setMemory(m); await note(`La persona ha añadido a tu memoria: ${t}`) }
  return json(m)
})
export const DELETE = guard(async (req) => {
  const { id } = (await req.json()) as { id: string }
  const m = await getMemory()
  const gone = m.find((x) => x.id === id)
  const rest = m.filter((x) => x.id !== id)
  await setMemory(rest)
  if (gone) await note(`La persona ha borrado este recuerdo; no lo uses más: ${gone.text}`)
  return json(rest)
})
