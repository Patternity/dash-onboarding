import { describe, expect, it } from 'vitest'
import { verifyTurnstile } from '../src/turnstile'

const reply = (body: unknown, status = 200): typeof fetch => async () => new Response(JSON.stringify(body), { status })
const input = { secret: 's', token: 't', ip: '192.0.2.1', idempotencyKey: 'k', hostnames: ['dashabc.page'] }

describe('Turnstile verification (mock)', () => {
  it('accepts a valid token for the expected hostname and action', async () => {
    expect(await verifyTurnstile(input, reply({ success: true, hostname: 'dashabc.page', action: 'claim' }))).toBe(true)
  })

  it('rejects a failed check, another hostname or another action', async () => {
    expect(await verifyTurnstile(input, reply({ success: false }))).toBe(false)
    expect(await verifyTurnstile(input, reply({ success: true, hostname: 'evil.example' }))).toBe(false)
    expect(await verifyTurnstile(input, reply({ success: true, hostname: 'dashabc.page', action: 'login' }))).toBe(false)
  })

  it('fails closed on errors', async () => {
    expect(await verifyTurnstile(input, reply({}, 500))).toBe(false)
    expect(await verifyTurnstile(input, async () => { throw new Error('offline') })).toBe(false)
  })
})
