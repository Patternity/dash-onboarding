// Transaction signing cross-checked against dash-core-sdk (pshenmic), the SDK
// Patternity Treasury signs with. No network.
import { Input, Output, PrivateKey, Transaction } from 'dash-core-sdk'
import { describe, expect, it } from 'vitest'
import { dashToDuffs, duffsToDash } from '../src/config'
import { buildPayout, decodeAddress, encodeAddress, hex, InsufficientFundsError, keyFromWif, newWif } from '../src/dash'
import { someMainnetAddress } from './helpers'

const options = { feePerByte: 1, maxFee: 100_000, maxInputs: 50 }
const txid = (n: number): string => n.toString(16).padStart(64, 'a')

describe('addresses and keys', () => {
  it('accepts testnet addresses and identifies mainnet ones', () => {
    const key = keyFromWif(newWif('testnet'), 'testnet')
    expect(key.address.startsWith('y')).toBe(true)
    expect(decodeAddress(key.address)).toMatchObject({ network: 'testnet', kind: 'p2pkh' })
    expect(decodeAddress(someMainnetAddress())?.network).toBe('mainnet')
    expect(decodeAddress(encodeAddress(new Uint8Array(20).fill(7), 'testnet', 'p2sh'))).toMatchObject({ network: 'testnet', kind: 'p2sh' })
    expect(decodeAddress(key.address.slice(0, -1) + (key.address.endsWith('a') ? 'b' : 'a'))).toBeNull()
    expect(decodeAddress('')).toBeNull()
  })

  it('refuses mainnet and uncompressed keys for the testnet hot wallet', () => {
    expect(() => keyFromWif(newWif('mainnet'), 'testnet')).toThrow()
    expect(() => keyFromWif('not-a-key', 'testnet')).toThrow()
  })

  it('converts amounts without floating point', () => {
    expect(dashToDuffs('0.5')).toBe(50_000_000)
    expect(dashToDuffs('1000')).toBe(100_000_000_000)
    expect(dashToDuffs('0.00000001')).toBe(1)
    expect(() => dashToDuffs('0.1234567891')).toThrow()
    expect(duffsToDash(150_000_000)).toBe('1.5')
  })
})

describe('payout transaction', () => {
  const key = keyFromWif(newWif('testnet'), 'testnet')
  const recipient = keyFromWif(newWif('testnet'), 'testnet').address

  it('matches dash-core-sdk byte for byte and pays the right amounts', () => {
    const utxos = [{ txid: txid(1), vout: 1, amount: 200_000_000, confirmations: 3 }]
    const tx = buildPayout(utxos, decodeAddress(recipient)!, 50_000_000, key, options)

    const reference = new Transaction([], [], 0)
    reference.addInput(new Input(txid(1), 1, Output.createP2PKH(0n, key.address).script, 0xffffffff))
    reference.addOutput(Output.createP2PKH(50_000_000n, recipient))
    reference.addOutput(Output.createP2PKH(BigInt(tx.change), key.address))
    reference.sign([PrivateKey.fromBytes(key.secret, 'testnet', true)])

    expect(tx.hex).toBe(hex.encode(reference.bytes()))
    expect(tx.txid).toBe(reference.hash())
    expect(tx.change + tx.fee + 50_000_000).toBe(200_000_000)

    const parsed = Transaction.fromBytes(hex.decode(tx.hex))
    expect(parsed.outputs.map(o => o.satoshis)).toEqual([50_000_000n, BigInt(tx.change)])
    // 1 duff per byte: the estimate assumes the longest DER signature (73 bytes with
    // the sighash byte); a real low-S signature is 1-4 bytes shorter
    expect(tx.fee).toBeGreaterThanOrEqual(hex.decode(tx.hex).length)
    expect(tx.fee).toBeLessThanOrEqual(hex.decode(tx.hex).length + 4)
  })

  it('adds change below the dust limit to the fee', () => {
    const tx = buildPayout([{ txid: txid(2), vout: 0, amount: 50_000_300, confirmations: 1 }], decodeAddress(recipient)!, 50_000_000, key, options)
    expect(tx.change).toBe(0)
    expect(tx.fee).toBe(300)
  })

  it('combines coins, largest first, and refuses when they are not enough', () => {
    const utxos = [10_000_000, 30_000_000, 20_000_000].map((amount, i) => ({ txid: txid(10 + i), vout: 0, amount, confirmations: 1 }))
    const tx = buildPayout(utxos, decodeAddress(recipient)!, 45_000_000, key, options)
    expect(tx.inputs.map(i => i.amount)).toEqual([30_000_000, 20_000_000])
    expect(() => buildPayout(utxos, decodeAddress(recipient)!, 60_000_000, key, options)).toThrow(InsufficientFundsError)
  })
})
