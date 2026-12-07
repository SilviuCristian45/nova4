#!/usr/bin/env node
/**
 * Deploys a pre-built RepLog Linux native bundle (ZERO Docker & ZERO compilation on the VPS)
 * over SSH/SCP to an Ubuntu/Debian VPS running PostgreSQL 17 + Node.js 24 + Caddy + systemd.
 *
 * First deploy:  runs `scripts/install.sh --mode native --prebuilt ...` if VPS_DOMAIN / --domain is set,
 *                or prints the exact one-line bootstrap command to run on the VPS.
 * Updates:       uploads bundle -> extracts to /opt/replog/src.new -> atomic swap -> restarts
 *                replog-api (auto-runs TypeORM migrations) -> waits for health -> restarts replog-web.
 *
 * Usage:
 *   npm run vps:native:release
 *   npm run vps:native:deploy
 *   node scripts/vps-native-deploy.mjs --dry-run
 *   node scripts/vps-native-deploy.mjs --build --host ubuntu@1.2.3.4 --domain fit.example.com
 */

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEPLOY_ENV_FILE = path.join(ROOT_DIR, ".env.deploy");
const DEFAULT_BUNDLE = path.join(ROOT_DIR, "deploy-out", "replog-native-bundle.tar.gz");

function printHelp() {
  console.log(`RepLog Native Linux VPS Deployer (Zero Docker, Zero Build on VPS)

Usage:
  npm run vps:native:deploy [-- options]
  npm run vps:native:release [-- options]       (shortcut for --build)
  node scripts/vps-native-deploy.mjs [options]

Options:
  --host <user@host>     SSH target (or set VPS_HOST in .env.deploy)
  --port <port>          SSH port (default: 22 or VPS_PORT)
  --key <path>           SSH private key path (or set VPS_SSH_KEY in .env.deploy)
  --bundle <path>        Bundle archive to upload (default: deploy-out/replog-native-bundle.tar.gz)
  --build                Run scripts/vps-native-build.mjs before deploying
  --platform <arch>      Target architecture when --build is set (default: linux/amd64)
  --no-cache             Passed to vps-native-build.mjs when --build is set
  --domain <domain>      Public domain for first-time bootstrap (or set VPS_DOMAIN in .env.deploy)
  --admin-email <email>  Optional SUPER_ADMIN_EMAILS entry on first-time bootstrap
  --no-caddy             Skip Caddy setup on first-time bootstrap
  --keep-bundle          Keep /tmp/replog-native-bundle.tar.gz on VPS after deploy
  --dry-run              Print all SSH/SCP commands without touching the VPS
  -h, --help             Show this help message`);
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
  const envVal = (key, fallback = "") => process.env[key] || fileEnv[key] || fallback;
  const opts = {
    host: envVal("VPS_HOST"),
    port: envVal("VPS_PORT", "22"),
    key: envVal("VPS_SSH_KEY"),
    bundle: envVal("VPS_NATIVE_BUNDLE", DEFAULT_BUNDLE),
    platform: envVal("VPS_PLATFORM", "linux/amd64"),
    nodeImage: envVal("VPS_NODE_IMAGE", ""),
    domain: envVal("VPS_DOMAIN"),
    adminEmail: envVal("VPS_ADMIN_EMAIL"),
    build: false,
    noCache: false,
    noCaddy: false,
    keepBundle: false,
    dryRun: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      opts.help = true;
    } else if (arg === "--build") {
      opts.build = true;
    } else if (arg === "--no-cache") {
      opts.noCache = true;
    } else if (arg === "--no-caddy") {
      opts.noCaddy = true;
    } else if (arg === "--keep-bundle") {
      opts.keepBundle = true;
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
      opts.bundle = path.resolve(ROOT_DIR, argv[++i]);
    } else if (arg.startsWith("--bundle=")) {
      opts.bundle = path.resolve(ROOT_DIR, arg.slice("--bundle=".length));
    } else if (arg === "--platform" && argv[i + 1]) {
      opts.platform = argv[++i];
    } else if (arg.startsWith("--platform=")) {
      opts.platform = arg.slice("--platform=".length);
    } else if (arg === "--domain" && argv[i + 1]) {
      opts.domain = argv[++i];
    } else if (arg.startsWith("--domain=")) {
      opts.domain = arg.slice("--domain=".length);
    } else if (arg === "--admin-email" && argv[i + 1]) {
      opts.adminEmail = argv[++i];
    } else if (arg.startsWith("--admin-email=")) {
      opts.adminEmail = arg.slice("--admin-email=".length);
    } else {
      console.error(`Unknown option: ${arg}`);
      printHelp();
      process.exit(1);
    }
  }
  return opts;
}

