'use client'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type RFB from '@novnc/novnc'
import { api } from './useAgent'

export type ScreenState = 'off' | 'connecting' | 'live' | 'error'
const EASE = 'cubic-bezier(.32,.72,0,1)'

/**
 * La pantalla en directo. Hay una sola conexión y un solo lienzo, que se muda de la cara
 * de la mascota a la vista grande sin cortarse: por eso puede volar de un sitio a otro.
 */
export function useScreen(want: boolean, place: 'crt' | 'full', control: boolean) {
  const [status, setStatus] = useState<ScreenState>('off')
  const host = useRef<HTMLDivElement | null>(null), rfb = useRef<RFB | null>(null)
  const slots = useRef<{ crt: HTMLDivElement | null; full: HTMLDivElement | null }>({ crt: null, full: null })
  const [tryNo, retry] = useState(0)
  const ctl = useRef(control)
  ctl.current = control

  // El rectángulo de salida se mide antes de que React desmonte el sitio antiguo.
  const at = useRef(place), from = useRef<DOMRect | null>(null)
  if (at.current !== place) {
    at.current = place
    from.current = host.current?.isConnected ? host.current.getBoundingClientRect() : null
  }

  const dock = useCallback(() => {
    const slot = slots.current[at.current], h = host.current
    if (!slot || !h || h.parentElement === slot) return
    slot.appendChild(h)
    const a = from.current, b = h.getBoundingClientRect()
    from.current = null
    if (!a?.width || !b.width || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    slot.classList.add('flying')
    h.animate(
      [{ transformOrigin: '0 0', transform: `translate(${a.left - b.left}px,${a.top - b.top}px) scale(${a.width / b.width},${a.height / b.height})` }, { transformOrigin: '0 0', transform: 'none' }],
      { duration: 520, easing: EASE },
    ).finished.catch(() => {}).finally(() => slot.classList.remove('flying'))
  }, [])

  const crt = useCallback((el: HTMLDivElement | null) => { slots.current.crt = el }, [])
  const full = useCallback((el: HTMLDivElement | null) => { slots.current.full = el }, [])
  useLayoutEffect(dock, [dock, place])

  useEffect(() => {
    if (!want) return
    let gone = false, again = 0
    const el = document.createElement('div')
    el.className = 'vnc'
    host.current = el
    dock()
    setStatus('connecting')
    ;(async () => {
      try {
        const [{ default: Client }, v] = await Promise.all([import('@novnc/novnc'), api<{ url: string; password: string }>('computer')])
        if (gone) return
        const r = new Client(el, v.url, { credentials: { password: v.password }, shared: true })
        rfb.current = r
        // noVNC mide el hueco con las transformaciones puestas: durante el vuelo calcularía una escala falsa.
        Object.assign(r, { _screenSize: () => ({ w: el.clientWidth, h: el.clientHeight }) })
        r.scaleViewport = true
        r.viewOnly = !ctl.current
        r.background = 'transparent'
        r.showDotCursor = true
        // Nitidez alta y poca compresión: la red móvil sobra y se gana fluidez en el teléfono.
        r.qualityLevel = 8
        r.compressionLevel = 1
        r.addEventListener('connect', () => !gone && setStatus('live'))
        r.addEventListener('disconnect', () => { if (!gone) { setStatus('connecting'); again = window.setTimeout(() => retry((n) => n + 1), 1800) } })
        r.addEventListener('securityfailure', () => !gone && setStatus('error'))
      } catch { if (!gone) setStatus('error') }
    })()
    // Mientras miras, el ordenador no se duerme.
    const keep = setInterval(() => { if (!document.hidden) api('computer').catch(() => {}) }, 4 * 60_000)
    return () => {
      gone = true
      clearInterval(keep); clearTimeout(again)
      try { rfb.current?.disconnect() } catch {}
      rfb.current = null
      el.remove()
      host.current = null
      setStatus('off')
    }
  }, [want, tryNo, dock])

  useEffect(() => {
    if (!rfb.current) return
    rfb.current.viewOnly = !control
    if (control) rfb.current.focus()
  }, [control, status])

  const type = useCallback((text: string) => {
    for (const ch of text) {
      const cp = ch.codePointAt(0)!
      rfb.current?.sendKey(ch === '\n' ? 0xff0d : cp < 0x100 ? cp : 0x01000000 | cp, null)
    }
  }, [])
  const key = useCallback((k: 'Backspace' | 'Enter' | 'Tab' | 'Escape') => rfb.current?.sendKey({ Backspace: 0xff08, Enter: 0xff0d, Tab: 0xff09, Escape: 0xff1b }[k], k), [])
  return { status, crt, full, type, key, retry: () => retry((n) => n + 1) }
}
export type Screen = ReturnType<typeof useScreen>
