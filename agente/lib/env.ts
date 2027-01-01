import 'server-only'

const e = process.env
export const env = {
  onVercel: Boolean(e.VERCEL),
  accessCode: e.ACCESS_CODE ?? '',
  /** Clave directa de Anthropic, o bien la pasarela de Vercel, que se autentica sola al desplegar. */
  anthropicKey: e.ANTHROPIC_API_KEY ?? '',
  gateway: !e.ANTHROPIC_API_KEY && Boolean(e.AI_GATEWAY_API_KEY || e.VERCEL),
  model: e.AGENT_MODEL ?? '',
  redisUrl: e.KV_REST_API_URL ?? e.UPSTASH_REDIS_REST_URL ?? '',
  redisToken: e.KV_REST_API_TOKEN ?? e.UPSTASH_REDIS_REST_TOKEN ?? '',
  composioKey: e.COMPOSIO_API_KEY ?? '',
  qstashToken: e.QSTASH_TOKEN ?? '',
  cronSecret: e.CRON_SECRET ?? '',
  computer: (e.COMPUTER_DRIVER ?? (e.VERCEL ? 'vercel' : 'local')) as 'vercel' | 'local',
  /** 4 es el máximo del plan gratuito de Vercel; en Pro se puede subir a 8 o más. */
  vcpus: Number(e.COMPUTER_VCPUS ?? 4),
  region: e.COMPUTER_REGION ?? 'cdg1',
  geometry: { w: 1280, h: 800 },
}

/** Qué falta por configurar. La app lo enseña en lugar de fallar a medias. */
export const setup = () => ({
  acceso: Boolean(env.accessCode) || !env.onVercel,
  modelo: Boolean(env.anthropicKey || env.gateway),
  memoria: Boolean(env.redisUrl) || !env.onVercel,
  apps: Boolean(env.composioKey),
  puntualidad: Boolean(env.qstashToken),
})
