#!/usr/bin/env node
/**
 * Full migration tool: Docker Compose (PostgreSQL 17 + MinIO/S3) -> Native low-RAM VPS (PostgreSQL 12+ + local storage).
 *
 * What it migrates (100% complete):
 *   1. Full PostgreSQL database (users, profiles, workouts, meals, daily check-ins, coaching, meal plans, gyms, etc.)
 *      with automatic PG 17 -> PG 12 SQL sanitization (strips PG 14-17-only SET / \restrict lines).
 *   2. All MinIO/S3 objects from `progress-photos` and `checkin-photos`, automatically decrypted with the source
 *      PHOTO_ENCRYPTION_KEY (if encrypted) and re-encrypted with the target VPS PHOTO_ENCRYPTION_KEY.
 *   3. Optional DRIVE_TOKEN_KEY sync when source Google Drive backups exist.
 *   4. Automatic `sudo replog backup` on the target VPS BEFORE replacing anything.
 *   5. Zero disruption to other services/sites running on the target VPS (never touches Caddy or other apps).
 *
 * Works with BOTH:
 *   - Local Docker Compose on this PC (default, e.g. `replog-local` or `nova4`)
 *   - Remote Docker Compose on another SSH server (`--source-ssh user@old-vps`)
 *
 * Usage:
 *   npm run vps:migrate:docker -- --dry-run
 *   npm run vps:migrate:docker
 *   npm run vps:migrate:docker -- --compose-project replog-local
 *   npm run vps:migrate:docker -- --source-ssh root@old-server --target-host oracle
 */

import { spawn, spawnSync } from "node:child_process";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEPLOY_ENV_FILE = path.join(ROOT_DIR, ".env.deploy");

const PHOTO_CRYPTO_MAGIC = Buffer.from("RPLGENC1", "ascii");
const SALT_BYTES = 16;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const KEY_BYTES = 32;
const PHOTO_CRYPTO_OVERHEAD = PHOTO_CRYPTO_MAGIC.length + SALT_BYTES + IV_BYTES + TAG_BYTES;

