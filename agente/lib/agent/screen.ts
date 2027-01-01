import 'server-only'
import { readFile as rf, sh, q } from '../computer'
import { env } from '../env'

const { w: W, h: H } = env.geometry
type In = Record<string, unknown>

// Nombres de tecla que usa el modelo -> keysyms de X11.
const KEYS: Record<string, string> = {
  enter: 'Return', return: 'Return', esc: 'Escape', escape: 'Escape', tab: 'Tab', space: 'space', backspace: 'BackSpace',
  delete: 'Delete', del: 'Delete', insert: 'Insert', home: 'Home', end: 'End', pageup: 'Page_Up', page_up: 'Page_Up',
  pagedown: 'Page_Down', page_down: 'Page_Down', up: 'Up', down: 'Down', left: 'Left', right: 'Right',
  arrowup: 'Up', arrowdown: 'Down', arrowleft: 'Left', arrowright: 'Right', ctrl: 'ctrl', control: 'ctrl', alt: 'alt',
  shift: 'shift', super: 'super', cmd: 'ctrl', command: 'ctrl', meta: 'super', win: 'super',
  '-': 'minus', '+': 'plus', '=': 'equal', '/': 'slash', '.': 'period', ',': 'comma',
}
export const keysym = (combo: string) =>
  (combo === '+' ? ['+'] : combo.split('+')).map((k) => k.trim()).filter(Boolean).map((k) => KEYS[k.toLowerCase()] ?? (k.length === 1 ? k : /^f\d+$/i.test(k) ? k.toUpperCase() : k)).join('+')

function point(v: unknown): [number, number] {
  if (!Array.isArray(v) || v.length !== 2 || !v.every((n) => Number.isFinite(n))) throw new Error('Faltan coordenadas [x, y]')
  const [x, y] = v.map((n) => Math.round(n as number))
  if (x < 0 || y < 0 || x >= W || y >= H) throw new Error(`Coordenadas fuera de la pantalla (${W}x${H})`)
  return [x, y]
}
const num = (v: unknown, min: number, max: number, d: number) => Math.min(max, Math.max(min, Number.isFinite(Number(v)) ? Number(v) : d))

export const SCREEN_TOOLS = [
  'screenshot', 'zoom', 'left_click', 'right_click', 'middle_click', 'double_click', 'triple_click', 'left_click_drag', 'mouse_move',
  'left_mouse_down', 'left_mouse_up', 'cursor_position', 'scroll', 'type', 'key', 'hold_key', 'wait',
] as const

const BUTTON: Record<string, [number, number]> = { left_click: [1, 1], right_click: [3, 1], middle_click: [2, 1], double_click: [1, 2], triple_click: [1, 3] }

/** Traduce una acción del modelo a una orden. Separado de la ejecución para poder probarlo. */
export function command(name: string, i: In): string {
  const mods = i.text && name !== 'type' && name !== 'key' && name !== 'hold_key' ? keysym(String(i.text)).split('+') : []
  const hold = (cmd: string) => (mods.length ? `xdotool keydown ${mods.map(q).join(' ')}; ${cmd}; xdotool keyup ${mods.map(q).join(' ')}` : cmd)
  const go = (v: unknown) => { const [x, y] = point(v); return `mousemove --sync ${x} ${y}` }
  if (BUTTON[name]) {
    const [b, n] = BUTTON[name]
    return hold(`xdotool ${i.coordinate ? go(i.coordinate) : ''} click --repeat ${n} --delay 60 ${b}`)
  }
  switch (name) {
    case 'left_click_drag': {
      const [x0, y0] = point(i.start_coordinate), [x1, y1] = point(i.coordinate)
      // Con pasos intermedios: muchas webs ignoran un arrastre que salta de golpe.
      const path = [0.25, 0.5, 0.75, 1].map((t) => `mousemove ${Math.round(x0 + (x1 - x0) * t)} ${Math.round(y0 + (y1 - y0) * t)} sleep 0.04`).join(' ')
      return hold(`xdotool mousemove --sync ${x0} ${y0} mousedown 1 sleep 0.06 ${path} mouseup 1`)
    }
    case 'mouse_move': return `xdotool ${go(i.coordinate)}`
    case 'left_mouse_down': return 'xdotool mousedown 1'
    case 'left_mouse_up': return 'xdotool mouseup 1'
    case 'cursor_position': return `xdotool getmouselocation --shell | sed -n 's/^\\([XY]\\)=/\\1=/p' | paste -sd, | sed 's/,/, /'`
    case 'scroll': {
      const b = { up: 4, down: 5, left: 6, right: 7 }[String(i.scroll_direction)]
      if (!b) throw new Error('scroll_direction no válido')
      return hold(`xdotool ${i.coordinate ? go(i.coordinate) : ''} click --repeat ${Math.round(num(i.scroll_amount, 1, 50, 3))} --delay 12 ${b}`)
    }
    case 'type': return `printf %s ${q(String(i.text ?? ''))} | xdotool type --clearmodifiers --delay 14 --file -`
    case 'key': return `xdotool key --clearmodifiers --repeat ${Math.round(num(i.repeat, 1, 100, 1))} --delay 30 ${q(keysym(String(i.text)))}`
    case 'hold_key': { const k = q(keysym(String(i.text))); return `xdotool keydown ${k}; sleep ${num(i.duration, 0, 30, 1)}; xdotool keyup ${k}` }
    case 'wait': return `sleep ${num(i.duration, 0, 30, 1)}`
  }
  throw new Error(`Acción desconocida: ${name}`)
}

export async function capture(region?: unknown): Promise<string> {
  let cmd = 'scrot -o -p -q 78 .agente/s.jpg'
  if (region !== undefined) {
    if (!Array.isArray(region) || region.length !== 4) throw new Error('region debe ser [x0, y0, x1, y1]')
    const [x0, y0] = point(region.slice(0, 2))
    const x1 = num(region[2], x0 + 1, W, W), y1 = num(region[3], y0 + 1, H, H)
    cmd = `import -window root -crop ${Math.round(x1 - x0)}x${Math.round(y1 - y0)}+${x0}+${y0} +repage -resize ${W}x${H} -quality 85 jpeg:.agente/s.jpg`
  }
  const r = await sh(cmd, 15_000)
  const img = r.code === 0 ? await rf('.agente/s.jpg') : null
  if (!img) throw new Error(`No se ha podido capturar la pantalla: ${r.out.slice(0, 200)}`)
  return img.toString('base64')
}

export async function act(name: string, input: In): Promise<string> {
  const r = await sh(command(name, input), 120_000)
  if (r.code !== 0) throw new Error(r.out.trim().slice(0, 300) || 'La acción ha fallado')
  return name === 'cursor_position' ? r.out.trim() : 'OK'
}
