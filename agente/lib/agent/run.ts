import 'server-only'
import type Anthropic from '@anthropic-ai/sdk'
import * as apps from '../apps'
import { ensure, keep } from '../computer'
import { getControl, getMemory, getProfile, getRun, getTasks, putItem, setRun, uid } from '../data'
import { origin } from '../alarm'
import { store } from '../store'
import { signInternal } from '../auth'
import { notify } from '../push'
import type { Event, Item, NewItem, Run, Step } from '../types'
import { load, MAX_AGE, MAX_SHOTS, MAX_TOKENS, save, saveShot, shotBlock, type Convo } from './convo'
import { ask, explain, native } from './model'
import { needsApproval } from './policy'
import { system } from './prompt'
import { act, capture } from './screen'
import { all, checkInput, isScreen, present, type Input } from './tools'

type Emit = (e: Event) => void
type Call = Anthropic.Beta.BetaToolUseBlock & { toolset_name?: string }
type Result = Anthropic.Beta.BetaToolResultBlockParam & { toolset_name?: string }
/** Un encargo a medias: qué llamadas quedaban y qué se estaba esperando. */
type Paused = { calls: Call[]; done: Result[]; at: number; wait: 'approval' | 'takeover'; itemId?: string }
export type Inbox = { text: string; images?: string[]; event?: boolean }
export type Decision = { ok: boolean; note?: string }

/** Lo que puede durar una función antes de pasar el relevo a otra. */
const BUDGET = Number(process.env.RUN_BUDGET_MS ?? 230_000)
/** Freno de gasto: respuestas del modelo seguidas en un mismo encargo. */
const MAX_STEPS = Number(process.env.MAX_STEPS ?? 150)
const SKIPPED = 'Not executed: an earlier computer action in this turn failed.'

export const enqueue = (m: Inbox) => store.push('inbox', m)
/** Algo que el agente debe saber la próxima vez que hable, sin despertarlo. */
export const note = (text: string) => store.push('notes', text)
export const stop = () => store.set('stop', 1, 120)

/** Cierra un encargo que estaba esperando respuesta. */
export async function abandon() {
  const [c, paused] = await Promise.all([load(), store.get<Paused>('paused')])
  if (c && paused) {
    c.messages.push({ role: 'user', content: paused.calls.map((x, n) => paused.done[n] ?? toolResult(x, 'La persona ha detenido el encargo.', true)) as unknown as Anthropic.Beta.BetaContentBlockParam[] }, { role: 'assistant', content: 'Vale, paro aquí.' })
    await save(c)
  }
  await Promise.all([store.del('paused'), store.del('decision'), store.del('stop'), store.del('steps'), store.del('plan:id')])
}

const toolResult = (c: Call, content: Result['content'], is_error = false): Result =>
  ({ type: 'tool_result', tool_use_id: c.id, content, ...(is_error ? { is_error } : {}), ...(c.toolset_name ? { toolset_name: c.toolset_name } : {}) })

/** Una llamada sin resultado deja la conversación inservible: si un corte la dejó así, se cierra. */
function heal(c: Convo) {
  const last = c.messages.at(-1)
  if (last?.role !== 'assistant' || !Array.isArray(last.content)) return
  const open = last.content.filter((b) => b.type === 'tool_use') as Call[]
  if (open.length) c.messages.push({ role: 'user', content: open.map((x) => toolResult(x, 'Interrumpido: no se sabe si llegó a hacerse. Compruébalo antes de repetir.', true)) as unknown as Anthropic.Beta.BetaContentBlockParam[] })
}

class Stopped extends Error {}

/**
 * Trabaja hasta que no quede nada pendiente. Solo hay un trabajador a la vez: si ya hay otro, se retira,
 * porque ese recogerá el mensaje nuevo en su siguiente paso.
 */
