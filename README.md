# Dash onboarding guide (Russian)

A beginner's guide to the Dash ecosystem, written in Russian for readers with
no technical background. It covers blockchain basics, wallets and keys, Dash
Core (InstantSend, ChainLocks, CoinJoin), mining, masternodes and evonodes,
Dash Platform (Identity, credits, DPNS names, data contracts, tokens), DashPay,
governance and Dash Evo Tool, followed by a step-by-step practical start and a
glossary.

- Web version: https://patternity.github.io/dash-onboarding/
- PDF: [downloads/dash-onboarding-ru.pdf](downloads/dash-onboarding-ru.pdf)

Edition: 2026-12-23. Figures such as rewards, fees, collateral and software
versions reflect the network state on that date.

## Structure

| Part | Topic |
|------|-------|
| Introduction | Reading routes, contents, ecosystem map |
| 1 | Basics: blockchain, coin, wallet, keys, UTXO |
| 2 | Dash Core: nodes, transactions, InstantSend, ChainLocks, CoinJoin |
| 3 | Mining |
| 4 | Masternodes and quorums |
| 5 | Evonodes, validators and Platform fees |
| 6 | Dash Platform: Identity, credits, names, contracts, dApps, tokens |
| 7 | DashPay, governance and Dash Evo Tool |
| 8 | Practice: getting started step by step |
| 9 | Glossary |
| Appendix | Evonode setup (node operators only) |

## Repository layout

```
index.html                  the guide (single page, source of truth)
assets/css/style.css        screen and print styles
assets/js/main.js           sidebar contents, scroll tracking, mobile menu
assets/fonts/               self-hosted fonts and their licenses
assets/og-cover.png         link preview image (generated)
downloads/                  PDF version (generated)
scripts/build.sh            regenerates the PDF and the preview image
```

## Building

The PDF and the preview image are rendered from `index.html` with headless
Google Chrome or Chromium:

```sh
./scripts/build.sh
# or with a different browser binary
CHROME=chromium ./scripts/build.sh
```

Run the build after every change to `index.html` or the styles, and commit the
regenerated files together with the change.

## Fonts

Golos Text and JetBrains Mono are distributed under the SIL Open Font License
1.1. The license texts are in `assets/fonts/`.
