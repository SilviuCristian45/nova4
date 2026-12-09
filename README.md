# RepLog

Bilingual (`ro` / `en`) fitness, nutrition, and coaching PWA & mobile companion built as a self-hosted monorepo:

- **`apps/web`** — Next.js 16 (App Router, standalone, PWA + IndexedDB offline logging, Tailwind CSS 4)
- **`apps/api`** — NestJS 11 + TypeORM + PostgreSQL 17 + encrypted local disk storage or S3/MinIO + OpenAPI/Swagger (`/api/docs`) + built-in hourly Google Drive backup cron
- **`packages/shared`** — Pure domain logic, validation, and shared TypeScript types (strength progression, PR & plateau detection, adaptive TDEE energy targets, coaching analytics, meal plans, units)

## Features

- **Strength & Cardio Workouts**: log sets, RIR, warm-up/working/drop sets, cardio sessions, drafts, rest timer, all-time exercise PRs, 4-session plateau hints, interactive charts, and UTF-8 CSV export.
- **Nutrition & Macros**: daily meal logging, custom & shared Open Food Facts / USDA barcode food search, reusable meal templates, adaptive calorie targets (Mifflin-St Jeor or regression-based TDEE), and coach-assigned meal plans with shareable public links (`/plan/[token]`).
- **Daily Metrics & Check-ins**: daily steps, body weight (`kg`/`lb` conversion, stored in `kg`), daily check-ins (energy, satiety, sleep 1–10 + notes), and weekly coach check-ins with progress photos.
- **Encrypted Progress Photos**: browser-resized (1600px JPEG, max 200/account), encrypted at rest with AES-256-GCM on local disk (`STORAGE_DRIVER=local`) or private S3/MinIO buckets (`STORAGE_DRIVER=s3`), with side-by-side comparison.
- **Coaching Suite**: public/invite-only training programs, enrollment workflow, client adherence analytics, workout feedback/reactions, weekly check-in reviews, and meal plans.
- **Offline-First PWA**: IndexedDB queue for workouts, steps, body weight, and daily check-ins with atomic, idempotent replay (`POST /api/v1/offline/sync`) and per-account queue isolation.
- **GDPR & Backups**: full JSON export/import, guaranteed storage-before-DB account/data erasure, one-command `replog backup` / `replog restore`, and automatic encrypted Google Drive backups (`drive.appdata` scope, including progress photos).

## Self-Hosting (Quick Start)

RepLog can be self-hosted in **1 single Docker container**, **natively on Linux without Docker (`install.sh`)**, or with the **5-service Docker Compose stack**. Full reference: **[docs/self-hosting.md](./docs/self-hosting.md)**.

### Option 1 — One-Command Linux Installer (`curl` + `install.sh`)

Works on Ubuntu / Debian. Prompts you to pick either **Single-Container Docker (All-in-One)** or **Native Linux without Docker** (`systemd` + PostgreSQL 17 + Node.js 24 + Caddy), generates all secrets automatically, starts the app, runs healthchecks, and installs the `/usr/local/bin/replog` management CLI:

```bash
# Interactive installer (choose Single-Container Docker or Native Linux without Docker)
curl -fsSL https://raw.githubusercontent.com/SilviuCristian45/nova4/main/scripts/install.sh | sudo bash

# Non-interactive: Native Linux WITHOUT Docker
curl -fsSL https://raw.githubusercontent.com/SilviuCristian45/nova4/main/scripts/install.sh \
  | sudo bash -s -- --mode native --domain fit.example.com --yes

# Non-interactive: Single-Container Docker (All-in-One)
curl -fsSL https://raw.githubusercontent.com/SilviuCristian45/nova4/main/scripts/install.sh \
  | sudo bash -s -- --mode docker-aio --domain fit.example.com --yes
```

After installation, manage your instance from anywhere with `replog`:

```bash
sudo replog status                   # container / systemd service status
sudo replog health                   # PostgreSQL + API + Web + Caddy healthchecks
sudo replog logs                     # live logs (or: sudo replog logs api|web|caddy)
sudo replog env                      # non-secret runtime config & encrypted photo count
sudo replog user list|add|passwd     # create/list users, reset passwords, disable/enable
sudo replog admin list|add|remove    # manage SUPER_ADMIN_EMAILS (/admin) + restart API
sudo replog backup                   # full backup archive (pg_dump + encrypted photos + env)
sudo replog restore <archive.tar.gz> # restore from backup
sudo replog update                   # pull updates, rebuild/recreate, apply DB migrations
sudo replog uninstall                # remove services (keeps data unless --purge is passed)
```

