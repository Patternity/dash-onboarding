// HTTP API of the DashABC Community Faucet and the Durable Object that owns its
// state. The Worker checks the request (origin, body, Turnstile) and forwards
// it to the single FaucetObject, which serializes every financial operation.

import { DurableObject } from 'cloudflare:workers'
import { PublicChainSource } from './chain'
import { loadConfig, type Config, type Env } from './config'
import { keyFromWif, hex, type HotKey } from './dash'
import { Faucet, FaucetError, type ClaimView, type ErrorCode } from './faucet'
import { Ledger } from './ledger'
import { verifyTurnstile } from './turnstile'

export class FaucetObject extends DurableObject<Env> {
  private readonly faucet: Faucet

  constructor (ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    const config = loadConfig(env)
    const sql = ctx.storage.sql
    const ledger = new Ledger(sql, fn => ctx.storage.transactionSync(fn), config)

    let key: HotKey | null = null
    if (env.HOT_WALLET_WIF != null && env.HOT_WALLET_WIF !== '') key = keyFromWif(env.HOT_WALLET_WIF, config.network)

    // A random salt kept only in this database: rate limit keys cannot be traced back to IP addresses elsewhere
    let salt = ledger.get('salt')
    if (salt == null) {
      salt = hex.encode(crypto.getRandomValues(new Uint8Array(32)))
      ledger.set('salt', salt)
    }
    const hmacKey = crypto.subtle.importKey('raw', hex.decode(salt), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])

    this.faucet = new Faucet({
      config,
      ledger,
      chain: new PublicChainSource(config.insightUrl, config.dashscanUrl),
      key,
      now: () => Date.now(),
      newId: () => crypto.randomUUID(),
      hashKey: async value => hex.encode(new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey, new TextEncoder().encode(value)))).slice(0, 32),
      onPayout: () => { void this.followUp() }
    })
  }

  // Dash blocks come about every 2.5 minutes; a payout is checked a minute after it is sent
  // and then every minute while payouts settle, instead of waiting for the 5 minute cron.
  private async followUp (): Promise<void> {
    if (await this.ctx.storage.getAlarm() == null) await this.ctx.storage.setAlarm(Date.now() + 60_000)
  }

  async alarm (): Promise<void> {
    const result = await this.faucet.poll()
    if (result.pending > 0) await this.ctx.storage.setAlarm(Date.now() + 60_000)
  }

  async claim (input: { address: string, idem: string, ip: string }): Promise<Result<ClaimView>> {
    return await settle(async () => await this.faucet.claim(input))
  }

  async claimStatus (id: string): Promise<Result<ClaimView>> {
    return await settle(async () => this.faucet.claimStatus(id))
  }

  async status (): Promise<Record<string, unknown>> {
    return this.faucet.status()
  }

  async poll (): Promise<{ settled: number, contributions: number, pending: number }> {
    return await this.faucet.poll()
  }

  async setPaused (paused: boolean): Promise<void> {
    await this.faucet.setPaused(paused)
  }

  /** For a future authorised payment service bound to this Worker; there is no HTTP route to it */
  async creditExternal (ref: string, source: string, amount: number): Promise<boolean> {
    return await this.faucet.creditExternal(ref, source, amount)
  }
}

type Result<T> = { ok: true, value: T } | { ok: false, code: ErrorCode, message: string, retryAt?: number }

async function settle<T> (work: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, value: await work() }
  } catch (error) {
    if (error instanceof FaucetError) return { ok: false, code: error.code, message: error.message, retryAt: error.retryAt }
    console.error('faucet error', (error as Error).message)
    return { ok: false, code: 'degraded', message: 'Internal error, the faucet stopped this request safely' }
  }
}

const STATUS_BY_CODE: Partial<Record<ErrorCode, number>> = {
  invalid_address: 400,
  mainnet_address: 400,
  own_address: 400,
  idempotency_conflict: 409,
  address_cooldown: 429,
  rate_limited: 429,
  hourly_limit: 429,
  daily_limit: 429,
  budget_exhausted: 429,
  not_found: 404
}

const IDEMPOTENCY_KEY = /^[A-Za-z0-9-]{16,64}$/
const CLAIM_ID = /^[0-9a-f-]{36}$/

