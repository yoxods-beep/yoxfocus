'use client'
import { useEffect, useId, useRef, type ElementType, type ComponentPropsWithoutRef } from 'react'

const BEZEL = 20, STRENGTH = 46

/** Mapa de desplazamiento de una lente: nada en el centro, cada vez más curva hacia el borde. */
function map(w: number, h: number, r: number) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const ctx = c.getContext('2d')!, img = ctx.createImageData(w, h), d = img.data
  const cx = w / 2, cy = h / 2
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // Distancia con signo a un rectángulo redondeado, y su normal.
    const px = x + 0.5 - cx, py = y + 0.5 - cy
    const qx = Math.abs(px) - (cx - r), qy = Math.abs(py) - (cy - r)
    const ox = Math.max(qx, 0), oy = Math.max(qy, 0), len = Math.hypot(ox, oy)
    const depth = r - len - Math.min(Math.max(qx, qy), 0)
    let nx = 0, ny = 0
    if (len > 0) { nx = (ox / len) * Math.sign(px); ny = (oy / len) * Math.sign(py) } else if (qx > qy) nx = Math.sign(px); else ny = Math.sign(py)
    const t = Math.max(0, 1 - Math.max(0, depth) / BEZEL), k = t * t * t
    const i = (y * w + x) * 4
    d[i] = 128 - nx * k * 127; d[i + 1] = 128 - ny * k * 127; d[i + 2] = 128; d[i + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  return c.toDataURL()
}

const refracts = () => 'userAgentData' in navigator && CSS.supports('backdrop-filter', 'url(#a)') && !matchMedia('(prefers-reduced-transparency: reduce)').matches

type Props<T extends ElementType> = { as?: T; lens?: boolean } & ComponentPropsWithoutRef<T>

/** Vidrio que dobla lo que tiene detrás. Donde el navegador no sabe refractar, queda un esmerilado con brillo. */
export function Glass<T extends ElementType = 'div'>({ as, lens = true, className = '', children, ...rest }: Props<T>) {
  const Tag = (as ?? 'div') as ElementType
  const ref = useRef<HTMLElement>(null), svg = useRef<SVGSVGElement>(null)
  const id = 'l' + useId().replace(/[^a-zA-Z0-9]/g, '')
  useEffect(() => {
    const el = ref.current, s = svg.current
    if (!lens || !el || !s || !refracts()) return
    let t = 0, last = ''
    const draw = () => {
      const w = el.offsetWidth, h = el.offsetHeight
      if (!w || !h || last === `${w}x${h}`) return
      last = `${w}x${h}`
      const r = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2)
      s.innerHTML = `<filter id="${id}" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
        <feGaussianBlur in="SourceGraphic" stdDeviation="5" result="b"/><feImage href="${map(w, h, r)}" x="0" y="0" width="${w}" height="${h}" result="m" preserveAspectRatio="none"/>
        <feDisplacementMap in="b" in2="m" scale="${STRENGTH}" xChannelSelector="R" yChannelSelector="G"/></filter>`
      el.style.setProperty('backdrop-filter', `url(#${id}) saturate(1.7) brightness(1.06)`)
    }
    const ro = new ResizeObserver(() => { clearTimeout(t); t = window.setTimeout(draw, last ? 90 : 0) })
    ro.observe(el)
    return () => { ro.disconnect(); clearTimeout(t) }
  }, [id, lens])
  return <Tag ref={ref} className={`glass ${className}`} {...rest}>{children}{lens && <svg ref={svg} className="lens" aria-hidden />}</Tag>
}
