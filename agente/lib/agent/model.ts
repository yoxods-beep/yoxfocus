import 'server-only'
import Anthropic from '@anthropic-ai/sdk'
import { env } from '../env'
import type { Profile } from '../types'
import { hydrate, type Convo } from './convo'
import { definitions } from './tools'

export const native = !env.gateway
const model = env.model || (native ? 'claude-opus-5-6' : 'anthropic/claude-opus-5.6')

async function client() {
  if (native) return new Anthropic({ apiKey: env.anthropicKey })
  // En Vercel la app se identifica con su propio token, que se renueva solo: no hay clave que guardar.
  const key = process.env.AI_GATEWAY_API_KEY || (await (await import('@vercel/oidc')).getVercelOidcToken())
  return new Anthropic({ apiKey: key, baseURL: 'https://ai-gateway.vercel.sh' })
}

export async function ask(c: Convo, effort: Profile['effort'], signal: AbortSignal, extra?: Anthropic.Beta.BetaMessageParam) {
  const params = {
    model,
    max_tokens: 64_000,
    system: [{ type: 'text', text: c.system, cache_control: { type: 'ephemeral' } }],
    tools: definitions(native),
    messages: await hydrate(extra ? [...c.messages, extra] : c.messages),
    cache_control: { type: 'ephemeral' },
    output_config: { effort },
    ...(native
      ? {
          // Notas de avance entre acciones, sin el razonamiento. Y relevo automático si un filtro de seguridad corta la respuesta.
          thinking: { type: 'adaptive', display: 'updates' },
          betas: ['thinking-display-updates-2026-08-18', 'server-side-fallback-2026-07-01'],
          fallbacks: 'default',
        }
      : { thinking: { type: 'adaptive' } }),
  }
  return (await client()).beta.messages.stream(params as unknown as Parameters<Anthropic['beta']['messages']['stream']>[0], { signal })
}

/** Explica un fallo del modelo en palabras que sirvan para arreglarlo. */
export function explain(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError) return 'La clave del modelo no es válida. Revísala en la configuración.'
  if (e instanceof Anthropic.PermissionDeniedError) return 'Tu cuenta no tiene acceso a este modelo.'
  if (e instanceof Anthropic.RateLimitError) return 'El modelo está al límite de uso. Espera un minuto y vuelve a intentarlo.'
  if (e instanceof Anthropic.APIConnectionError) return 'No he podido conectar con el modelo. Vuelve a intentarlo.'
  if (e instanceof Anthropic.APIError) {
    if (e.status === 402 || /credit|billing|balance/i.test(e.message)) return 'No queda saldo para el modelo. Añade crédito y sigo.'
    if (e.status && e.status >= 500) return 'El modelo está saturado ahora mismo. Vuelve a intentarlo en un momento.'
    return `El modelo ha rechazado la petición: ${e.message.slice(0, 200)}`
  }
  return e instanceof Error ? e.message : String(e)
}
