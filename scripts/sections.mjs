// Section fingerprints of a content file, used to tell which translated
// sections are older than the default language they were translated from.

import { createHash } from "node:crypto";

const SECTION = /<section\b[^>]*\bid="([^"]+)"[\s\S]*?<\/section>/g;

// Whitespace changes do not make a translation outdated.
const normalize = (html) => html.replace(/\s+/g, " ").trim();

export function sectionHashes(html) {
  const hashes = {};
  for (const [whole, id] of html.matchAll(SECTION)) {
    hashes[id] = createHash("sha256").update(normalize(whole)).digest("hex").slice(0, 12);
  }
  return hashes;
}

// Section ids whose fingerprint in the default language differs from the one
// recorded when the translation was last brought up to date.
export function outdatedSections(referenceHashes, recorded = {}) {
  return Object.keys(referenceHashes).filter((id) => recorded[id] !== referenceHashes[id]);
}
