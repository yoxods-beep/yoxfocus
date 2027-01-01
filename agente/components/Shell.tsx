'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Birth } from './Birth'
import { Composer } from './Composer'
import { Feed } from './Feed'
import { Glass } from './Glass'
import { Icon } from './icons'
import { Mascot, type Mood } from './Mascot'
import { Apps, Tasks, You } from './Panels'
import { ScreenView } from './ScreenView'
import { api, useAgent } from './useAgent'
import { useScreen } from './useScreen'

type View = 'chat' | 'screen' | 'tasks' | 'apps' | 'you'
const TABS: [View, string, string][] = [['chat', 'chat', 'Chat'], ['screen', 'screen', 'Pantalla'], ['tasks', 'clock', 'Rutinas'], ['apps', 'apps', 'Apps'], ['you', 'you', 'Ajustes']]

function useWide() {
  const [w, set] = useState(false)
  useEffect(() => { const m = matchMedia('(min-width: 1080px)'); const f = () => set(m.matches); f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, [])
  return w
}

/** En Android el teclado se cierra sin que el campo pierda el foco, así que se mira el hueco que deja, no el foco. */
function useKeyboard() {
  const [up, set] = useState(false)
  useEffect(() => {
    const v = window.visualViewport
    if (!v) return
    let width = 0, tallest = 0
    const f = () => {
      if (v.scale > 1.05) return
      if (v.width !== width) { width = v.width; tallest = 0 }
      tallest = Math.max(tallest, v.height)
      const open = tallest - v.height > 140
      set(open)
      document.documentElement.style.setProperty('--app', open ? `${v.height}px` : '100dvh')
    }
    f()
    v.addEventListener('resize', f)
    return () => v.removeEventListener('resize', f)
  }, [])
  return up
}

export function Shell() {
  const { state, error, setError, talk, sync, patch } = useAgent()
  const [view, setView] = useState<View>('chat'), [watch, setWatch] = useState(false), [busy, setBusy] = useState(false)
  const wide = useWide(), typing = useKeyboard()
  const run = state?.run.status ?? 'idle', mine = state?.control === 'user'
  // En escritorio el chat está siempre: «Chat» y «Pantalla» son la misma vista.
  const big = view === 'screen' || (wide && view === 'chat')
  const visible = big || view === 'chat'
  // Encender cuesta; mirar lo que ya está encendido y trabajando, no.
  const want = Boolean(state?.profile) && visible && (watch || mine || (state?.computer === 'on' && (run !== 'idle' || big)))
  const screen = useScreen(want, big ? 'full' : 'crt', mine && big)

  useEffect(() => { if (view === 'screen' && state?.computer === 'on') setWatch(true) }, [view, state?.computer])
  useEffect(() => {
    const app = new URLSearchParams(location.search).get('conectada')
    if (!app || !state?.profile) return
    history.replaceState(null, '', '/')
    setView('chat')
    void talk({ type: 'message', text: `Ya he conectado ${app}.` }).catch(() => {})
  }, [state?.profile, talk])

  const go = useCallback((p: Promise<unknown>) => p.catch((e) => setError(e instanceof Error ? e.message : 'Algo ha fallado')), [setError])
  const take = useCallback(() => { patch({ control: 'user' }); setWatch(true); setView('screen'); void go(api('computer', { body: { action: 'take' } })) }, [go, patch])
  const act = useMemo(() => ({
    busy, take,
    decide: (id: string, ok: boolean) => { setBusy(true); setTimeout(() => setBusy(false), 1200); void go(talk({ type: 'decide', id, ok })) },
  }), [busy, take, talk, go])

  if (!state) return <main className="gate"><Mascot mood="thinking" className="big" /></main>
  if (!state.profile) return <Birth onBorn={(profile) => patch({ profile })} />

  const name = state.profile.name
  const last = state.items.at(-1)
  const mood: Mood = run === 'waiting' ? 'waiting' : run === 'running' ? (last?.kind === 'work' && last.live ? 'working' : 'thinking') : 'idle'
  const inFace = screen.status === 'live' && !big
  const doing = mine ? 'Lo manejas tú' : run === 'running' ? (state.run.doing ?? 'Pensando') : run === 'waiting' ? 'Te espera' : ''

  const nav = (
    <Glass as="nav" className={`dock ${typing ? 'tucked' : ''}`} aria-label="Secciones">
      {TABS.filter(([v]) => !(wide && v === 'screen')).map(([v, icon, label]) => (
        <button key={v} aria-current={v === view || (wide && v === 'chat' && view === 'screen') ? 'page' : undefined} onClick={() => setView(v)}><Icon n={icon as 'chat'} s={23} /><span>{label}</span></button>
      ))}
    </Glass>
  )
  return (
    <main className={`shell ${wide ? 'wide' : ''} v-${view}`}>
      {(wide || view === 'chat') && (
        <section className={`chat ${typing ? 'typing-now' : ''}`}>
          <div className={`portrait ${mood} ${inFace ? 'inface' : ''}`}>
            <button onClick={() => { setView('screen'); if (run !== 'idle') setWatch(true) }} aria-label={`Ver la pantalla de ${name}`}><Mascot mood={mood} slot={screen.crt} className={inFace ? 'showing' : ''} /></button>
            <p><strong>{name}</strong>{doing && <span>{doing}</span>}</p>
          </div>
          <Feed items={state.items} act={act} thinking={run === 'running'} />
          <div className="foot">
            {error && <button className="toast" onClick={() => setError('')} role="alert">{error}</button>}
            <Composer name={name} working={run !== 'idle'}
              onSend={(text, images, files) => void go(talk({ type: 'message', text, images, files }))}
              onStop={() => void go(api('stop', { body: {} }).then(sync))} />
          </div>
        </section>
      )}
      {(big || (view !== 'chat' && !wide) || wide) && (
        <section className="stage">
          {big && <ScreenView state={state} screen={screen} on={want} onWake={() => setWatch(true)} onTake={take}
            onRelease={() => { patch({ control: 'agent' }); void go(talk({ type: 'release' })); if (run === 'waiting') setView('chat') }} />}
          {view === 'tasks' && <Tasks name={name} />}
          {view === 'apps' && <Apps name={name} onVisit={(url) => { patch({ control: 'user' }); setWatch(true); setView('screen'); void go(api('computer', { body: { action: 'visit', url } })) }} />}
          {view === 'you' && <You profile={state.profile} onProfile={(profile) => patch({ profile })} onOff={async () => { setWatch(false); await api('computer', { body: { action: 'off' } }); patch({ computer: 'off' }) }} />}
        </section>
      )}
      {nav}
    </main>
  )
}
