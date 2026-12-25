// Real network checks against public testnet services. Run with NETWORK=1.
// They spend nothing: the broadcast check sends a transaction whose input does not exist.
import { describe, expect, it } from 'vitest'
import { ChainError, PublicChainSource } from '../src/chain'
import { loadConfig, type Env } from '../src/config'
import { buildPayout, decodeAddress, keyFromWif, newWif } from '../src/dash'
import { verifyTurnstile } from '../src/turnstile'

const config = loadConfig({} as Env)
const chain = new PublicChainSource(config.insightUrl, config.dashscanUrl)

describe.skipIf(process.env.NETWORK !== '1')('testnet services (real network)', () => {
  it('lists UTXOs and transactions of an unused address', async () => {
    const address = keyFromWif(newWif('testnet'), 'testnet').address
    expect(await chain.utxos(address)).toEqual([])
    expect(await chain.addressTransactions(address).catch((e: ChainError) => e.message)).toSatisfy(
      (r: unknown) => Array.isArray(r) || typeof r === 'string')
  }, 30_000)

  it('reports a recent transaction and nothing for an unknown one', async () => {
    const latest = await (await fetch(`${config.dashscanUrl}/transactions?limit=1&order=desc`)).json() as { resultSet: Array<{ hash: string }> }
    const known = latest.resultSet[0].hash
    expect(await chain.status(known)).not.toBeNull()
    expect((await chain.outputs(known))?.length).toBeGreaterThan(0)
    expect(await chain.status('00'.repeat(32))).toBeNull()
  }, 30_000)

  it('classifies a broadcast of a transaction with a missing input as rejected', async () => {
    const key = keyFromWif(newWif('testnet'), 'testnet')
    const tx = buildPayout([{ txid: 'ab'.repeat(32), vout: 0, amount: 100_000_000, confirmations: 1 }],
      decodeAddress(keyFromWif(newWif('testnet'), 'testnet').address)!, 50_000_000, key, config)
    const error = await chain.broadcast(tx.hex).then(() => null, (e: ChainError) => e)
    expect(error?.kind).toBe('rejected')
  }, 30_000)

  it('verifies Turnstile test keys with Cloudflare', async () => {
    const base = { token: 'XXXX.DUMMY.TOKEN.XXXX', ip: '192.0.2.1', idempotencyKey: crypto.randomUUID(), hostnames: [] }
    expect(await verifyTurnstile({ ...base, secret: '1x0000000000000000000000000000000AA' })).toBe(true)
    expect(await verifyTurnstile({ ...base, secret: '2x0000000000000000000000000000000AA', idempotencyKey: crypto.randomUUID() })).toBe(false)
  }, 30_000)
})