function shellQuote(value) {
  return `'${String(value).replace(/'/g, `'\\''`)}'`;
}

function sshCommonArgs(opts, isScp = false) {
  const args = [];
  if (!isScp && process.stdin.isTTY) {
    args.push("-t");
  }
  if (opts.port && opts.port !== "22") {
    args.push(isScp ? "-P" : "-p", String(opts.port));
  }
  if (opts.key) {
    args.push("-i", opts.key);
  }
  args.push("-o", "StrictHostKeyChecking=accept-new");
  return args;
}

function runCommand(cmd, args, dryRun, label) {
  console.log(`\n==> ${label}`);
  if (dryRun) {
    console.log(`  [dry-run] ${cmd} ${args.map((a) => (/\s/.test(a) ? JSON.stringify(a) : a)).join(" ")}`);
    return;
  }
  const res = spawnSync(cmd, args, { cwd: ROOT_DIR, stdio: "inherit" });
  if (res.error) {
    console.error(`Failed to execute ${cmd}: ${res.error.message}`);
    process.exit(1);
  }
  if ((res.status ?? 1) !== 0) {
    process.exit(res.status ?? 1);
  }
}

function main() {
  const fileEnv = parseSimpleEnvFile(DEPLOY_ENV_FILE);
  const opts = parseArgs(process.argv.slice(2), fileEnv);
  if (opts.help) {
    printHelp();
    return;
  }

  if (!opts.host) {
    console.error("Missing VPS_HOST. Copy .env.deploy.example to .env.deploy and set VPS_HOST, or pass --host user@ip.");
    process.exit(1);
  }

  if (opts.build) {
    const buildArgs = [path.join(ROOT_DIR, "scripts", "vps-native-build.mjs"), "--platform", opts.platform, "--out", opts.bundle];
    if (opts.nodeImage) buildArgs.push("--node-image", opts.nodeImage);
    if (opts.noCache) buildArgs.push("--no-cache");
    runCommand(process.execPath, buildArgs, opts.dryRun, "Building Linux native bundle on PC");
  }

  if (!opts.dryRun && !existsSync(opts.bundle)) {
    console.error(`Bundle not found: ${opts.bundle}`);
    console.error("Run `npm run vps:native:build` first (or use `npm run vps:native:release`).");
    process.exit(1);
  }

  const sizeMb = existsSync(opts.bundle) ? `${(statSync(opts.bundle).size / (1024 * 1024)).toFixed(2)} MB` : "(dry-run)";
  const remoteBundle = "/tmp/replog-native-bundle.tar.gz";
  const remoteInstaller = "/tmp/replog-install.sh";

  console.log(`Target VPS: ${opts.host} (port ${opts.port})`);
  console.log(`Bundle:     ${opts.bundle} (${sizeMb})`);

  runCommand(
    "scp",
    [
      ...sshCommonArgs(opts, true),
      opts.bundle,
      path.join(ROOT_DIR, "scripts", "install.sh"),
      `${opts.host}:/tmp/`,
    ],
    opts.dryRun,
    "Uploading pre-built bundle and installer via SCP",
  );

  // Move /tmp/install.sh -> /tmp/replog-install.sh and either bootstrap or perform atomic update.
  const bootstrapArgs = [
    "--mode",
    "native",
    "--prebuilt",
    remoteBundle,
    ...(opts.domain ? ["--domain", opts.domain] : []),
    ...(opts.adminEmail ? ["--admin-email", opts.adminEmail] : []),
    ...(opts.noCaddy ? ["--no-caddy"] : []),
    "--yes",
  ].map(shellQuote).join(" ");

  const cleanupCmd = opts.keepBundle ? "" : `sudo rm -f ${remoteBundle} ${remoteInstaller}`;

  const remoteScript = [
    "set -euo pipefail",
    `mv -f /tmp/install.sh ${remoteInstaller} && sed -i 's/\\r$//' ${remoteInstaller} && chmod +x ${remoteInstaller}`,
    `if [ ! -f /etc/replog/env ] || [ ! -f /etc/systemd/system/replog-api.service ]; then`,
    opts.domain
      ? `  echo "==> First-time native bootstrap on VPS (domain: ${opts.domain})..." && sudo bash ${remoteInstaller} ${bootstrapArgs}`
      : [
          `  echo ""`,
          `  echo "==> RepLog is NOT installed on this VPS yet."`,
          `  echo "    The pre-built bundle is ready at ${remoteBundle}."`,
          `  echo "    Run this ONE command on your VPS (replace DOMAIN with your domain or localhost):"`,
          `  echo ""`,
          `  echo "    sudo bash ${remoteInstaller} --mode native --prebuilt ${remoteBundle} --domain fit.example.com"`,
          `  echo ""`,
          `  exit 0`,
        ].join("\n"),
    `else`,
    `  echo "==> Updating existing native RepLog installation (atomic swap, zero build)..."`,
    `  sudo rm -rf /opt/replog/src.new /opt/replog/src.old`,
    `  sudo mkdir -p /opt/replog/src.new`,
    `  sudo tar -xzf ${remoteBundle} -C /opt/replog/src.new`,
    `  sudo chown -R replog:replog /opt/replog/src.new`,
    `  if [ -f /opt/replog/src.new/scripts/replog-ctl.sh ]; then sudo install -m 0755 /opt/replog/src.new/scripts/replog-ctl.sh /usr/local/bin/replog; fi`,
    `  sudo systemctl stop replog-web replog-api`,
    `  if [ -d /opt/replog/src ]; then sudo mv /opt/replog/src /opt/replog/src.old; fi`,
    `  sudo mv /opt/replog/src.new /opt/replog/src`,
    `  sudo systemctl start replog-api`,
    `  ok_api=0`,
    `  for _ in $(seq 1 45); do`,
    `    if curl -fsS http://127.0.0.1:4000/api/v1/health >/dev/null 2>&1; then ok_api=1; break; fi`,
    `    sleep 1`,
    `  done`,
    `  if [ "$ok_api" -ne 1 ]; then`,
    `    echo "[FAIL] replog-api failed healthcheck; rolling back to previous release..." >&2`,
    `    sudo systemctl stop replog-api || true`,
    `    if [ -d /opt/replog/src.old ]; then sudo rm -rf /opt/replog/src && sudo mv /opt/replog/src.old /opt/replog/src && sudo systemctl start replog-api replog-web; fi`,
    `    exit 1`,
    `  fi`,
    `  sudo systemctl start replog-web`,
    `  sudo rm -rf /opt/replog/src.old`,
    `fi`,
    cleanupCmd,
    `echo ""`,
    `echo "==> Services:"`,
    `systemctl is-active postgresql replog-api replog-web caddy || true`,
    `echo "==> Memory:"`,
    `free -h`,
  ]
    .filter(Boolean)
    .join("\n");

  runCommand(
    "ssh",
    [...sshCommonArgs(opts, false), opts.host, remoteScript],
    opts.dryRun,
    "Deploying native bundle on VPS via SSH",
  );
}

main();