export async function work(emit: Emit = () => {}): Promise<void> {
  const lock = uid()
  if (!(await store.claim('lock', lock, 45))) return
  const beat = setInterval(() => void store.set('lock', lock, 45), 12_000)
  const abort = new AbortController()
  const watch = setInterval(async () => { if (await store.get('stop')) abort.abort(new Stopped()) }, 900)
  let chain = false
  const ctx = new Turn(emit, abort.signal)
  try {
    await store.del('stop')
    chain = (await ctx.go(Date.now() + BUDGET)) === 'chain'
  } catch (e) {
    await ctx.fail(abort.signal.aborted ? new Stopped() : e)
  } finally {
    clearInterval(beat)
    clearInterval(watch)
    await store.del('lock')
  }
  if (chain) {
    const body = JSON.stringify({ at: Date.now() })
    await fetch(`${await origin()}/api/resume`, { method: 'POST', body, headers: { 'x-sign': signInternal(body) } }).catch((e) => console.error('relevo', e))
  } else if ((await store.len('inbox')) && (await getRun()).status === 'idle') {
    // Llegó un mensaje justo al terminar, cuando este trabajador ya no miraba.
    await work(emit)
  }
}

/** Los parámetros de una app, legibles para quien tiene que dar permiso. No se omite nada. */
function readable(v: unknown, pad = ''): string {
  if (v === null || typeof v !== 'object') return String(v)
  return Object.entries(v).map(([k, x]) => (x && typeof x === 'object' ? `${pad}${k}:\n${readable(x, pad + '  ')}` : `${pad}${k}: ${x}`)).join('\n')
}

class Turn {
  private convo!: Convo
  private group?: Extract<Item, { kind: 'work' }>
  private text?: Extract<Item, { kind: 'agent' }>
  private planId?: string
  private lastText = ''

  constructor(private emit: Emit, private signal: AbortSignal) {}

  private async put(i: NewItem | Item): Promise<Item> {
    const item = await putItem(i)
    this.emit({ t: 'item', item })
    return item
  }
  private async status(run: Run) {
    await setRun(run)
    this.emit({ t: 'run', run })
  }

  async go(deadline: number): Promise<'done' | 'chain'> {
    const prev = await getRun()
    const startedAt = prev.status === 'idle' ? Date.now() : (prev.startedAt ?? Date.now())
    this.convo = (await load()) ?? (await this.fresh())
    this.planId = (await store.get<string>('plan:id')) ?? undefined

    const paused = await store.get<Paused>('paused')
    if (paused) {
      const decision = await store.get<Decision>('decision')
      if (!decision) return 'done'
      await Promise.all([store.del('paused'), store.del('decision')])
      await this.status({ status: 'running', startedAt })
      if (!(await this.runCalls(paused.calls, paused.done, paused.at, decision, paused.wait))) return 'done'
    }

    else heal(this.convo)

    for (;;) {
      const inbox = await store.drain<Inbox>('inbox')
      if (inbox.length) await this.receive(inbox)
      if (this.convo.messages.at(-1)?.role !== 'user') break
      if (this.signal.aborted) throw new Stopped()
      await this.status({ status: 'running', startedAt, doing: this.group?.steps.at(-1)?.label })
      if ((await store.incr('steps', 86400)) > MAX_STEPS) throw new Error('He dado demasiados pasos seguidos sin terminar, así que paro para no gastar de más. Dime si sigo.')
      if (Date.now() > deadline) { await this.closeGroup(); return 'chain' }
      await this.maybeRoll()

      const msg = await this.think()
      const refused = msg.stop_reason === 'refusal'
      this.convo.messages.push({ role: 'assistant', content: refused || !msg.content.length ? (refused ? 'No puedo ayudarte con eso.' : '…') : (msg.content as unknown as Anthropic.Beta.BetaContentBlockParam[]) })
      this.convo.tokens = msg.usage.input_tokens + (msg.usage.cache_read_input_tokens ?? 0) + (msg.usage.cache_creation_input_tokens ?? 0) + msg.usage.output_tokens
      const calls = refused ? [] : msg.content.filter((b): b is Call => b.type === 'tool_use')

      if (msg.stop_reason === 'tool_use' && calls.length) {
        if (!(await this.runCalls(calls, [], 0))) return 'done'
        continue
      }
      if (calls.length) {
        // Cortado a medias: la llamada puede estar incompleta, así que no se ejecuta.
        this.convo.messages.push({ role: 'user', content: calls.map((c) => this.result(c, 'No ejecutado: la respuesta se cortó. Vuelve a intentarlo.', true)) })
        await save(this.convo)
        continue
      }
      await save(this.convo)
      if (msg.stop_reason === 'pause_turn') continue
      if (refused) await this.put({ kind: 'notice', text: 'No puedo ayudarte con eso.' })
    }
    await this.closeGroup()
    await store.del('plan:id')
    await store.del('steps')
    await this.status({ status: 'idle' })
    if (this.lastText) void notify(this.lastText)
    return 'done'
  }

