'use client'
import { useState } from 'react'
import { Glass } from './Glass'
import { Icon } from './icons'
import { Mascot } from './Mascot'

export function Login({ name }: { name: string }) {
  const [code, setCode] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  async function go(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    const r = await fetch('/api/login', { method: 'POST', body: JSON.stringify({ code }) }).catch(() => null)
    if (r?.ok) return location.reload()
    setError(r ? (await r.json()).error : 'Sin conexión')
    setBusy(false)
  }
  return (
    <main className="gate">
      <Mascot mood={busy ? 'thinking' : 'asleep'} text={code ? '*'.repeat(Math.min(code.length, 8)) : undefined} className="big" />
      <h1>{name ? `${name} está durmiendo` : 'Tu agente te espera'}</h1>
      <p>{error || 'Escribe tu código para despertarlo.'}</p>
      <form onSubmit={go}>
        <Glass className="field">
          <input type="password" autoComplete="current-password" autoFocus aria-label="Código de acceso" placeholder="Código de acceso" value={code} onChange={(e) => { setCode(e.target.value); setError('') }} />
          <button className="round solid" disabled={!code || busy} aria-label="Entrar"><Icon n="up" /></button>
        </Glass>
      </form>
    </main>
  )
}
