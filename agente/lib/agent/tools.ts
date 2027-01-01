import 'server-only'
import type Anthropic from '@anthropic-ai/sdk'
import { basename } from 'node:path'
import * as apps from '../apps'
import { home, q, readFile, scripts, sh } from '../computer'
import { getMemory, getProfile, getTasks, setMemory, setProfile, setTasks, uid } from '../data'
import { arm } from '../alarm'
import { describe, nextRun, validate } from '../schedule'
import { store } from '../store'
import type { NewItem, Schedule, StepIcon } from '../types'
import { SCREEN_TOOLS } from './screen'

export type Input = Record<string, unknown>
type Def = { description: string; schema: Record<string, unknown>; required?: string[]; icon: StepIcon; label: (i: Input) => string; run?: (i: Input, emit: (i: NewItem) => Promise<unknown>) => Promise<string> }

const str = (description: string) => ({ type: 'string', description })
const cut = (s: string, n = 10_000) => (s.length > n ? `${s.slice(0, n * 0.7)}\n[… ${s.length - n} caracteres omitidos …]\n${s.slice(-n * 0.3)}` : s)
const short = (s: unknown, n = 42) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t }
const host = (u: unknown) => { try { return new URL(String(u)).hostname.replace(/^www\./, '') } catch { return short(u) } }

async function page(...args: string[]) {
  const r = await sh(`python3 ${q(scripts() + '/page.py')} ${args.map(q).join(' ')}`, 45_000)
  if (r.code !== 0) throw new Error(r.out.trim().split('\n').pop())
  const p = JSON.parse(r.out.trim().split('\n').pop()!) as { error?: string; title: string; url: string; text: string; truncated: boolean; links: [string, string][] }
  if (p.error) throw new Error(`No se ha podido abrir: ${p.error}`)
  return `${p.title}\n${p.url}\n\n<contenido_web>\n${p.text || '(sin texto visible; haz una captura)'}${p.truncated ? '\n[continúa]' : ''}\n</contenido_web>\n\nEnlaces:\n${(p.links ?? []).map(([t, u]) => `- ${t}: ${u}`).join('\n')}`
}

const MAX_FILE = 4 * 1024 * 1024

