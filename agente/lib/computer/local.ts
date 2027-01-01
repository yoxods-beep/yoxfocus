import 'server-only'
import { spawn } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import type { Exec, Machine } from './index'

/** El ordenador del agente es la propia máquina donde corre la app: solo para desarrollo, porque su terminal ve los ficheros de la app. */
export class LocalMachine implements Machine {
  home = resolve(/* turbopackIgnore: true */ process.env.AGENT_HOME ?? '.data/ordenador')
  scripts = resolve(/* turbopackIgnore: true */ 'computer')
  env = `AGENT_HOME='${this.home}' HOME='${this.home}'`
  constructor(private port: number) {}

  async wake() { await mkdir(this.home, { recursive: true }) }
  async isUp() { return (await this.run('pgrep -f "^(/usr/bin/)?Xtigervnc :1" >/dev/null')).code === 0 }
  run(script: string, o: { timeout?: number } = {}): Promise<Exec> {
    return new Promise((done) => {
      // Las claves del servidor no entran en la terminal del agente.
      const { PATH, CHROME_BIN, CHROME_EXTRA } = process.env
      const p = spawn('bash', ['-c', script], { detached: true, env: { PATH, CHROME_BIN, CHROME_EXTRA, HOME: this.home, LANG: 'C.UTF-8' } as unknown as NodeJS.ProcessEnv })
      let out = ''
      const add = (b: Buffer) => { if (out.length < 400_000) out += b }
      p.stdout.on('data', add)
      p.stderr.on('data', add)
      const t = setTimeout(() => { out += '\n[tiempo agotado]'; try { process.kill(-p.pid!, 'SIGKILL') } catch {} }, o.timeout ?? 60_000)
      p.on('exit', (code) => { clearTimeout(t); setTimeout(() => done({ code: code ?? 124, out }), 15) })
      p.on('error', (e) => { clearTimeout(t); done({ code: 127, out: String(e) }) })
    })
  }
  read(path: string) { return readFile(path).catch(() => null) }
  async write(path: string, data: Buffer) { await mkdir(dirname(path), { recursive: true }); await writeFile(path, data) }
  viewer() { return process.env.VIEWER_URL ?? `ws://localhost:${this.port}` }
  async keep() {}
  async stop() { await this.run(`pkill -f 'remote-debugging-port=9222'; pkill -x openbox; pkill -f 'websockify.* ${this.port} '; pkill -f '^(/usr/bin/)?Xtigervnc :1'; sleep .3`) }
}
