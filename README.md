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
assets/js/microbots.js      micro-Dash visitors (MicroMascot integration)
assets/vendor/              MicroMascot copied from node_modules by the build
scripts/build.mjs           build script
package.json                pinned build dependency (MicroMascot)

index.html, ru/index.html   generated pages (do not edit by hand)
downloads/                  generated PDFs
assets/og/                  generated link preview images
```

## Building

Requires Node.js 18 or later and Google Chrome or Chromium for the PDFs and
preview images.

```sh
npm ci                               # installs the pinned MicroMascot release
npm run build                        # pages, PDFs and preview images
npm run build:html                   # pages only
CHROME=chromium npm run build
```

The build copies MicroMascot from `node_modules` into
`assets/vendor/micromascot-0.1.0/`, because the site has no bundler, and
adds content hashes to the stylesheet and script URLs so browsers never pair
new pages with cached old styles.

## Micro-Dashes and the cover grid

Small Dash logos with arms and legs occasionally visit decorative spaces:
the gaps above the dividers between parts (preferred), the rail above the
edition line on the cover, the space above the cover heading and the trailing
edge of the cover's Download PDF button. They never cover text or controls,
ignore the pointer, pause while scrolling and stay off when the reader prefers
reduced motion. They do not appear in the PDF or the preview image.

- Engine: [MicroMascot](https://github.com/Patternity/MicroMascot)
  `@patternity/micromascot@0.1.0` from npm, tarball SHA-256
  `d5dd588bc5a20175c8bd8f18f2242aa05993a23604d28063a41563d99033c1a6`.
- Characters, places and timing: `assets/js/microbots.js` (`CONFIG`).
- Preview: open the page with `?microbots=preview` to trigger each visit
  from a small panel instead of waiting for the scheduler.

The cover grid follows the mouse and keeps drifting after it leaves. It is a
port of the EngiScrolls engineering grid and is disabled for touch input and
reduced motion.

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
- The micro-Dash characters are drawn from the same Dash logo paths with
  added arms and legs.
- MicroMascot is distributed under the MIT license; the license text is in
  `assets/vendor/micromascot-0.1.0/`.
- Golos Text and JetBrains Mono are distributed under the SIL Open Font
  License 1.1. The license texts are in `assets/fonts/`.
