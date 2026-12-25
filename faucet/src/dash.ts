// Dash primitives for a P2PKH hot wallet: addresses, WIF keys and legacy
// (SIGHASH_ALL) transaction signing. Built on audited, dependency-free noble
// libraries so it runs in the Workers runtime without Node polyfills.
//
// Coin selection and fee handling are adapted from TransactionService in
// Patternity Treasury (MIT, https://github.com/Patternity): largest coins first,
// the fee follows the signed size, change below the dust limit goes to the fee.

import { secp256k1 } from '@noble/curves/secp256k1.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { ripemd160 } from '@noble/hashes/legacy.js'
import { createBase58check } from '@scure/base'
import type { Network } from './config'

const base58check = createBase58check(sha256)

export const VERSIONS: Record<Network, { pubKeyHash: number, scriptHash: number, wif: number }> = {
  testnet: { pubKeyHash: 140, scriptHash: 19, wif: 239 },
  mainnet: { pubKeyHash: 76, scriptHash: 16, wif: 204 }
}

export const DUST_THRESHOLD = 546
const SIGHASH_ALL = 1
const SEQUENCE_FINAL = 0xffffffff
// A low-S DER signature with the sighash byte is at most 73 bytes, plus push opcodes and a 33 byte key
const P2PKH_SCRIPT_SIG_MAX = 1 + 73 + 1 + 33

export interface Utxo {
  txid: string
  vout: number
  amount: number
  confirmations: number
}

export interface DecodedAddress {
  network: Network
  kind: 'p2pkh' | 'p2sh'
  hash: Uint8Array
}

export const hex = {
  encode: (bytes: Uint8Array): string => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join(''),
  decode: (text: string): Uint8Array => {
    if (!/^(?:[0-9a-f]{2})*$/i.test(text)) throw new Error('Invalid hex')
    return Uint8Array.from(text.match(/../g) ?? [], byte => parseInt(byte, 16))
  }
}

const sha256d = (bytes: Uint8Array): Uint8Array => sha256(sha256(bytes))
export const hash160 = (bytes: Uint8Array): Uint8Array => ripemd160(sha256(bytes))

/** Decodes an address of any Dash network, or returns null when it is not a valid address */
export function decodeAddress (address: string): DecodedAddress | null {
  if (typeof address !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{26,36}$/.test(address)) return null

  let bytes: Uint8Array
  try {
    bytes = base58check.decode(address)
  } catch {
    return null
  }

  if (bytes.length !== 21) return null

  for (const network of ['testnet', 'mainnet'] as const) {
    const { pubKeyHash, scriptHash } = VERSIONS[network]
    if (bytes[0] === pubKeyHash) return { network, kind: 'p2pkh', hash: bytes.slice(1) }
    if (bytes[0] === scriptHash) return { network, kind: 'p2sh', hash: bytes.slice(1) }
  }

  return null
}

export function encodeAddress (hash: Uint8Array, network: Network, kind: 'p2pkh' | 'p2sh' = 'p2pkh'): string {
  const version = kind === 'p2pkh' ? VERSIONS[network].pubKeyHash : VERSIONS[network].scriptHash
  return base58check.encode(concat([Uint8Array.of(version), hash]))
}

export function outputScript (address: DecodedAddress): Uint8Array {
  return address.kind === 'p2pkh'
    ? concat([Uint8Array.of(0x76, 0xa9, 0x14), address.hash, Uint8Array.of(0x88, 0xac)])
    : concat([Uint8Array.of(0xa9, 0x14), address.hash, Uint8Array.of(0x87)])
}

export interface HotKey {
  secret: Uint8Array
  publicKey: Uint8Array
  address: string
  script: Uint8Array
}

/** Only compressed keys of the expected network are accepted */
export function keyFromWif (wif: string, network: Network): HotKey {
  let bytes: Uint8Array
  try {
    bytes = base58check.decode(wif.trim())
  } catch {
    throw new Error('Hot wallet key is not a valid WIF')
  }

  if (bytes.length !== 34 || bytes[0] !== VERSIONS[network].wif || bytes[33] !== 0x01) {
    throw new Error(`Hot wallet key must be a compressed ${network} WIF`)
  }

  const secret = bytes.slice(1, 33)
  const publicKey = secp256k1.getPublicKey(secret, true)
  const address = encodeAddress(hash160(publicKey), network)

  return { secret, publicKey, address, script: outputScript(decodeAddress(address)!) }
}

export function newWif (network: Network): string {
  const secret = secp256k1.utils.randomSecretKey()
  return base58check.encode(concat([Uint8Array.of(VERSIONS[network].wif), secret, Uint8Array.of(0x01)]))
}

// --- serialization -------------------------------------------------------

