import 'server-only'
import { Composio } from '@composio/core'
import { env } from './env'
import { store } from './store'
import type { App } from './types'

const g = globalThis as unknown as { __composio?: Composio }
const client = () => (g.__composio ??= new Composio({ apiKey: env.composioKey, allowTracking: false }))
export const enabled = () => Boolean(env.composioKey)

async function session() {
  const id = await store.get<string>('apps:session')
  if (id) {
    try { return await client().use(id) } catch { await store.del('apps:session') }
  }
  const s = await client().create('propietario', { manageConnections: false })
  await store.set('apps:session', s.sessionId)
  return s
}

export async function list(o: { search?: string; cursor?: string; connected?: boolean } = {}): Promise<{ apps: App[]; cursor?: string }> {
  const s = await session()
  const r = await s.toolkits({ search: o.search || undefined, cursor: o.cursor || undefined, limit: 50, isConnected: o.connected })
  return {
    apps: r.items.map((t) => ({ slug: t.slug, name: t.name, logo: t.logo, connected: t.isNoAuth || Boolean(t.connection?.isActive) })),
    cursor: r.cursor ?? undefined,
  }
}

export async function connect(slug: string, callbackUrl?: string) {
  const r = await (await session()).authorize(slug, callbackUrl ? { callbackUrl } : undefined)
  if (!r.redirectUrl) throw new Error(`${slug} no ofrece conexión por enlace`)
  return r.redirectUrl
}

export const search = async (query: string, toolkits?: string[]) => (await session()).search({ query, toolkits })
export const execute = async (tool: string, args: Record<string, unknown>) => (await session()).execute(tool, args)
