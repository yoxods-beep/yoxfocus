import 'server-only'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { Redis } from '@upstash/redis'
import { env } from './env'

export interface Store {
  get<T>(key: string): Promise<T | null>
  set(key: string, value: unknown, ttl?: number): Promise<void>
  /** Escribe solo si no existe. Es la base de los cerrojos. */
  claim(key: string, value: unknown, ttl: number): Promise<boolean>
  del(key: string): Promise<void>
  incr(key: string, ttl?: number): Promise<number>
  push(key: string, value: unknown): Promise<void>
  len(key: string): Promise<number>
  /** Vacía la lista y devuelve lo que había. */
  drain<T>(key: string): Promise<T[]>
  hset(key: string, field: string, value: unknown): Promise<void>
  hall<T>(key: string): Promise<Record<string, T>>
  hdel(key: string, fields: string[]): Promise<void>
}

class RedisStore implements Store {
  private r = new Redis({ url: env.redisUrl, token: env.redisToken })
  get<T>(k: string) { return this.r.get<T>(k) }
  async set(k: string, v: unknown, ttl?: number) { await (ttl ? this.r.set(k, v, { ex: ttl }) : this.r.set(k, v)) }
  async claim(k: string, v: unknown, ttl: number) { return (await this.r.set(k, v, { nx: true, ex: ttl })) === 'OK' }
  async del(k: string) { await this.r.del(k) }
  async incr(k: string, ttl?: number) {
    const n = await this.r.incr(k)
    if (ttl && n === 1) await this.r.expire(k, ttl)
    return n
  }
  async push(k: string, v: unknown) { await this.r.rpush(k, v) }
  len(k: string) { return this.r.llen(k) }
  async drain<T>(k: string) {
    const [all] = await this.r.multi().lrange(k, 0, -1).del(k).exec<[T[], number]>()
    return all
  }
  async hset(k: string, f: string, v: unknown) { await this.r.hset(k, { [f]: v }) }
  async hall<T>(k: string) { return ((await this.r.hgetall(k)) ?? {}) as Record<string, T> }
  async hdel(k: string, f: string[]) { if (f.length) await this.r.hdel(k, ...f) }
}

/** Para usarlo en tu propio equipo: un solo proceso y un fichero. */
class FileStore implements Store {
  private dir = process.env.DATA_DIR ?? '.data'
  private data: Record<string, { v: unknown; x?: number }>
  private timer?: NodeJS.Timeout
  constructor() {
    mkdirSync(this.dir, { recursive: true })
    try { this.data = JSON.parse(readFileSync(`${this.dir}/store.json`, 'utf8')) } catch { this.data = {} }
  }
  private save() {
    this.timer ??= setTimeout(() => {
      this.timer = undefined
      writeFileSync(`${this.dir}/store.tmp`, JSON.stringify(this.data))
      renameSync(`${this.dir}/store.tmp`, `${this.dir}/store.json`)
    }, 120)
  }
  private peek(k: string) {
    const e = this.data[k]
    if (e?.x && e.x < Date.now()) { delete this.data[k]; return undefined }
    return e
  }
  async get<T>(k: string) { return structuredClone((this.peek(k)?.v as T) ?? null) }
  async set(k: string, v: unknown, ttl?: number) {
    this.data[k] = { v: structuredClone(v), x: ttl ? Date.now() + ttl * 1000 : undefined }
    this.save()
  }
  async claim(k: string, v: unknown, ttl: number) {
    if (this.peek(k)) return false
    await this.set(k, v, ttl)
    return true
  }
  async del(k: string) { delete this.data[k]; this.save() }
  async incr(k: string, ttl?: number) {
    const e = this.peek(k)
    const n = ((e?.v as number) ?? 0) + 1
    this.data[k] = { v: n, x: e ? e.x : ttl ? Date.now() + ttl * 1000 : undefined }
    this.save()
    return n
  }
  async push(k: string, v: unknown) { await this.set(k, [...((this.peek(k)?.v as unknown[]) ?? []), v]) }
  async len(k: string) { return ((this.peek(k)?.v as unknown[]) ?? []).length }
  async drain<T>(k: string) { const v = (await this.get<T[]>(k)) ?? []; await this.del(k); return v }
  async hset(k: string, f: string, v: unknown) {
    const h = (this.peek(k)?.v as Record<string, unknown>) ?? {}
    h[f] = structuredClone(v)
    this.data[k] = { v: h }
    this.save()
  }
  async hall<T>(k: string) { return structuredClone((this.peek(k)?.v ?? {}) as Record<string, T>) }
  async hdel(k: string, f: string[]) {
    const h = this.peek(k)?.v as Record<string, unknown> | undefined
    if (h) for (const x of f) delete h[x]
    this.save()
  }
}

// Next carga los módulos una vez por ruta: el almacén local tiene que ser el mismo para todas.
const g = globalThis as unknown as { __store?: Store }
export const store: Store = new Proxy({} as Store, {
  get(_, p: keyof Store) {
    g.__store ??= env.redisUrl ? new RedisStore() : new FileStore()
    return (g.__store[p] as (...a: unknown[]) => unknown).bind(g.__store)
  },
})
