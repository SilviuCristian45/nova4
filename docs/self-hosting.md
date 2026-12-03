# Self-hosting RepLog

RepLog supports **four self-hosting modes**, all with zero Supabase dependencies:

| Mode | Best for | Components |
| --- | --- | --- |
| **1. Ultra-Lightweight Native VPS (`native-lite` — Zero Docker)** | **1 GiB RAM VPSes** (e.g. Oracle Cloud `VM.Standard.E2.1.Micro`) — builds locally on PC, zero Docker, ~190–310 MiB RSS | `systemd` (`replog-api`, `replog-web`) + tuned PostgreSQL 17 + Node 24 + Caddy (static offload) + encrypted local disk storage. Guide: **[docs/vps-lite-deploy.md](./vps-lite-deploy.md)** |
| **2. Single-Container Docker (All-in-One)** | Easiest Docker setup anywhere (`Dockerfile.aio`) | 1 container (PostgreSQL 17 + API with encrypted local disk storage + Next.js Web + Caddy) + 1 volume (`/data`) |
| **3. Linux Installer (`scripts/install.sh`) — Native or Docker AIO** | 2+ GiB RAM Ubuntu/Debian servers wanting 1-command on-host build + `replog` CLI | Native `systemd` (`replog-api`, `replog-web`) + PostgreSQL 17 + Node.js 24 + Caddy (or single-container Docker AIO) |
| **4. Multi-Container Docker Compose (`docker-compose.yml`)** | Production setups wanting S3/MinIO/R2 separation | 5 services (`postgres`, `minio`, `api`, `web`, `caddy`) |

---

## Quick Start A — Single-Container Docker (All-in-One)

Uses `STORAGE_DRIVER=local` (AES-256-GCM encrypted photos on `/data/storage`, no MinIO needed) and auto-generates persistent secrets in `/data/.env` on first boot:

```bash
# Build once (or pull a prebuilt image)
docker build -f Dockerfile.aio -t replog:aio .

# Local HTTP (http://localhost)
docker run -d --name replog -p 80:80 -v replog_data:/data replog:aio

# Production HTTPS with automatic Let's Encrypt (https://fit.example.com)
docker run -d --name replog \
  -p 80:80 -p 443:443 \
  -v replog_data:/data \
  -e DOMAIN=fit.example.com \
  replog:aio
```

Or with [docker-compose.aio.yml](../docker-compose.aio.yml):

```bash
# Local
npm run docker:aio:up

# Production HTTPS
DOMAIN=fit.example.com docker compose -f docker-compose.aio.yml up -d --build
```

Behind an existing reverse proxy (Nginx / Traefik / Cloudflare Tunnel / ngrok):

```bash
docker run -d --name replog \
  -p 127.0.0.1:8080:80 \
  -v replog_data:/data \
  -e DOMAIN=fit.example.com \
  -e PUBLIC_SCHEME=https \
  -e SITE_ADDRESS=:80 \
  replog:aio
```

---

## Quick Start B — Linux Installer (`install.sh`, with or without Docker)

On Ubuntu/Debian, [scripts/install.sh](../scripts/install.sh) installs RepLog in either **Single-Container Docker AIO** or **Native Linux without Docker** (`systemd` + PostgreSQL 17 + Node.js 24 + Caddy) and installs the `/usr/local/bin/replog` management CLI:

```bash
# Interactive installer (from a cloned repo)
sudo bash scripts/install.sh

# Non-interactive: bare-metal Linux WITHOUT Docker
sudo bash scripts/install.sh --mode native --domain fit.example.com --yes

# Non-interactive: single-container Docker AIO
sudo bash scripts/install.sh --mode docker-aio --domain fit.example.com --yes

# Via curl (interactive or non-interactive)
curl -fsSL https://raw.githubusercontent.com/SilviuCristian45/nova4/main/scripts/install.sh | sudo bash

# Via curl (non-interactive native Linux WITHOUT Docker)
curl -fsSL https://raw.githubusercontent.com/SilviuCristian45/nova4/main/scripts/install.sh \
  | sudo bash -s -- --mode native --domain fit.example.com --yes

# Via curl (non-interactive single-container Docker AIO)
curl -fsSL https://raw.githubusercontent.com/SilviuCristian45/nova4/main/scripts/install.sh \
  | sudo bash -s -- --mode docker-aio --domain fit.example.com --yes
```

