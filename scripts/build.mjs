#!/usr/bin/env node
// Builds the site into dist/: every language of the guide from src/, the static
// assets, MicroMascot from node_modules, and, with headless Chrome, the PDF and
// link preview image of each language. GitHub Actions runs this on every push
// and pull request and publishes dist/ to GitHub Pages from master.
//
// Usage:
//   npm ci && node scripts/build.mjs     pages, PDFs and preview images
//   node scripts/build.mjs --html-only   pages only
//   CHROME=chromium OUT_DIR=site node scripts/build.mjs

import { readFile, writeFile, mkdir, readdir, copyFile, access, cp, rm, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { sectionHashes, outdatedSections } from "./sections.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const htmlOnly = process.argv.includes("--html-only");
const chrome = process.env.CHROME || "google-chrome";
const outRoot = path.resolve(root, process.env.OUT_DIR || "dist");
if (outRoot === root || !outRoot.startsWith(root + path.sep)) throw new Error(`OUT_DIR must be a folder inside the repository: ${outRoot}`);
const out = (...parts) => path.join(outRoot, ...parts);
const shown = (p) => path.relative(root, p);

const readText = (rel) => readFile(path.join(root, rel), "utf8");
const readJson = async (rel) => JSON.parse(await readText(rel));

const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Interface strings are escaped, except keys ending in "_html", which hold trusted markup.
function prepareStrings(node) {
  if (typeof node === "string") return node;
  const out = {};
  for (const [key, value] of Object.entries(node)) {
    out[key] = typeof value === "object" ? prepareStrings(value) : key.endsWith("_html") ? value : escapeHtml(value);
  }
  return out;
}

function lookup(vars, key) {
  return key.split(".").reduce((obj, part) => (obj == null ? undefined : obj[part]), vars);
}

function render(template, vars, where) {
  return template.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, key) => {
    const value = lookup(vars, key);
    if (value === undefined || typeof value === "object") {
      throw new Error(`${where}: no value for {{${key}}}`);
    }
    return String(value);
  });
}

// CSS strings are emitted as JSON strings, which are valid CSS string literals.
const cssString = (value) => JSON.stringify(value);

function languageCss(t) {
  // font_stack lets a language whose script the bundled fonts lack fall back to suitable system fonts.
  const font = t.font_stack ? ` --font: ${t.font_stack};` : "";
  return [
    `:root { --label-faq: ${cssString(t.labels.faq)};${font} }`,
    "@page {",
    `  @top-left { content: ${cssString(t.print.header_left)}; }`,
    `  @top-right { content: ${cssString(t.print.header_right)}; }`,
    `  @bottom-left { content: ${cssString(t.print.footer_left)}; }`,
    `  @bottom-right { content: ${cssString(t.print.page)} counter(page); }`,
    "}",
  ].join("\n");
}

// The structure of every translation must match the default language, so that
// anchors (and the reader's position when switching language) stay valid.
function structureOf(html) {
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const sections = [...html.matchAll(/<section\b[^>]*\bid="([^"]+)"[\s\S]*?<\/section>/g)].map(
    (m) => `${m[1]}:${(m[0].match(/<h3\b/g) || []).length}`,
  );
  return { ids: ids.join(","), sections: sections.join(",") };
}

// Start from an empty output folder and copy the static assets.
await rm(outRoot, { recursive: true, force: true });
for (const dir of ["css", "js", "fonts", "brand"]) {
  await cp(path.join(root, "assets", dir), out("assets", dir), { recursive: true });
}
await writeFile(out(".nojekyll"), "");
console.log(`assets ${shown(out("assets"))}`);

