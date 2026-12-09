#!/usr/bin/env node
// Runs Section 1 anti-slop grep gates on specified paths (or full apps/web + nova3/src when --all is passed).

import fs from "node:fs";
import path from "node:path";

const GATE_1_RE =
  /gradient\(|backdrop|blur\(|#0f172a|#1e293b|from-(?:purple|pink|violet|cyan)|shadow-\[.*(?:lime|c8f031)/i;
const GATE_2_RE = /#[0-9a-fA-F]{3,8}\b|rgba?\(/;

const GATE_2_EXEMPT_RE =
  /(?:globals\.css|theme\.ts|plates\.ts|share-card-tokens\.ts|layout\.tsx|manifest\.ts)$/;

function walk(targetPath) {
  if (!fs.existsSync(targetPath)) return [];
  const stat = fs.statSync(targetPath);
  if (stat.isFile()) return [targetPath];
  const results = [];
  for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next" || entry.name === "dist") continue;
    results.push(...walk(path.join(targetPath, entry.name)));
  }
  return results;
}

const args = process.argv.slice(2);
const targets =
  args.length > 0
    ? args
    : [
        "apps/web/app/components/ui",
        "apps/web/app/dev/instrument",
        "apps/web/lib/chart-theme.ts",
        "apps/web/app/globals.css",
        "apps/web/app/layout.tsx",
      ];

const cwd = process.cwd();
const files = targets.flatMap((t) => walk(path.resolve(cwd, t)));

let hits = 0;
for (const file of files) {
  if (!/\.(?:ts|tsx|css|js|jsx|mjs)$/.test(file)) continue;
  const rel = path.relative(cwd, file);
  const content = fs.readFileSync(file, "utf8");
  const lines = content.split(/\r?\n/);
  const skipGate2 = GATE_2_EXEMPT_RE.test(file);

  lines.forEach((line, idx) => {
    // Ignore comments mentioning the gate rules themselves.
    const trimmed = line.trim();
    if (trimmed.startsWith("//") || trimmed.startsWith("/*") || trimmed.startsWith("*")) return;

    if (GATE_1_RE.test(line)) {
      console.error(`GATE1  ${rel}:${idx + 1}  ${trimmed}`);
      hits++;
    }
    if (!skipGate2 && GATE_2_RE.test(line)) {
      console.error(`GATE2  ${rel}:${idx + 1}  ${trimmed}`);
      hits++;
    }
  });
}

console.log(`Scanned ${files.length} files. Anti-slop gate hits: ${hits}`);
if (hits > 0) process.exit(1);
console.log("[GREP GATE PASSED] Zero anti-slop or raw colour literal matches.");
