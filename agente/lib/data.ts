import 'server-only'
import { randomBytes } from 'node:crypto'
import { store } from './store'
import type { Item, Memory, NewItem, Profile, Run, Task } from './types'

export const uid = () => Date.now().toString(36) + randomBytes(5).toString('hex')
const MAX_ITEMS = 400

export const getProfile = () => store.get<Profile>('profile')
export const setProfile = (p: Profile) => store.set('profile', p)
export const getRun = async (): Promise<Run> => (await store.get<Run>('run')) ?? { status: 'idle' }
export const setRun = (r: Run) => store.set('run', r)
export const getMemory = async () => (await store.get<Memory[]>('memory')) ?? []
export const setMemory = (m: Memory[]) => store.set('memory', m)
export const getTasks = async () => (await store.get<Task[]>('tasks')) ?? []
export const setTasks = (t: Task[]) => store.set('tasks', t)
export const getControl = async () => (await store.get<'agent' | 'user'>('control')) ?? 'agent'

/** Guarda un elemento del chat con una revisión nueva, para que cada dispositivo pida solo lo que ha cambiado. */
export async function putItem(item: NewItem | Item): Promise<Item> {
  const rev = await store.incr('rev')
  const full = { at: Date.now(), ...item, id: item.id ?? uid(), rev } as Item
  await store.hset('feed', full.id, full)
  return full
}

export async function getItems(since = 0): Promise<{ rev: number; items: Item[] }> {
  const rev = (await store.get<number>('rev')) ?? 0
  if (since && rev <= since) return { rev, items: [] }
  const all = Object.values(await store.hall<Item>('feed')).sort((a, b) => a.at - b.at || a.id.localeCompare(b.id))
  if (all.length > MAX_ITEMS + 50) await store.hdel('feed', all.splice(0, all.length - MAX_ITEMS).map((i) => i.id))
  return { rev, items: since ? all.filter((i) => i.rev > since) : all }
}

export const getItem = async (id: string) => (await store.hall<Item>('feed'))[id]
