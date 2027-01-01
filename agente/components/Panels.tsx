'use client'
import { useCallback, useEffect, useState } from 'react'
import { describe } from '@/lib/schedule'
import type { App, Memory, Profile, Schedule, Task } from '@/lib/types'
import { Glass } from './Glass'
import { Icon } from './icons'
import { api } from './useAgent'

const Head = ({ title, children }: { title: string; children?: React.ReactNode }) => <header className="head"><h1>{title}</h1>{children}</header>
const say = (e: unknown) => (e instanceof Error ? e.message : 'Algo ha fallado')

function Pick<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return <div className="pick" role="radiogroup" aria-label={label}>{options.map(([v, t]) => <button key={v} role="radio" aria-checked={v === value} onClick={() => onChange(v)}>{t}</button>)}</div>
}

// --- Rutinas ---

const WEEK: [number, string, string][] = [[1, 'L', 'lunes'], [2, 'M', 'martes'], [3, 'X', 'miércoles'], [4, 'J', 'jueves'], [5, 'V', 'viernes'], [6, 'S', 'sábado'], [0, 'D', 'domingo']]

function TaskForm({ task, onDone, onCancel }: { task?: Task; onDone: (t: Task[]) => void; onCancel: () => void }) {
  const s = task?.schedule
  const [title, setTitle] = useState(task?.title ?? ''), [prompt, setPrompt] = useState(task?.prompt ?? '')
  const [time, setTime] = useState(s && 'time' in s ? s.time : '09:00'), [days, setDays] = useState<number[]>(s?.kind === 'weekly' ? s.days : [1, 2, 3, 4, 5, 6, 0])
  const [error, setError] = useState(''), [busy, setBusy] = useState(false)
  // Las puntuales y las de cada varias horas las crea él; aquí se respeta su horario si no lo tocas.
  const other = s && !('time' in s)
  async function save(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    const schedule: Schedule = other ? s : days.length === 7 ? { kind: 'daily', time } : { kind: 'weekly', time, days }
    try { onDone(await api<Task[]>('tasks', { body: { id: task?.id, title, prompt: prompt || title, schedule, enabled: true } })) } catch (e) { setError(say(e)); setBusy(false) }
  }
  return (
    <form className="card form" onSubmit={save}>
      <label>Nombre<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Precio del vuelo a Roma" required autoFocus /></label>
      <label>Qué tiene que hacer<textarea rows={4} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Mira el vuelo Madrid-Roma del 12 al 15 y avísame solo si baja de 90 €." /></label>
      {other ? <p className="dim">{describe(s)}</p> : <div className="when"><input type="time" value={time} onChange={(e) => setTime(e.target.value)} required aria-label="Hora" /><div className="days">{WEEK.map(([d, l, full]) => <button type="button" key={d} aria-pressed={days.includes(d)} aria-label={full} onClick={() => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d])}>{l}</button>)}</div></div>}
      {error && <p className="bad" role="alert">{error}</p>}
      <div className="row"><button type="button" className="btn ghost" onClick={onCancel}>Cancelar</button><button className="btn" disabled={busy || !title.trim() || !days.length}>Guardar</button></div>
    </form>
  )
}

export function Tasks({ name }: { name: string }) {
  const [tasks, setTasks] = useState<Task[] | null>(null), [edit, setEdit] = useState<string | null>(null), [error, setError] = useState('')
  useEffect(() => { api<Task[]>('tasks').then(setTasks).catch((e) => setError(say(e))) }, [])
  const change = (body: object, method?: string) => api<Task[]>('tasks', { method, body }).then(setTasks).catch((e) => setError(say(e)))
  return (
    <div className="view panel">
      <Head title="Rutinas">{edit !== 'new' && <button className="btn small" onClick={() => setEdit('new')}>Nueva</button>}</Head>
      <p className="lead">Lo que {name} hace por su cuenta. También puedes pedírselo por el chat.</p>
      {error && <p className="bad" role="alert">{error}</p>}
      {edit === 'new' && <TaskForm onDone={(t) => { setTasks(t); setEdit(null) }} onCancel={() => setEdit(null)} />}
      {tasks?.length === 0 && edit !== 'new' && <p className="empty">Ninguna todavía. Prueba a escribirle «cada lunes, resúmeme las noticias de mi sector».</p>}
      {tasks?.map((t) => edit === t.id ? <TaskForm key={t.id} task={t} onDone={(x) => { setTasks(x); setEdit(null) }} onCancel={() => setEdit(null)} /> : (
        <article key={t.id} className={`card task ${t.enabled ? '' : 'off'}`}>
          <button className="grow" onClick={() => setEdit(t.id)}><h2>{t.title}</h2><p>{describe(t.schedule)}</p></button>
          <button className="round" aria-label={`Borrar ${t.title}`} onClick={() => change({ id: t.id }, 'DELETE')}><Icon n="trash" s={19} /></button>
          <button className="switch" role="switch" aria-checked={t.enabled} aria-label={t.title} onClick={() => change({ id: t.id, enabled: !t.enabled })}><i /></button>
        </article>
      ))}
    </div>
  )
}