> Pentru ghidul complet de deploy nativ fără Docker pe VPS 1 GB RAM și manualul de operare (rollback, backup/restore, useri/admini, rulare acasă fără VPS), vezi **[docs/vps-native-deploy.md](./docs/vps-native-deploy.md)** și **[docs/ops-runbook.md](./docs/ops-runbook.md)**.

### Option 2 — Single-Container Docker (All-in-One)

Everything runs inside **1 container** (PostgreSQL 17 + API with `STORAGE_DRIVER=local` + Next.js Web + Caddy) with **1 persistent volume (`/data`)** and auto-generated secrets on first boot:

```bash
# Build once from source (or use a prebuilt image)
docker build -f Dockerfile.aio -t replog:aio .

# Local HTTP (http://localhost)
docker run -d --name replog -p 80:80 -v replog_data:/data replog:aio

# Production HTTPS with automatic Let's Encrypt
docker run -d --name replog \
  -p 80:80 -p 443:443 \
  -v replog_data:/data \
  -e DOMAIN=fit.example.com \
  replog:aio
```

Or via [docker-compose.aio.yml](./docker-compose.aio.yml):

```bash
npm run docker:aio:up      # build & start single container on http://localhost
npm run docker:aio:logs    # follow logs
npm run docker:aio:down    # stop container (keeps replog_data volume)
```

### Option 3 — Multi-Container Docker Compose (5 Services + S3/MinIO)

For production deployments that prefer separate containers and S3/MinIO/R2 object storage (`postgres`, `minio`, `api`, `web`, `caddy`), see [docker-compose.yml](./docker-compose.yml), **[docs/self-hosting.md](./docs/self-hosting.md)**, and **[docs/vps-deploy.md](./docs/vps-deploy.md)** (1 GiB RAM low-memory VPS guide).

## Android App (APK) & Mobile Sync