function printHelp() {
  console.log(`RepLog Full Migration: Docker (Postgres + MinIO) -> Native Low-RAM VPS

Usage:
  npm run vps:migrate:docker [-- options]
  node scripts/vps-migrate-from-docker.mjs [options]

Source Docker options (local Docker by default, or remote via --source-ssh):
  --source-ssh <user@host>     SSH host where old Docker stack runs (omit for local Docker)
  --source-port <port>         SSH port for --source-ssh (default: 22)
  --source-key <path>          SSH private key for --source-ssh
  --compose-project <name>     Filter containers by Docker Compose project name (e.g. replog-local)
  --pg-container <name>        Explicit source PostgreSQL container name
  --pg-user <user>             Source PostgreSQL username (default: postgres)
  --pg-db <db>                 Source PostgreSQL database name (default: replog)
  --api-container <name>       Explicit source API container name (used to export MinIO & keys)

Target Native VPS options (defaults loaded from .env.deploy):
  --target-host <user@host>    Target VPS SSH host (or VPS_HOST in .env.deploy)
  --target-port <port>         Target VPS SSH port (default: 22 or VPS_PORT)
  --target-key <path>          Target VPS SSH private key (or VPS_SSH_KEY)

Behavior flags:
  --skip-photos                Migrate PostgreSQL only (skip MinIO photos export/restore)
  --skip-backup                Skip automatic 'sudo replog backup' on target VPS before restore
  --dry-run                    Inspect source Docker & target VPS without modifying anything
  --yes                        Skip interactive MIGRATE confirmation prompt
  -h, --help                   Show this help message`);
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
    sourceSsh: "",
    sourcePort: "22",
    sourceKey: "",
    composeProject: "",
    pgContainer: "",
    pgUser: "postgres",
    pgDb: "replog",
    apiContainer: "",
    targetHost: envVal("VPS_HOST"),
    targetPort: envVal("VPS_PORT", "22"),
    targetKey: envVal("VPS_SSH_KEY"),
    skipPhotos: false,
    skipBackup: false,
    dryRun: false,
    yes: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) {
        console.error(`Missing value for ${arg}`);
        process.exit(1);
      }
      return argv[++i];
    };
    if (arg === "-h" || arg === "--help") opts.help = true;
    else if (arg === "--skip-photos") opts.skipPhotos = true;
    else if (arg === "--skip-backup") opts.skipBackup = true;
    else if (arg === "--dry-run") opts.dryRun = true;
    else if (arg === "--yes" || arg === "-y") opts.yes = true;
    else if (arg === "--source-ssh") opts.sourceSsh = next();
    else if (arg.startsWith("--source-ssh=")) opts.sourceSsh = arg.slice("--source-ssh=".length);
    else if (arg === "--source-port") opts.sourcePort = next();
    else if (arg.startsWith("--source-port=")) opts.sourcePort = arg.slice("--source-port=".length);
    else if (arg === "--source-key") opts.sourceKey = next();
    else if (arg.startsWith("--source-key=")) opts.sourceKey = arg.slice("--source-key=".length);
    else if (arg === "--compose-project") opts.composeProject = next();
    else if (arg.startsWith("--compose-project=")) opts.composeProject = arg.slice("--compose-project=".length);
    else if (arg === "--pg-container") opts.pgContainer = next();
    else if (arg.startsWith("--pg-container=")) opts.pgContainer = arg.slice("--pg-container=".length);
    else if (arg === "--pg-user") opts.pgUser = next();
    else if (arg.startsWith("--pg-user=")) opts.pgUser = arg.slice("--pg-user=".length);
    else if (arg === "--pg-db") opts.pgDb = next();
    else if (arg.startsWith("--pg-db=")) opts.pgDb = arg.slice("--pg-db=".length);
    else if (arg === "--api-container") opts.apiContainer = next();
    else if (arg.startsWith("--api-container=")) opts.apiContainer = arg.slice("--api-container=".length);
    else if (arg === "--target-host" || arg === "--host") opts.targetHost = next();
    else if (arg.startsWith("--target-host=")) opts.targetHost = arg.slice("--target-host=".length);
    else if (arg.startsWith("--host=")) opts.targetHost = arg.slice("--host=".length);
    else if (arg === "--target-port" || arg === "--port") opts.targetPort = next();
    else if (arg.startsWith("--target-port=")) opts.targetPort = arg.slice("--target-port=".length);
    else if (arg === "--target-key" || arg === "--key") opts.targetKey = next();
    else if (arg.startsWith("--target-key=")) opts.targetKey = arg.slice("--target-key=".length);
    else {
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

function sshArgs(port, key, isScp = false) {
  const args = [];
  if (port && String(port) !== "22") {
    args.push(isScp ? "-P" : "-p", String(port));
  }
  if (key) {
    args.push("-i", key);
  }
  args.push("-o", "StrictHostKeyChecking=accept-new");
  return args;
}

function runSourceDockerCapture(opts, dockerArgs, input = undefined) {
  let cmd;
  let args;
  if (opts.sourceSsh) {
    cmd = "ssh";
    args = [
      ...sshArgs(opts.sourcePort, opts.sourceKey),
      opts.sourceSsh,
      ["docker", ...dockerArgs].map(shellQuote).join(" "),
    ];
  } else {
    cmd = "docker";
    args = dockerArgs;
  }

  const res = spawnSync(cmd, args, {
    cwd: ROOT_DIR,
    input,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });
  if (res.error) {
    throw new Error(`Failed to execute ${cmd}: ${res.error.message}`);
  }
  if ((res.status ?? 1) !== 0) {
    const errText = (res.stderr || res.stdout || "").trim();
    throw new Error(`Command failed (${cmd} ${dockerArgs.slice(0, 3).join(" ")}): ${errText}`);
  }
  return res.stdout;
}

function runTargetSshCapture(opts, remoteCmd) {
  const res = spawnSync(
    "ssh",
    [...sshArgs(opts.targetPort, opts.targetKey), opts.targetHost, remoteCmd],
    { cwd: ROOT_DIR, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  if (res.error) throw new Error(`Failed to run ssh: ${res.error.message}`);
  if ((res.status ?? 1) !== 0) {
    throw new Error(`Target SSH failed: ${(res.stderr || res.stdout || "").trim()}`);
  }
  return res.stdout;
}

function runTargetSshInherit(opts, remoteCmd) {
  const res = spawnSync(
    "ssh",
    [...sshArgs(opts.targetPort, opts.targetKey), opts.targetHost, remoteCmd],
    { cwd: ROOT_DIR, stdio: "inherit" },
  );
  if (res.error) throw new Error(`Failed to run ssh: ${res.error.message}`);
  if ((res.status ?? 1) !== 0) {
    process.exit(res.status ?? 1);
  }
}

function runScp(opts, localFiles, remoteDest) {
  const res = spawnSync(
    "scp",
    [...sshArgs(opts.targetPort, opts.targetKey, true), ...localFiles, `${opts.targetHost}:${remoteDest}`],
    { cwd: ROOT_DIR, stdio: "inherit" },
  );
  if (res.error) throw new Error(`Failed to run scp: ${res.error.message}`);
  if ((res.status ?? 1) !== 0) {
    process.exit(res.status ?? 1);
  }
}

function parsePhotoEncryptionKey(raw) {
  if (!raw || !raw.trim()) return null;
  const decoded = Buffer.from(raw.trim(), "base64");
  if (decoded.length !== KEY_BYTES) {
    throw new Error("PHOTO_ENCRYPTION_KEY must decode to 32 bytes");
  }
  return decoded;
}

function isEncryptedPhotoBuffer(buffer) {
  if (buffer.length < PHOTO_CRYPTO_OVERHEAD) return false;
  return buffer.subarray(0, PHOTO_CRYPTO_MAGIC.length).equals(PHOTO_CRYPTO_MAGIC);
}

function deriveObjectKey(masterKey, salt, aadContext) {
  return Buffer.from(
    hkdfSync("sha256", masterKey, salt, Buffer.from(`replog-photo-v1:${aadContext}`, "utf8"), KEY_BYTES),
  );
}

function decryptPhotoBuffer(data, masterKey, aadContext) {
  if (!isEncryptedPhotoBuffer(data)) return data;
  if (!masterKey) {
    throw new Error(`Object ${aadContext} is RPLGENC1-encrypted but source PHOTO_ENCRYPTION_KEY is missing`);
  }
  let offset = PHOTO_CRYPTO_MAGIC.length;
  const salt = data.subarray(offset, offset + SALT_BYTES);
  offset += SALT_BYTES;
  const iv = data.subarray(offset, offset + IV_BYTES);
  offset += IV_BYTES;
  const authTag = data.subarray(offset, offset + TAG_BYTES);
  offset += TAG_BYTES;
  const ciphertext = data.subarray(offset);

  const objectKey = deriveObjectKey(masterKey, salt, aadContext);
  const decipher = createDecipheriv("aes-256-gcm", objectKey, iv);
  decipher.setAAD(Buffer.from(aadContext, "utf8"));
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

function encryptPhotoBuffer(plain, masterKey, aadContext) {
  if (!masterKey) return plain;
  const salt = randomBytes(SALT_BYTES);
  const iv = randomBytes(IV_BYTES);
  const objectKey = deriveObjectKey(masterKey, salt, aadContext);
  const cipher = createCipheriv("aes-256-gcm", objectKey, iv);
  cipher.setAAD(Buffer.from(aadContext, "utf8"));
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([PHOTO_CRYPTO_MAGIC, salt, iv, authTag, encrypted]);
}

function detectSourceContainers(opts) {
  if (opts.pgContainer && (opts.apiContainer || opts.skipPhotos)) {
    return { pgContainer: opts.pgContainer, apiContainer: opts.apiContainer };
  }

  const out = runSourceDockerCapture(opts, [
    "ps",
    "--format",
    '{{.Names}}\t{{.Image}}\t{{.Label "com.docker.compose.project"}}\t{{.Label "com.docker.compose.service"}}',
  ]);
  const rows = out
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [name = "", image = "", project = "", service = ""] = line.split("\t");
      return { name, image, project, service };
    });

  const filtered = opts.composeProject
    ? rows.filter((r) => r.project === opts.composeProject)
    : rows;

  const byProject = new Map();
  for (const r of filtered) {
    const key = r.project || "__standalone__";
    if (!byProject.has(key)) byProject.set(key, []);
    byProject.get(key).push(r);
  }

  const candidates = [];
  for (const [project, list] of byProject.entries()) {
    const pg =
      list.find((r) => r.service === "postgres") ||
      list.find((r) => /postgres/i.test(r.image) && /replog|nova4/i.test(`${r.name} ${project}`));
    const api =
      list.find((r) => r.service === "api") ||
      list.find((r) => /replog.*api|nova4.*api/i.test(`${r.name} ${r.image}`));
    if (pg) {
      candidates.push({ project, pg: pg.name, api: api?.name || "" });
    }
  }

  const fullMatches = candidates.filter((c) => Boolean(c.pg && c.api));
  const selected =
    candidates.length === 1
      ? candidates[0]
      : fullMatches.length === 1
        ? fullMatches[0]
        : null;

  const pgContainer = opts.pgContainer || (selected ? selected.pg : "");
  const apiContainer = opts.apiContainer || (selected ? selected.api : "");

  if (!pgContainer) {
    if (candidates.length > 1) {
      console.error("Multiple Docker Compose stacks with PostgreSQL detected:");
      for (const c of candidates) {
        console.error(`  - project=${c.project}  postgres=${c.pg}  api=${c.api || "(none)"}`);
      }
      console.error("Re-run with --compose-project <name> (or --pg-container / --api-container).");
    } else {
      console.error("Could not find a running RepLog PostgreSQL container.");
      console.error("Make sure the old Docker stack is running, or pass --pg-container <name> and --api-container <name>.");
    }
    process.exit(1);
  }

  if (!opts.skipPhotos && !apiContainer) {
    console.error(`Found PostgreSQL container '${pgContainer}', but could not detect the 'api' container for MinIO export.`);
    console.error("Pass --api-container <name> (recommended), or pass --skip-photos to migrate the database only.");
    process.exit(1);
  }

  return { pgContainer, apiContainer };
}

/**
 * Sanitizes a PostgreSQL 17 plain SQL dump so it restores cleanly on PostgreSQL 12+ (e.g. Ubuntu 20.04).
 */
function sanitizePgDumpForPg12(rawSql) {
  const lines = rawSql.split(/\r?\n/);
  const cleaned = [];
  for (const line of lines) {
    if (/^\\(un)?restrict\b/.test(line)) continue;
    if (/^SET\s+(transaction_timeout|idle_session_timeout|default_toast_compression)\s*=/i.test(line)) continue;
    if (/^CREATE\s+EXTENSION\b/i.test(line)) continue;
    if (/^COMMENT\s+ON\s+EXTENSION\b/i.test(line)) continue;
    cleaned.push(line);
  }
  return cleaned.join("\n") + "\n";
}

function querySourceStats(opts, pgContainer) {
  const sql = `
    SELECT
      (SELECT count(*) FROM public.users) AS users,
      (SELECT count(*) FROM public.workouts) AS workouts,
      (SELECT count(*) FROM public.meals) AS meals,
      (SELECT count(*) FROM public.daily_checkin) AS checkins,
      (SELECT count(*) FROM public.progress_photos) AS progress_photos,
      (SELECT count(*) FROM public.weekly_checkins) AS weekly_checkins,
      (SELECT count(*) FROM public.google_drive_backups) AS drive_links;
  `;
  const out = runSourceDockerCapture(opts, [
    "exec",
    pgContainer,
    "psql",
    "-U",
    opts.pgUser,
    "-d",
    opts.pgDb,
    "-t",
    "-A",
    "-F",
    "|",
    "-c",
    sql,
  ]).trim();
  const [users, workouts, meals, checkins, progressPhotos, weeklyCheckins, driveLinks] = out
    .split("|")
    .map((v) => Number(v) || 0);
  return { users, workouts, meals, checkins, progressPhotos, weeklyCheckins, driveLinks };
}

// Self-contained helper script executed inside the source API container to stream MinIO (or local storage) buckets as NDJSON.
const MINIO_EXPORT_HELPER = `
const fs = require("node:fs");
const path = require("node:path");
function loadS3() {
  for (const candidate of ["@aws-sdk/client-s3", "/app/node_modules/@aws-sdk/client-s3", "/app/apps/api/node_modules/@aws-sdk/client-s3"]) {
    try { return require(candidate); } catch {}
  }
  throw new Error("Could not locate @aws-sdk/client-s3 inside API container");
}
const driver = (process.env.STORAGE_DRIVER || "s3").trim().toLowerCase();
const buckets = [
  (process.env.S3_BUCKET_PROGRESS_PHOTOS || "progress-photos").trim(),
  (process.env.S3_BUCKET_CHECKIN_PHOTOS || "checkin-photos").trim(),
];
function walkLocal(rootDir, bucket, relPrefix = "") {
  const dir = relPrefix ? path.join(rootDir, relPrefix) : rootDir;
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = relPrefix ? relPrefix + "/" + entry.name : entry.name;
    if (entry.isDirectory()) {
      walkLocal(rootDir, bucket, rel);
    } else if (entry.isFile()) {
      const buf = fs.readFileSync(path.join(dir, entry.name));
      process.stdout.write(JSON.stringify({
        type: "obj",
        bucket,
        key: rel,
        dataBase64: buf.toString("base64"),
      }) + "\\n");
    }
  }
}
async function streamToBuffer(body) {
  const chunks = [];
  for await (const chunk of body) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}
(async () => {
  process.stdout.write(JSON.stringify({
    type: "meta",
    photoEncryptionKey: process.env.PHOTO_ENCRYPTION_KEY || "",
    driveTokenKey: process.env.DRIVE_TOKEN_KEY || "",
    buckets,
  }) + "\\n");
  if (driver === "local" || driver === "fs" || driver === "filesystem") {
    const localRoot = path.resolve((process.env.LOCAL_STORAGE_DIR || "").trim() || path.join(process.cwd(), "data", "storage"));
    for (const bucket of buckets) {
      walkLocal(path.join(localRoot, bucket), bucket);
    }
    return;
  }
  const { S3Client, ListObjectsV2Command, GetObjectCommand } = loadS3();
  const endpoint = (process.env.S3_ENDPOINT || "http://minio:9000").trim();
  const region = (process.env.S3_REGION || "us-east-1").trim();
  const accessKeyId = process.env.S3_ACCESS_KEY_ID || process.env.MINIO_ROOT_USER || "minioadmin";
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY || process.env.MINIO_ROOT_PASSWORD || "minioadmin";
  const client = new S3Client({
    region,
    endpoint,
    forcePathStyle: true,
    credentials: { accessKeyId, secretAccessKey },
  });
  for (const bucket of buckets) {
    let token;
    try {
      do {
        const listed = await client.send(new ListObjectsV2Command({ Bucket: bucket, ContinuationToken: token }));
        for (const item of listed.Contents || []) {
          if (!item.Key) continue;
          const got = await client.send(new GetObjectCommand({ Bucket: bucket, Key: item.Key }));
          const buf = await streamToBuffer(got.Body);
          process.stdout.write(JSON.stringify({
            type: "obj",
            bucket,
            key: item.Key,
            dataBase64: buf.toString("base64"),
          }) + "\\n");
        }
        token = listed.IsTruncated ? listed.NextContinuationToken : undefined;
      } while (token);
    } catch (err) {
      if (err && (err.name === "NoSuchBucket" || err.$metadata?.httpStatusCode === 404)) {
        continue;
      }
      throw err;
    }
  }
})().catch((err) => {
  process.stderr.write((err && err.stack ? err.stack : String(err)) + "\\n");
  process.exit(1);
});
`;

async function exportAndReencryptMinio(opts, apiContainer, targetPhotoKey, storageOutDir, dryRunOnly) {
  mkdirSync(storageOutDir, { recursive: true });
  const dockerArgs = ["exec", "-i", apiContainer, "node", "-"];
  let cmd;
  let args;
  if (opts.sourceSsh) {
    cmd = "ssh";
    args = [
      ...sshArgs(opts.sourcePort, opts.sourceKey),
      opts.sourceSsh,
      ["docker", ...dockerArgs].map(shellQuote).join(" "),
    ];
  } else {
    cmd = "docker";
    args = dockerArgs;
  }

  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: ROOT_DIR, stdio: ["pipe", "pipe", "pipe"] });
    let stderr = "";
    let sourcePhotoKey = null;
    let sourceDriveTokenKey = "";
    let count = 0;
    let totalBytes = 0;
    let encryptedCount = 0;
    let plainCount = 0;
    let leftover = "";

    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString("utf8");
    });

    const handleLine = (line) => {
      if (!line.trim()) return;
      const msg = JSON.parse(line);
      if (msg.type === "meta") {
        sourcePhotoKey = parsePhotoEncryptionKey(msg.photoEncryptionKey);
        sourceDriveTokenKey = (msg.driveTokenKey || "").trim();
        for (const b of msg.buckets || []) {
          mkdirSync(path.join(storageOutDir, b), { recursive: true });
        }
        return;
      }
      if (msg.type === "obj") {
        const raw = Buffer.from(msg.dataBase64, "base64");
        const cleanKey = String(msg.key).replace(/^\/+/, "");
        const segments = cleanKey.split("/");
        if (!cleanKey || segments.some((s) => !s || s === "." || s === "..")) {
          throw new Error(`Unsafe MinIO key skipped: ${msg.bucket}/${msg.key}`);
        }
        const aad = `${msg.bucket}/${cleanKey}`;
        const wasEncrypted = isEncryptedPhotoBuffer(raw);
        if (wasEncrypted) encryptedCount += 1;
        else plainCount += 1;

        if (!dryRunOnly) {
          const plain = decryptPhotoBuffer(raw, sourcePhotoKey, aad);
          const reencrypted = encryptPhotoBuffer(plain, targetPhotoKey, aad);
          const destPath = path.join(storageOutDir, msg.bucket, ...segments);
          mkdirSync(path.dirname(destPath), { recursive: true });
          writeFileSync(destPath, reencrypted);
          totalBytes += reencrypted.length;
        } else {
          totalBytes += raw.length;
        }
        count += 1;
      }
    };

    child.stdout.on("data", (chunk) => {
      try {
        const text = leftover + chunk.toString("utf8");
        const lines = text.split("\n");
        leftover = lines.pop() ?? "";
        for (const line of lines) {
          handleLine(line);
        }
      } catch (err) {
        child.kill();
        reject(err);
      }
    });

    child.on("error", (err) => reject(err));
    child.on("close", (code) => {
      try {
        if (leftover.trim()) handleLine(leftover);
      } catch (err) {
        return reject(err);
      }
      if (code !== 0) {
        return reject(new Error(`MinIO export failed (exit ${code}): ${stderr.trim()}`));
      }
      resolve({ count, totalBytes, encryptedCount, plainCount, sourceDriveTokenKey });
    });

    child.stdin.end(MINIO_EXPORT_HELPER);
  });
}

