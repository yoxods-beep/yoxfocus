import type { Schedule } from './types'

/** Diferencia en ms entre la hora local de la zona y UTC en ese instante. */
function offset(tz: string, t: number) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })
      .formatToParts(t).map((x) => [x.type, Number(x.value)]),
  )
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(t / 1000) * 1000
}

/** De hora de pared en una zona a instante UTC, respetando los cambios de hora. */
export function toUtc(tz: string, y: number, m: number, d: number, hh: number, mm: number) {
  const wall = Date.UTC(y, m, d, hh, mm)
  const first = wall - offset(tz, wall)
  return wall - offset(tz, first)
}

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/

export function validate(s: Schedule): string | null {
  if (s.kind === 'once') return /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/.test(s.at) ? null : 'at debe ser AAAA-MM-DDTHH:MM en hora local'
  if (s.kind === 'every') return s.hours >= 1 && s.hours <= 168 ? null : 'hours debe estar entre 1 y 168'
  if (s.kind !== 'daily' && s.kind !== 'weekly') return 'kind no válido'
  if (!TIME.test(s.time)) return 'time debe ser HH:MM'
  if (s.kind === 'weekly' && !(Array.isArray(s.days) && s.days.length && s.days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6))) return 'days debe ser una lista de 0 (domingo) a 6 (sábado)'
  return null
}

/** Próxima ejecución estrictamente posterior a `from`; 0 si ya no hay ninguna. */
export function nextRun(s: Schedule, tz: string, from = Date.now()): number {
  if (s.kind === 'every') return from + s.hours * 3600_000
  if (s.kind === 'once') {
    const [d, t] = s.at.split('T')
    const [y, m, day] = d.split('-').map(Number)
    const [hh, mm] = t.split(':').map(Number)
    const at = toUtc(tz, y, m - 1, day, hh, mm)
    return at > from ? at : 0
  }
  const [hh, mm] = s.time.split(':').map(Number)
  const local = new Date(from + offset(tz, from))
  for (let i = 0; i < 9; i++) {
    const day = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + i))
    if (s.kind === 'weekly' && !s.days.includes(day.getUTCDay())) continue
    const at = toUtc(tz, day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), hh, mm)
    if (at > from) return at
  }
  return 0
}

const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
export function describe(s: Schedule): string {
  if (s.kind === 'every') return s.hours === 1 ? 'Cada hora' : `Cada ${s.hours} horas`
  if (s.kind === 'daily') return `Todos los días a las ${s.time}`
  if (s.kind === 'once') {
    const [d, t] = s.at.split('T')
    return `${new Date(d + 'T12:00:00Z').toLocaleDateString('es', { day: 'numeric', month: 'long', timeZone: 'UTC' })} a las ${t}`
  }
  const days = [...s.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
  if (days.join() === '1,2,3,4,5') return `De lunes a viernes a las ${s.time}`
  return `${days.map((d) => DAYS[d]).join(', ').replace(/^./, (c) => c.toUpperCase())} a las ${s.time}`
}