// MicroMascot is installed from npm at the version pinned in package.json (and
// package-lock.json) and copied into the site, which has no bundler.
const MICROMASCOT_VERSION = JSON.parse(await readFile(path.join(root, "package.json"), "utf8")).devDependencies["@patternity/micromascot"];
const microbotsImport = `../vendor/micromascot-${MICROMASCOT_VERSION}/index.js`;
if (!(await readFile(path.join(root, "assets/js/microbots.js"), "utf8")).includes(`"${microbotsImport}"`)) {
  throw new Error(`assets/js/microbots.js must import "${microbotsImport}" to match the MicroMascot version in package.json.`);
}
const packageDir = path.join(root, "node_modules/@patternity/micromascot");
const exists = (p) => access(p).then(() => true, () => false);
if (!(await exists(packageDir))) throw new Error("MicroMascot is missing. Run npm ci before building.");
const pkg = JSON.parse(await readFile(path.join(packageDir, "package.json"), "utf8"));
if (pkg.version !== MICROMASCOT_VERSION) throw new Error(`@patternity/micromascot ${pkg.version} installed, ${MICROMASCOT_VERSION} expected. Run npm ci.`);
const vendorDir = out("assets/vendor", `micromascot-${MICROMASCOT_VERSION}`);
await mkdir(vendorDir, { recursive: true });
for (const file of await readdir(path.join(packageDir, "dist"))) {
  if (file.endsWith(".js") || file.endsWith(".js.map")) await copyFile(path.join(packageDir, "dist", file), path.join(vendorDir, file));
}
await copyFile(path.join(packageDir, "LICENSE"), path.join(vendorDir, "LICENSE"));
console.log(`vendor ${shown(vendorDir)}`);

// Short content hashes appended to asset URLs, so browsers never pair new pages with cached old styles.
const assetVersion = async (rel) => createHash("sha256").update(await readFile(path.join(root, rel))).digest("hex").slice(0, 10);
const assetVersions = {
  css: await assetVersion("assets/css/style.css"),
  js: await assetVersion("assets/js/main.js"),
  microbots: await assetVersion("assets/js/microbots.js"),
};

const config = await readJson("src/languages.json");
const layout = await readText("src/layout.html");
const languages = await Promise.all(
  config.languages.map(async (lang) => ({
    ...lang,
    strings: await readJson(`src/i18n/${lang.code}.json`),
    content: await readText(`src/content/${lang.code}.html`),
  })),
);

// Cookie-free page and PDF download counts. Empty string = analytics off.
const goatcounter = config.analytics?.goatcounter ?? "";
if (goatcounter && !/^https:\/\/[\w.-]+\/count$/.test(goatcounter)) {
  throw new Error(`src/languages.json: analytics.goatcounter must look like https://<code>.goatcounter.com/count, got "${goatcounter}"`);
}

const reference = languages.find((l) => l.code === config.default);
if (!reference) throw new Error(`Default language "${config.default}" is not listed`);
const referenceStructure = structureOf(reference.content);
let structureMismatch = false;
for (const lang of languages) {
  const s = structureOf(lang.content);
  for (const key of ["ids", "sections"]) {
    if (s[key] !== referenceStructure[key]) {
      structureMismatch = true;
      console.error(`src/content/${lang.code}.html: ${key} differ from ${reference.code}.html`);
    }
  }
}
if (structureMismatch) process.exit(1);

// Sections changed in the default language since each translation was last updated
// (src/translations.json, maintained with `npm run translations`).
const translationState = await readJson("src/translations.json");
const referenceHashes = sectionHashes(reference.content);