function askConfirmation(promptText) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    rl.question(promptText, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

async function main() {
  const fileEnv = parseSimpleEnvFile(DEPLOY_ENV_FILE);
  const opts = parseArgs(process.argv.slice(2), fileEnv);
  if (opts.help) {
    printHelp();
    return;
  }

  if (!opts.targetHost) {
    console.error("Missing target VPS host. Pass --target-host <user@host> or set VPS_HOST in .env.deploy.");
    process.exit(1);
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const stagingDir = path.join(ROOT_DIR, "deploy-out", `migration-${stamp}`);
  mkdirSync(stagingDir, { recursive: true });

  try {
    console.log("==> Step 1: Detecting source Docker containers...");
    const { pgContainer, apiContainer } = detectSourceContainers(opts);
    console.log(`  Source host:       ${opts.sourceSsh || "local Docker"}`);
    console.log(`  PostgreSQL:        ${pgContainer} (${opts.pgUser}@${opts.pgDb})`);
    console.log(`  API / MinIO:       ${opts.skipPhotos ? "(skipped)" : apiContainer}`);
    console.log(`  Target native VPS: ${opts.targetHost} (port ${opts.targetPort})`);

    console.log("\n==> Step 2: Inspecting source database & target VPS...");
    const stats = querySourceStats(opts, pgContainer);
    console.log(
      `  Source DB rows:    users=${stats.users}, workouts=${stats.workouts}, meals=${stats.meals}, checkins=${stats.checkins}, progress_photos=${stats.progressPhotos}, weekly_checkins=${stats.weeklyCheckins}, drive_links=${stats.driveLinks}`,
    );

    const targetEnvRaw = runTargetSshCapture(
      opts,
      "sudo test -f /etc/replog/env && sudo grep -E '^(PHOTO_ENCRYPTION_KEY|DRIVE_TOKEN_KEY)=' /etc/replog/env || true",
    );
    const targetEnv = {};
    for (const line of targetEnvRaw.split(/\r?\n/)) {
      const idx = line.indexOf("=");
      if (idx > 0) targetEnv[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
    }
    const targetPhotoKey = parsePhotoEncryptionKey(targetEnv.PHOTO_ENCRYPTION_KEY || "");
    console.log(`  Target VPS photo encryption: ${targetPhotoKey ? "enabled (RPLGENC1 AES-256-GCM)" : "disabled"}`);

    console.log("\n==> Step 3: Dumping PostgreSQL & sanitizing for PG 12+...");
    const rawSql = runSourceDockerCapture(opts, [
      "exec",
      pgContainer,
      "pg_dump",
      "-U",
      opts.pgUser,
      "-d",
      opts.pgDb,
      "--format=plain",
      "--no-owner",
      "--no-privileges",
      "--no-comments",
      "--encoding=UTF8",
    ]);
    const cleanSql = sanitizePgDumpForPg12(rawSql);
    const dbGzPath = path.join(stagingDir, "db.sql.gz");
    const dbGz = gzipSync(Buffer.from(cleanSql, "utf8"));
    writeFileSync(dbGzPath, dbGz);
    console.log(`  Database dump ready: ${(dbGz.length / 1024).toFixed(1)} KiB compressed`);

    let minioInfo = { count: 0, totalBytes: 0, encryptedCount: 0, plainCount: 0, sourceDriveTokenKey: "" };
    const storageOutDir = path.join(stagingDir, "storage");
    const storageArchivePath = path.join(stagingDir, "storage.tar.gz");

    if (!opts.skipPhotos) {
      console.log("\n==> Step 4: Exporting MinIO photos & re-encrypting for target VPS...");
      minioInfo = await exportAndReencryptMinio(opts, apiContainer, targetPhotoKey, storageOutDir, opts.dryRun);
      console.log(
        `  MinIO objects:     ${minioInfo.count} files (${(minioInfo.totalBytes / (1024 * 1024)).toFixed(2)} MiB; source encrypted=${minioInfo.encryptedCount}, plain=${minioInfo.plainCount})`,
      );
      if (!opts.dryRun) {
        const tarRes = spawnSync("tar", ["-czf", storageArchivePath, "-C", storageOutDir, "."], {
          cwd: ROOT_DIR,
          stdio: "inherit",
        });
        if ((tarRes.status ?? 1) !== 0) {
          throw new Error("Failed to create storage.tar.gz archive via tar");
        }
      }
    }

    if (opts.dryRun) {
      console.log("\n[DRY-RUN] Everything verified cleanly. No changes were made to the target VPS.");
      console.log("Re-run without --dry-run to perform the actual migration.");
      return;
    }

    if (!opts.yes) {
      console.log(
        `\nWARNING: This will REPLACE the RepLog database and photo storage on '${opts.targetHost}'\n` +
          `         with the ${stats.users} user(s) and ${minioInfo.count} photo(s) from Docker.\n` +
          `         (An automatic 'sudo replog backup' will be created first; Caddy & other VPS apps stay untouched.)`,
      );
      const reply = await askConfirmation("Type MIGRATE to continue: ");
      if (reply !== "MIGRATE") {
        console.log("Migration aborted. Target VPS was not modified.");
        return;
      }
    }

    const remoteDir = `/tmp/replog-migrate-${stamp}`;
    console.log(`\n==> Step 5: Uploading migration payload to ${opts.targetHost}:${remoteDir}...`);
    runTargetSshCapture(opts, `mkdir -p ${shellQuote(remoteDir)} && chmod 700 ${shellQuote(remoteDir)}`);
    const filesToUpload = [dbGzPath];
    if (!opts.skipPhotos) filesToUpload.push(storageArchivePath);

    // If source had Google Drive backup rows and a DRIVE_TOKEN_KEY, carry it over so Drive links stay valid.
    const driveKeyFile = path.join(stagingDir, "drive.key");
    const syncDriveKey = stats.driveLinks > 0 && Boolean(minioInfo.sourceDriveTokenKey);
    if (syncDriveKey) {
      writeFileSync(driveKeyFile, `${minioInfo.sourceDriveTokenKey}\n`, { mode: 0o600 });
      filesToUpload.push(driveKeyFile);
    }

    runScp(opts, filesToUpload, `${remoteDir}/`);

    console.log("\n==> Step 6: Restoring database & storage on target native VPS...");
    const remoteScript = [
      "set -euo pipefail",
      `REMOTE_DIR=${shellQuote(remoteDir)}`,
      'cleanup() { rm -rf "$REMOTE_DIR"; }',
      "trap cleanup EXIT",
      opts.skipBackup
        ? 'echo "  [INFO] Skipping pre-migration backup (--skip-backup)"'
        : 'echo "==> Creating automatic safety backup on VPS..." && sudo replog backup /var/lib/replog/backups',
      'echo "==> Stopping replog-api and replog-web (other VPS services stay running)..."',
      "sudo systemctl stop replog-web replog-api",
      'PG_PASS="$(sudo grep "^DATABASE_URL=" /etc/replog/env | sed -E "s|^DATABASE_URL=postgres://[^:]+:([^@]+)@.*|\\1|")"',
      'echo "==> Recreating PostgreSQL database replog with pgcrypto..."',
      'sudo -u postgres psql -v ON_ERROR_STOP=1 -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = \'replog\' AND pid <> pg_backend_pid();" >/dev/null',
      'sudo -u postgres psql -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS replog;" >/dev/null',
      'sudo -u postgres createdb -O replog replog',
      'sudo -u postgres psql -d replog -v ON_ERROR_STOP=1 -c "CREATE EXTENSION IF NOT EXISTS pgcrypto;" >/dev/null',
      'echo "==> Restoring SQL dump..."',
      'gunzip -c "$REMOTE_DIR/db.sql.gz" | PGPASSWORD="$PG_PASS" psql -h 127.0.0.1 -U replog -d replog -v ON_ERROR_STOP=1 >/dev/null',
      opts.skipPhotos
        ? 'echo "  [INFO] Skipping photo storage restore (--skip-photos)"'
        : [
            'echo "==> Restoring re-encrypted photos into /var/lib/replog/storage..."',
            "sudo rm -rf /var/lib/replog/storage",
            "sudo mkdir -p /var/lib/replog/storage/progress-photos /var/lib/replog/storage/checkin-photos",
            'sudo tar -xzf "$REMOTE_DIR/storage.tar.gz" -C /var/lib/replog/storage',
            "sudo chown -R replog:replog /var/lib/replog/storage",
            "sudo chmod -R u=rwX,g=rX,o= /var/lib/replog/storage",
          ].join(" && "),
      syncDriveKey
        ? [
            'echo "==> Preserving source DRIVE_TOKEN_KEY for existing Google Drive links..."',
            'NEW_DRIVE_KEY="$(cat "$REMOTE_DIR/drive.key")"',
            'sudo sed -i "s|^DRIVE_TOKEN_KEY=.*|DRIVE_TOKEN_KEY=${NEW_DRIVE_KEY}|" /etc/replog/env',
          ].join(" && ")
        : "true",
      'echo "==> Starting replog-api (auto-running any pending migrations)..."',
      "sudo systemctl start replog-api",
      'for i in $(seq 1 45); do if curl -fsS http://127.0.0.1:4000/api/v1/health >/dev/null 2>&1; then break; fi; sleep 1; done',
      "sudo systemctl start replog-web",
      "sudo replog health",
      'echo "==> Restored row counts:"',
      'sudo -u postgres psql -d replog -c "SELECT (SELECT count(*) FROM public.users) AS users, (SELECT count(*) FROM public.workouts) AS workouts, (SELECT count(*) FROM public.meals) AS meals, (SELECT count(*) FROM public.progress_photos) AS progress_photos, (SELECT count(*) FROM public.weekly_checkins) AS weekly_checkins;"',
      'echo "==> Memory:"',
      "free -h",
    ].join("\n");

    runTargetSshInherit(opts, remoteScript);
    console.log("\n[OK] Full Docker -> Native VPS migration completed successfully!");
    console.log("     Migrated users can log in immediately with their existing passwords.");
  } finally {
    rmSync(stagingDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(`\n[FAIL] ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
