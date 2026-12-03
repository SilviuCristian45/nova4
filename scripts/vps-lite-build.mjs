#!/usr/bin/env node
/**
 * Builds RepLog locally on your PC (ZERO Docker required) and packages a lightweight,
 * self-contained Linux production bundle (`deploy-out/replog-lite-bundle.tar.gz`)
 * ready to extract on a low-RAM VPS (e.g. 952 MiB RAM + Swap) with zero building
 * and zero `npm install` on the VPS.
 *
 * Streams files directly into POSIX tar+gzip with zero temp-directory copies (fast on Windows).
 *
 * Usage:
 *   npm run vps:lite:build
 *   node scripts/vps-lite-build.mjs --services web
 *   node scripts/vps-lite-build.mjs --skip-build
 *   node scripts/vps-lite-build.mjs --output deploy-out/custom.tar.gz
 */

import { spawnSync } from "node:child_process";
import {
  createWriteStream,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createGzip } from "node:zlib";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_OUTPUT = path.join(ROOT_DIR, "deploy-out", "replog-lite-bundle.tar.gz");
const VALID_SERVICES = new Set(["api", "web"]);

function printHelp() {
  console.log(`RepLog Lightweight Native VPS Builder (Zero Docker)

Usage:
  npm run vps:lite:build [-- options]
  node scripts/vps-lite-build.mjs [options]

Options:
  --services <list>     Comma-separated services to bundle: api,web (default: api,web)
  --output <path>       Output archive path (default: deploy-out/replog-lite-bundle.tar.gz)
  --cache-mb <mb>       Next.js in-memory cache cap in MiB (default: 16)
  --skip-build          Skip npm build steps and package existing local build outputs
  -h, --help            Show this help message`);
}