After installation, manage RepLog with `/usr/local/bin/replog`:

```bash
sudo replog status      # service / container state
sudo replog health      # PostgreSQL + API + Web + Caddy checks
sudo replog logs        # live logs
sudo replog backup      # creates pg_dump + encrypted storage + env archive
sudo replog restore <archive.tar.gz>
sudo replog update      # pulls updates, rebuilds/recreates, runs migrations
```

> **Android Mobile App (APK):** The mobile app source lives in **[SilviuCristian45/nova3](https://github.com/SilviuCristian45/nova3)**, with pre-built `.apk` downloads in **[nova4 Releases](https://github.com/SilviuCristian45/nova4/releases)** / **[nova3 Releases](https://github.com/SilviuCristian45/nova3/releases)**. See the mobile setup & sync guide right below.

---

## Connecting the Android App (`nova3`) & Mobile Sync

The release Android APK supports **both** local Wi-Fi `http://192.168.x.x` connections (so you do **not** need a domain or HTTPS if you only sync at home) and `https://` for syncing from anywhere on mobile data. You do **not** need `ngrok` — pick whichever setup fits you best.

### 1. Home Wi-Fi Only — Local LAN IP (`http://192.168.x.x`, No Domain, No HTTPS)

Ideal if you log workouts offline at the gym and sync automatically when you get home on the same Wi-Fi:

1. Find your server/PC's local LAN IP (`ipconfig` on Windows, `hostname -I` on Linux — e.g. `192.168.1.50`). Tip: assign a **static DHCP lease** in your router so the IP never changes after reboot.
2. Start RepLog with `SITE_ADDRESS=:80` so Caddy accepts requests addressed to the LAN IP (not only `localhost`):
   ```bash
   docker run -d --name replog \
     -p 80:80 \
     -v replog_data:/data \
     -e DOMAIN=192.168.1.50 \
     -e PUBLIC_SCHEME=http \
     -e SITE_ADDRESS=:80 \
     -e COOKIE_SECURE=false \
     replog:aio
   ```
   *(For bare-metal Linux via `install.sh`, run `sudo bash scripts/install.sh --mode native --domain 192.168.1.50 --scheme http --yes`.)*
3. Allow inbound TCP port `80` in your host firewall for your local network.
4. In the Android app, enter `http://192.168.1.50`, sign in, and sync whenever you are on home Wi-Fi.

### 2. VPS with a Domain or Free DuckDNS (Sync from Anywhere — Automatic HTTPS)

1. Point a DNS `A` record (`fit.example.com` or a free `myreplog.duckdns.org` subdomain) to your server's public IPv4 address.
2. Open TCP ports `80` and `443` in your firewall.
3. Install/start RepLog with `DOMAIN=fit.example.com` (Caddy automatically provisions and renews a trusted Let's Encrypt TLS certificate).
4. Use `https://fit.example.com` in the Android app.

### 3. Home PC / Home Server with Tailscale (Sync from Anywhere — No Domain, No Open Ports)

If you host RepLog at home and want to sync from the gym over mobile data without buying a domain or forwarding router ports:

1. Install **Tailscale** on your server/PC and on your Android phone, signed into the same Tailscale account, and enable **MagicDNS + HTTPS Certificates** in the Tailscale admin console.
2. Start RepLog accepting local HTTP on port `8080` with your Tailscale hostname as `DOMAIN`:
   ```bash
   docker run -d --name replog \
     -p 127.0.0.1:8080:80 \
     -v replog_data:/data \
     -e DOMAIN=my-server.tailnet-name.ts.net \
     -e PUBLIC_SCHEME=https \
     -e SITE_ADDRESS=:80 \
     -e COOKIE_SECURE=true \
     replog:aio
   ```
3. Expose it with a real Let's Encrypt HTTPS certificate via Tailscale Serve:
   ```bash
   tailscale serve --bg http://127.0.0.1:8080
   ```
4. In the Android app, enter `https://my-server.tailnet-name.ts.net`. It works on both Wi-Fi and mobile data, and only your own Tailscale devices can reach it.

### 4. Home Server with Cloudflare Tunnel (Own Domain, No Open Ports)

If you own a domain on Cloudflare and host RepLog at home without port forwarding:

1. Start RepLog on loopback with `DOMAIN=fit.example.com`, `PUBLIC_SCHEME=https`, `SITE_ADDRESS=:80`, `COOKIE_SECURE=true` (e.g. `-p 127.0.0.1:8080:80`).
2. Configure `cloudflared` to route `https://fit.example.com` → `http://127.0.0.1:8080`.
3. Use `https://fit.example.com` in the Android app.

*(Note: `ngrok` via `npm run docker:ngrok` is only intended for quick temporary testing.)*

### How to Verify & Run Sync in the Android App

1. **Test connectivity from your phone's browser first:** open `<YOUR_SERVER_URL>/api/v1/health`. You must see:
   ```json
   {"status":"ok","timestamp":"..."}
   ```
   If this does not load in the phone browser, fix DNS / firewall / Tailscale before configuring the app.
2. **Create or verify your account:** register on `<YOUR_SERVER_URL>/register` (or directly from the mobile app if `DISABLE_SIGNUP=false`).
3. **Configure the mobile app:** open RepLog on Android, paste your base server URL (e.g. `https://fit.example.com` — no trailing `/api/v1`), and sign in.
4. **Sync flow:**
   - The first sync runs an initial full pull (`GET /api/v1/sync/pull?cursor=0`) to populate your workouts, exercises, nutrition logs, metrics, and check-ins on the phone.
   - Offline edits made on your phone are queued locally and pushed idempotently (`POST /api/v1/sync/push`) with last-write-wins conflict resolution, followed by an incremental pull (`GET /api/v1/sync/pull?cursor=<last_cursor>`).
   - Both the Web PWA and the Android app share the exact same PostgreSQL database and encrypted photo storage.

---

## Multi-Container Docker Compose (5 Services, S3/MinIO)

One `docker-compose.yml` starts the entire self-hosted stack in **5 services**, with zero Supabase dependencies:

| Service | What it is |
| --- | --- |
| `postgres` | PostgreSQL 17 (`postgres:17-alpine`) storing all RepLog data (`replog` database) |
| `minio` | S3-compatible object storage (`pgsty/silo`, open-source MinIO fork) for private `progress-photos` and `checkin-photos` buckets |
| `api` | RepLog NestJS 11 + TypeORM REST API (auto-runs TypeORM migrations, auto-creates MinIO buckets, and runs the hourly Google Drive backup cron natively via `@nestjs/schedule`) |
| `web` | RepLog Next.js standalone PWA frontend |
| `caddy` | The only public entry point (ports `80`/`443`), automatic HTTPS via Let's Encrypt |

Caddy serves everything on one public domain (`https://DOMAIN`):

- `/api/v1/*` and `/api/docs*` → `api:4000`
- `/progress-photos/*` and `/checkin-photos/*` → `minio:9000` (exact path and `Host` preserved so AWS SigV4 presigned URLs work same-origin with no extra CORS setup)
- `/*` → `web:3000`

No separate API subdomain, no Supabase containers, and no external cron container.

## Deploy

> **Low-RAM VPS (e.g. 1 GiB RAM + Swap)?** Do **not** run `docker compose up -d --build` on the VPS — build images on your PC instead and transfer them via `docker save` / `docker load` using [docker-compose.override.yml](../docker-compose.override.yml), `npm run vps:build`, and `npm run vps:deploy` / `npm run vps:release`. See the step-by-step guide in **[docs/vps-deploy.md](./vps-deploy.md)**.

### Option 1 — Build directly on the VPS (2+ GiB RAM recommended)

1. **VPS**: Docker + Docker Compose v2, DNS `A` record for `DOMAIN` pointing to the VPS, ports `80` and `443` open.
2. **Secrets and config**:
   ```bash
   git clone <repo> && cd nova4
   node scripts/gen-secrets.mjs      # prints POSTGRES_PASSWORD, JWT_ACCESS_SECRET, MINIO_ROOT_USER, MINIO_ROOT_PASSWORD, PHOTO_ENCRYPTION_KEY, DRIVE_TOKEN_KEY, CRON_SECRET
   cp .env.example .env              # paste them in and set DOMAIN
   ```
   `POSTGRES_PASSWORD`, `MINIO_ROOT_*`, and `PHOTO_ENCRYPTION_KEY` are persisted in volumes / encrypted blobs — do not change them after initial bootstrap. With `PHOTO_ENCRYPTION_KEY` set, all progress and check-in photos are encrypted with AES-256-GCM before being written to S3/MinIO (unreadable in the MinIO/Silo console or storage backups; decrypted in memory by the API only for the owner or their currently active coach). To encrypt any legacy plaintext photos already in MinIO, run `node scripts/encrypt-existing-photos.ts`.
3. **Start**:
   ```bash
   docker compose up -d --build
   ```
   On first boot, `api` automatically applies pending TypeORM migrations (`TYPEORM_MIGRATIONS_RUN=true`) and creates the private `progress-photos` and `checkin-photos` buckets in MinIO (`S3_AUTO_CREATE_BUCKETS=true`).
   Verify everything is healthy with `docker compose ps` and open `https://DOMAIN`.
4. **Create your account** on `/register`. If nobody else should be able to sign up afterwards, set `DISABLE_SIGNUP=true` in `.env` and run `docker compose up -d api`.
5. **Optional features**:
   - **Google Drive automatic backup**: set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI=https://<DOMAIN>/api/v1/drive/callback` (add the exact same URI in Google Cloud Console), `DRIVE_TOKEN_KEY`, and `CRON_SECRET`. The hourly scheduler runs inside `api` automatically when `DRIVE_CRON_ENABLED=true`.
   - **USDA food search fallback**: set `USDA_API_KEY`.
   - **Coach self-serve**: set `COACH_SELF_SERVE=false` to disable self-serve coach role activation on `/register` and `/settings`.
   - **Super Admin dashboard (`/admin`)**: set `SUPER_ADMIN_EMAILS=you@example.com` (comma-separated allowlist). Only listed accounts see the **Admin** button and can access `/admin` / `/api/v1/admin/*` to create, edit, disable/enable, reset passwords, or delete accounts. Leave empty to keep `/admin` completely closed.
   - **OpenAPI / Swagger UI**: set `SWAGGER_ENABLED=true` to expose `https://<DOMAIN>/api/docs` (disabled by default in production).

### Option 2 — Build on your PC and deploy via `docker load` (Low-RAM VPS)

For 1 GiB RAM VPSes (or any host where you do not want to clone source code or run Docker builds):

1. Copy `.env.deploy.example` to `.env.deploy` on your PC and set `VPS_HOST` (and `VPS_SSH_KEY` if needed).
2. Run `npm run vps:build` to build `replog-api:latest` + `replog-web:latest` and export `deploy-out/replog-images.tar.gz`.
3. Run `npm run vps:deploy` (or `npm run vps:release` to build + deploy in one step). The script uploads `docker-compose.yml`, `docker-compose.override.yml`, `Caddyfile`, `.env.example`, and the image archive, loads the images on the VPS, and starts/updates the stack with `docker compose up -d --no-build`.
4. Full guide (initial `.env` bootstrap, swap/RAM tuning, OCI firewall rules, manual fallback, and troubleshooting): **[docs/vps-deploy.md](./vps-deploy.md)**.

## Operations

| Task | Command |
| --- | --- |
| Logs | `docker compose logs -f api web` (or `postgres`, `minio`, `caddy`) |
| Update | `git pull && docker compose up -d --build` (new TypeORM migrations run automatically on `api` startup) |
| Status | `docker compose ps` |
| SQL console | `docker compose exec postgres psql -U postgres -d replog` |
| Applied migrations | `docker compose exec postgres psql -U postgres -d replog -c "select * from migrations;"` |
| API health | `docker compose exec api wget -qO- http://127.0.0.1:4000/api/v1/health` |

Unlike the legacy Supabase setup, `DOMAIN` is **not** baked into the Next.js bundle — changing `DOMAIN` only requires updating `.env` and running `docker compose up -d`.

### Backups

All persistent state lives in two Docker volumes (`postgres_data` and `minio_data`):

```bash
docker compose exec -T postgres pg_dump -U postgres -Fc replog > replog-$(date +%F).dump
docker run --rm -v <project>_minio_data:/data -v "$PWD":/out alpine tar czf /out/minio-$(date +%F).tgz -C /data .
```

Find the exact volume name with `docker volume ls`. In-app JSON export and Google Drive backups remain per-user safety nets on top of full volume backups.

### Restore from backup

1. Stop `api` and `web` so nothing writes during restore:
   ```bash
   docker compose stop api web
   ```
2. Restore PostgreSQL dump:
   ```bash
   docker compose exec -T postgres pg_restore -U postgres -d replog --clean --if-exists < replog-YYYY-MM-DD.dump
   ```
3. Restore MinIO data volume (if needed):
   ```bash
   docker compose stop minio
   docker run --rm -v <project>_minio_data:/data -v "$PWD":/in alpine sh -c "rm -rf /data/* && tar xzf /in/minio-YYYY-MM-DD.tgz -C /data"
   ```
4. Start the stack again and verify health:
   ```bash
   docker compose up -d
   docker compose ps
   ```

### Accessing Adminer safely on a production VPS

`adminer` is defined under `profiles: ["tools"]` and bound strictly to `127.0.0.1:8081` — it does **not** start during a normal `docker compose up -d` and is never exposed to the public internet.

If you ever need a temporary DB GUI on the VPS:
1. Start it on the VPS: `docker compose --profile tools up -d adminer`
2. Open an SSH tunnel from your local machine: `ssh -L 8081:127.0.0.1:8081 user@your-vps`
3. Open `http://localhost:8081` locally (`PostgreSQL`, server `postgres`, user `postgres`, db `replog`, password from `.env`).
4. Stop it when finished: `docker compose --profile tools stop adminer && docker compose --profile tools rm -f adminer`

### Production Pre-Deploy Checklist

- [ ] DNS `A` record for `DOMAIN` points to the VPS; firewall allows only `22` (SSH), `80` (HTTP), `443` (HTTPS).
- [ ] `.env` permissions restricted (`chmod 600 .env`) and never committed to git.
- [ ] `PUBLIC_SCHEME=https`, `COOKIE_SECURE=true`, `SWAGGER_ENABLED=false` (unless you intentionally expose `/api/docs`).
- [ ] `POSTGRES_PASSWORD`, `JWT_ACCESS_SECRET`, `MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD` generated with `node scripts/gen-secrets.mjs`.
- [ ] After creating your own account, set `DISABLE_SIGNUP=true` if this is a private instance (`docker compose up -d api`).
- [ ] Automated off-site cron backup configured on the host for `pg_dump` + `minio_data`.
- [ ] If using Google Drive backups: OAuth consent screen published **In production** and redirect URI set to `https://<DOMAIN>/api/v1/drive/callback`.

## Migrating existing data from Supabase

### Option A — Full database + storage migration (`scripts/migrate-from-supabase.ts`)

Use the built-in idempotent migration script to move all users, password hashes, domain data (30 tables in FK order), and photos from hosted or self-hosted Supabase into the new Postgres + MinIO stack.

Existing Supabase `bcrypt` (`$2a$`/`$2b$`) hashes are preserved in `public.users.password_hash`; RepLog's `PasswordService` transparently verifies them and upgrades each hash on the user's next login.

1. Start the new stack once (or run `npm run migration:run --workspace=@replog/api`) so the target PostgreSQL schema is initialized.
2. Run a **dry run** first to verify connectivity and counts:
   ```bash
   SOURCE_DATABASE_URL="postgres://postgres:<supabase-db-pass>@<supabase-host>:5432/postgres" \
   TARGET_DATABASE_URL="postgres://postgres:<new-pass>@localhost:5432/replog" \
   S3_ENDPOINT="http://localhost:9000" \
   S3_ACCESS_KEY_ID="<MINIO_ROOT_USER>" \
   S3_SECRET_ACCESS_KEY="<MINIO_ROOT_PASSWORD>" \
   SUPABASE_URL="https://<project>.supabase.co" \
   SUPABASE_SERVICE_ROLE_KEY="<service-role-key>" \
   node scripts/migrate-from-supabase.ts --dry-run
   ```
3. Run the actual migration (safe to re-run — uses `ON CONFLICT DO NOTHING` in Postgres and skips objects already present in MinIO):
   ```bash
   node scripts/migrate-from-supabase.ts
   ```

Useful flags & modes:
- `--skip-storage`: migrate PostgreSQL data only.
- `--skip-db`: migrate `progress-photos` and `checkin-photos` objects only.
- `--batch-size=500` / `--concurrency=5`: tune insert batch size and parallel S3 uploads.
- **Self-hosted Supabase file backend**: instead of `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`, you can point `SUPABASE_STORAGE_DIR` to an extracted copy of the old `storage_data` volume.

### Option B — Per-user JSON export / import

For single-user migrations, you can also use **Settings → Your data → Download** on the old instance, register on the new instance, and import the JSON file (and restore progress photos from Google Drive backup if enabled).