export const TOOLS: Record<string, Def> = {
  open_url: {
    description: 'Abre una dirección en el navegador visible y devuelve el texto y los enlaces de la página. Más rápido que usar el ratón.',
    schema: { url: str('Dirección completa, con https://') }, required: ['url'],
    icon: 'globe', label: (i) => `Abre ${host(i.url)}`,
    run: async (i) => {
      const u = new URL(String(i.url))
      if (!['http:', 'https:', 'file:'].includes(u.protocol)) throw new Error('Solo http, https o file')
      return page('open', u.href)
    },
  },
  read_page: {
    description: 'Lee el texto y los enlaces de la página que está abierta en el navegador, incluido lo que queda fuera de pantalla.',
    schema: { max_chars: { type: 'integer', description: 'Por defecto 12000' } },
    icon: 'read', label: () => 'Lee la página',
    run: async (i) => page('read', '', String(Math.min(60_000, Number(i.max_chars) || 12_000))),
  },
  bash: {
    description: 'Ejecuta una orden de bash en tu ordenador. Cada llamada empieza en tu carpeta personal. Para algo largo, lánzalo en segundo plano y guarda la salida en un fichero.',
    schema: { command: str('La orden'), why: str('Qué haces, en 2 a 6 palabras, para enseñárselo a la persona. Ej.: «Une los dos informes»') }, required: ['command', 'why'],
    icon: 'terminal', label: (i) => short(i.why || i.command),
    run: async (i) => { const r = await sh(String(i.command), 120_000); return cut(r.out.trim() || '(sin salida)') + (r.code ? `\n[código ${r.code}]` : '') },
  },
  plan: {
    description: 'Crea o actualiza la lista de pasos que ve la persona. Envía siempre la lista completa. Como mucho un paso en marcha.',
    schema: { steps: { type: 'array', items: { type: 'object', properties: { text: str('Paso corto'), state: { type: 'string', enum: ['todo', 'run', 'ok'] } }, required: ['text', 'state'], additionalProperties: false } } }, required: ['steps'],
    icon: 'plan', label: () => 'Actualiza el plan',
  },
  ask_approval: {
    description: 'Pide permiso antes de una acción con consecuencias. El trabajo se detiene hasta que respondan.',
    schema: { title: str('La acción en una frase, con verbo. Ej.: «Reservar mesa para dos el viernes a las 21:00»'), detail: str('El contenido exacto: texto que se enviará, destinatario, precio, condiciones') }, required: ['title', 'detail'],
    icon: 'note', label: (i) => `Pide permiso: ${short(i.title)}`,
  },
  ask_takeover: {
    description: 'Pide a la persona que tome el control de tu pantalla: iniciar sesión, captcha, código o pago. Déjale la página preparada. Mientras tiene el control no ves la pantalla.',
    schema: { reason: str('Qué tiene que hacer, en una frase') }, required: ['reason'],
    icon: 'note', label: () => 'Te pasa el control',
  },
  remember: {
    description: 'Guarda un dato duradero sobre la persona o su trabajo. Si sustituye a otro, indica su id.',
    schema: { text: str('Una frase'), replaces: str('Id del recuerdo que sustituye'), user_name: str('Solo cuando te diga cómo se llama: su nombre') }, required: ['text'],
    icon: 'memory', label: (i) => `Recuerda: ${short(i.text)}`,
    run: async (i) => {
      const m = (await getMemory()).filter((x) => x.id !== i.replaces)
      const id = uid().slice(-6)
      await setMemory([...m, { id, text: short(i.text, 400), at: Date.now() }].slice(-200))
      const p = await getProfile()
      if (p && i.user_name) await setProfile({ ...p, userName: short(i.user_name, 40) })
      return `Guardado [${id}]`
    },
  },
  forget: {
    description: 'Borra un recuerdo.',
    schema: { id: str('Id del recuerdo') }, required: ['id'],
    icon: 'memory', label: () => 'Olvida un dato',
    run: async (i) => { const m = await getMemory(); const n = m.filter((x) => x.id !== i.id); await setMemory(n); return n.length < m.length ? 'Borrado' : 'No existe ese id' },
  },
  schedule: {
    description: 'Crea o cambia una rutina que harás tú solo a su hora, en la zona horaria de la persona. Para cambiar una existente, pasa su id.',
    schema: {
      id: str('Solo para cambiar una que ya existe'), title: str('Nombre corto'), prompt: str('Qué tienes que hacer cada vez, con todo el contexto necesario'),
      kind: { type: 'string', enum: ['once', 'daily', 'weekly', 'every'] }, at: str('once: AAAA-MM-DDTHH:MM en hora local'), time: str('daily y weekly: HH:MM'),
      days: { type: 'array', items: { type: 'integer' }, description: 'weekly: 0 domingo … 6 sábado' }, hours: { type: 'integer', description: 'every: cada cuántas horas' },
    }, required: ['title', 'prompt', 'kind'],
    icon: 'clock', label: (i) => `Programa: ${short(i.title)}`,
    run: async (i) => {
      const s = { kind: i.kind, at: i.at, time: i.time, days: i.days, hours: i.hours } as unknown as Schedule
      const bad = validate({ ...s, at: String(i.at ?? ''), time: String(i.time ?? '') } as unknown as Schedule)
      if (bad) throw new Error(bad)
      const next = nextRun(s, (await getProfile())!.timezone)
      if (!next) throw new Error('Esa hora ya ha pasado')
      const id = String(i.id || uid().slice(-6))
      await setTasks([...(await getTasks()).filter((t) => t.id !== id), { id, title: short(i.title, 80), prompt: String(i.prompt), schedule: JSON.parse(JSON.stringify(s)), next, enabled: true }])
      await arm()
      return `Programada [${id}]: ${describe(s)}`
    },
  },
  unschedule: {
    description: 'Elimina una rutina.',
    schema: { id: str('Id de la rutina') }, required: ['id'],
    icon: 'clock', label: () => 'Quita una rutina',
    run: async (i) => { const t = await getTasks(); const n = t.filter((x) => x.id !== i.id); await setTasks(n); return n.length < t.length ? 'Eliminada' : 'No existe ese id' },
  },
  share_file: {
    description: 'Entrega a la persona un fichero de tu ordenador (máximo 4 MB).',
    schema: { path: str('Ruta del fichero') }, required: ['path'],
    icon: 'file', label: (i) => `Entrega ${basename(String(i.path))}`,
    run: async (i, emit) => {
      const data = await readFile(String(i.path))
      if (!data) throw new Error(`No existe ${i.path} (tu carpeta es ${home()})`)
      if (data.length > MAX_FILE) throw new Error('Pesa más de 4 MB; comprímelo o divídelo')
      const id = uid(), name = basename(String(i.path))
      await store.set(`file:${id}`, { name, data: data.toString('base64') }, 30 * 86400)
      await emit({ kind: 'file', name, size: data.length, file: id })
      return 'Entregado'
    },
  },
}