export function parseArgs(argv) {
  const opts = {
    services: ["api", "web"],
    output: DEFAULT_OUTPUT,
    cacheMb: "16",
    skipBuild: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      opts.help = true;
    } else if (arg === "--skip-build") {
      opts.skipBuild = true;
    } else if (arg === "--services" && argv[i + 1]) {
      opts.services = argv[++i]
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (arg.startsWith("--services=")) {
      opts.services = arg
        .slice("--services=".length)
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (arg === "--output" && argv[i + 1]) {
      opts.output = argv[++i];
    } else if (arg.startsWith("--output=")) {
      opts.output = arg.slice("--output=".length);
    } else if (arg === "--cache-mb" && argv[i + 1]) {
      opts.cacheMb = argv[++i];
    } else if (arg.startsWith("--cache-mb=")) {
      opts.cacheMb = arg.slice("--cache-mb=".length);
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  for (const svc of opts.services) {
    if (!VALID_SERVICES.has(svc)) {
      throw new Error(`Invalid service "${svc}". Allowed: api, web`);
    }
  }
  if (opts.services.length === 0) {
    throw new Error("At least one service (api, web) must be specified.");
  }

  if (!path.isAbsolute(opts.output)) {
    opts.output = path.resolve(ROOT_DIR, opts.output);
  }

  return opts;
}

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KiB", "MiB", "GiB"];
  let value = bytes / 1024;
  let idx = 0;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  return `${value.toFixed(1)} ${units[idx]}`;
}

/**
 * Walks npm package-lock.json `packages` using Node's exact ancestor `node_modules`
 * lookup order to collect strictly production packages needed by `@replog/api` and
 * `@replog/shared`, excluding devDependencies, non-Linux optional deps, and workspace links.
 */
export function resolveApiProdPackages(lockPackages, rootWorkspaces = ["apps/api", "packages/shared"]) {
  function resolveDep(fromKey, depName) {
    const parts = fromKey ? fromKey.split("/") : [];
    for (let i = parts.length; i >= 0; i -= 1) {
      if (i > 0 && parts[i - 1] === "node_modules") continue;
      const prefix = parts.slice(0, i).join("/");
      const candidate = prefix ? `${prefix}/node_modules/${depName}` : `node_modules/${depName}`;
      if (lockPackages[candidate]) return candidate;
    }
    return null;
  }

  const visited = new Set();
  const queue = [...rootWorkspaces];
  const required = new Set();

  while (queue.length > 0) {
    const current = queue.shift();
    if (visited.has(current)) continue;
    visited.add(current);

    const entry = lockPackages[current];
    if (!entry) continue;

    const directDeps = {
      ...(entry.dependencies || {}),
      ...(entry.optionalDependencies || {}),
    };

    for (const depName of Object.keys(directDeps)) {
      const target = resolveDep(current, depName);
      if (!target) continue;
      const targetEntry = lockPackages[target];
      if (targetEntry.link && targetEntry.resolved) {
        queue.push(targetEntry.resolved);
        continue;
      }
      if (Array.isArray(targetEntry.os) && !targetEntry.os.includes("linux")) {
        continue;
      }
      required.add(target);
      queue.push(target);
    }

    const peerDeps = entry.peerDependencies || {};
    const peerMeta = entry.peerDependenciesMeta || {};
    for (const depName of Object.keys(peerDeps)) {
      const target = resolveDep(current, depName);
      if (!target) continue;
      const targetEntry = lockPackages[target];
      if (targetEntry.link && targetEntry.resolved) {
        queue.push(targetEntry.resolved);
        continue;
      }
      if (Array.isArray(targetEntry.os) && !targetEntry.os.includes("linux")) {
        continue;
      }
      const isOptionalPeer = Boolean(peerMeta[depName]?.optional);
      if (targetEntry.dev || (isOptionalPeer && targetEntry.devOptional)) {
        continue;
      }
      if (isOptionalPeer && (depName === "ts-node" || depName.startsWith("@types/"))) {
        continue;
      }
      required.add(target);
      queue.push(target);
    }
  }

  return Array.from(required).sort();
}

export function normalizeRequiredServerFiles(rawJson, targetWebDir = "/opt/replog/current/web") {
  const data = JSON.parse(rawJson);
  data.appDir = `${targetWebDir}/apps/web`;
  if (typeof data.relativeAppDir === "string") {
    data.relativeAppDir = data.relativeAppDir.replaceAll("\\", "/");
  }
  if (Array.isArray(data.files)) {
    data.files = data.files.map((f) => (typeof f === "string" ? f.replaceAll("\\", "/") : f));
  }
  if (data.config && typeof data.config === "object") {
    if ("outputFileTracingRoot" in data.config) {
      data.config.outputFileTracingRoot = targetWebDir;
    }
    if (data.config.turbopack && typeof data.config.turbopack === "object") {
      data.config.turbopack.root = targetWebDir;
    }
  }
  return `${JSON.stringify(data, null, 2)}\n`;
}

export function normalizeStandaloneServerJs(rawJs, targetWebDir = "/opt/replog/current/web") {
  let content = rawJs.replace(/\r\n/g, "\n");
  const marker = "const nextConfig = ";
  const startIdx = content.indexOf(marker);
  if (startIdx !== -1) {
    const jsonStart = startIdx + marker.length;
    const lineEnd = content.indexOf("\n", jsonStart);
    if (lineEnd !== -1) {
      const rawJson = content.slice(jsonStart, lineEnd).trim().replace(/;$/, "");
      try {
        const parsed = JSON.parse(rawJson);
        if ("outputFileTracingRoot" in parsed) {
          parsed.outputFileTracingRoot = targetWebDir;
        }
        if (parsed.turbopack && typeof parsed.turbopack === "object") {
          parsed.turbopack.root = targetWebDir;
        }
        content = `${content.slice(0, jsonStart)}${JSON.stringify(parsed)}${content.slice(lineEnd)}`;
      } catch {
        // Keep original server.js if Next.js format changed unexpectedly.
      }
    }
  }
  return content;
}

/**
 * In-place disk normalizer (useful for standalone directories or tests).
 */
export function normalizeStandaloneForLinux(webRoot, targetWebDir = "/opt/replog/current/web") {
  for (const relRemove of [path.join("node_modules", "@img"), path.join("node_modules", "sharp")]) {
    const full = path.join(webRoot, relRemove);
    if (existsSync(full)) {
      rmSync(full, { recursive: true, force: true });
    }
  }

  const reqFilesPath = path.join(webRoot, "apps", "web", ".next", "required-server-files.json");
  if (existsSync(reqFilesPath)) {
    writeFileSync(reqFilesPath, normalizeRequiredServerFiles(readFileSync(reqFilesPath, "utf8"), targetWebDir));
  }

  const serverJsPath = path.join(webRoot, "apps", "web", "server.js");
  if (existsSync(serverJsPath)) {
    writeFileSync(serverJsPath, normalizeStandaloneServerJs(readFileSync(serverJsPath, "utf8"), targetWebDir));
  }
}

// ---------------------------------------------------------------------------
// Virtual Tar Entry Collector (streams directly from repo -> .tar.gz)
// ---------------------------------------------------------------------------
function addParentDirs(entryMap, relPosix, mtime) {
  const parts = relPosix.replace(/\/$/, "").split("/");
  for (let i = 1; i < parts.length; i += 1) {
    const dirPath = `${parts.slice(0, i).join("/")}/`;
    if (!entryMap.has(dirPath)) {
      entryMap.set(dirPath, { type: "dir", relPosix: dirPath, mtime });
    }
  }
}

function addVirtualFile(entryMap, relPosix, content, mtime = Date.now()) {
  const normalized = relPosix.replace(/^\/+/, "");
  const buf = Buffer.isBuffer(content) ? content : Buffer.from(content, "utf8");
  addParentDirs(entryMap, normalized, mtime);
  entryMap.set(normalized, { type: "buffer", relPosix: normalized, buffer: buf, mtime });
}

function addDiskFile(entryMap, srcFile, destPosix) {
  const normalized = destPosix.replace(/^\/+/, "");
  const st = statSync(srcFile);
  addParentDirs(entryMap, normalized, st.mtimeMs);
  entryMap.set(normalized, { type: "file", relPosix: normalized, fullPath: srcFile, size: st.size, mtime: st.mtimeMs });
}

function addDiskDir(entryMap, srcDir, destPrefix, { skipDirNames = new Set(), skipRelPrefixes = [] } = {}) {
  const cleanPrefix = destPrefix.replace(/^\/+|\/+$/g, "");

  function walk(curSrc, curRel) {
    const entries = readdirSync(curSrc, { withFileTypes: true });
    for (const entry of entries) {
      const childRel = curRel ? `${curRel}/${entry.name}` : entry.name;
      if (skipRelPrefixes.some((p) => childRel === p || childRel.startsWith(`${p}/`))) {
        continue;
      }

      const fullSrc = path.join(curSrc, entry.name);
      const destPosix = cleanPrefix ? `${cleanPrefix}/${childRel}` : childRel;

      let isDir = entry.isDirectory();
      let isFile = entry.isFile();
      let st = null;

      if (entry.isSymbolicLink()) {
        try {
          st = statSync(fullSrc);
          isDir = st.isDirectory();
          isFile = st.isFile();
        } catch {
          continue;
        }
      }

      if (isDir) {
        if (skipDirNames.has(entry.name)) continue;
        walk(fullSrc, childRel);
      } else if (isFile) {
        st = st || lstatSync(fullSrc);
        addParentDirs(entryMap, destPosix, st.mtimeMs);
        entryMap.set(destPosix, {
          type: "file",
          relPosix: destPosix,
          fullPath: fullSrc,
          size: st.size,
          mtime: st.mtimeMs,
        });
      }
    }
  }

  walk(srcDir, "");
}

function collectApiEntries(entryMap) {
  const apiDist = path.join(ROOT_DIR, "apps", "api", "dist");
  const sharedDist = path.join(ROOT_DIR, "packages", "shared", "dist");
  if (!existsSync(path.join(apiDist, "main.js"))) {
    throw new Error("apps/api/dist/main.js not found. Run without --skip-build first.");
  }
  if (!existsSync(path.join(sharedDist, "index.js"))) {
    throw new Error("packages/shared/dist/index.js not found. Run without --skip-build first.");
  }

  const rootPkg = JSON.parse(readFileSync(path.join(ROOT_DIR, "package.json"), "utf8"));
  addVirtualFile(
    entryMap,
    "api/package.json",
    `${JSON.stringify({ name: rootPkg.name, version: rootPkg.version, private: true }, null, 2)}\n`,
  );

  addDiskFile(entryMap, path.join(ROOT_DIR, "apps", "api", "package.json"), "api/apps/api/package.json");
  addDiskDir(entryMap, apiDist, "api/apps/api/dist");

  addDiskFile(entryMap, path.join(ROOT_DIR, "packages", "shared", "package.json"), "api/packages/shared/package.json");
  addDiskDir(entryMap, sharedDist, "api/packages/shared/dist");

  // Materialize `@replog/shared` as a real directory inside node_modules (portable Windows -> Linux).
  addDiskFile(
    entryMap,
    path.join(ROOT_DIR, "packages", "shared", "package.json"),
    "api/node_modules/@replog/shared/package.json",
  );
  addDiskDir(entryMap, sharedDist, "api/node_modules/@replog/shared/dist");

  const lockfile = JSON.parse(readFileSync(path.join(ROOT_DIR, "package-lock.json"), "utf8"));
  const prodPkgDirs = resolveApiProdPackages(lockfile.packages || {});

  let pkgCount = 0;
  const skipNested = new Set(["node_modules", ".git"]);
  for (const relPkgDir of prodPkgDirs) {
    const srcPkgDir = path.join(ROOT_DIR, ...relPkgDir.split("/"));
    if (!existsSync(srcPkgDir)) {
      const lockEntry = lockfile.packages?.[relPkgDir];
      if (lockEntry?.optional) continue;
      throw new Error(`Required production package missing locally: ${relPkgDir}. Run \`npm ci\` first.`);
    }
    addDiskDir(entryMap, srcPkgDir, `api/${relPkgDir}`, { skipDirNames: skipNested });
    pkgCount += 1;
  }

  console.log(`  [api] Indexed compiled API + @replog/shared + ${pkgCount} prod packages (zero devDeps)`);
}

function collectWebEntries(entryMap, targetWebDir = "/opt/replog/current/web") {
  const standaloneDir = path.join(ROOT_DIR, "apps", "web", ".next", "standalone");
  const staticDir = path.join(ROOT_DIR, "apps", "web", ".next", "static");
  const publicDir = path.join(ROOT_DIR, "apps", "web", "public");

  if (!existsSync(path.join(standaloneDir, "apps", "web", "server.js"))) {
    throw new Error("apps/web/.next/standalone/apps/web/server.js not found. Run without --skip-build first.");
  }

  addDiskDir(entryMap, standaloneDir, "web", {
    skipDirNames: new Set([".git"]),
    skipRelPrefixes: [
      "node_modules/@img",
      "node_modules/sharp",
      "apps/web/.next/static",
      "apps/web/public",
    ],
  });

  addDiskDir(entryMap, staticDir, "web/apps/web/.next/static");
  addDiskDir(entryMap, publicDir, "web/apps/web/public");

  // Override manifests/server.js in memory with Linux-normalized versions.
  const reqFilesSrc = path.join(standaloneDir, "apps", "web", ".next", "required-server-files.json");
  if (existsSync(reqFilesSrc)) {
    addVirtualFile(
      entryMap,
      "web/apps/web/.next/required-server-files.json",
      normalizeRequiredServerFiles(readFileSync(reqFilesSrc, "utf8"), targetWebDir),
    );
  }

  const serverJsSrc = path.join(standaloneDir, "apps", "web", "server.js");
  addVirtualFile(
    entryMap,
    "web/apps/web/server.js",
    normalizeStandaloneServerJs(readFileSync(serverJsSrc, "utf8"), targetWebDir),
  );

  console.log("  [web] Indexed Next.js standalone + static + public (Linux-normalized, sharp stripped)");
}

// ---------------------------------------------------------------------------
// Pure Node.js POSIX tar (ustar + PAX for long paths) + gzip writer
// ---------------------------------------------------------------------------
function encodeOctal(value, length) {
  const oct = value.toString(8).padStart(length - 1, "0");
  return `${oct.slice(-(length - 1))}\0`;
}

function createTarHeader({ name, size, mode, typeflag, mtime }) {
  const header = Buffer.alloc(512, 0);
  const nameBuf = Buffer.from(name, "utf8");
  nameBuf.copy(header, 0, 0, Math.min(nameBuf.length, 100));
  header.write(encodeOctal(mode, 8), 100, 8, "ascii");
  header.write(encodeOctal(0, 8), 108, 8, "ascii");
  header.write(encodeOctal(0, 8), 116, 8, "ascii");
  header.write(encodeOctal(size, 12), 124, 12, "ascii");
  header.write(encodeOctal(Math.floor(mtime / 1000), 12), 136, 12, "ascii");
  header.fill(0x20, 148, 156);
  header.write(typeflag, 156, 1, "ascii");
  header.write("ustar\0", 257, 6, "ascii");
  header.write("00", 263, 2, "ascii");

  let checksum = 0;
  for (let i = 0; i < 512; i += 1) {
    checksum += header[i];
  }
  header.write(`${checksum.toString(8).padStart(6, "0")}\0 `, 148, 8, "ascii");
  return header;
}

function createPaxPathRecord(posixPath) {
  const keyVal = ` path=${posixPath}\n`;
  let len = Buffer.byteLength(keyVal, "utf8") + 1;
  while (true) {
    const candidate = `${len}${keyVal}`;
    const byteLen = Buffer.byteLength(candidate, "utf8");
    if (byteLen === len) {
      return Buffer.from(candidate, "utf8");
    }
    len = byteLen;
  }
}

function* generateTarChunks(sorted) {
  const BATCH_BYTES = 256 * 1024;
  let batch = [];
  let batchBytes = 0;

  function push(buf) {
    if (buf.length === 0) return null;
    batch.push(buf);
    batchBytes += buf.length;
    if (batchBytes >= BATCH_BYTES) {
      const out = Buffer.concat(batch, batchBytes);
      batch = [];
      batchBytes = 0;
      return out;
    }
    return null;
  }

  for (const item of sorted) {
    const pathBytes = Buffer.byteLength(item.relPosix, "utf8");
    if (pathBytes > 100) {
      const paxData = createPaxPathRecord(item.relPosix);
      let chunk = push(
        createTarHeader({
          name: `PaxHeader/${path.posix.basename(item.relPosix)}`.slice(0, 99),
          size: paxData.length,
          mode: 0o644,
          typeflag: "x",
          mtime: item.mtime,
        }),
      );
      if (chunk) yield chunk;
      chunk = push(paxData);
      if (chunk) yield chunk;
      const paxPad = (512 - (paxData.length % 512)) % 512;
      if (paxPad > 0) {
        chunk = push(Buffer.alloc(paxPad, 0));
        if (chunk) yield chunk;
      }
    }

    if (item.type === "dir") {
      const chunk = push(
        createTarHeader({
          name: item.relPosix.slice(0, 100),
          size: 0,
          mode: 0o755,
          typeflag: "5",
          mtime: item.mtime,
        }),
      );
      if (chunk) yield chunk;
    } else {
      const content = item.type === "buffer" ? item.buffer : readFileSync(item.fullPath);
      const isExec = item.relPosix.endsWith(".sh") || item.relPosix.includes("/.bin/");
      let chunk = push(
        createTarHeader({
          name: item.relPosix.slice(0, 100),
          size: content.length,
          mode: isExec ? 0o755 : 0o644,
          typeflag: "0",
          mtime: item.mtime,
        }),
      );
      if (chunk) yield chunk;
      if (content.length > 0) {
        chunk = push(content);
        if (chunk) yield chunk;
        const pad = (512 - (content.length % 512)) % 512;
        if (pad > 0) {
          chunk = push(Buffer.alloc(pad, 0));
          if (chunk) yield chunk;
        }
      }
    }
  }

  batch.push(Buffer.alloc(1024, 0));
  batchBytes += 1024;
  yield Buffer.concat(batch, batchBytes);
}

export async function writeTarGzFromEntries(entries, outputFile) {
  mkdirSync(path.dirname(outputFile), { recursive: true });
  const tmpFile = `${outputFile}.tmp`;
  const sorted = [...entries].sort((a, b) => a.relPosix.localeCompare(b.relPosix));

  try {
    await pipeline(
      Readable.from(generateTarChunks(sorted), { objectMode: false }),
      createGzip({ level: 6 }),
      createWriteStream(tmpFile),
    );
    renameSync(tmpFile, outputFile);
  } catch (err) {
    if (existsSync(tmpFile)) {
      try {
        unlinkSync(tmpFile);
      } catch {
        // ignore cleanup error
      }
    }
    throw err;
  }

  return { entryCount: sorted.length };
}

export async function writeTarGzFromDir(sourceDir, outputFile) {
  const entryMap = new Map();
  addDiskDir(entryMap, sourceDir, "");
  return writeTarGzFromEntries(entryMap.values(), outputFile);
}

function runNpmScript(scriptName, extraEnv = {}) {
  const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
  const result = spawnSync(npmCmd, ["run", scriptName], {
    cwd: ROOT_DIR,
    env: { ...process.env, ...extraEnv },
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (result.error) {
    throw new Error(`Failed to execute npm run ${scriptName}: ${result.error.message}`);
  }
  if ((result.status ?? 1) !== 0) {
    process.exit(result.status ?? 1);
  }
}

function readGitInfo() {
  const run = (args) => {
    const res = spawnSync("git", args, { cwd: ROOT_DIR, encoding: "utf8" });
    return res.status === 0 ? res.stdout.trim() : "unknown";
  };
  return {
    commit: run(["rev-parse", "--short", "HEAD"]),
    branch: run(["rev-parse", "--abbrev-ref", "HEAD"]),
  };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }

  const startedAt = Date.now();
  const buildApi = opts.services.includes("api");
  const buildWeb = opts.services.includes("web");

  if (!opts.skipBuild) {
    console.log(`\n[1/3] Building locally (zero Docker): shared${buildApi ? " + api" : ""}${buildWeb ? " + web" : ""}...`);
    runNpmScript("build:shared");
    if (buildApi) {
      runNpmScript("build:api");
    }
    if (buildWeb) {
      runNpmScript("build:web", {
        INTERNAL_API_URL: "http://127.0.0.1:4000",
        NEXT_TELEMETRY_DISABLED: "1",
        NEXT_CACHE_MAX_MEMORY_MB: opts.cacheMb,
      });
    }
  } else {
    console.log(`\n[1/3] Skipping build (--skip-build); indexing existing local outputs (${opts.services.join(", ")})...`);
  }

  console.log("\n[2/3] Indexing portable Linux production files (zero temp copies)...");
  const entryMap = new Map();
  if (buildApi) collectApiEntries(entryMap);
  if (buildWeb) collectWebEntries(entryMap);

  const git = readGitInfo();
  const meta = {
    format: "replog-native-lite-v1",
    builtAt: new Date().toISOString(),
    nodeVersion: process.version,
    services: opts.services,
    git,
  };
  addVirtualFile(entryMap, "meta.json", `${JSON.stringify(meta, null, 2)}\n`);

  console.log(`\n[3/3] Streaming ${entryMap.size} entries -> ${path.relative(ROOT_DIR, opts.output)}...`);
  const { entryCount } = await writeTarGzFromEntries(entryMap.values(), opts.output);
  const size = statSync(opts.output).size;
  const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);

  console.log("");
  console.log(`Done in ${elapsedSec}s (${entryCount} entries).`);
  console.log(`Bundle: ${path.relative(ROOT_DIR, opts.output)} (${formatBytes(size)})`);
  console.log("Next:   npm run vps:lite:deploy");
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error(`\nBuild/package failed: ${err.message}`);
    process.exit(1);
  });
}
