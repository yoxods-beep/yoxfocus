import 'server-only'
import { randomBytes } from 'node:crypto'
import { env } from '../env'
import { store } from '../store'
import { LocalMachine } from './local'
import { VercelMachine } from './vercel'

export type Exec = { code: number; out: string }
/** Lo mínimo que necesita una máquina para ser el ordenador del agente. */
export interface Machine {
  /** Deja la máquina en marcha y devuelve si acaba de arrancar o de reanudarse. */
  wake(): Promise<void>
  isUp(): Promise<boolean>
  run(script: string, o?: { timeout?: number }): Promise<Exec>
  read(path: string): Promise<Buffer | null>
  write(path: string, data: Buffer): Promise<void>
  /** Carpeta de trabajo del agente y de sus guiones. */
  home: string
  scripts: string
  env: string
  viewer(): string
  /** Aplaza el apagado automático. */
  keep(): Promise<void>
  stop(): Promise<void>
}

const PORT = 6080
const g = globalThis as unknown as { __machine?: Machine; __boot?: Promise<void>; __fresh?: number }
const machine = () => (g.__machine ??= env.computer === 'vercel' ? new VercelMachine(PORT) : new LocalMachine(PORT))

/** Cita un texto para bash. */
export const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`

async function password() {
  const known = await store.get<string>('computer:pass')
  if (known) return known
  // VNC solo usa 8 caracteres; base64url da 48 bits y el servidor bloquea tras varios fallos.
  const pass = randomBytes(6).toString('base64url')
  return (await store.claim('computer:pass', pass, 86400)) ? pass : (await store.get<string>('computer:pass'))!
}

/** Enciende el ordenador si hace falta. Barato cuando ya lo está. */
export async function ensure(): Promise<void> {
  if (g.__fresh && Date.now() - g.__fresh < 20_000) return
  g.__boot ??= (async () => {
    const m = machine()
    const up = await m.isUp()
    if (!up) await store.set('computer', 'booting', 240)
    try {
      await m.wake()
      const { w, h } = env.geometry
      const r = await m.run(`${m.env} bash ${m.scripts}/boot.sh ${q(await password())} ${PORT} ${w}x${h}`, { timeout: 220_000 })
      if (r.code !== 0) throw new Error(`El ordenador no ha arrancado: ${r.out.slice(-400)}`)
      await store.set('computer', 'on', 900)
      g.__fresh = Date.now()
    } catch (e) {
      await store.del('computer')
      throw e
    }
  })().finally(() => { g.__boot = undefined })
  return g.__boot
}

export const power = async () => (await store.get<'booting' | 'on'>('computer')) ?? 'off'

export async function viewer() {
  await ensure()
  const m = machine()
  await m.keep()
  await store.set('computer', 'on', 900)
  return { url: m.viewer(), password: await password(), ...env.geometry }
}

export async function shutdown() {
  await machine().stop()
  g.__fresh = undefined
  g.__machine = undefined
  await store.del('computer')
  await store.del('computer:pass')
}

/** Orden de terminal dentro del ordenador, en la carpeta del agente y con la pantalla disponible. */
export async function sh(script: string, timeout = 60_000): Promise<Exec> {
  await ensure()
  const m = machine()
  return m.run(`cd ${q(m.home)} && export DISPLAY=:1 ${m.env} LANG=C.UTF-8; ${script}`, { timeout })
}

export async function readFile(path: string) { await ensure(); return machine().read(abs(path)) }
export async function writeFile(path: string, data: Buffer) { await ensure(); await machine().write(abs(path), data) }
const abs = (p: string) => (p.startsWith('/') ? p : `${machine().home}/${p.replace(/^~\//, '')}`)
export const home = () => machine().home
export const scripts = () => machine().scripts
export const keep = () => machine().keep()

/** Abre una web en la pantalla para que la persona entre con su cuenta. */
export const visit = (url: string) => sh(`python3 ${q(machine().scripts + '/page.py')} open ${q(url)}`, 40_000)
