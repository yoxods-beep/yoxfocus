import 'server-only'
import type Anthropic from '@anthropic-ai/sdk'
import { gunzipSync, gzipSync } from 'node:zlib'
import { uid } from '../data'
import { store } from '../store'

type Msg = Anthropic.Beta.BetaMessageParam
/**
 * La conversación con el modelo. Solo se añade al final: el razonamiento del modelo queda ligado a lo anterior y
 * cambiarlo daría error. Por eso el sistema se congela y, cuando crece demasiado, se empieza otra con un resumen.
 */
export type Convo = { sig: string; system: string; messages: Msg[]; startedAt: number; shots: number; tokens: number }

const SHOT_TTL = 14 * 86400
export const MAX_AGE = 5 * 86400_000
export const MAX_SHOTS = 70
export const MAX_TOKENS = 220_000

export async function load(): Promise<Convo | null> {
  const z = await store.get<string>('convo')
  return z ? JSON.parse(gunzipSync(Buffer.from(z, 'base64')).toString()) : null
}
export const save = (c: Convo) => store.set('convo', gzipSync(JSON.stringify(c)).toString('base64'))

/** Las imágenes se guardan aparte y en la conversación queda solo una referencia. */
export async function saveShot(b64: string): Promise<string> {
  const id = uid()
  await store.set(`shot:${id}`, b64, SHOT_TTL)
  return id
}
export const shotBlock = (id: string) => ({ type: 'image', source: { type: 'shot', id } }) as unknown as Anthropic.Beta.BetaImageBlockParam

const memo = new Map<string, string>()
async function shot(id: string) {
  const hit = memo.get(id)
  if (hit) return hit
  const v = await store.get<string>(`shot:${id}`)
  if (v) { memo.set(id, v); if (memo.size > 120) memo.delete(memo.keys().next().value!) }
  return v
}

/** Sustituye las referencias por las imágenes reales justo antes de enviar. */
export async function hydrate(messages: Msg[]): Promise<Msg[]> {
  const walk = async (b: any): Promise<any> => {
    if (b?.type === 'image' && b.source?.type === 'shot') {
      const data = await shot(b.source.id)
      return data ? { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } } : { type: 'text', text: '[captura caducada]' }
    }
    if (b?.type === 'tool_result' && Array.isArray(b.content)) return { ...b, content: await Promise.all(b.content.map(walk)) }
    return b
  }
  return Promise.all(messages.map(async (m) => (Array.isArray(m.content) ? { ...m, content: await Promise.all(m.content.map(walk)) } : m) as Msg))
}