The RepLog mobile companion app is developed in **[SilviuCristian45/nova3](https://github.com/SilviuCristian45/nova3)**. Pre-built Android **`.apk`** builds are published under **[nova4 Releases](https://github.com/SilviuCristian45/nova4/releases)** (and **[nova3 Releases](https://github.com/SilviuCristian45/nova3/releases)**).

### Installing & Connecting the APK

1. Open **[Releases](https://github.com/SilviuCristian45/nova4/releases)** on your Android device and download the latest `*.apk` asset.
2. Tap the downloaded file to install (enable **Install unknown apps** for your browser/file manager if prompted).
3. Verify your server is reachable from your phone's browser by opening `<YOUR_SERVER_URL>/api/v1/health` (you should see `{"status":"ok",...}`).
4. Open the RepLog Android app, enter your server URL (e.g. `https://fit.example.com`), sign in, and trigger sync (`GET /api/v1/sync/pull` + `POST /api/v1/sync/push`).

### Choosing a Server URL for Mobile Sync (No `ngrok` Required)

The release APK allows **both** local LAN `http://192.168.x.x` (no domain or HTTPS needed when syncing at home on Wi-Fi) and `https://` for syncing from anywhere:

| Setup | Recommended URL | Requirements |
| --- | --- | --- |
| **Home Wi-Fi only (no domain, no HTTPS)** | `http://192.168.x.x` | Log offline at the gym, sync when back on home Wi-Fi. Start RepLog with `SITE_ADDRESS=:80 PUBLIC_SCHEME=http COOKIE_SECURE=false` |
| **Home PC / Raspberry Pi — sync from anywhere (no domain, no open ports)** | `https://<host>.<tailnet>.ts.net` | **Tailscale Serve** (`tailscale serve --bg http://127.0.0.1:8080`) — free private HTTPS accessible only on your devices |
| **VPS with a domain** (or free DuckDNS) | `https://fit.example.com` | **Automatic HTTPS** — built-in Caddy issues a Let's Encrypt certificate on ports `80`/`443` |
| **Home PC with your own domain (no open ports)** | `https://fit.example.com` | **Cloudflare Tunnel** (`cloudflared` → `http://127.0.0.1:8080`) |

Full step-by-step setup for local LAN IP, Tailscale, Cloudflare Tunnel, and mobile sync troubleshooting: **[docs/self-hosting.md#connecting-the-android-app-nova3--mobile-sync](./docs/self-hosting.md#connecting-the-android-app-nova3--mobile-sync)**.

> RepLog is also an **installable PWA** — on Android (Chrome) or iOS (Safari), you can open your self-hosted HTTPS URL and use **Add to Home Screen** without installing an APK.

## Local Development

Requires **Node.js 24+** (native `crypto.argon2` and built-in TypeScript test runner) and **Docker** (for local PostgreSQL + MinIO).

1. **Install dependencies**:
   ```bash
   npm install
   npm run build:shared
   ```
2. **Start local PostgreSQL 17 + MinIO**:
   ```bash
   docker compose -f docker-compose.dev.yml up -d
   ```
   *(If port `5432` or `9000` is already in use, override `DEV_POSTGRES_PORT` / `DEV_MINIO_PORT`.)*
3. **Configure API environment**:
   ```bash
   cp apps/api/.env.example apps/api/.env
   ```
   Fill in `JWT_ACCESS_SECRET` (or generate secrets with `node scripts/gen-secrets.mjs`).
   *(Optional: set `STORAGE_DRIVER=local` in `apps/api/.env` if you want to run locally without MinIO.)*
4. **Run API and Web in separate terminals**:
   ```bash
   npm run dev:api   # http://localhost:4000/api/v1 (Swagger: http://localhost:4000/api/docs)
   npm run dev:web   # http://localhost:3000 (proxies /api/v1/* to API)
   ```

> Service workers / PWA caching are intentionally disabled in `npm run dev:web`. To test offline PWA behavior locally, run the full local Docker stack below (`npm run docker:local`), or run `npm run build` and start both apps in production mode.

### Full Local Docker Stack (All Containers + Adminer) & ngrok Tunnel

To run the complete production-like stack (`postgres`, `minio`, `api`, `web`, `caddy`, plus local-only `adminer` on `http://localhost:8081`) directly in Docker on `http://localhost` (with auto-generated persistent secrets in `.env.docker.local`):

```bash
npm run docker:local        # build & start all containers on http://localhost (+ Adminer on :8081)
npm run docker:local:logs   # follow logs
npm run docker:local:down   # stop containers (keeps Postgres & MinIO data)
npm run docker:local:reset  # stop containers and wipe local Docker volumes
```

To expose your local Docker stack over HTTPS with `ngrok` (runs Docker + HTTP healthchecks first, then executes `ngrok http 80 --host-header=localhost`):

```bash
# Windows (PowerShell)
npm run docker:ngrok                    # healthcheck + start ngrok
npm run docker:ngrok -- -CheckOnly      # healthcheck only
npm run docker:ngrok -- -AutoStart      # start Docker stack if stopped, then ngrok

# Linux (Bash)
npm run docker:ngrok:sh                 # healthcheck + start ngrok
./scripts/ngrok-tunnel.sh --check-only  # healthcheck only
./scripts/ngrok-tunnel.sh --auto-start  # start Docker stack if stopped, then ngrok
```

## Testing & Verification

```bash
npm run typecheck                                   # TypeScript checks across shared, api, web
npm run test:shared                                 # Pure domain unit tests (packages/shared)
npm run test:web                                    # Web & offline unit tests (apps/web)
npm run test:api                                    # NestJS unit tests (apps/api)
npm run test:api:e2e                                # NestJS E2E integration tests (requires Postgres + MinIO)
node --test scripts/migrate-from-supabase.test.mjs  # Supabase migration script tests
npm run build                                       # Production build (shared + api + web with webpack PWA)
```

## Documentation

Complete engineering documentation lives in [`docs/`](./docs/README.md):

- **[docs/architecture.md](./docs/architecture.md)** — system architecture, monorepo layout, auth/refresh flow, RBAC guards, 32-table DB schema, storage (`local` & S3/MinIO SigV4), offline PWA, and design system
- **[docs/development.md](./docs/development.md)** — full local dev guide (hot-reload mode, full local Docker + Adminer, TypeORM migrations, tests & isolated E2E setup)
- **[docs/feature-development.md](./docs/feature-development.md)** — step-by-step playbook for implementing new features (`shared` → TypeORM → NestJS → GDPR checklist → Next.js → Offline → Tests)
- **[docs/self-hosting.md](./docs/self-hosting.md)** — all self-hosting modes (Single-Container Docker AIO, Native Linux without Docker via `install.sh` + `replog` CLI, 5-service Docker Compose + Caddy HTTPS), backups & restore, safe Adminer SSH tunnel, and pre-deploy checklist
- **[docs/vps-deploy.md](./docs/vps-deploy.md)** — low-RAM (1 GiB) VPS deployment via PC build + `docker load`
- **[docs/troubleshooting.md](./docs/troubleshooting.md)** — real-world issues, pitfalls, and fixes (Node 24 Argon2, workspaces Docker, MinIO SigV4, cookies/CORS, Supabase IPv6, Tailwind 4, PWA/SW, Google Drive)
