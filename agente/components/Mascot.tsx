'use client'
import { useEffect, useState } from 'react'

export type Mood = 'idle' | 'thinking' | 'working' | 'waiting' | 'asleep'

/** El agente. Su cara es la pantalla: texto, estado o su escritorio en directo. */
export function Mascot({ mood = 'idle', text, slot, className = '' }: { mood?: Mood; text?: string; slot?: React.Ref<HTMLDivElement>; className?: string }) {
  const [n, setN] = useState(0)
  useEffect(() => {
    if (mood !== 'thinking') return
    const t = setInterval(() => setN((x) => (x + 1) % 4), 260)
    return () => clearInterval(t)
  }, [mood])
  const say = text ?? (mood === 'thinking' ? '.'.repeat(n) : mood === 'waiting' ? '?' : mood === 'asleep' ? 'zz' : '')
  return (
    <div className={`mascot ${mood} ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/mascota.webp" alt="" draggable={false} />
      <div className="crt" aria-hidden><span className={say.length > 9 ? 'tight' : ''}>&gt;{say}<i /></span></div>
      {slot && <div className="crt-slot" ref={slot} />}
      <div className="glare" />
      <b className="led" />
    </div>
  )
}