function stub (env: Env): DurableObjectStub<FaucetObject> {
  return env.FAUCET.get(env.FAUCET.idFromName('global')) as DurableObjectStub<FaucetObject>
}

function corsHeaders (request: Request, config: Config): Record<string, string> {
  const origin = request.headers.get('origin')
  if (origin == null || !config.allowedOrigins.includes(origin)) return {}
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'content-type, idempotency-key',
    'access-control-max-age': '86400',
    vary: 'origin'
  }
}

function json (body: unknown, status: number, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers }
  })
}

const failure = (code: string, message: string, status: number, headers: Record<string, string>, retryAt?: number): Response =>
  json({ error: { code, message, retryAt } }, status, headers)

async function timingSafeEqual (a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([a, b].map(async value => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))))
  return (crypto.subtle as unknown as { timingSafeEqual: (a: ArrayBufferView, b: ArrayBufferView) => boolean }).timingSafeEqual(x, y)
}

export default {
  async fetch (request: Request, env: Env): Promise<Response> {
    const config = loadConfig(env)
    const cors = corsHeaders(request, config)
    const url = new URL(request.url)

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })

    if (request.method === 'GET' && url.pathname === '/api/status') {
      const body = await stub(env).status()
      return json(body, 200, { ...cors, 'cache-control': 'public, max-age=15' })
    }

    const claimMatch = /^\/api\/claim\/([^/]+)$/.exec(url.pathname)
    if (request.method === 'GET' && claimMatch != null) {
      if (!CLAIM_ID.test(claimMatch[1])) return failure('not_found', 'Unknown claim', 404, cors)
      const result = await stub(env).claimStatus(claimMatch[1])
      return result.ok ? json(result.value, 200, cors) : failure(result.code, result.message, STATUS_BY_CODE[result.code] ?? 503, cors)
    }

    if (request.method === 'POST' && url.pathname === '/api/claim') {
      if (!(request.headers.get('content-type') ?? '').startsWith('application/json')) return failure('bad_request', 'Expected JSON', 415, cors)
      const text = await request.text()
      if (text.length > 4096) return failure('bad_request', 'Request too large', 413, cors)

      let body: { address?: unknown, token?: unknown }
      try {
        body = JSON.parse(text)
      } catch {
        return failure('bad_request', 'Invalid JSON', 400, cors)
      }

      const idem = request.headers.get('idempotency-key') ?? ''
      if (!IDEMPOTENCY_KEY.test(idem)) return failure('bad_request', 'A valid Idempotency-Key header is required', 400, cors)
      if (typeof body.address !== 'string' || body.address.length > 64) return failure('invalid_address', 'Address is required', 400, cors)
      if (typeof body.token !== 'string' || body.token.length === 0 || body.token.length > 2048) {
        return failure('captcha_failed', 'Complete the check first', 403, cors)
      }
      if (env.TURNSTILE_SECRET == null || env.TURNSTILE_SECRET === '') return failure('not_configured', 'Bot protection is not configured', 503, cors)

      const ip = request.headers.get('cf-connecting-ip') ?? '0.0.0.0'
      const human = await verifyTurnstile({ secret: env.TURNSTILE_SECRET, token: body.token, ip, idempotencyKey: idem, hostnames: config.turnstileHostnames })
      if (!human) return failure('captcha_failed', 'The bot check failed, try again', 403, cors)

      const result = await stub(env).claim({ address: body.address, idem, ip })
      return result.ok
        ? json(result.value, 200, cors)
        : failure(result.code, result.message, STATUS_BY_CODE[result.code] ?? 503, cors, result.retryAt)
    }

    if (request.method === 'POST' && (url.pathname === '/admin/pause' || url.pathname === '/admin/resume')) {
      const token = env.ADMIN_TOKEN ?? ''
      const given = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
      if (token.length < 32 || !(await timingSafeEqual(given, token))) return failure('not_found', 'Not found', 404, {})
      await stub(env).setPaused(url.pathname === '/admin/pause')
      return json({ paused: url.pathname === '/admin/pause' }, 200, {})
    }

    return failure('not_found', 'Not found', 404, cors)
  },

  async scheduled (_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(stub(env).poll().then(result => console.log('poll', JSON.stringify(result))))
  }
} satisfies ExportedHandler<Env>
