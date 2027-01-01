import 'server-only'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Sandbox } from '@vercel/sandbox'
import { env } from '../env'
import type { Exec, Machine } from './index'

const SESSION = 30 * 60_000
const IDLE = 12 * 60_000

/**
 * Una microVM de Ubuntu por agente. Guarda el disco al apagarse, así que
 * las sesiones abiertas, los ficheros y lo instalado siguen ahí al volver.
 */
export class VercelMachine implements Machine {
  home = '/home/agente'
  scripts = '/home/agente/.agente/guiones'
  env = `AGENT_HOME='/home/agente' HOME='/home/agente'`
  private box?: Sandbox
  constructor(private port: number) {}

  private async prepare(box: Sandbox) {
    const who = (await (await box.runCommand('bash', ['-c', 'echo -n "$(id -u):$(id -g)"'])).stdout()).trim()
    const r = await box.runCommand({ cmd: 'bash', args: ['-c', `mkdir -p ${this.scripts} && chown ${who} ${this.home} ${this.home}/.agente ${this.scripts}`], sudo: true })
    if (r.exitCode !== 0) throw new Error(await r.stderr())
    const dir = join(process.cwd(), 'computer')
    const files = await readdir(dir)
    await box.writeFiles(await Promise.all(files.map(async (f) => ({ path: `${this.scripts}/${f}`, content: await readFile(join(dir, f)) }))))
  }

  async wake() {
    this.box = await Sandbox.getOrCreate({
      name: 'ordenador-del-agente',
      resources: { vcpus: env.vcpus },
      region: env.region as 'cdg1',
      ports: [this.port],
      timeout: SESSION,
      persistent: true,
      keepLastSnapshots: { count: 1, expiration: 0 },
      resume: true,
    })
    await this.prepare(this.box)
  }
  async isUp() {
    try {
      const box = await Sandbox.get({ name: 'ordenador-del-agente', resume: false })
      return box.status === 'running'
    } catch { return false }
  }
  private async live() { if (!this.box) await this.wake(); return this.box! }
  async run(script: string, o: { timeout?: number } = {}): Promise<Exec> {
    const box = await this.live()
    const r = await box.runCommand({ cmd: 'bash', args: ['-c', script], timeoutMs: o.timeout ?? 60_000 })
    return { code: r.exitCode, out: (await r.output('both')).slice(0, 400_000) }
  }
  async read(path: string) { return (await this.live()).readFileToBuffer({ path }).catch(() => null) }
  async write(path: string, content: Buffer) { await (await this.live()).writeFiles([{ path, content }]) }
  viewer() { return this.box!.domain(this.port).replace(/^http/, 'ws') }
  async keep() {
    const box = await this.live()
    // `timeout` es lo que queda de sesión; solo se alarga cuando se acerca el final.
    const left = (box.expiresAt?.getTime() ?? 0) - Date.now()
    if (left < IDLE) await box.extendTimeout(IDLE).catch(() => {})
  }
  async stop() { const box = await this.live(); await box.stop(); this.box = undefined }
}
