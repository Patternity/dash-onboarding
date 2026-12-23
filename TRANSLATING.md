# Translating the guide

The guide is built from language-neutral layout and styles plus one set of
text files per language. English (`en`) is the default and reference
language. Adding a language does not require changes to the layout, styles or
scripts.

## Files per language

| File | Contents |
|------|----------|
| `src/i18n/<code>.json` | Interface strings: page metadata, buttons, cover, labels, print headers, footer |
| `src/content/<code>.html` | The text of the guide: all parts, figures, tables and the glossary |

Shared files, edited only for changes that apply to every language:

| File | Contents |
|------|----------|
| `src/languages.json` | List of languages, their URL paths, site and repository URLs, credits |
| `src/layout.html` | Page template: head, top bar, cover, sidebar, footer |
| `assets/css/style.css` | Screen and print styles |
| `assets/js/main.js` | Sidebar contents, scroll tracking, menus |
| `scripts/build.mjs` | Build script |

## Adding a language

1. Add an entry to `src/languages.json`, for example
   `{ "code": "es", "path": "es/" }`. The code is a BCP 47 language tag; the
   path is where the page is published.
2. Copy `src/i18n/en.json` to `src/i18n/<code>.json` and translate every
   value. Keep the keys unchanged.
3. Copy `src/content/en.html` to `src/content/<code>.html` and translate the
   text. Keep the markup, classes and `id` attributes unchanged.
4. Run `npm ci` once, then `npm run build`. It writes `dist/<path>/index.html`,
   `dist/downloads/dash-onboarding-<code>.pdf` and `dist/assets/og/<code>.png`,
   and adds the language to the switcher on every page. Check the result with
   `python3 -m http.server 8000 --directory dist`.
5. Commit the sources only and open a pull request to `master`. The workflow
   builds the site and attaches it to the run; merging the pull request
   publishes the new language.

## Rules for content files

- The build compares every content file with `src/content/en.html` and fails
  if the `id` attributes or the number of `h3` headings per section differ.
  Anchors such as `#part-6` and the reader's position when switching
  language depend on this.
- Translate the `data-toc` attributes: they are the labels in the sidebar.
- Text inside `<dfn>` marks a term at its first appearance. Keep the
  explanation next to it in the same sentence.
- Keep numbers, versions and dates identical to the English text. Format them
  according to the conventions of the target language (decimal separator,
  thousands separator, date order).
- Adapt analogies to the readers of the language where the English one does
  not work (for example, the currency used to explain duffs and credits).
- Order the glossary alphabetically for the target language and keep the
  `id="g-address"` entry.

## Rules for interface strings

- Values are inserted as plain text and are escaped automatically.
- Keys ending in `_html` hold markup and are inserted as is. Use them only for
  links and emphasis.
- `labels.faq` is the prefix of every "Frequently asked" box.
- `print.*` are the running headers and footers of the PDF. `print.page` is
  placed before the page number.
- `font_preload` names the font file preloaded for the language
  (`golos-text-latin.woff2`, `golos-text-cyrillic.woff2` or
  `golos-text-latin-ext.woff2`).
- `dir` is `ltr` or `rtl`.
- `footer.license_html` states the license of the guide. Keep both links:
  the CC BY 4.0 link (point it to the license deed in the target language if
  Creative Commons has one) and the MIT link to the repository's `LICENSE`.
- `credits.*` are the role labels shown next to the contributors' names. The
  names and profile links are shared and live in `src/languages.json`; every
  `role` listed there needs a label in each language.

## Scripts and fonts

The bundled fonts cover Latin, Latin Extended and Cyrillic. Other scripts
(Greek, Arabic, Hebrew, CJK and others) fall back to system fonts; add font
files to `assets/fonts/` and `@font-face` rules to the stylesheet if a
consistent look is needed.

Right-to-left languages need a review of the stylesheet, which uses physical
`left` and `right` properties in several components.