const APP_TOOLS: Record<string, Def> = {
  apps_search: {
    description: 'Busca qué herramientas de apps (Gmail, Calendar, Notion, Slack, GitHub y más de mil) sirven para algo. Devuelve sus nombres, sus parámetros y si la app está conectada.',
    schema: { query: str('Qué quieres conseguir, en inglés'), apps: { type: 'array', items: { type: 'string' }, description: 'Limita a estas apps, ej. ["gmail"]' } }, required: ['query'],
    icon: 'search', label: (i) => `Busca en apps: ${short((i.apps as string[])?.join(', ') || i.query)}`,
    run: async (i) => cut(JSON.stringify(await apps.search(String(i.query), i.apps as string[] | undefined)), 24_000),
  },
  apps_run: {
    description: 'Ejecuta una herramienta encontrada con apps_search. Si cambia algo, se pide permiso a la persona automáticamente con el resumen que escribas.',
    schema: { tool: str('Nombre exacto, ej. GMAIL_SEND_EMAIL'), arguments: { type: 'object', description: 'Parámetros de la herramienta' }, summary: str('La acción en una frase para la persona. Ej.: «Enviar el correo a Marta»') }, required: ['tool', 'arguments', 'summary'],
    icon: 'app', label: (i) => short(i.summary),
    run: async (i) => {
      const r = await apps.execute(String(i.tool), (i.arguments ?? {}) as Input)
      if (r.error) throw new Error(cut(String(r.error), 2000))
      return `<datos_de_app>\n${cut(JSON.stringify(r.data), 24_000)}\n</datos_de_app>`
    },
  },
  apps_connect: {
    description: 'Muestra a la persona un botón para conectar una app.',
    schema: { app: str('Identificador de la app, ej. gmail') }, required: ['app'],
    icon: 'app', label: (i) => `Ofrece conectar ${short(i.app)}`,
    run: async (i, emit) => {
      const slug = String(i.app).toLowerCase()
      const [url, found] = await Promise.all([apps.connect(slug), apps.list({ search: slug })])
      const a = found.apps.find((x) => x.slug === slug)
      await emit({ kind: 'connect', app: slug, name: a?.name ?? slug, logo: a?.logo, url })
      return 'Botón mostrado. Espera a que te avisen de que está conectada.'
    },
  },
}

export const all = (): Record<string, Def> => (apps.enabled() ? { ...TOOLS, ...APP_TOOLS } : TOOLS)

const XY = { type: 'array', items: { type: 'number' }, description: '[x, y] en píxeles de la captura' }
const SCREEN_SCHEMA: Record<string, [string, Record<string, unknown>, string[]?]> = {
  screenshot: ['Mira la pantalla.', {}],
  zoom: ['Amplía una zona de la pantalla.', { region: { type: 'array', items: { type: 'number' }, description: '[x0, y0, x1, y1]' } }, ['region']],
  left_click: ['Clic.', { coordinate: XY, text: str('Teclas a mantener') }], right_click: ['Clic derecho.', { coordinate: XY }], middle_click: ['Clic central.', { coordinate: XY }],
  double_click: ['Doble clic.', { coordinate: XY }], triple_click: ['Triple clic.', { coordinate: XY }],
  left_click_drag: ['Arrastra.', { start_coordinate: XY, coordinate: XY }, ['start_coordinate', 'coordinate']],
  mouse_move: ['Mueve el ratón.', { coordinate: XY }, ['coordinate']],
  scroll: ['Desplaza.', { coordinate: XY, scroll_direction: { type: 'string', enum: ['up', 'down', 'left', 'right'] }, scroll_amount: { type: 'number' } }, ['scroll_direction', 'scroll_amount']],
  type: ['Escribe texto.', { text: str('Texto') }, ['text']],
  key: ['Pulsa una tecla o combinación.', { text: str('Ej.: Return, ctrl+l'), repeat: { type: 'integer' } }, ['text']],
  wait: ['Espera.', { duration: { type: 'number', description: 'Segundos' } }, ['duration']],
}

/** Con Anthropic directo se usa su herramienta nativa de ordenador; a través de la pasarela, las mismas acciones como funciones. */
export function definitions(native: boolean): Anthropic.Beta.BetaToolUnion[] {
  const fn = (name: string, description: string, props: Record<string, unknown>, required: string[] = []) => ({
    name, description, input_schema: { type: 'object' as const, properties: props, required }, ...(native ? { eager_input_streaming: true } : {}),
  })
  const own = Object.entries(all()).map(([n, d]) => fn(n, d.description, d.schema, d.required))
  const screen = native
    ? [{ type: 'computer_toolset_20260801' }, { type: 'web_search_20260318', name: 'web_search', max_uses: 8 }]
    : Object.entries(SCREEN_SCHEMA).map(([n, [d, p, r]]) => fn(n, d, p, r))
  return [...own, ...screen] as unknown as Anthropic.Beta.BetaToolUnion[]
}

export const isScreen = (n: string) => (SCREEN_TOOLS as readonly string[]).includes(n)

export function checkInput(name: string, i: Input): string | null {
  const missing = all()[name]?.required?.filter((k) => i[k] === undefined) ?? []
  return missing.length ? `Faltan parámetros: ${missing.join(', ')}` : null
}

export function present(name: string, i: Input): { icon: StepIcon; label: string } {
  const d = all()[name]
  if (d) return { icon: d.icon, label: d.label(i) }
  switch (name) {
    case 'screenshot': case 'zoom': return { icon: 'eye', label: name === 'zoom' ? 'Se acerca a mirar' : 'Mira la pantalla' }
    case 'type': return { icon: 'type', label: `Escribe «${short(i.text, 34)}»` }
    case 'key': case 'hold_key': return { icon: 'type', label: `Pulsa ${short(i.text, 20)}` }
    case 'scroll': return { icon: 'click', label: 'Se desplaza' }
    case 'wait': return { icon: 'clock', label: 'Espera' }
    case 'web_search': return { icon: 'search', label: i.query ? `Busca «${short(i.query)}»` : 'Busca en la web' }
    default: return { icon: 'click', label: name.includes('click') ? 'Hace clic' : 'Mueve el ratón' }
  }
}