export function concat (parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

function varint (n: number): Uint8Array {
  if (n < 0xfd) return Uint8Array.of(n)
  if (n <= 0xffff) return Uint8Array.of(0xfd, n & 0xff, n >> 8)
  const out = new Uint8Array(5)
  out[0] = 0xfe
  new DataView(out.buffer).setUint32(1, n, true)
  return out
}

function uint32 (n: number): Uint8Array {
  const out = new Uint8Array(4)
  new DataView(out.buffer).setUint32(0, n, true)
  return out
}

function int64 (n: number): Uint8Array {
  if (!Number.isSafeInteger(n) || n < 0) throw new Error('Amount must be a non-negative integer number of duffs')
  const out = new Uint8Array(8)
  new DataView(out.buffer).setBigUint64(0, BigInt(n), true)
  return out
}

const pushData = (data: Uint8Array): Uint8Array => {
  if (data.length >= 0x4c) throw new Error('Push data too long for this encoder')
  return concat([Uint8Array.of(data.length), data])
}

interface RawInput { txid: string, vout: number, script: Uint8Array }
export interface TxOutput { script: Uint8Array, amount: number }

// Classic Dash transaction: 16-bit version 3 and 16-bit type 0, no extra payload,
// as dash-core-sdk and Dash Core create them
function serialize (inputs: RawInput[], outputs: TxOutput[]): Uint8Array {
  return concat([
    uint32(3),
    varint(inputs.length),
    ...inputs.flatMap(input => [
      hex.decode(input.txid).reverse(),
      uint32(input.vout),
      varint(input.script.length),
      input.script,
      uint32(SEQUENCE_FINAL)
    ]),
    varint(outputs.length),
    ...outputs.flatMap(output => [int64(output.amount), varint(output.script.length), output.script]),
    uint32(0)
  ])
}

export const txidOf = (raw: Uint8Array): string => hex.encode(sha256d(raw).reverse())

export interface SignedTx {
  hex: string
  txid: string
  fee: number
  change: number
  inputs: Utxo[]
}

export interface BuildOptions {
  feePerByte: number
  maxFee: number
  maxInputs: number
}

function sign (inputs: Utxo[], outputs: TxOutput[], key: HotKey): Uint8Array {
  const raw: RawInput[] = inputs.map(input => ({ txid: input.txid, vout: input.vout, script: new Uint8Array(0) }))

  const scripts = raw.map((_, index) => {
    const preimage = concat([
      serialize(raw.map((input, i) => ({ ...input, script: i === index ? key.script : new Uint8Array(0) })), outputs),
      uint32(SIGHASH_ALL)
    ])
    const signature = secp256k1.sign(sha256d(preimage), key.secret, { prehash: false, lowS: true, format: 'der' })
    return concat([pushData(concat([signature, Uint8Array.of(SIGHASH_ALL)])), pushData(key.publicKey)])
  })

  return serialize(raw.map((input, i) => ({ ...input, script: scripts[i] })), outputs)
}

// Upper bound of the signed size: every input carries the largest P2PKH scriptSig
function estimateSize (inputs: Utxo[], outputs: TxOutput[]): number {
  const placeholder = new Uint8Array(P2PKH_SCRIPT_SIG_MAX)
  return serialize(inputs.map(input => ({ txid: input.txid, vout: input.vout, script: placeholder })), outputs).length
}

/**
 * Pays `amount` to `recipient` from the hot wallet. Largest coins first; change
 * returns to the hot wallet, change below the dust limit is added to the fee.
 */
export function buildPayout (utxos: Utxo[], recipient: DecodedAddress, amount: number, key: HotKey, options: BuildOptions): SignedTx {
  if (!Number.isSafeInteger(amount) || amount < DUST_THRESHOLD) throw new Error('Payout is below the dust limit')

  const sorted = [...utxos].sort((a, b) => b.amount - a.amount || a.txid.localeCompare(b.txid) || a.vout - b.vout)
  const payment: TxOutput = { script: outputScript(recipient), amount }
  const inputs: Utxo[] = []

  for (const utxo of sorted) {
    if (inputs.length >= options.maxInputs) break
    inputs.push(utxo)
    const total = inputs.reduce((sum, input) => sum + input.amount, 0)

    const withChange = estimateSize(inputs, [payment, { script: key.script, amount: 0 }]) * options.feePerByte
    const change = total - amount - withChange

    if (change >= DUST_THRESHOLD) {
      return finish(inputs, [payment, { script: key.script, amount: change }], withChange, change, key, options)
    }

    const exactFee = estimateSize(inputs, [payment]) * options.feePerByte
    if (total - amount >= exactFee) {
      return finish(inputs, [payment], total - amount, 0, key, options)
    }
  }

  throw new InsufficientFundsError()
}

function finish (inputs: Utxo[], outputs: TxOutput[], fee: number, change: number, key: HotKey, options: BuildOptions): SignedTx {
  if (fee > options.maxFee) throw new Error('Network fee is unreasonably high')
  const raw = sign(inputs, outputs, key)
  return { hex: hex.encode(raw), txid: txidOf(raw), fee, change, inputs: [...inputs] }
}

export class InsufficientFundsError extends Error {
  constructor () {
    super('The hot wallet cannot cover the payout and the network fee')
  }
}
