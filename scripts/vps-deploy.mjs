#!/usr/bin/env node
/**
 * Deploys pre-built RepLog Docker images and compose configuration from your PC to a VPS
 * over SSH/SCP (`docker load` + `docker compose up -d --no-build`), with zero building on the VPS.
 *
 * Configuration is loaded from `.env.deploy` (gitignored; copy from `.env.deploy.example`)
 * and can be overridden via environment variables or CLI flags.
 *
 * Usage:
 *   npm run vps:deploy                           # upload existing archive + load + restart VPS
 *   npm run vps:release                          # build + export + upload + load + restart VPS
 *   node scripts/vps-deploy.mjs --dry-run        # preview commands without touching the VPS
 *   node scripts/vps-deploy.mjs --host ubuntu@1.2.3.4 --key ~/.ssh/oci.key --build
 */

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEPLOY_ENV_FILE = path.join(ROOT_DIR, ".env.deploy");
const DEFAULT_ARCHIVE_GZ = path.join(ROOT_DIR, "deploy-out", "replog-images.tar.gz");
const DEFAULT_ARCHIVE_TAR = path.join(ROOT_DIR, "deploy-out", "replog-images.tar");

const CONFIG_FILES = [
  "docker-compose.yml",
  "docker-compose.override.yml",
  "Caddyfile",
  ".env.example",
];

function printHelp() {
  console.log(`RepLog VPS Deployer (SCP + docker load + docker compose up -d --no-build)

Usage:
  npm run vps:deploy [-- options]
  npm run vps:release [-- options]          (shortcut for --build)
  node scripts/vps-deploy.mjs [options]

Options:
  --host <user@host>    SSH target (or set VPS_HOST in .env.deploy)
  --dir <remote-dir>    Remote directory on VPS (default: ~/replog or VPS_DIR)
  --port <port>         SSH port (default: 22 or VPS_PORT)
  --key <path>          SSH private key path (or set VPS_SSH_KEY in .env.deploy)
  --archive <path>      Image archive to upload (default: deploy-out/replog-images.tar.gz)
  --build               Run scripts/vps-build.mjs before deploying
  --platform <arch>     Platform forwarded to vps-build.mjs when --build is set (default: linux/amd64)
  --services <list>     Services forwarded to vps-build.mjs when --build is set (default: api,web)
  --no-gzip             Passed to vps-build.mjs when --build is set
  --no-cache            Passed to vps-build.mjs when --build is set
  --skip-config         Do not overwrite compose/Caddyfile on the VPS
  --skip-pull           Do not pull base images (postgres, minio, caddy) on the VPS
  --keep-archive        Keep the uploaded .tar/.tar.gz archive on the VPS after docker load
  --dry-run             Print all SSH/SCP commands without executing them
  -h, --help            Show this help message`);
}

