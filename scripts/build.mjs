#!/usr/bin/env node
// Builds every language of the guide from src/ into static pages, then renders
// the PDF and the link preview image of each language with headless Chrome.
//
// Usage:
//   node scripts/build.mjs              pages, PDFs and preview images
//   node scripts/build.mjs --html-only  pages only
//   CHROME=chromium node scripts/build.mjs

import { readFile, writeFile, mkdir, readdir, copyFile, access } from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const htmlOnly = process.argv.includes("--html-only");
const chrome = process.env.CHROME || "google-chrome";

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
  return [
    `:root { --label-faq: ${cssString(t.labels.faq)}; }`,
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

// MicroMascot is installed from npm at a pinned version (see package.json and
// package-lock.json) and copied into the site, which has no bundler.
const MICROMASCOT_VERSION = "0.1.0";
const vendorDir = path.join(root, "assets/vendor", `micromascot-${MICROMASCOT_VERSION}`);
const packageDir = path.join(root, "node_modules/@patternity/micromascot");
const exists = (p) => access(p).then(() => true, () => false);
if (await exists(packageDir)) {
  const pkg = JSON.parse(await readFile(path.join(packageDir, "package.json"), "utf8"));
  if (pkg.version !== MICROMASCOT_VERSION) throw new Error(`@patternity/micromascot ${pkg.version} installed, ${MICROMASCOT_VERSION} expected. Run npm ci.`);
  await mkdir(vendorDir, { recursive: true });
  for (const file of await readdir(path.join(packageDir, "dist"))) {
    if (file.endsWith(".js") || file.endsWith(".js.map")) await copyFile(path.join(packageDir, "dist", file), path.join(vendorDir, file));
  }
  await copyFile(path.join(packageDir, "LICENSE"), path.join(vendorDir, "LICENSE"));
  console.log(`vendor assets/vendor/micromascot-${MICROMASCOT_VERSION}`);
} else if (!(await exists(path.join(vendorDir, "index.js")))) {
  throw new Error("MicroMascot is missing. Run npm ci before building.");
}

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

for (const lang of languages) {
  const depth = lang.path.split("/").filter(Boolean).length;
  const base = "../".repeat(depth);
  const outDir = path.join(root, lang.path);
  const pdfName = `dash-onboarding-${lang.code}.pdf`;
  const t = prepareStrings(lang.strings);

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
    lang_css: languageCss(lang.strings),
    content: lang.content.trim(),
  };

  const page = render(layout, vars, `src/layout.html (${lang.code})`);
  await mkdir(outDir, { recursive: true });
  const pagePath = path.join(outDir, "index.html");
  await writeFile(pagePath, page);
  console.log(`page   ${path.relative(root, pagePath)}`);

  if (htmlOnly) continue;

  const pageUrl = pathToFileURL(pagePath).href;
  const run = (args) => execFileSync(chrome, ["--headless=new", "--disable-gpu", "--virtual-time-budget=15000", ...args], { stdio: "ignore" });

  await mkdir(path.join(root, "downloads"), { recursive: true });
  run(["--no-pdf-header-footer", `--print-to-pdf=${path.join(root, "downloads", pdfName)}`, `${pageUrl}?pdf`]);
  console.log(`pdf    downloads/${pdfName}`);

  await mkdir(path.join(root, "assets/og"), { recursive: true });
  run(["--hide-scrollbars", "--window-size=1200,630", `--screenshot=${path.join(root, "assets/og", `${lang.code}.png`)}`, `${pageUrl}?og`]);
  console.log(`image  assets/og/${lang.code}.png`);
}
