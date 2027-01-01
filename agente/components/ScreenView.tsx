'use client'
import { useRef, useState } from 'react'
import type { Item, State } from '@/lib/types'
import { Work } from './Feed'
import { Glass } from './Glass'
import { Icon } from './icons'
import { Mascot } from './Mascot'
import type { Screen } from './useScreen'

export function ScreenView({ state, screen, on, onWake, onTake, onRelease }: { state: State; screen: Screen; on: boolean; onWake: () => void; onTake: () => void; onRelease: () => void }) {
  const box = useRef<HTMLDivElement>(null), keys = useRef<HTMLInputElement>(null)
  const [typing, setTyping] = useState(false)
  const mine = state.control === 'user', name = state.profile!.name
  const work = state.items.findLast((i): i is Extract<Item, { kind: 'work' }> => i.kind === 'work')
  const live = screen.status === 'live'

  function fullscreen() {
    if (document.fullscreenElement) return void document.exitFullscreen()
    void box.current?.requestFullscreen?.().then(() => (window.screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape')).catch(() => {})
  }
  return (
    <div className="view screen-view">
      <div className={`monitor ${mine ? 'mine' : ''}`} ref={box}>
        <div className="full-slot" ref={screen.full} />
        {!live && (
          <div className="cover">
            <Mascot mood={on && screen.status !== 'error' ? 'thinking' : 'asleep'} />
            {!on && <><p>El ordenador de {name} está en reposo.</p><button className="btn" onClick={onWake}>Encender la pantalla</button></>}
            {on && screen.status === 'error' && <><p>No he podido conectar con la pantalla.</p><button className="btn" onClick={screen.retry}>Reintentar</button></>}
            {on && screen.status !== 'error' && <p>{state.computer === 'on' ? 'Conectando' : 'Encendiendo. La primera vez tarda un par de minutos.'}</p>}
          </div>
        )}
      </div>
      {live && (
        <Glass className="bar" lens={false}>
          <span className="who"><b className={mine ? '' : 'on'} />{mine ? 'Lo manejas tú' : 'En directo'}</span>
          {mine && <button className="round" onPointerDown={(e) => e.preventDefault()} onClick={() => (typing ? keys.current?.blur() : keys.current?.focus())} aria-label="Teclado"><Icon n="keyboard" /></button>}
          <button className="round" onClick={fullscreen} aria-label="Pantalla completa"><Icon n="full" s={20} /></button>
          {mine ? <button className="btn small" onClick={onRelease}>Devolver</button> : <button className="btn small" onClick={onTake}>Tomar el control</button>}
        </Glass>
      )}
      {/* En el móvil no hay teclado físico: lo que escribes aquí se envía tecla a tecla. El espacio fijo permite detectar el borrado. */}
      <input ref={keys} className="ghost-input" value=" " autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} aria-label="Escribir en el ordenador" tabIndex={-1}
        onFocus={() => setTyping(true)} onBlur={() => setTyping(false)}
        onChange={(e) => { const v = e.target.value; if (v === '') screen.key('Backspace'); else screen.type(v.startsWith(' ') ? v.slice(1) : v) }}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Tab' || e.key === 'Escape') { e.preventDefault(); screen.key(e.key) } }} />
      {mine && <p className="hint">{name} no ve la pantalla mientras la manejas tú. Lo que escribas aquí no pasa por el chat.</p>}
      {!mine && work && <div className="log"><Work key={work.id} i={work} open /></div>}
    </div>
  )
}