for (const lang of languages) {
  const depth = lang.path.split("/").filter(Boolean).length;
  const base = "../".repeat(depth);
  const outDir = out(lang.path);
  const pdfName = `dashabc-${lang.code}.pdf`;
  const t = prepareStrings(lang.strings);

  // Notices about the state of a translation. {issues_url}, {reference_url} and
  // {section_url} in these strings are filled in here.
  const referenceUrl = base + reference.path || "./";
  const fill = (text, extra = {}) =>
    text.replace(/\{(\w+)\}/g, (m, k) => ({ issues_url: `${config.repo_url}/issues`, reference_url: referenceUrl, ...extra })[k] ?? m);
  const needString = (key) => {
    const value = t.translation?.[key];
    if (!value) throw new Error(`src/i18n/${lang.code}.json: translation.${key} is required`);
    return value;
  };
  let content = lang.content.trim();
  let translationNotice = "";
  if (lang.code !== reference.code) {
    if (lang.draft) {
      const draft = fill(needString("draft_html"));
      // On screen the notice sits on the cover; in the PDF it opens page 2, where it does not crowd the cover layout.
      translationNotice = `<p class="cover-translation" role="note">${draft}</p>`;
      content = `<p class="translation-note print-only">${draft}</p>\n${content}`;
    }
    const outdated = outdatedSections(referenceHashes, translationState[lang.code]);
    if (outdated.length) {
      console.warn(`warn   ${lang.code}: outdated against ${reference.code}: ${outdated.join(", ")}`);
      const note = needString("outdated_html");
      for (const id of outdated) {
        content = content.replace(new RegExp(`(<section\\b[^>]*\\bid="${id}"[^>]*>)`), (open) =>
          `${open}\n<p class="translation-note" role="note">${fill(note, { section_url: `${referenceUrl}#${id}` })}</p>`);
      }
    }
  }

  const switcherItems = languages
    .map((other) => {
      const href = base + other.path || "./";
      const current = other.code === lang.code ? ' aria-current="page"' : "";
      return `<li><a href="${href}" hreflang="${other.code}" lang="${other.code}"${current}>${escapeHtml(other.strings.name)}</a></li>`;
    })
    .join("");
  const langSwitcher =
    `<details class="lang-switch">` +
    `<summary class="btn btn-ghost" aria-label="${t.ui.language}: ${t.name}">` +
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/></svg>` +
    `<span>${lang.code.toUpperCase()}</span></summary>` +
    `<ul>${switcherItems}</ul></details>`;

  // Credits: names and links are shared, role labels are translated.
  const credits = config.credits || [];
  const creditsHtml = credits
    .map((c) => {
      const role = t.credits?.[c.role];
      if (!role) throw new Error(`src/i18n/${lang.code}.json: no label for credits.${c.role}`);
      return `<span class="credit"><span class="credit-role">${role}:</span> <a href="${escapeHtml(c.url)}">${escapeHtml(c.name)}</a></span>`;
    })
    .join(" ");
  const authorMeta = escapeHtml(credits.filter((c) => c.author).map((c) => c.name).join(", "));

  const hreflangLinks = [
    ...languages.map((other) => `<link rel="alternate" hreflang="${other.code}" href="${config.site_url}${other.path}">`),
    `<link rel="alternate" hreflang="x-default" href="${config.site_url}${reference.path}">`,
  ].join("\n");

  const vars = {
    lang: lang.code,
    dir: t.dir,
    t,
    base,
    page_url: config.site_url + lang.path,
    repo_url: config.repo_url,
    pdf_href: `${base}downloads/${pdfName}`,
    og_image: `${config.site_url}assets/og/${lang.code}.png`,
    hreflang_links: hreflangLinks,
    lang_switcher: langSwitcher,
    credits_html: creditsHtml,
    asset_version: assetVersions,
    author_meta: authorMeta,
    analytics_goatcounter: escapeHtml(goatcounter),
    lang_css: languageCss(lang.strings),
    font_preload: lang.strings.font_preload
      ? `<link rel="preload" href="${base}assets/fonts/${escapeHtml(lang.strings.font_preload)}" as="font" type="font/woff2" crossorigin>`
      : "",
    translation_notice: translationNotice,
    content,
  };

  const page = render(layout, vars, `src/layout.html (${lang.code})`);
  await mkdir(outDir, { recursive: true });
  const pagePath = path.join(outDir, "index.html");
  await writeFile(pagePath, page);
  console.log(`page   ${shown(pagePath)}`);

  if (htmlOnly) continue;

  const pageUrl = pathToFileURL(pagePath).href;
  // CI runners do not allow Chrome's sandbox; local builds keep it.
  const sandbox = process.env.CI ? ["--no-sandbox"] : [];
  const run = (args) => execFileSync(chrome, ["--headless=new", "--disable-gpu", ...sandbox, "--virtual-time-budget=15000", ...args], { stdio: "ignore" });
  const ensure = async (file) => {
    if (!(await exists(file)) || (await stat(file)).size === 0) throw new Error(`Chrome did not produce ${shown(file)}`);
    console.log(`${file.endsWith(".pdf") ? "pdf  " : "image"}  ${shown(file)}`);
  };

  const pdfPath = out("downloads", pdfName);
  await mkdir(path.dirname(pdfPath), { recursive: true });
  run(["--no-pdf-header-footer", `--print-to-pdf=${pdfPath}`, `${pageUrl}?pdf`]);
  await ensure(pdfPath);

  const ogPath = out("assets/og", `${lang.code}.png`);
  await mkdir(path.dirname(ogPath), { recursive: true });
  run(["--hide-scrollbars", "--window-size=1200,630", `--screenshot=${ogPath}`, `${pageUrl}?og`]);
  await ensure(ogPath);
}
