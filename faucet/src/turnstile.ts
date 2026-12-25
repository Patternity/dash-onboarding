// Server-side verification of a Cloudflare Turnstile token. The client's own
// claim that the check passed is never trusted.

const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

export interface TurnstileInput {
  secret: string
  token: string
  ip: string
  idempotencyKey: string
  /** Hostnames the widget may run on; empty accepts any (test keys report example.com) */
  hostnames: string[]
}

export async function verifyTurnstile (input: TurnstileInput, fetcher: typeof fetch = fetch): Promise<boolean> {
  const form = new FormData()
  form.append('secret', input.secret)
  form.append('response', input.token)
  form.append('remoteip', input.ip)
  form.append('idempotency_key', input.idempotencyKey)

  try {
    const response = await fetcher(SITEVERIFY, { method: 'POST', body: form, signal: AbortSignal.timeout(8_000) })
    if (!response.ok) return false
    const result = await response.json() as { success?: boolean, hostname?: string, action?: string }
    if (result.success !== true) return false
    if (input.hostnames.length > 0 && !input.hostnames.includes(result.hostname ?? '')) return false
    if (result.action != null && result.action !== '' && result.action !== 'claim') return false
    return true
  } catch {
    // Fail closed: no verification, no payout
    return false
  }
}
