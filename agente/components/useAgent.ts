'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Event, Item, State } from '@/lib/types'

const EMPTY: State = { rev: 0, items: [], run: { status: 'idle' }, profile: null, control: 'agent', computer: 'off' }

export async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const r = await fetch(`/api/${path}`, { method: init?.method ?? (init?.body ? 'POST' : 'GET'), body: init?.body ? JSON.stringify(init.body) : undefined, cache: 'no-store' })
  if (r.status === 401) { location.reload(); throw new Error('Sesión cerrada') }
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error ?? 'Algo ha fallado')
  return d
}

/** Une lo nuevo con lo que ya había; gana siempre la revisión más alta. */
function merge(old: Item[], fresh: Item[]): Item[] {
  if (!fresh.length) return old
  const m = new Map(old.map((i) => [i.id, i]))
  for (const i of fresh) {
    const had = m.get(i.id)
    if (had && had.rev > i.rev) continue
    // Un guardado a medias puede ir por detrás de lo que ya se ha leído en directo.
    m.set(i.id, had?.kind === 'agent' && i.kind === 'agent' && i.live && had.text.length > i.text.length ? { ...i, text: had.text } : i)
  }
  return [...m.values()].sort((a, b) => a.at - b.at || a.id.localeCompare(b.id))
}

export function useAgent() {
  const [state, set] = useState<State | null>(null)
  const [error, setError] = useState('')
  const rev = useRef(0), live = useRef(0), running = useRef(false)
  running.current = state?.run.status === 'running'

  const sync = useCallback(async () => {
    const s = await api<State>(`state?since=${rev.current}${document.visibilityState === 'visible' ? '&visible' : ''}`)
    rev.current = Math.max(rev.current, s.rev)
    set((p) => ({ ...s, items: merge(p?.items ?? [], s.items), run: live.current ? (p?.run ?? s.run) : s.run }))
    return s
  }, [])

  const talk = useCallback(async (body: object) => {
    setError('')
    live.current++
    try {
      const r = await fetch('/api/talk', { method: 'POST', body: JSON.stringify(body) })
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? 'Algo ha fallado')
      if (!r.headers.get('content-type')?.includes('event-stream')) return
      // Tu mensaje o tu respuesta ya están guardados: que se vean sin esperar al siguiente sondeo.
      void sync().catch(() => {})
      const reader = r.body!.pipeThrough(new TextDecoderStream()).getReader()
      let buf = ''
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        buf += value
        const parts = buf.split('\n\n')
        buf = parts.pop()!
        const evs = parts.filter((p) => p.startsWith('data: ')).map((p) => JSON.parse(p.slice(6)) as Event)
        if (evs.length) set((p) => evs.reduce((s: State, e) => {
          if (e.t === 'item') return { ...s, items: merge(s.items, [e.item]) }
          if (e.t === 'delta') return { ...s, items: s.items.map((i) => (i.id === e.id && i.kind === 'agent' ? { ...i, text: i.text + e.text } : i)) }
          if (e.t === 'run') return { ...s, run: { ...s.run, ...e.run } }
          return s
        }, p ?? EMPTY))
      }
    } catch (e) {
      // Si se corta la red el agente sigue trabajando: el sondeo recoge el resto.
      if (!(e instanceof TypeError)) { setError((e as Error).message); throw e }
    } finally {
      live.current--
      await sync().catch(() => {})
    }
  }, [sync])

  useEffect(() => {
    let off = false, t = 0
    const loop = async () => {
      try { await sync() } catch {}
      if (!off) t = window.setTimeout(loop, document.hidden ? 20_000 : live.current ? 4000 : running.current ? 1100 : 5000)
    }
    const now = () => { if (!document.hidden) { clearTimeout(t); void loop() } }
    void loop()
    document.addEventListener('visibilitychange', now)
    return () => { off = true; clearTimeout(t); document.removeEventListener('visibilitychange', now) }
  }, [sync])

  // Él escribe primero: al abrir y cada vez que vuelves.
  const named = Boolean(state?.profile)
  useEffect(() => {
    if (!named) return
    const hello = () => { if (!document.hidden) void api('tick').catch(() => {}).then(() => talk({ type: 'wake' })).catch(() => {}) }
    hello()
    document.addEventListener('visibilitychange', hello)
    return () => document.removeEventListener('visibilitychange', hello)
  }, [named, talk])

  const patch = useCallback((p: Partial<State>) => set((s) => ({ ...(s ?? EMPTY), ...p })), [])
  return { state, error, setError, talk, sync, patch }
}
export type Agent = ReturnType<typeof useAgent>
