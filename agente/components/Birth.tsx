'use client'
import { useState } from 'react'
import type { Profile } from '@/lib/types'
import { Glass } from './Glass'
import { Icon } from './icons'
import { Mascot } from './Mascot'
import { api } from './useAgent'

export function Birth({ onBorn }: { onBorn: (p: Profile) => void }) {
  const [name, setName] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('')
  async function go(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    setBusy(true)
    try {
      const { profile } = await api<{ profile: Profile }>('profile', { body: { name, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone } })
      setTimeout(() => onBorn(profile), 900)
    } catch (e) { setError((e as Error).message); setBusy(false) }
  }
  return (
    <main className="gate">
      <Mascot mood={busy ? 'thinking' : 'idle'} text={busy ? undefined : name} className="big" />
      <h1>Ponle nombre</h1>
      <p>{error || 'Es un ordenador que trabaja para ti. Podrás ver todo lo que hace.'}</p>
      <form onSubmit={go}>
        <Glass className="field">
          <input autoFocus value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder="Nombre" aria-label="Nombre del agente" autoComplete="off" />
          <button className="round solid" disabled={!name.trim() || busy} aria-label="Encender"><Icon n="up" /></button>
        </Glass>
      </form>
    </main>
  )
}
