#!/usr/bin/env node
// Fails when the built site contains anything that looks like a faucet secret:
// a private key in WIF form or a secret's variable name. The site needs only
// public values (the faucet API URL and the Turnstile site key).
//
//   node scripts/check-secrets.mjs [dist]
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const dir = path.resolve(process.argv[2] || "dist");
const patterns = [
  [/\b[c9][1-9A-HJ-NP-Za-km-z]{50,51}\b/, "testnet private key (WIF)"],
  [/\b[X7][1-9A-HJ-NP-Za-km-z]{50,51}\b/, "mainnet private key (WIF)"],
  [/HOT_WALLET_WIF|TURNSTILE_SECRET|ADMIN_TOKEN|CLOUDFLARE_API_TOKEN/, "secret variable name"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "PEM private key"],
];

async function* files(folder) {
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) yield* files(full);
    else if (/\.(html|js|mjs|css|json|txt|xml|map)$/.test(entry.name)) yield full;
  }
}

let found = 0;
for await (const file of files(dir)) {
  const text = await readFile(file, "utf8");
  for (const [pattern, label] of patterns) {
    const match = text.match(pattern);
    if (match) {
      found++;
      console.error(`${path.relative(dir, file)}: ${label}: ${match[0].slice(0, 6)}…`);
    }
  }
}
if (found) process.exit(1);
console.log(`no secrets found in ${path.relative(process.cwd(), dir) || "."}`);
