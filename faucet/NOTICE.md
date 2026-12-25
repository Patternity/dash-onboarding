# Notices

## Code used at runtime

| Package | License | Source | Use |
|---|---|---|---|
| @noble/curves | MIT, Copyright (c) 2022 Paul Miller | https://github.com/paulmillr/noble-curves | secp256k1 keys and signatures |
| @noble/hashes | MIT, Copyright (c) 2022 Paul Miller | https://github.com/paulmillr/noble-hashes | SHA-256, RIPEMD-160 |
| @scure/base | MIT, Copyright (c) 2022 Paul Miller | https://github.com/paulmillr/scure-base | Base58Check |
| uqr (site, QR code) | MIT, Copyright (c) Project Nayuki, (c) 2023 Anthony Fu | https://github.com/unjs/uqr | contribution address QR code; copied into the site build with its LICENSE |

The license texts ship in each package (`node_modules/<package>/LICENSE`); the
site build copies uqr's LICENSE next to the file it serves.

## Adapted code

- **Patternity Treasury** (MIT, Patternity, https://github.com/Patternity):
  coin selection and fee handling (`TransactionService`) and the Dashscan
  response mapping (`DashscanCoreSource`) were adapted in `src/dash.ts` and
  `src/chain.ts`.

## Ideas, not code

- **dash-faucet-cf** by PastaPastaPasta (https://github.com/PastaPastaPasta/dash-faucet-cf)
  has no license, so none of its code is used. Its public README informed design
  choices that this faucet implements independently: Insight on
  `insight.testnet.networks.dash.org` as the testnet UTXO and relay source,
  serializing payouts in a Durable Object, treating "already in mempool" as a
  successful broadcast, and resolving an unclear broadcast by looking the
  transaction up before resending the same bytes.
- **dash-faucet** by PastaPastaPasta (MIT, https://github.com/PastaPastaPasta/dash-faucet)
  depends on a Dash Core node, so it was not adapted.

## Test-only

- dash-core-sdk by pshenmic (MIT in its repository, ISC on npm) is a dev
  dependency used to cross-check transaction signing.
- sql.js (MIT) provides SQLite for the tests.
