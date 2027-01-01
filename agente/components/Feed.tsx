'use client'
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Item } from '@/lib/types'
import { Icon } from './icons'
import { Markdown } from './Markdown'

type Act = { decide: (id: string, ok: boolean) => void; take: () => void; busy: boolean }

const size = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1).replace('.', ',')} MB`)
const took = (ms = 0) => (ms < 60_000 ? `${Math.max(1, Math.round(ms / 1000))} s` : `${Math.floor(ms / 60_000)} min ${Math.round((ms % 60_000) / 1000)} s`)

export function Work({ i, open: start = false }: { i: Extract<Item, { kind: 'work' }>; open?: boolean }) {
  const [open, set] = useState(start)
  const now = i.steps.at(-1)
  const n = i.steps.filter((s) => s.icon !== 'note').length
  return (
    <div className={`work ${i.live ? 'live' : ''}`}>
      <button className="work-head" onClick={() => set(!open)} aria-expanded={open}>
        <span className="work-icon"><Icon n={i.live ? (now?.icon ?? 'note') : 'check'} s={17} /></span>
        <span className="work-label">{i.live ? now?.label : `${n} ${n === 1 ? 'paso' : 'pasos'} en ${took(i.ms)}`}</span>
        <span className={`chev ${open ? 'open' : ''}`}><Icon n="down" s={16} /></span>
      </button>
      {open && (
        <div className="work-body">
          <ol>{i.steps.map((s) => <li key={s.id} className={s.state}><Icon n={s.icon} s={16} /><span>{s.label}</span></li>)}</ol>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {i.shot && <img src={`/api/shot/${i.shot}`} alt="Última captura de la pantalla" loading="lazy" />}
        </div>
      )}
    </div>
  )
}

const Row = memo(function Row({ i, act }: { i: Item; act: Act }) {
  switch (i.kind) {
    case 'user': return <div className="me">{i.files?.map((f) => <span className="attached" key={f}><Icon n="file" s={16} />{f}</span>)}{i.text}</div>
    case 'agent': return i.text ? <div className={`it ${i.live ? 'typing' : ''}`}><Markdown text={i.text} /></div> : null
    case 'work': return <Work i={i} />
    case 'plan': return <ol className="plan">{i.steps.map((s, n) => <li key={n} className={s.state}><span>{s.state === 'ok' && <Icon n="check" s={13} />}</span>{s.text}</li>)}</ol>
    case 'approval': return (
      <section className={`ask ${i.state}`}>
        <h3>{i.title}</h3>
        {i.detail && <pre>{i.detail}</pre>}
        {i.state === 'open'
          ? <div className="row"><button className="btn ghost" disabled={act.busy} onClick={() => act.decide(i.id, false)}>No</button><button className="btn" disabled={act.busy} onClick={() => act.decide(i.id, true)}>Adelante</button></div>
          : <p className="verdict"><Icon n={i.state === 'yes' ? 'check' : i.state === 'reply' ? 'chat' : 'close'} s={17} />{i.state === 'yes' ? 'Le has dado permiso' : i.state === 'reply' ? 'Le has respondido por escrito' : 'Le has dicho que no'}</p>}
      </section>
    )
    case 'takeover': return (
      <section className={`ask ${i.state}`}>
        <h3>{i.reason}</h3>
        {i.state === 'open' ? <div className="row"><button className="btn" onClick={act.take}>Tomar el control</button></div> : <p className="verdict"><Icon n="check" s={17} />Control devuelto</p>}
      </section>
    )
    case 'connect': return (
      <section className="ask slim">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {i.logo && <img src={i.logo} alt="" width={34} height={34} />}
        <h3>{i.name}</h3>
        <a className="btn small" href={i.url} target="_blank" rel="noopener noreferrer">Conectar</a>
      </section>
    )
    case 'file': return (
      <a className="ask slim" href={`/api/file/${i.file}`} download={i.name}>
        <Icon n="file" s={26} /><div><h3>{i.name}</h3><small>{size(i.size)}</small></div><span className="btn small">Descargar</span>
      </a>
    )
    case 'notice': return <p className="notice">{i.text}</p>
  }
}, (a, b) => a.i === b.i && a.act.busy === b.act.busy)

const day = (t: number) => {
  const d = new Date(t), n = new Date()
  if (d.toDateString() === n.toDateString()) return 'Hoy'
  n.setDate(n.getDate() - 1)
  return d.toDateString() === n.toDateString() ? 'Ayer' : d.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, (c) => c.toUpperCase())
}

export function Feed({ items, act, thinking }: { items: Item[]; act: Act; thinking: boolean }) {
  const box = useRef<HTMLDivElement>(null), end = useRef(true)
  const last = items.at(-1)
  const [limit, setLimit] = useState(60)
  const shown = items.slice(-limit)

  // Sigue la conversación solo si ya estabas al final; si has subido a leer, no te mueve.
  useLayoutEffect(() => { const b = box.current; if (b && end.current) b.scrollTop = b.scrollHeight })
  useEffect(() => { if (last?.kind === 'user') { end.current = true; const b = box.current; if (b) b.scrollTop = b.scrollHeight } }, [last?.id, last?.kind])
  useEffect(() => {
    const b = box.current
    if (!b) return
    const ro = new ResizeObserver(() => { if (end.current) b.scrollTop = b.scrollHeight })
    ro.observe(b)
    return () => ro.disconnect()
  }, [])

  return (
    <div className="feed" ref={box} onScroll={(e) => { const b = e.currentTarget; end.current = b.scrollHeight - b.scrollTop - b.clientHeight < 60 }}>
      <div className="feed-in" role="log" aria-live="polite">
        {items.length > limit && <button className="btn ghost small more" onClick={() => { end.current = false; setLimit(limit + 80) }}>Ver anteriores</button>}
        {shown.map((i, n) => {
          const d = day(i.at), before = shown[n - 1]
          return <div key={i.id} className={`line ${i.kind}`}>{before && day(before.at) !== d && <p className="day">{d}</p>}<Row i={i} act={act} /></div>
        })}
        {thinking && !(last?.kind === 'agent' && last.live) && !(last?.kind === 'work' && last.live) && <div className="line"><div className="dots" aria-label="Pensando"><i /><i /><i /></div></div>}
      </div>
    </div>
  )
}
