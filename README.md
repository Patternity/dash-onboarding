# Dash onboarding guide

A beginner's guide to the Dash ecosystem for readers with no technical
background. It covers blockchain basics, wallets and keys, Dash Core
(InstantSend, ChainLocks, CoinJoin), mining, masternodes and evonodes, Dash
Platform (Identity, credits, DPNS names, data contracts, tokens), DashPay,
governance and Dash Evo Tool, followed by a step-by-step practical start and a
glossary.

| Language | Web | PDF |
|----------|-----|-----|
| English (default) | https://patternity.github.io/dash-onboarding/ | [dash-onboarding-en.pdf](downloads/dash-onboarding-en.pdf) |
| Russian | https://patternity.github.io/dash-onboarding/ru/ | [dash-onboarding-ru.pdf](downloads/dash-onboarding-ru.pdf) |

## Credits

- Author and design: [VittoriaRaww](https://github.com/VittoriaRaww)
- Review, consultation and website: [LexxXell](https://github.com/LexxXell)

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
src/languages.json          languages, URL paths, site and repository URLs, credits
src/layout.html             page template shared by all languages
src/i18n/<code>.json        interface strings per language
src/content/<code>.html     text of the guide per language
assets/css/style.css        screen and print styles
assets/js/main.js           sidebar contents, scroll tracking, menus
assets/fonts/               self-hosted fonts and their licenses
assets/brand/               official Dash logo files and icons derived from them
scripts/build.mjs           build script

index.html, ru/index.html   generated pages (do not edit by hand)
downloads/                  generated PDFs
assets/og/                  generated link preview images
```

## Building

Requires Node.js 18 or later and Google Chrome or Chromium for the PDFs and
preview images.

```sh
node scripts/build.mjs               # pages, PDFs and preview images
node scripts/build.mjs --html-only   # pages only
CHROME=chromium node scripts/build.mjs
```

Commit the regenerated files together with every change to `src/` or
`assets/`.

## Translations

See [TRANSLATING.md](TRANSLATING.md). A new language needs one interface
strings file, one content file and an entry in `src/languages.json`.

## Third-party assets

- The Dash logo files in `assets/brand/` come from the official Dash brand
  assets (https://www.dash.org/brand-guidelines) and are used under the
  Creative Commons Attribution 4.0 International license. The PNG icons are
  rasterized from `dash-d-rounded-square.svg`. Dash is a trademark of its
  respective owner. This guide is independent and is not an official Dash
  publication.
- Golos Text and JetBrains Mono are distributed under the SIL Open Font
  License 1.1. The license texts are in `assets/fonts/`.
