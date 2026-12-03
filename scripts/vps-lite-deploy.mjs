#!/usr/bin/env node
/**
 * Deploys a pre-built RepLog lightweight native bundle (`deploy-out/replog-lite-bundle.tar.gz`)
 * from your PC to an Ubuntu/Debian VPS over SSH/SCP — ZERO Docker, ZERO building on the VPS,
 * atomic symlink switch + healthcheck + automatic rollback on failure.
 *
 * Also supports one-time VPS bootstrap via `--setup`.
 *
 * Configuration is loaded from `.env.deploy` (gitignored; copy from `.env.deploy.example`)
 * and can be overridden via environment variables or CLI flags.
 *
 * Usage:
 *   npm run vps:lite:setup -- --domain fit.example.com   # one-time VPS setup over SSH
 *   npm run vps:lite:release                             # build bundle locally + upload + atomic deploy
 *   npm run vps:lite:deploy                              # upload existing bundle + atomic deploy
 *   node scripts/vps-lite-deploy.mjs --dry-run           # preview SSH/SCP commands
 */

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEPLOY_ENV_FILE = path.join(ROOT_DIR, ".env.deploy");
const DEFAULT_BUNDLE = path.join(ROOT_DIR, "deploy-out", "replog-lite-bundle.tar.gz");

function printHelp() {
  console.log(`RepLog Lightweight Native VPS Deployer (Zero Docker, Atomic Release)

Usage:
  npm run vps:lite:setup -- --domain <domain>    One-time VPS setup (Node 24 + PG 17 + Caddy + tuning)
  npm run vps:lite:deploy [-- options]           Upload existing bundle + atomic switch + restart
  npm run vps:lite:release [-- options]          Build locally (no Docker) + upload + atomic switch
  node scripts/vps-lite-deploy.mjs [options]

Options:
  --host <user@host>        SSH target (or VPS_HOST in .env.deploy)
  --port <port>             SSH port (default: 22 or VPS_PORT)
  --key <path>              SSH private key path (or VPS_SSH_KEY in .env.deploy)
  --bundle <path>           Bundle archive to upload (default: deploy-out/replog-lite-bundle.tar.gz)
  --build                   Run scripts/vps-lite-build.mjs before deploying
  --services <list>         Services forwarded to vps-lite-build.mjs (default: api,web)
  --keep-releases <N>       Number of recent releases to keep on VPS for rollback (default: 2)
  --setup                   Run one-time scripts/vps-lite-setup.sh on the VPS
  --domain <domain-or-ip>   [with --setup] Public domain or VPS IP
  --scheme <http|https>     [with --setup] Public scheme (auto-detected if omitted)
  --http-port <port>        [with --setup] HTTP port (default: 80)
  --https-port <port>       [with --setup] HTTPS port (default: 443)
  --admin-email <email>     [with --setup] Optional SUPER_ADMIN_EMAILS entry
  --swap-gb <N>             [with --setup] Optional swapfile size in GiB
  --no-caddy                [with --setup] Skip Caddy installation/config
  --dry-run                 Print all SSH/SCP commands without touching the VPS
  -h, --help                Show this help message`);
}

