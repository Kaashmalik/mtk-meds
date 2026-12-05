#!/usr/bin/env node
// Initial-JS budget for a built Next.js app (Roadmap Phase 1: initial POS JS ≤ 200 KB gzip).
// "Initial JS" = every <script src> in the prerendered HTML of the route, gzipped. Run after `next build`.
// usage: node scripts/bundle-budget.mjs <app dir> <budget KB> [route html, default index.html]
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const [appDir, budgetArg, route = "index.html"] = process.argv.slice(2);
if (!appDir || !budgetArg) {
  console.error("usage: node scripts/bundle-budget.mjs <app dir> <budget KB> [route html]");
  process.exit(2);
}
const next = join(appDir, ".next");
const htmlPath = join(next, "server", "app", route);
if (!existsSync(htmlPath)) {
  console.error(`No prerendered HTML at ${htmlPath}. Build the app first, or pass the route's .html file.`);
  process.exit(2);
}
const html = readFileSync(htmlPath, "utf8");
// noModule scripts (legacy polyfills) are skipped by every browser we certify, so they are not counted.
const srcs = [...new Set([...html.matchAll(/<script([^>]*)>/g)]
  .filter((m) => !/\bnomodule\b/i.test(m[1]))
  .map((m) => /src="\/_next\/([^"?]+)/.exec(m[1])?.[1])
  .filter(Boolean))];
let total = 0;
for (const src of srcs) {
  const bytes = gzipSync(readFileSync(join(next, src)), { level: 9 }).length;
  total += bytes;
  console.log(`${(bytes / 1024).toFixed(1).padStart(7)} KB  ${src}`);
}
const kb = total / 1024;
const budget = Number(budgetArg);
console.log(`${kb.toFixed(1).padStart(7)} KB  total initial JS (gzip) for ${route}; budget ${budget} KB`);
if (kb > budget) {
  console.error(`Over budget by ${(kb - budget).toFixed(1)} KB.`);
  process.exit(1);
}
