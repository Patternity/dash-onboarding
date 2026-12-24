#!/usr/bin/env node
// Translation status against the default language.
//
// Usage:
//   node scripts/translations.mjs              list every language and its outdated sections
//   node scripts/translations.mjs mark <code>  record that <code> is up to date with the
//                                              default language (run after updating it)

import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sectionHashes, outdatedSections } from "./sections.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => readFile(path.join(root, rel), "utf8");
const statePath = path.join(root, "src/translations.json");

const config = JSON.parse(await read("src/languages.json"));
const state = JSON.parse(await read("src/translations.json"));
const reference = sectionHashes(await read(`src/content/${config.default}.html`));
const [command, ...codes] = process.argv.slice(2);

if (command === "mark") {
  if (!codes.length) throw new Error("Name at least one language code, e.g. mark es");
  for (const code of codes) {
    const lang = config.languages.find((l) => l.code === code);
    if (!lang || code === config.default) throw new Error(`"${code}" is not a translation listed in src/languages.json`);
    const own = Object.keys(sectionHashes(await read(`src/content/${code}.html`)));
    if (own.join() !== Object.keys(reference).join()) throw new Error(`src/content/${code}.html has different sections than ${config.default}.html`);
    state[code] = { ...reference };
    console.log(`${code}: marked up to date with ${config.default}`);
  }
  await writeFile(statePath, JSON.stringify(state, null, 2) + "\n");
} else if (command) {
  throw new Error(`Unknown command "${command}"`);
} else {
  for (const lang of config.languages) {
    if (lang.code === config.default) continue;
    const outdated = outdatedSections(reference, state[lang.code]);
    const kind = lang.draft ? "draft" : "reviewed";
    console.log(`${lang.code.padEnd(6)} ${kind.padEnd(9)} ${outdated.length ? `outdated: ${outdated.join(", ")}` : "up to date"}`);
  }
}
