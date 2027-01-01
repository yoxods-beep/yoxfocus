import assert from 'node:assert/strict'
import test from 'node:test'
import { needsApproval } from '../lib/agent/policy.ts'
import { describe, nextRun, toUtc, validate } from '../lib/schedule.ts'

const MAD = 'Europe/Madrid'
const at = (iso: string) => Date.parse(iso)

test('la hora local respeta los cambios de hora', () => {
  assert.equal(toUtc(MAD, 2026, 6, 1, 9, 0), at('2026-07-01T07:00Z'))
  assert.equal(toUtc(MAD, 2026, 11, 1, 9, 0), at('2026-12-01T08:00Z'))
  // El 29 de marzo de 2026 se adelanta el reloj: las 08:30 del día siguiente siguen siendo las 08:30.
  const s = { kind: 'daily', time: '08:30' } as const
  assert.equal(nextRun(s, MAD, at('2026-03-28T10:00Z')), at('2026-03-29T06:30Z'))
  assert.equal(nextRun(s, MAD, at('2026-10-24T10:00Z')), at('2026-10-25T07:30Z'))
})

test('la próxima vez es siempre posterior', () => {
  const s = { kind: 'daily', time: '08:30' } as const
  const now = at('2026-07-01T06:30Z')
  assert.equal(nextRun(s, MAD, now), at('2026-07-02T06:30Z'))
  assert.equal(nextRun({ kind: 'weekly', time: '18:00', days: [5] }, MAD, at('2026-07-03T16:00Z')), at('2026-07-10T16:00Z'))
  assert.equal(nextRun({ kind: 'once', at: '2026-07-01T08:00' }, MAD, now), 0)
  // Cuando en UTC aún es hoy, en Tokio ya es mañana.
  assert.equal(nextRun({ kind: 'weekly', time: '07:00', days: [4] }, 'Asia/Tokyo', at('2026-07-01T21:00Z')), at('2026-07-01T22:00Z'))
})

test('no acepta horarios imposibles', () => {
  for (const s of [{ kind: 'daily', time: '24:00' }, { kind: 'weekly', time: '08:00', days: [] }, { kind: 'every', hours: 0 }, { kind: 'once', at: 'mañana' }, { kind: 'x' }]) assert.ok(validate(s as never))
  assert.equal(describe({ kind: 'weekly', time: '08:00', days: [5, 1, 2, 3, 4] }), 'De lunes a viernes a las 08:00')
})

test('pide permiso para todo lo que cambia algo y ante la duda', () => {
  for (const t of ['GMAIL_SEND_EMAIL', 'GMAIL_DELETE_MESSAGE', 'GITHUB_MERGE_PULL_REQUEST', 'NOTION_CREATE_PAGE', 'GMAIL_CREATE_DRAFT', 'STRIPE_ALGO_RARO', 'RARO', 'GOOGLEDRIVE_FIND_AND_DELETE']) assert.equal(needsApproval(t, 'siempre'), true, t)
  for (const t of ['GMAIL_FETCH_EMAILS', 'GOOGLECALENDAR_EVENTS_LIST', 'NOTION_SEARCH_PAGE']) assert.equal(needsApproval(t, 'siempre'), false, t)
  assert.equal(needsApproval('GMAIL_CREATE_DRAFT', 'importante'), false)
  for (const t of ['GMAIL_SEND_DRAFT', 'GMAIL_DELETE_DRAFT', 'GMAIL_SEND_EMAIL']) assert.equal(needsApproval(t, 'importante'), true, t)
})