export function parseSimpleEnvFile(filePath) {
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

export function parseArgs(argv, fileEnv = {}) {
  const envVal = (key, fallback = "") => process.env[key] || fileEnv[key] || fallback;

  const opts = {
    host: envVal("VPS_HOST"),
    port: envVal("VPS_PORT", "22"),
    key: envVal("VPS_SSH_KEY"),
    bundle: envVal("VPS_LITE_BUNDLE") || DEFAULT_BUNDLE,
    services: envVal("VPS_SERVICES", "api,web"),
    keepReleases: Number(envVal("VPS_KEEP_RELEASES", "2")) || 2,
    build: false,
    setup: false,
    domain: envVal("VPS_DOMAIN"),
    scheme: envVal("VPS_SCHEME"),
    httpPort: envVal("VPS_HTTP_PORT"),
    httpsPort: envVal("VPS_HTTPS_PORT"),
    adminEmail: envVal("VPS_ADMIN_EMAIL"),
    swapGb: envVal("VPS_SWAP_GB"),
    noCaddy: false,
    dryRun: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      opts.help = true;
    } else if (arg === "--build") {
      opts.build = true;
    } else if (arg === "--setup") {
      opts.setup = true;
    } else if (arg === "--no-caddy") {
      opts.noCaddy = true;
    } else if (arg === "--dry-run") {
      opts.dryRun = true;
    } else if (arg === "--host" && argv[i + 1]) {
      opts.host = argv[++i];
    } else if (arg.startsWith("--host=")) {
      opts.host = arg.slice("--host=".length);
    } else if (arg === "--port" && argv[i + 1]) {
      opts.port = argv[++i];
    } else if (arg.startsWith("--port=")) {
      opts.port = arg.slice("--port=".length);
    } else if (arg === "--key" && argv[i + 1]) {
      opts.key = argv[++i];
    } else if (arg.startsWith("--key=")) {
      opts.key = arg.slice("--key=".length);
    } else if (arg === "--bundle" && argv[i + 1]) {
      opts.bundle = argv[++i];
    } else if (arg.startsWith("--bundle=")) {
      opts.bundle = arg.slice("--bundle=".length);
    } else if (arg === "--services" && argv[i + 1]) {
      opts.services = argv[++i];
    } else if (arg.startsWith("--services=")) {
      opts.services = arg.slice("--services=".length);
    } else if (arg === "--keep-releases" && argv[i + 1]) {
      opts.keepReleases = Math.max(1, Number(argv[++i]) || 2);
    } else if (arg.startsWith("--keep-releases=")) {
      opts.keepReleases = Math.max(1, Number(arg.slice("--keep-releases=".length)) || 2);
    } else if (arg === "--domain" && argv[i + 1]) {
      opts.domain = argv[++i];
    } else if (arg.startsWith("--domain=")) {
      opts.domain = arg.slice("--domain=".length);
    } else if (arg === "--scheme" && argv[i + 1]) {
      opts.scheme = argv[++i];
    } else if (arg.startsWith("--scheme=")) {
      opts.scheme = arg.slice("--scheme=".length);
    } else if (arg === "--http-port" && argv[i + 1]) {
      opts.httpPort = argv[++i];
    } else if (arg.startsWith("--http-port=")) {
      opts.httpPort = arg.slice("--http-port=".length);
    } else if (arg === "--https-port" && argv[i + 1]) {
      opts.httpsPort = argv[++i];
    } else if (arg.startsWith("--https-port=")) {
      opts.httpsPort = arg.slice("--https-port=".length);
    } else if (arg === "--admin-email" && argv[i + 1]) {
      opts.adminEmail = argv[++i];
    } else if (arg.startsWith("--admin-email=")) {
      opts.adminEmail = arg.slice("--admin-email=".length);
    } else if (arg === "--swap-gb" && argv[i + 1]) {
      opts.swapGb = argv[++i];
    } else if (arg.startsWith("--swap-gb=")) {
      opts.swapGb = arg.slice("--swap-gb=".length);
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  if (!path.isAbsolute(opts.bundle)) {
    opts.bundle = path.resolve(ROOT_DIR, opts.bundle);
  }

  return opts;
}

export function shellQuote(value) {
  return `'${String(value).replace(/'/g, `'\\''`)}'`;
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

function runCommand(bin, args, { dryRun = false, input } = {}) {
  const display = [bin, ...args].join(" ");
  if (dryRun) {
    console.log(`[dry-run] ${display}`);
    return;
  }
  const result = spawnSync(bin, args, {
    cwd: ROOT_DIR,
    input,
    stdio: input !== undefined ? ["pipe", "inherit", "inherit"] : "inherit",
  });
  if (result.error) {
    console.error(`Failed to execute ${bin}: ${result.error.message}`);
    process.exit(1);
  }
  if ((result.status ?? 1) !== 0) {
    process.exit(result.status ?? 1);
  }
}

export function buildRemoteSetupScript(opts, remoteTmpDir) {
  const setupArgs = ["--yes"];
  if (opts.domain) setupArgs.push("--domain", shellQuote(opts.domain));
  if (opts.scheme) setupArgs.push("--scheme", shellQuote(opts.scheme));
  if (opts.httpPort) setupArgs.push("--http-port", shellQuote(opts.httpPort));
  if (opts.httpsPort) setupArgs.push("--https-port", shellQuote(opts.httpsPort));
  if (opts.adminEmail) setupArgs.push("--admin-email", shellQuote(opts.adminEmail));
  if (opts.swapGb) setupArgs.push("--swap-gb", shellQuote(opts.swapGb));
  if (opts.noCaddy) setupArgs.push("--no-caddy");

  return [
    "set -euo pipefail",
    `trap 'rm -rf ${shellQuote(remoteTmpDir)}' EXIT`,
    `sed -i 's/\\r$//' ${shellQuote(`${remoteTmpDir}/vps-lite-setup.sh`)} ${shellQuote(`${remoteTmpDir}/replog-ctl.sh`)}`,
    `sudo bash ${shellQuote(`${remoteTmpDir}/vps-lite-setup.sh`)} ${setupArgs.join(" ")}`,
  ].join("\n");
}

export function buildRemoteDeployScript(opts, remoteTmpDir, bundleName) {
  const keepReleases = Math.max(1, opts.keepReleases || 2);
  const remoteBundle = `${remoteTmpDir}/${bundleName}`;
  const remoteCtl = `${remoteTmpDir}/replog-ctl.sh`;

  return `set -euo pipefail
TMP_DIR=${shellQuote(remoteTmpDir)}
BUNDLE=${shellQuote(remoteBundle)}
CTL_SRC=${shellQuote(remoteCtl)}
KEEP_RELEASES=${keepReleases}

cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

if ! sudo test -f /etc/replog/install.conf; then
  echo "ERROR: RepLog native-lite is not initialized on this VPS yet." >&2
  echo "Run one-time setup first:" >&2
  echo "  npm run vps:lite:setup -- --domain <your-domain-or-ip>" >&2
  exit 1
fi

RELEASE_ID="$(date -u +%Y%m%d-%H%M%S)"
RELEASE_DIR="/opt/replog/releases/\${RELEASE_ID}"
PREV_RELEASE="$(readlink -f /opt/replog/current 2>/dev/null || true)"

echo "==> Extracting bundle into \${RELEASE_DIR}..."
sudo mkdir -p "$RELEASE_DIR"
sudo tar -xzf "$BUNDLE" -C "$RELEASE_DIR"

# Support partial deploys (--services web or --services api) by carrying over the unchanged part.
if ! sudo test -d "\${RELEASE_DIR}/api"; then
  if [ -n "$PREV_RELEASE" ] && sudo test -d "\${PREV_RELEASE}/api"; then
    echo "==> Preserving existing API from previous release..."
    sudo cp -al "\${PREV_RELEASE}/api" "\${RELEASE_DIR}/api"
  else
    echo "ERROR: Bundle has no api/ directory and no previous release exists." >&2
    sudo rm -rf "$RELEASE_DIR"
    exit 1
  fi
fi

if ! sudo test -d "\${RELEASE_DIR}/web"; then
  if [ -n "$PREV_RELEASE" ] && sudo test -d "\${PREV_RELEASE}/web"; then
    echo "==> Preserving existing Web from previous release..."
    sudo cp -al "\${PREV_RELEASE}/web" "\${RELEASE_DIR}/web"
  else
    echo "ERROR: Bundle has no web/ directory and no previous release exists." >&2
    sudo rm -rf "$RELEASE_DIR"
    exit 1
  fi
fi

sudo chown -R replog:replog "$RELEASE_DIR"
# Ensure Caddy can read /_next/static/* directly from disk.
sudo chmod 755 /opt/replog /opt/replog/releases "$RELEASE_DIR"
sudo chmod -R a+rX "\${RELEASE_DIR}/web/apps/web/.next/static" 2>/dev/null || true

if [ -f "$CTL_SRC" ]; then
  sed -i 's/\\r$//' "$CTL_SRC"
  sudo cp "$CTL_SRC" /usr/local/bin/replog
  sudo chmod 755 /usr/local/bin/replog
fi

echo "==> Switching /opt/replog/current -> \${RELEASE_DIR}..."
sudo ln -sfn "$RELEASE_DIR" /opt/replog/current

rollback() {
  echo "" >&2
  echo "ERROR: Healthcheck failed — rolling back..." >&2
  if [ -n "$PREV_RELEASE" ] && sudo test -d "$PREV_RELEASE"; then
    sudo ln -sfn "$PREV_RELEASE" /opt/replog/current
    sudo systemctl restart replog-api || true
    sudo systemctl restart replog-web || true
    echo "Rolled back /opt/replog/current -> \${PREV_RELEASE}" >&2
  fi
  echo "--- Recent replog-api logs ---" >&2
  sudo journalctl -u replog-api -n 25 --no-pager >&2 || true
  echo "--- Recent replog-web logs ---" >&2
  sudo journalctl -u replog-web -n 25 --no-pager >&2 || true
  exit 1
}

echo "==> Restarting replog-api and waiting for healthcheck..."
sudo systemctl restart replog-api
API_OK=0
for _ in $(seq 1 45); do
  if curl -fsS --max-time 3 http://127.0.0.1:4000/api/v1/health | grep -Eq '"status"[[:space:]]*:[[:space:]]*"ok"'; then
    API_OK=1
    break
  fi
  sleep 1
done
if [ "$API_OK" -ne 1 ]; then
  rollback
fi
echo "  [OK] API healthy (127.0.0.1:4000/api/v1/health)"

echo "==> Restarting replog-web and waiting for healthcheck..."
sudo systemctl restart replog-web
WEB_OK=0
for _ in $(seq 1 30); do
  if curl -fsS --max-time 3 http://127.0.0.1:3000/offline >/dev/null 2>&1; then
    WEB_OK=1
    break
  fi
  sleep 1
done
if [ "$WEB_OK" -ne 1 ]; then
  rollback
fi
echo "  [OK] Web healthy (127.0.0.1:3000/offline)"

if systemctl is-active --quiet caddy 2>/dev/null; then
  sudo systemctl reload caddy 2>/dev/null || true
fi

# Prune old releases, keeping the newest KEEP_RELEASES for instant rollback.
echo "==> Pruning old releases (keeping latest \${KEEP_RELEASES})..."
CURRENT_REAL="$(readlink -f /opt/replog/current)"
mapfile -t ALL_RELEASES < <(ls -1dt /opt/replog/releases/* 2>/dev/null || true)
IDX=0
for rel in "\${ALL_RELEASES[@]}"; do
  IDX=$((IDX + 1))
  if [ "$IDX" -gt "$KEEP_RELEASES" ] && [ "$rel" != "$CURRENT_REAL" ]; then
    sudo rm -rf "$rel"
  fi
done

echo ""
if [ -x /usr/local/bin/replog ]; then
  sudo /usr/local/bin/replog mem || free -h
else
  free -h
fi
`;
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

  const sshBase = buildSshCommonArgs(opts, false);
  const scpBase = buildSshCommonArgs(opts, true);
  const stamp = Date.now();

  if (opts.setup) {
    if (!opts.domain) {
      console.error("Missing --domain for --setup (e.g. --domain fit.example.com or --domain 203.0.113.10).");
      process.exit(1);
    }
    const remoteTmp = `/tmp/replog-lite-setup-${stamp}`;
    const setupScript = path.join(ROOT_DIR, "scripts", "vps-lite-setup.sh");
    const ctlScript = path.join(ROOT_DIR, "scripts", "replog-ctl.sh");
    for (const req of [setupScript, ctlScript]) {
      if (!existsSync(req)) {
        console.error(`Missing required script: ${path.relative(ROOT_DIR, req)}`);
        process.exit(1);
      }
    }

    console.log(`==> Step 1/2: Uploading lightweight setup scripts to ${opts.host}...`);
    runCommand("ssh", [...sshBase, opts.host, `mkdir -p ${shellQuote(remoteTmp)}`], { dryRun: opts.dryRun });
    runCommand(
      "scp",
      [...scpBase, "-C", "scripts/vps-lite-setup.sh", "scripts/replog-ctl.sh", `${opts.host}:${remoteTmp}/`],
      { dryRun: opts.dryRun },
    );

    console.log("\n==> Step 2/2: Running one-time lightweight setup on VPS (sudo may prompt for password)...");
    const remoteScript = buildRemoteSetupScript(opts, remoteTmp);
    if (opts.dryRun) {
      runCommand("ssh", [...sshBase, "-t", opts.host, "bash", "-s"], { dryRun: true });
      console.log("--- remote setup script ---");
      console.log(remoteScript);
      console.log("---------------------------");
    } else {
      runCommand("ssh", [...sshBase, opts.host, "bash", "-s"], { input: `${remoteScript}\n` });
    }

    if (!opts.build) {
      return;
    }
  }

  if (opts.build) {
    const buildArgs = [
      path.join(ROOT_DIR, "scripts", "vps-lite-build.mjs"),
      "--services",
      opts.services,
      "--output",
      opts.bundle,
    ];
    console.log("==> Step 1/3: Building lightweight bundle locally (zero Docker)...");
    runCommand(process.execPath, buildArgs, { dryRun: opts.dryRun });
  }

  if (!opts.dryRun && !existsSync(opts.bundle)) {
    console.error(`Bundle not found: ${path.relative(ROOT_DIR, opts.bundle)}`);
    console.error("Run `npm run vps:lite:build` first, or use `npm run vps:lite:release` (--build).");
    process.exit(1);
  }

  const bundleSize = existsSync(opts.bundle) ? ` (${formatBytes(statSync(opts.bundle).size)})` : "";
  const bundleName = path.basename(opts.bundle);
  const relBundle = path.relative(ROOT_DIR, opts.bundle);
  const bundleScpArg =
    relBundle && !relBundle.startsWith("..") && !path.isAbsolute(relBundle)
      ? relBundle.replaceAll("\\", "/")
      : opts.bundle;

  const remoteTmp = `/tmp/replog-lite-deploy-${stamp}`;
  console.log(`\n==> Step 2/3: Uploading ${bundleName}${bundleSize} to ${opts.host}...`);
  runCommand("ssh", [...sshBase, opts.host, `mkdir -p ${shellQuote(remoteTmp)}`], { dryRun: opts.dryRun });
  runCommand(
    "scp",
    [...scpBase, bundleScpArg, "scripts/replog-ctl.sh", `${opts.host}:${remoteTmp}/`],
    { dryRun: opts.dryRun },
  );

  console.log("\n==> Step 3/3: Extracting release, switching symlink atomically, and verifying health...");
  const remoteDeploy = buildRemoteDeployScript(opts, remoteTmp, bundleName);
  if (opts.dryRun) {
    runCommand("ssh", [...sshBase, opts.host, "bash", "-s"], { dryRun: true });
    console.log("--- remote deploy script ---");
    console.log(remoteDeploy);
    console.log("----------------------------");
  } else {
    runCommand("ssh", [...sshBase, opts.host, "bash", "-s"], { input: `${remoteDeploy}\n` });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    main();
  } catch (err) {
    console.error(`\nDeploy failed: ${err.message}`);
    process.exit(1);
  }
}
