'use client'
import { useEffect, useRef, useState } from 'react'
import { Glass } from './Glass'
import { Icon } from './icons'

type Draft = { name: string; image?: string; busy: boolean; error?: string }

/** Las fotos se reducen a lo que el modelo aprovecha y además se copian al ordenador. */
async function shrink(f: File): Promise<string | undefined> {
  if (!f.type.startsWith('image/')) return
  try {
    const b = await createImageBitmap(f), k = Math.min(1, 1568 / Math.max(b.width, b.height))
    const c = document.createElement('canvas')
    c.width = Math.round(b.width * k); c.height = Math.round(b.height * k)
    const x = c.getContext('2d')!
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height)
    return c.toDataURL('image/jpeg', 0.85).split(',')[1]
  } catch { return }
}

type Speech = { lang: string; interimResults: boolean; continuous: boolean; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; start(): void; stop(): void }

export function Composer({ name, working, onSend, onStop }: { name: string; working: boolean; onSend: (text: string, images: string[], files: string[]) => void; onStop: () => void }) {
  const [text, setText] = useState(''), [files, setFiles] = useState<Draft[]>([]), [hearing, setHearing] = useState(false), [canHear, setCanHear] = useState(false)
  const area = useRef<HTMLTextAreaElement>(null), pick = useRef<HTMLInputElement>(null), mic = useRef<Speech | null>(null)
  useEffect(() => setCanHear('webkitSpeechRecognition' in window || 'SpeechRecognition' in window), [])
  useEffect(() => { const a = area.current; if (a) { a.style.height = '0'; a.style.height = `${Math.min(a.scrollHeight, 180)}px` } }, [text])

  const uploading = files.some((f) => f.busy), ready = files.filter((f) => !f.busy && !f.error)
  const can = (text.trim() || ready.length) && !uploading

  async function add(list: FileList | File[]) {
    for (const f of Array.from(list).slice(0, 8)) {
      const d: Draft = { name: f.name || 'imagen.png', busy: true }
      const put = (x: Partial<Draft>) => setFiles((a) => a.map((y) => (y === d || (y.name === d.name && y.busy) ? { ...y, ...x } : y)))
      setFiles((a) => [...a, d])
      const body = new FormData()
      body.append('file', f, d.name)
      const [image, r] = await Promise.all([shrink(f), fetch('/api/upload', { method: 'POST', body }).then(async (r) => ({ ok: r.ok, ...(await r.json().catch(() => ({ error: 'Pesa demasiado' }))) })).catch(() => ({ ok: false, error: 'Sin conexión' }))])
      put(r.ok ? { busy: false, image, name: (r as { name: string }).name } : { busy: false, error: (r as { error: string }).error })
    }
  }
  function send() {
    if (!can) return
    mic.current?.stop()
    onSend(text.trim(), ready.flatMap((f) => (f.image ? [f.image] : [])), ready.map((f) => f.name))
    setText(''); setFiles([])
  }
  function hear() {
    if (hearing) return mic.current?.stop()
    const W = window as unknown as Record<string, new () => Speech>
    const s = new (W.SpeechRecognition ?? W.webkitSpeechRecognition)()
    const before = text ? text.trim() + ' ' : ''
    s.lang = navigator.language || 'es-ES'; s.interimResults = true; s.continuous = true
    s.onresult = (e) => setText(before + Array.from(e.results).map((r) => r[0].transcript).join(''))
    s.onend = () => setHearing(false)
    mic.current = s
    try { s.start(); setHearing(true) } catch {}
  }
  return (
    <div className="composer" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void add(e.dataTransfer.files) }}>
      {files.length > 0 && <div className="drafts">{files.map((f, n) => <button key={n} className={`attached ${f.error ? 'bad' : ''}`} onClick={() => setFiles(files.filter((_, k) => k !== n))} aria-label={`Quitar ${f.name}`}><Icon n={f.busy ? 'up' : 'close'} s={14} />{f.error ? `${f.name}: ${f.error}` : f.busy ? `Subiendo ${f.name}` : f.name}</button>)}</div>}
      <Glass className="field">
        <button className="round" onClick={() => pick.current?.click()} aria-label="Adjuntar"><Icon n="plus" /></button>
        <input ref={pick} type="file" multiple hidden onChange={(e) => { if (e.target.files) void add(e.target.files); e.target.value = '' }} />
        <textarea ref={area} rows={1} value={text} placeholder={hearing ? 'Te escucho' : `Escribe a ${name}`} aria-label={`Mensaje para ${name}`}
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => { if (e.clipboardData.files.length) { e.preventDefault(); void add(e.clipboardData.files) } }}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia('(pointer: fine)').matches) { e.preventDefault(); send() } }} />
        {canHear && !can && <button className={`round ${hearing ? 'solid' : ''}`} onClick={hear} aria-label={hearing ? 'Dejar de dictar' : 'Dictar'}><Icon n="mic" /></button>}
        {working && !can
          ? <button className="round solid" onClick={onStop} aria-label="Detener"><Icon n="stop" /></button>
          : <button className="round solid" onPointerDown={(e) => e.preventDefault()} onClick={send} disabled={!can} aria-label="Enviar"><Icon n="up" /></button>}
      </Glass>
    </div>
  )
}