  async fail(e: unknown) {
    const stopped = e instanceof Stopped
    if (!stopped) console.error(e)
    if (this.text) { await this.put({ ...this.text, live: false }); this.text = undefined }
    await this.closeGroup(!stopped)
    if (this.convo && stopped) {
      // La conversación guardada acaba en un mensaje de usuario o en un resultado: basta con añadir el aviso.
      const c = await load()
      if (c) {
        heal(c)
        c.messages.push({ role: 'user', content: '<evento>La persona ha pulsado detener. Lo que estabas haciendo queda a medias.</evento>' }, { role: 'assistant', content: 'Vale, paro aquí.' })
        await save(c)
      }
      await store.del('paused')
      await this.put({ kind: 'notice', text: 'Detenido' })
    }
    const message = stopped ? '' : explain(e)
    await store.del('steps')
    if (message) {
      await this.put({ kind: 'notice', text: message })
      this.emit({ t: 'error', message })
    }
    await this.status({ status: 'idle' })
  }

  // --- conversación ---

  private async fresh(summary?: string): Promise<Convo> {
    const [p, mem, tasks] = await Promise.all([getProfile(), getMemory(), getTasks()])
    if (!p) throw new Error('El agente todavía no tiene nombre')
    return {
      sig: this.sig(), system: system(p, mem, tasks, apps.enabled()), startedAt: Date.now(), shots: 0, tokens: 0,
      messages: summary ? [{ role: 'user', content: `<evento>Resumen de lo anterior, escrito por ti:\n${summary}\n\nSigue desde aquí.</evento>` }] : [],
    }
  }
  private sig = () => `${native}|${apps.enabled()}`

  private async receive(inbox: Inbox[]) {
    const notes = await store.drain<string>('notes')
    const content: Anthropic.Beta.BetaContentBlockParam[] = []
    for (const m of inbox) {
      for (const id of m.images ?? []) content.push(shotBlock(id))
      content.push({ type: 'text', text: m.text })
    }
    const now = new Date().toLocaleString('es', { timeZone: (await getProfile())!.timezone, dateStyle: 'full', timeStyle: 'short' })
    content.push({ type: 'text', text: `<evento>${[...notes, `Fecha y hora: ${now}`].join('\n')}</evento>` })
    const last = this.convo.messages.at(-1)
    if (last?.role === 'user' && Array.isArray(last.content)) last.content.push(...content)
    else this.convo.messages.push({ role: 'user', content })
    await save(this.convo)
  }

  private async maybeRoll() {
    const c = this.convo
    const changed = c.sig !== this.sig()
    if (!changed && c.shots < MAX_SHOTS && c.tokens < MAX_TOKENS && Date.now() - c.startedAt < MAX_AGE) return
    if (c.messages.length < 3) { if (changed) { const f = await this.fresh(); f.messages = c.messages; this.convo = f } return }
    const last = c.messages.at(-1)!
    let summary: string
    if (changed) {
      // Otra versión de las herramientas no puede leer la conversación anterior: se conserva solo lo dicho.
      summary = c.messages.flatMap((m) => (typeof m.content === 'string' ? [`${m.role}: ${m.content}`] : (m.content ?? []).flatMap((b) => (b.type === 'text' ? [`${m.role}: ${b.text}`] : [])))).join('\n').slice(-20_000)
    } else {
      const s = await ask(c, 'low', this.signal, {
        role: 'user',
        content: '<evento>La conversación es muy larga y va a empezar de nuevo. Sin usar herramientas, escribe un relevo para ti: qué te han pedido, qué has hecho y comprobado, permisos dados y negados, estado exacto de la pantalla y los ficheros, datos concretos que necesitas (nombres, rutas, direcciones, cifras) y el siguiente paso.</evento>',
      })
      const m = await s.finalMessage()
      summary = m.content.map((b) => (b.type === 'text' ? b.text : '')).join('\n')
    }
    this.convo = await this.fresh(summary)
    // Lo último que dijo la persona va literal; los resultados de herramientas ya están en el resumen.
    const words = Array.isArray(last.content) ? last.content.filter((b) => b.type === 'text') : []
    if (words.length) (this.convo.messages[0] as { content: unknown }).content = [{ type: 'text', text: this.convo.messages[0].content }, ...words]
    await save(this.convo)
  }