// --- Apps ---

const SITES = ['amazon.es', 'booking.com', 'linkedin.com', 'instagram.com', 'x.com', 'idealista.com', 'wallapop.com', 'notion.so']

export function Apps({ name, onVisit }: { name: string; onVisit: (url: string) => void }) {
  const [q, setQ] = useState(''), [apps, setApps] = useState<App[]>([]), [cursor, setCursor] = useState<string>(), [on, setOn] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(true), [error, setError] = useState(''), [site, setSite] = useState('')
  const load = useCallback(async (query: string, from?: string) => {
    setBusy(true)
    try {
      const r = await api<{ enabled: boolean; apps: App[]; cursor?: string }>(`apps?q=${encodeURIComponent(query)}&cursor=${encodeURIComponent(from ?? '')}`)
      setOn(r.enabled); setCursor(r.cursor); setError('')
      setApps((a) => (from ? [...a, ...r.apps.filter((x) => !a.some((y) => y.slug === x.slug))] : r.apps))
    } catch (e) { setError(say(e)) } finally { setBusy(false) }
  }, [])
  useEffect(() => { const t = setTimeout(() => load(q), q ? 250 : 0); return () => clearTimeout(t) }, [q, load])
  useEffect(() => { const back = () => { if (!document.hidden) void load(q) }; document.addEventListener('visibilitychange', back); return () => document.removeEventListener('visibilitychange', back) }, [q, load])
  async function connect(a: App) {
    // La pestaña se abre ya, con el toque, para que el navegador no la bloquee.
    const w = window.open('', '_blank')
    try { const { url } = await api<{ url: string }>('apps', { body: { app: a.slug } }); if (w) w.location.href = url; else location.href = url } catch (e) { w?.close(); setError(say(e)) }
  }
  return (
    <div className="view panel">
      <Head title="Apps" />
      <section>
        <h2 className="sub">Cualquier web</h2>
        <p className="lead">Entra una vez con tu cuenta en el ordenador de {name} y la sesión se queda abierta. Tu contraseña no pasa por el chat.</p>
        <form onSubmit={(e) => { e.preventDefault(); if (site.trim()) onVisit(site.trim()) }}>
          <Glass className="field" lens={false}><input value={site} onChange={(e) => setSite(e.target.value)} placeholder="Escribe una web" aria-label="Web" inputMode="url" autoCapitalize="off" /><button className="round solid" disabled={!site.trim()} aria-label="Abrir"><Icon n="up" /></button></Glass>
        </form>
        <div className="chips">{SITES.map((s) => <button key={s} className="chip" onClick={() => onVisit(s)}>{s}</button>)}</div>
      </section>
      <section>
        <h2 className="sub">Conexión directa</h2>
        {on === false && <div className="card note"><p>Gmail, Calendar, Slack, GitHub, Notion y más de mil apps, sin abrir el navegador. Para activarlas hace falta una clave gratuita de Composio.</p><ol><li>Crea una cuenta y copia la clave de API.</li><li>Guárdala en Vercel como <code>COMPOSIO_API_KEY</code>.</li><li>Vuelve a desplegar.</li></ol><a className="btn small" href="https://dashboard.composio.dev/settings" target="_blank" rel="noopener noreferrer">Conseguir la clave</a></div>}
        {on && <>
          <p className="lead">{name} te pedirá permiso antes de enviar, publicar o cambiar algo.</p>
          <Glass className="field" lens={false}><span className="round"><Icon n="search" s={20} /></span><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar entre más de mil" aria-label="Buscar apps" type="search" /></Glass>
          <div className="apps">{apps.map((a) => (
            <article key={a.slug} className="app">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {a.logo ? <img src={a.logo} alt="" loading="lazy" /> : <span className="blank">{a.name[0]}</span>}
              <h3>{a.name}</h3>
              {a.connected ? <span className="done"><Icon n="check" s={18} />Lista</span> : <button className="btn small" onClick={() => connect(a)}>Conectar</button>}
            </article>
          ))}</div>
          {!busy && !apps.length && <p className="empty">No hay ninguna app con ese nombre. Prueba a abrir su web arriba.</p>}
          {cursor && <button className="btn ghost small more" disabled={busy} onClick={() => load(q, cursor)}>Ver más</button>}
        </>}
        {error && <p className="bad" role="alert">{error}</p>}
      </section>
    </div>
  )
}

// --- Él y tú ---

type Setup = { modelo: boolean; apps: boolean; puntualidad: boolean }