function parseSimpleEnvFile(filePath) {
  const result = {};
  if (!existsSync(filePath)) return result;
  const content = readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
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
  const envVal = (key, fallback = "") => process.env[key] || fileEnv[key] || fallback;

  const opts = {
    host: envVal("VPS_HOST"),
    dir: envVal("VPS_DIR", "~/replog"),
    port: envVal("VPS_PORT", "22"),
    key: envVal("VPS_SSH_KEY"),
    archive: envVal("VPS_ARCHIVE"),
    platform: envVal("VPS_PLATFORM", "linux/amd64"),
    services: envVal("VPS_SERVICES", "api,web"),
    build: false,
    gzip: true,
    noCache: false,
    skipConfig: false,
    skipPull: false,
    keepArchive: false,
    dryRun: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      opts.help = true;
    } else if (arg === "--build") {
      opts.build = true;
    } else if (arg === "--no-gzip") {
      opts.gzip = false;
    } else if (arg === "--no-cache") {
      opts.noCache = true;
    } else if (arg === "--skip-config") {
      opts.skipConfig = true;
    } else if (arg === "--skip-pull") {
      opts.skipPull = true;
    } else if (arg === "--keep-archive") {
      opts.keepArchive = true;
    } else if (arg === "--dry-run") {
      opts.dryRun = true;
    } else if (arg === "--host" && argv[i + 1]) {
      opts.host = argv[++i];
    } else if (arg.startsWith("--host=")) {
      opts.host = arg.slice("--host=".length);
    } else if (arg === "--dir" && argv[i + 1]) {
      opts.dir = argv[++i];
    } else if (arg.startsWith("--dir=")) {
      opts.dir = arg.slice("--dir=".length);
    } else if (arg === "--port" && argv[i + 1]) {
      opts.port = argv[++i];
    } else if (arg.startsWith("--port=")) {
      opts.port = arg.slice("--port=".length);
    } else if (arg === "--key" && argv[i + 1]) {
      opts.key = argv[++i];
    } else if (arg.startsWith("--key=")) {
      opts.key = arg.slice("--key=".length);
    } else if (arg === "--archive" && argv[i + 1]) {
      opts.archive = argv[++i];
    } else if (arg.startsWith("--archive=")) {
      opts.archive = arg.slice("--archive=".length);
    } else if (arg === "--platform" && argv[i + 1]) {
      opts.platform = argv[++i];
    } else if (arg.startsWith("--platform=")) {
      opts.platform = arg.slice("--platform=".length);
    } else if (arg === "--services" && argv[i + 1]) {
      opts.services = argv[++i];
    } else if (arg.startsWith("--services=")) {
      opts.services = arg.slice("--services=".length);
    } else {
      console.error(`Unknown option: ${arg}`);
      printHelp();
      process.exit(1);
    }
  }

  if (!opts.archive) {
    if (opts.build) {
      opts.archive = opts.gzip ? DEFAULT_ARCHIVE_GZ : DEFAULT_ARCHIVE_TAR;
    } else if (existsSync(DEFAULT_ARCHIVE_GZ)) {
      opts.archive = DEFAULT_ARCHIVE_GZ;
    } else if (existsSync(DEFAULT_ARCHIVE_TAR)) {
      opts.archive = DEFAULT_ARCHIVE_TAR;
    } else {
      opts.archive = DEFAULT_ARCHIVE_GZ;
    }
  } else if (!path.isAbsolute(opts.archive)) {
    opts.archive = path.resolve(ROOT_DIR, opts.archive);
  }

  return opts;
}

