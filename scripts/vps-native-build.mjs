#!/usr/bin/env node
/**
 * Builds a pre-compiled Linux (glibc) native bundle of RepLog on your PC using a temporary
 * Debian bookworm Docker builder container, then exports `deploy-out/replog-native-bundle.tar.gz`.
 *
 * The target VPS needs ZERO Docker and ZERO npm build — only PostgreSQL 17, Node.js 24, and Caddy.
 *
 * Usage:
 *   npm run vps:native:build
 *   node scripts/vps-native-build.mjs --platform linux/arm64
 *   node scripts/vps-native-build.mjs --no-cache --out deploy-out/custom.tar.gz
 */

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEPLOY_ENV_FILE = path.join(ROOT_DIR, ".env.deploy");
const DEFAULT_OUT = path.join(ROOT_DIR, "deploy-out", "replog-native-bundle.tar.gz");
const BUILDER_IMAGE = "replog-native-builder:local";

function printHelp() {
  console.log(`RepLog Native Linux Bundle Builder (build on PC -> deploy to VPS without Docker)

Usage:
  npm run vps:native:build [-- options]
  node scripts/vps-native-build.mjs [options]

Options:
  --platform <arch>     Target VPS architecture: linux/amd64 (default) or linux/arm64
  --node-image <image>  Builder Node image (default: node:24-bookworm-slim; use node:22-bullseye-slim for Ubuntu 20.04)
  --out <path>          Output .tar.gz path (default: deploy-out/replog-native-bundle.tar.gz)
  --no-cache            Build without Docker layer cache
  -h, --help            Show this help message`);
}

function parseSimpleEnvFile(filePath) {
  const result = {};
  if (!existsSync(filePath)) return result;
  for (const rawLine of readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    result[key] = value;
  }
  return result;
}

function parseArgs(argv, fileEnv) {
  const opts = {
    platform: process.env.VPS_PLATFORM || fileEnv.VPS_PLATFORM || "linux/amd64",
    nodeImage: process.env.VPS_NODE_IMAGE || fileEnv.VPS_NODE_IMAGE || "node:24-bookworm-slim",
    out: DEFAULT_OUT,
    noCache: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      opts.help = true;
    } else if (arg === "--no-cache") {
      opts.noCache = true;
    } else if (arg === "--platform" && argv[i + 1]) {
      opts.platform = argv[++i];
    } else if (arg.startsWith("--platform=")) {
      opts.platform = arg.slice("--platform=".length);
    } else if (arg === "--node-image" && argv[i + 1]) {
      opts.nodeImage = argv[++i];
    } else if (arg.startsWith("--node-image=")) {
      opts.nodeImage = arg.slice("--node-image=".length);
    } else if (arg === "--out" && argv[i + 1]) {
      opts.out = path.resolve(ROOT_DIR, argv[++i]);
    } else if (arg.startsWith("--out=")) {
      opts.out = path.resolve(ROOT_DIR, arg.slice("--out=".length));
    } else {
      console.error(`Unknown option: ${arg}`);
      printHelp();
      process.exit(1);
    }
  }
  return opts;
}

function run(cmd, args, capture = false) {
  const res = spawnSync(cmd, args, {
    cwd: ROOT_DIR,
    stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit",
    encoding: "utf8",
  });
  if (res.error) {
    console.error(`Failed to run ${cmd}: ${res.error.message}`);
    process.exit(1);
  }
  if ((res.status ?? 1) !== 0) {
    if (capture && res.stderr) process.stderr.write(res.stderr);
    process.exit(res.status ?? 1);
  }
  return capture ? (res.stdout ?? "").trim() : "";
}

function main() {
  const fileEnv = parseSimpleEnvFile(DEPLOY_ENV_FILE);
  const opts = parseArgs(process.argv.slice(2), fileEnv);
  if (opts.help) {
    printHelp();
    return;
  }

  let gitCommit = "unknown";
  const gitRes = spawnSync("git", ["rev-parse", "--short", "HEAD"], { cwd: ROOT_DIR, encoding: "utf8" });
  if (gitRes.status === 0 && gitRes.stdout.trim()) {
    gitCommit = gitRes.stdout.trim();
  }

  mkdirSync(path.dirname(opts.out), { recursive: true });

  console.log(`==> Building Linux native bundle (${opts.platform}, ${opts.nodeImage}, commit ${gitCommit})...`);
  const buildArgs = [
    "build",
    "--platform",
    opts.platform,
    "-f",
    "docker/native-builder/Dockerfile",
    "--build-arg",
    `NODE_IMAGE=${opts.nodeImage}`,
    "--build-arg",
    `GIT_COMMIT=${gitCommit}`,
    "-t",
    BUILDER_IMAGE,
  ];
  if (opts.noCache) buildArgs.push("--no-cache");
  buildArgs.push(".");
  run("docker", buildArgs);

  console.log(`==> Extracting bundle archive to ${path.relative(ROOT_DIR, opts.out)}...`);
  const containerId = run("docker", ["create", "--platform", opts.platform, BUILDER_IMAGE, "true"], true);
  try {
    run("docker", ["cp", `${containerId}:/out/replog-native-bundle.tar.gz`, opts.out]);
  } finally {
    spawnSync("docker", ["rm", "-f", containerId], { stdio: "ignore" });
  }

  const sizeMb = (statSync(opts.out).size / (1024 * 1024)).toFixed(2);
  console.log(`\n[OK] Native Linux bundle ready: ${opts.out} (${sizeMb} MB)`);
  console.log(`     Target platform: ${opts.platform}`);
  console.log(`     Next step:       npm run vps:native:deploy`);
}

main();
