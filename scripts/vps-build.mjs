#!/usr/bin/env node
/**
 * Builds the RepLog production Docker images (`replog-api:latest`, `replog-web:latest`)
 * locally on your PC and exports them to a single archive ready for `docker load` on a VPS.
 *
 * Usage:
 *   node scripts/vps-build.mjs
 *   node scripts/vps-build.mjs --no-gzip
 *   node scripts/vps-build.mjs --no-cache
 *   node scripts/vps-build.mjs --platform linux/amd64
 *   node scripts/vps-build.mjs --services api
 *   node scripts/vps-build.mjs --output deploy-out/custom.tar.gz
 *   node scripts/vps-build.mjs --skip-build
 */

import { spawn, spawnSync } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, renameSync, statSync, unlinkSync } from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { createGzip } from "node:zlib";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_OUT_DIR = path.join(ROOT_DIR, "deploy-out");

const SERVICE_IMAGES = {
  api: "replog-api:latest",
  web: "replog-web:latest",
};

function printHelp() {
  console.log(`RepLog VPS Image Builder (local build + docker save)

Usage:
  npm run vps:build [-- options]
  node scripts/vps-build.mjs [options]

Options:
  --platform <arch>     Target platform for docker build (default: linux/amd64)
  --services <list>     Comma-separated services to build/export: api,web (default: api,web)
  --output <path>       Output archive path (default: deploy-out/replog-images.tar.gz or .tar)
  --no-gzip             Write uncompressed .tar instead of .tar.gz
  --no-cache            Pass --no-cache to docker compose build
  --skip-build          Skip docker compose build and only export existing local images
  -h, --help            Show this help message`);
}

function parseArgs(argv) {
  const opts = {
    platform: process.env.VPS_PLATFORM || "linux/amd64",
    services: ["api", "web"],
    output: null,
    gzip: true,
    noCache: false,
    skipBuild: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      opts.help = true;
    } else if (arg === "--no-gzip") {
      opts.gzip = false;
    } else if (arg === "--no-cache") {
      opts.noCache = true;
    } else if (arg === "--skip-build") {
      opts.skipBuild = true;
    } else if (arg === "--platform" && argv[i + 1]) {
      opts.platform = argv[++i];
    } else if (arg.startsWith("--platform=")) {
      opts.platform = arg.slice("--platform=".length);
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
    } else {
      console.error(`Unknown option: ${arg}`);
      printHelp();
      process.exit(1);
    }
  }

  for (const svc of opts.services) {
    if (!SERVICE_IMAGES[svc]) {
      console.error(`Invalid service "${svc}". Allowed: ${Object.keys(SERVICE_IMAGES).join(", ")}`);
      process.exit(1);
    }
  }
  if (opts.services.length === 0) {
    console.error("At least one service (api, web) must be specified.");
    process.exit(1);
  }

  if (!opts.output) {
    const filename = opts.gzip ? "replog-images.tar.gz" : "replog-images.tar";
    opts.output = path.join(DEFAULT_OUT_DIR, filename);
  } else if (!path.isAbsolute(opts.output)) {
    opts.output = path.resolve(ROOT_DIR, opts.output);
  }

  return opts;
}

function formatBytes(bytes) {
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

function buildComposeEnv(platform) {
  // Placeholder values allow `docker compose build` to parse docker-compose.yml even when
  // no production `.env` exists on the developer machine. None of these are baked into images.
  return {
    ...process.env,
    DOCKER_DEFAULT_PLATFORM: platform,
    DOMAIN: process.env.DOMAIN || "build.local",
    POSTGRES_PASSWORD: process.env.POSTGRES_PASSWORD || "build-placeholder",
    JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET || "build-placeholder",
    MINIO_ROOT_USER: process.env.MINIO_ROOT_USER || "build-placeholder",
    MINIO_ROOT_PASSWORD: process.env.MINIO_ROOT_PASSWORD || "build-placeholder",
  };
}

function runDockerBuild(services, { platform, noCache }) {
  const args = [
    "compose",
    "-f",
    path.join(ROOT_DIR, "docker-compose.yml"),
    "-f",
    path.join(ROOT_DIR, "docker-compose.override.yml"),
    "build",
  ];
  if (noCache) args.push("--no-cache");
  args.push(...services);

  console.log(`\n[1/2] Building images (${services.join(", ")}) for ${platform}...`);
  const result = spawnSync("docker", args, {
    cwd: ROOT_DIR,
    env: buildComposeEnv(platform),
    stdio: "inherit",
  });

  if (result.error) {
    console.error(`Failed to invoke docker: ${result.error.message}`);
    process.exit(1);
  }
  if ((result.status ?? 1) !== 0) {
    process.exit(result.status ?? 1);
  }
}

async function exportImages(images, { output, gzip }) {
  mkdirSync(path.dirname(output), { recursive: true });

  console.log(`\n[2/2] Exporting ${images.join(", ")} -> ${path.relative(ROOT_DIR, output)}...`);

  if (!gzip) {
    const result = spawnSync("docker", ["save", "-o", output, ...images], {
      cwd: ROOT_DIR,
      stdio: "inherit",
    });
    if (result.error) {
      console.error(`Failed to run docker save: ${result.error.message}`);
      process.exit(1);
    }
    if ((result.status ?? 1) !== 0) {
      process.exit(result.status ?? 1);
    }
    return;
  }

  const tmpOutput = `${output}.tmp`;
  const dockerProc = spawn("docker", ["save", ...images], {
    cwd: ROOT_DIR,
    stdio: ["ignore", "pipe", "inherit"],
  });

  const exitPromise = new Promise((resolve, reject) => {
    dockerProc.on("error", reject);
    dockerProc.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`docker save exited with code ${code}`));
    });
  });

  try {
    await Promise.all([
      pipeline(dockerProc.stdout, createGzip({ level: 6 }), createWriteStream(tmpOutput)),
      exitPromise,
    ]);
  } catch (err) {
    if (existsSync(tmpOutput)) {
      try {
        unlinkSync(tmpOutput);
      } catch {
        // ignore cleanup failure
      }
    }
    throw err;
  }

  renameSync(tmpOutput, output);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }

  const startedAt = Date.now();
  const images = opts.services.map((svc) => SERVICE_IMAGES[svc]);

  if (!opts.skipBuild) {
    runDockerBuild(opts.services, opts);
  } else {
    console.log(`\n[1/2] Skipping build (--skip-build); using existing local images: ${images.join(", ")}`);
  }

  await exportImages(images, opts);

  const size = statSync(opts.output).size;
  const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log("");
  console.log(`Done in ${elapsedSec}s.`);
  console.log(`Archive: ${path.relative(ROOT_DIR, opts.output)} (${formatBytes(size)})`);
  console.log(`Next:    npm run vps:deploy`);
}

main().catch((err) => {
  console.error(`\nBuild/export failed: ${err.message}`);
  process.exit(1);
});