function shellQuote(value) {
  return `'${String(value).replace(/'/g, `'\\''`)}'`;
}

function remoteDirExpr(dir) {
  if (dir === "~") return "$HOME";
  if (dir.startsWith("~/")) return `"$HOME/"${shellQuote(dir.slice(2))}`;
  return shellQuote(dir);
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

function runCommand(bin, args, { dryRun = false } = {}) {
  const display = [bin, ...args].join(" ");
  if (dryRun) {
    console.log(`[dry-run] ${display}`);
    return;
  }
  const result = spawnSync(bin, args, {
    cwd: ROOT_DIR,
    stdio: "inherit",
  });
  if (result.error) {
    console.error(`Failed to execute ${bin}: ${result.error.message}`);
    process.exit(1);
  }
  if ((result.status ?? 1) !== 0) {
    process.exit(result.status ?? 1);
  }
}

function buildSshCommonArgs(opts, isScp) {
  const args = [];
  if (opts.port && opts.port !== "22") {
    args.push(isScp ? "-P" : "-p", String(opts.port));
  }
  if (opts.key) {
    args.push("-i", opts.key);
  }
  return args;
}

function buildRemoteScript(opts, archiveName) {
  const dirExpr = remoteDirExpr(opts.dir);
  const archiveQuoted = shellQuote(archiveName);

  const lines = [
    "set -euo pipefail",
    `cd ${dirExpr}`,
    `echo "==> Loading Docker images from ${archiveName}..."`,
    `docker load -i ${archiveQuoted}`,
  ];

  if (!opts.keepArchive) {
    lines.push(`rm -f ${archiveQuoted}`);
  }

  lines.push(
    'if [ ! -f .env ]; then',
    '  echo ""',
    '  echo "Images loaded successfully, but .env is missing on the VPS."',
    '  echo "Create .env from .env.example (use secrets from node scripts/gen-secrets.mjs):"',
    `  echo "  cd ${opts.dir} && cp .env.example .env && nano .env && chmod 600 .env"`,
    '  echo "Then start the stack:"',
    `  echo "  cd ${opts.dir} && docker compose up -d --no-build"`,
    '  exit 0',
    'fi',
  );

  if (!opts.skipPull) {
    lines.push('echo "==> Pulling base service images (postgres, minio, caddy)..."');
    lines.push("docker compose pull postgres minio caddy");
  }

  lines.push(
    'echo "==> Starting/updating containers (no build on VPS)..."',
    "docker compose up -d --no-build",
    'echo "==> Cleaning up dangling images..."',
    "docker image prune -f >/dev/null || true",
    'echo ""',
    'echo "==> Container status:"',
    "docker compose ps",
    'echo ""',
    'echo "==> Host memory:"',
    "free -h",
  );

  return lines.join("\n");
}

function main() {
  const fileEnv = parseSimpleEnvFile(DEPLOY_ENV_FILE);
  const opts = parseArgs(process.argv.slice(2), fileEnv);

  if (opts.help) {
    printHelp();
    return;
  }

  if (!opts.host) {
    console.error("Missing VPS_HOST. Set VPS_HOST in .env.deploy (see .env.deploy.example) or pass --host user@ip.");
    process.exit(1);
  }

  if (opts.build) {
    const buildArgs = [
      path.join(ROOT_DIR, "scripts", "vps-build.mjs"),
      "--platform",
      opts.platform,
      "--services",
      opts.services,
      "--output",
      opts.archive,
    ];
    if (!opts.gzip) buildArgs.push("--no-gzip");
    if (opts.noCache) buildArgs.push("--no-cache");

    console.log("==> Step 1/4: Building and exporting images locally...");
    runCommand(process.execPath, buildArgs, { dryRun: opts.dryRun });
  }

  if (!opts.dryRun && !existsSync(opts.archive)) {
    console.error(`Image archive not found: ${path.relative(ROOT_DIR, opts.archive)}`);
    console.error("Run `npm run vps:build` first, or pass `--build` (`npm run vps:release`).");
    process.exit(1);
  }

  const archiveSize = existsSync(opts.archive) ? ` (${formatBytes(statSync(opts.archive).size)})` : "";
  const archiveName = path.basename(opts.archive);
  const sshBase = buildSshCommonArgs(opts, false);
  const scpBase = buildSshCommonArgs(opts, true);

  console.log(`\n==> Step 2/4: Ensuring remote directory ${opts.host}:${opts.dir}...`);
  runCommand("ssh", [...sshBase, opts.host, `mkdir -p ${remoteDirExpr(opts.dir)}`], {
    dryRun: opts.dryRun,
  });

  const filesToUpload = [];
  if (!opts.skipConfig) {
    for (const relFile of CONFIG_FILES) {
      const fullPath = path.join(ROOT_DIR, relFile);
      if (!existsSync(fullPath)) {
        console.error(`Required config file missing: ${relFile}`);
        process.exit(1);
      }
      filesToUpload.push(relFile);
    }
  }
  const relArchive = path.relative(ROOT_DIR, opts.archive);
  const archiveScpArg =
    relArchive && !relArchive.startsWith("..") && !path.isAbsolute(relArchive)
      ? relArchive.replaceAll("\\", "/")
      : opts.archive;
  filesToUpload.push(archiveScpArg);

  const scpFlags = [...scpBase];
  // Enable SSH compression only for uncompressed archives or config-only transfers.
  if (!archiveName.endsWith(".gz")) {
    scpFlags.push("-C");
  }

  console.log(
    `\n==> Step 3/4: Uploading ${filesToUpload.length} file(s) to ${opts.host}:${opts.dir}${archiveSize}...`,
  );
  runCommand("scp", [...scpFlags, ...filesToUpload, `${opts.host}:${opts.dir}/`], {
    dryRun: opts.dryRun,
  });

  console.log("\n==> Step 4/4: Loading images and restarting stack on VPS...");
  const remoteScript = buildRemoteScript(opts, archiveName);
  if (opts.dryRun) {
    runCommand("ssh", [...sshBase, opts.host, "bash", "-s"], { dryRun: true });
    console.log("--- remote script ---");
    console.log(remoteScript);
    console.log("---------------------");
  } else {
    const result = spawnSync("ssh", [...sshBase, opts.host, "bash", "-s"], {
      cwd: ROOT_DIR,
      input: `${remoteScript}\n`,
      stdio: ["pipe", "inherit", "inherit"],
    });
    if (result.error) {
      console.error(`Failed to execute ssh: ${result.error.message}`);
      process.exit(1);
    }
    if ((result.status ?? 1) !== 0) {
      process.exit(result.status ?? 1);
    }
  }
}

main();