export function You({ profile, onProfile, onOff }: { profile: Profile; onProfile: (p: Profile) => void; onOff: () => Promise<void> }) {
  const [p, setP] = useState(profile), [mem, setMem] = useState<Memory[] | null>(null), [fresh, setFresh] = useState(''), [setup, setSetup] = useState<Setup | null>(null)
  const [msg, setMsg] = useState(''), [push, setPush] = useState<'no' | 'yes' | 'na'>('na')
  useEffect(() => {
    api<Memory[]>('memory').then(setMem).catch((e) => setMsg(say(e)))
    api<{ setup: Setup }>('profile').then((r) => setSetup(r.setup)).catch(() => {})
    if ('serviceWorker' in navigator && 'PushManager' in window && Notification.permission !== 'denied') navigator.serviceWorker.getRegistration().then(async (r) => setPush((await r?.pushManager.getSubscription()) ? 'yes' : 'no')).catch(() => {})
  }, [])
  const save = async (x: Partial<Profile>) => {
    const next = { ...p, ...x }
    setP(next)
    if (!next.name.trim()) return
    try { onProfile((await api<{ profile: Profile }>('profile', { body: next })).profile); setMsg('') } catch (e) { setMsg(say(e)) }
  }
  async function notify() {
    try {
      if ((await Notification.requestPermission()) !== 'granted') return setPush('na')
      await navigator.serviceWorker.register('/sw.js')
      const r = await navigator.serviceWorker.ready, { key } = await api<{ key: string }>('push')
      const raw = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
      await api('push', { body: (await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw })).toJSON() })
      setPush('yes')
    } catch (e) { setMsg(say(e)) }
  }
  const text = (k: 'name' | 'userName' | 'style') => ({ value: p[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setP({ ...p, [k]: e.target.value }), onBlur: () => { if (p[k] !== profile[k]) void save({}) } })
  return (
    <div className="view panel">
      <Head title={p.name || 'Tu agente'} />
      {msg && <p className="bad" role="alert">{msg}</p>}
      <div className="card form">
        <label>Cómo se llama<input {...text('name')} maxLength={24} /></label>
        <label>Cómo te llama a ti<input {...text('userName')} maxLength={40} placeholder="Tu nombre" /></label>
        <label>Cómo quieres que te hable<textarea rows={2} {...text('style')} placeholder="Directo y con algo de humor" maxLength={500} /></label>
      </div>
      <h2 className="sub">Cuánto te escribe</h2>
      <Pick label="Cuánto te escribe" value={p.proactivity} options={[['poco', 'Poco'], ['normal', 'Normal'], ['mucho', 'Mucho']]} onChange={(proactivity) => save({ proactivity })} />
      {push !== 'na' && <div className="card task"><div className="grow"><h2>Avisos en este dispositivo</h2><p>{push === 'yes' ? 'Te avisa cuando te escribe.' : 'Para enterarte aunque la app esté cerrada.'}</p></div>{push === 'no' ? <button className="btn small" onClick={notify}>Activar</button> : <span className="done"><Icon n="check" s={18} /></span>}</div>}
      <h2 className="sub">Cuándo pide permiso en tus apps</h2>
      <Pick label="Permisos" value={p.approvals} options={[['siempre', 'Ante cualquier cambio'], ['importante', 'Solo lo importante']]} onChange={(approvals) => save({ approvals })} />
      <p className="dim">{p.approvals === 'siempre' ? 'Leer no lo pide. Crear, cambiar, enviar o borrar, siempre.' : 'Puede guardar borradores, etiquetar y archivar sin preguntar. Lo demás lo pide.'}</p>
      <h2 className="sub">Cuánto piensa</h2>
      <Pick label="Cuánto piensa" value={p.effort} options={[['low', 'Rápido'], ['medium', 'Equilibrado'], ['high', 'A fondo']]} onChange={(effort) => save({ effort })} />
      <h2 className="sub">Lo que sabe de ti</h2>
      <ul className="memory">
        {mem?.map((m) => <li key={m.id}><span>{m.text}</span><button className="round" aria-label={`Olvidar: ${m.text}`} onClick={() => api<Memory[]>('memory', { method: 'DELETE', body: { id: m.id } }).then(setMem).catch((e) => setMsg(say(e)))}><Icon n="close" s={17} /></button></li>)}
        <li><form onSubmit={(e) => { e.preventDefault(); if (fresh.trim()) void api<Memory[]>('memory', { body: { text: fresh } }).then((m) => { setMem(m); setFresh('') }).catch((e) => setMsg(say(e))) }}><input value={fresh} onChange={(e) => setFresh(e.target.value)} placeholder="Añadir algo que deba saber" aria-label="Añadir recuerdo" maxLength={400} /><button className="round" disabled={!fresh.trim()} aria-label="Añadir"><Icon n="plus" s={19} /></button></form></li>
      </ul>
      {setup && (!setup.modelo || !setup.puntualidad) && <><h2 className="sub">Por terminar de configurar</h2><div className="card note">
        {!setup.modelo && <p><strong>Modelo.</strong> Falta <code>ANTHROPIC_API_KEY</code>. Sin ella no puede pensar.</p>}
        {!setup.puntualidad && <p><strong>Rutinas a su hora.</strong> Sin <code>QSTASH_TOKEN</code>, las rutinas se hacen en el repaso de la mañana o cuando abres la app.</p>}
      </div></>}
      <button className="btn ghost wide" onClick={() => onOff().catch((e) => setMsg(say(e)))}>Apagar su ordenador</button>
      <p className="dim">Guarda sus ficheros y sesiones. Se enciende solo cuando lo necesite.</p>
    </div>
  )
}