  // --- pensar ---

  private async think() {
    const p = (await getProfile())!
    const stream = await ask(this.convo, p.effort, this.signal)
    let buf = '', saved = 0, saving: Promise<unknown> = Promise.resolve()
    for await (const ev of stream) {
      if (ev.type === 'content_block_start' && ev.content_block.type === 'text') {
        buf = ''
      } else if (ev.type === 'content_block_delta' && ev.delta.type === 'text_delta') {
        if (!buf && !ev.delta.text.trim()) continue
        if (!this.text) {
          await this.closeGroup()
          this.text = (await this.put({ kind: 'agent', text: '', live: true })) as Extract<Item, { kind: 'agent' }>
        }
        buf += ev.delta.text
        this.text!.text = buf
        this.emit({ t: 'delta', id: this.text!.id, text: ev.delta.text })
        if (Date.now() - saved > 900) { saved = Date.now(); saving = saving.then(() => putItem({ ...this.text! })).catch(() => {}) }
      } else if (ev.type === 'content_block_stop' && this.text) {
        await saving
        await this.put({ ...this.text, live: false })
        this.lastText = this.text.text
        this.text = undefined
      }
    }
    const msg = await stream.finalMessage()
    for (const b of msg.content) {
      if (b.type === 'thinking' && b.thinking.trim()) await this.step('note', b.thinking.trim().replace(/\s+/g, ' ').slice(0, 220), 'ok')
      if (b.type === 'server_tool_use' && b.name === 'web_search') { const x = present('web_search', b.input as Input); await this.step(x.icon, x.label, 'ok') }
    }
    return msg
  }

  // --- hacer ---

  private result = toolResult

  /** Ejecuta las llamadas en orden. Devuelve false si se ha quedado esperando a la persona. */
  private async runCalls(calls: Call[], done: Result[], from: number, decision?: Decision, was?: Paused['wait']): Promise<boolean> {
    let broken = done.some((r) => r.is_error && r.toolset_name)
    for (let n = from; n < calls.length; n++) {
      const c = calls[n], input = (c.input ?? {}) as Input
      const given = n === from ? decision : undefined
      if (this.signal.aborted) throw new Stopped()
      if (broken && isScreen(c.name)) { done.push(this.result(c, SKIPPED, true)); continue }
      const wait = await this.gate(c, input, given, was)
      if (wait) {
        await this.closeGroup()
        // La conversación se guarda sin los resultados: el encargo se retoma desde aquí.
        await save(this.convo)
        await store.set('paused', { calls, done, at: n, wait: wait.kind, itemId: wait.id } satisfies Paused)
        await this.status({ status: 'waiting', wait: wait.kind })
        void notify(wait.text)
        return false
      }
      const r = await this.perform(c, input, given, was)
      if (r.is_error && isScreen(c.name)) broken = true
      done.push(r)
    }
    this.convo.messages.push({ role: 'user', content: done as unknown as Anthropic.Beta.BetaContentBlockParam[] })
    await save(this.convo)
    return true
  }

