#!/usr/bin/env node
// Creates the faucet hot wallet: a fresh compressed testnet key. The WIF is
// written to a file readable only by you and is never printed; the address is
// printed so you can fund it from the Testnet Reserve.
//
//   npm run wallet:new [-- path]          default path: hot-wallet.wif (git-ignored)
//   npx wrangler secret put HOT_WALLET_WIF < hot-wallet.wif
import { secp256k1 } from '@noble/curves/secp256k1.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { ripemd160 } from '@noble/hashes/legacy.js'
import { createBase58check } from '@scure/base'
import { writeFileSync, existsSync } from 'node:fs'

const TESTNET_WIF = 239
const TESTNET_P2PKH = 140
const path = process.argv[2] ?? 'hot-wallet.wif'
if (existsSync(path)) {
  console.error(`${path} exists. Move it away first; overwriting a funded key would lose the coins.`)
  process.exit(1)
}

const b58 = createBase58check(sha256)
const secret = secp256k1.utils.randomSecretKey()
const wif = b58.encode(Uint8Array.of(TESTNET_WIF, ...secret, 0x01))
const address = b58.encode(Uint8Array.of(TESTNET_P2PKH, ...ripemd160(sha256(secp256k1.getPublicKey(secret, true)))))

writeFileSync(path, wif, { mode: 0o600 })
console.log(`Testnet hot wallet address: ${address}`)
console.log(`Private key (WIF) written to ${path} with mode 600. It is a testnet key; keep it out of git and chats.`)