  /** Decide si hay que parar a preguntar. Está aquí, fuera del alcance del modelo. */
  private async gate(c: Call, i: Input, given?: Decision, was?: Paused['wait']): Promise<{ kind: 'approval' | 'takeover'; id?: string; text: string } | null> {
    if (checkInput(c.name, i)) return null
    if (c.name === 'ask_takeover' && !given) {
      const it = await this.put({ kind: 'takeover', reason: String(i.reason), state: 'open' })
      return { kind: 'takeover', id: it.id, text: String(i.reason) }
    }
    if ((isScreen(c.name) || c.name === 'open_url' || c.name === 'read_page') && (await getControl()) === 'user') return { kind: 'takeover', text: 'Tienes el control de la pantalla' }
    const asks = c.name === 'ask_approval' || (c.name === 'apps_run' && needsApproval(String(i.tool), (await getProfile())!.approvals))
    if (asks && !(given && was === 'approval')) {
      const [title, detail] = c.name === 'ask_approval' ? [String(i.title), String(i.detail)] : [String(i.summary), readable(i.arguments)]
      const it = await this.put({ kind: 'approval', title, detail, state: 'open' })
      return { kind: 'approval', id: it.id, text: `¿Me das permiso? ${title}` }
    }
    return null
  }

  private async perform(c: Call, i: Input, given?: Decision, was?: Paused['wait']): Promise<Result> {
    const bad = checkInput(c.name, i)
    if (bad) return this.result(c, bad, true)
    if (given && was === 'approval' && (c.name === 'ask_approval' || c.name === 'apps_run')) {
      if (given.note) return this.result(c, `No hecho: en vez de dar permiso, la persona ha respondido «${given.note}». Atiéndelo y, si la acción sigue en pie, vuelve a pedir permiso con el cambio.`, true)
      if (!given.ok) return this.result(c, 'La persona ha dicho que no. No lo hagas ni lo intentes por otro camino.', true)
      if (c.name === 'ask_approval') return this.result(c, 'Permiso concedido para esta acción.')
    }
    if (c.name === 'ask_takeover') return this.result(c, given?.note ? `La persona ha respondido sin tomar el control: «${given.note}»` : 'La persona ha devuelto el control. Mira la pantalla para ver cómo ha quedado.')

    if (c.name === 'plan') {
      const steps = i.steps
      if (!Array.isArray(steps) || !steps.every((s) => s && typeof s.text === 'string' && ['todo', 'run', 'ok'].includes(s.state))) return this.result(c, 'steps no es válido', true)
      const it = await this.put({ id: this.planId, kind: 'plan', steps } as NewItem)
      if (!this.planId) { this.planId = it.id; await store.set('plan:id', it.id, 86400) }
      return this.result(c, 'Hecho')
    }

    const { icon, label } = present(c.name, i)
    const s = await this.step(icon, label, 'run')
    try {
      let out: Result['content']
      if (isScreen(c.name)) {
        await ensure()
        void keep()
        if (c.name === 'screenshot' || c.name === 'zoom') {
          const id = await saveShot(await capture(c.name === 'zoom' ? i.region : undefined))
          this.convo.shots++
          if (c.name === 'screenshot' && this.group) this.group.shot = id
          out = [shotBlock(id)]
        } else out = await act(c.name, i)
      } else {
        const tool = all()[c.name]
        if (!tool?.run) throw new Error(`No existe la herramienta ${c.name}`)
        out = await tool.run(i, (x) => this.put(x))
      }
      await this.finish(s, 'ok')
      return this.result(c, out)
    } catch (e) {
      await this.finish(s, 'error')
      return this.result(c, `Error: ${e instanceof Error ? e.message : String(e)}`.slice(0, 2000), true)
    }
  }

  // --- lo que se ve ---

  private async step(icon: Step['icon'], label: string, state: Step['state']): Promise<Step> {
    const s: Step = { id: uid(), icon, label, state }
    if (!this.group) this.group = (await this.put({ kind: 'work', steps: [s], live: true })) as Extract<Item, { kind: 'work' }>
    else { this.group.steps = [...this.group.steps, s].slice(-60); await this.put({ ...this.group }) }
    if (state === 'run') this.emit({ t: 'run', run: { status: 'running', doing: label } })
    return s
  }
  private async finish(s: Step, state: Step['state']) {
    if (!this.group) return
    this.group.steps = this.group.steps.map((x) => (x.id === s.id ? { ...x, state } : x))
    await this.put({ ...this.group })
  }
  private async closeGroup(failed = false) {
    if (!this.group) return
    const g = this.group
    this.group = undefined
    await this.put({ ...g, live: false, ms: Date.now() - g.at, steps: g.steps.map((s) => (s.state === 'run' ? { ...s, state: failed ? 'error' : 'ok' } : s)) })
  }
}
