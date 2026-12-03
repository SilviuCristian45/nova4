#!/usr/bin/env bash
# RepLog Ultra-Lightweight Native VPS Setup (ZERO Docker, ZERO MinIO, ZERO build on VPS)
# Tuned specifically for ~1 GiB RAM + Swap Ubuntu/Debian VPSes (e.g. Oracle Cloud E2.1.Micro).
#
# Installs and tunes ONLY the minimal runtime:
#   - Node.js 24 LTS runtime (no git clone, no npm install, no webpack build on VPS)
#   - PostgreSQL 17 (tuned for ~25-45 MiB RSS, loopback-only)
#   - Caddy reverse proxy (GOMEMLIMIT=32MiB, serves /_next/static/* directly from disk)
#   - Hardened systemd services (replog-api + replog-web) with cgroup memory caps
#   - Encrypted local disk photo storage (STORAGE_DRIVER=local, AES-256-GCM)
#   - journald & sysctl low-RAM limits + /usr/local/bin/replog management CLI
#
# Usage:
#   sudo bash scripts/vps-lite-setup.sh --domain fit.example.com
#   sudo bash scripts/vps-lite-setup.sh --domain 203.0.113.10 --scheme http --yes
#   sudo bash scripts/vps-lite-setup.sh --domain fit.example.com --no-caddy --yes
#
# Options:
#   --domain <domain-or-ip>      Public domain (e.g. fit.example.com) or VPS IP
#   --scheme <http|https>        Public scheme (auto: http for IP/localhost, https for domains)
#   --http-port <port>           HTTP port (default: 80)
#   --https-port <port>          HTTPS port (default: 443)
#   --admin-email <email>        Optional SUPER_ADMIN_EMAILS entry
#   --deploy-user <user>         Non-root SSH user allowed to upload bundles (default: $SUDO_USER)
#   --no-caddy                   Skip Caddy installation/config (use your own reverse proxy)
#   --swap-gb <N>                Ensure at least N GiB swapfile at /swapfile (optional)
#   --yes, -y                    Non-interactive mode
#   -h, --help                   Show this help message

set -euo pipefail

DOMAIN=""
PUBLIC_SCHEME=""
HTTP_PORT=80
HTTPS_PORT=443
ADMIN_EMAIL=""
DEPLOY_USER="${SUDO_USER:-}"
USE_CADDY=1
SWAP_GB=0
NON_INTERACTIVE=0

INSTALL_ROOT="/opt/replog"
RELEASES_DIR="/opt/replog/releases"
CURRENT_LINK="/opt/replog/current"
DATA_DIR="/var/lib/replog"
CONFIG_DIR="/etc/replog"
INSTALL_CONF="/etc/replog/install.conf"
NATIVE_ENV_FILE="/etc/replog/env"

if [[ -t 1 && -z "${NO_COLOR:-}" ]]; then
  C_RESET=$'\033[0m' C_CYAN=$'\033[36m' C_GREEN=$'\033[32m' C_YELLOW=$'\033[33m' C_RED=$'\033[31m' C_GRAY=$'\033[90m'
else
  C_RESET="" C_CYAN="" C_GREEN="" C_YELLOW="" C_RED="" C_GRAY=""
fi

step() { printf "\n%s==> %s%s\n" "$C_CYAN" "$1" "$C_RESET"; }
ok()   { printf "  %s[OK]%s   %s\n" "$C_GREEN" "$C_RESET" "$1"; }
warn() { printf "  %s[WARN]%s %s\n" "$C_YELLOW" "$C_RESET" "$1"; }
fail() { printf "  %s[FAIL]%s %s\n" "$C_RED" "$C_RESET" "$1" >&2; }
info() { printf "  %s[INFO]%s %s\n" "$C_GRAY" "$C_RESET" "$1"; }

usage() {
  sed -n '2,30p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --domain)      DOMAIN="$2"; shift 2 ;;
    --scheme)      PUBLIC_SCHEME="$2"; shift 2 ;;
    --http-port)   HTTP_PORT="$2"; shift 2 ;;
    --https-port)  HTTPS_PORT="$2"; shift 2 ;;
    --admin-email) ADMIN_EMAIL="$2"; shift 2 ;;
    --deploy-user) DEPLOY_USER="$2"; shift 2 ;;
    --no-caddy)    USE_CADDY=0; shift ;;
    --swap-gb)     SWAP_GB="$2"; shift 2 ;;
    --yes|-y)      NON_INTERACTIVE=1; shift ;;
    -h|--help)     usage; exit 0 ;;
    *)             fail "Unknown option: $1 (use --help)"; exit 1 ;;
  esac
done

if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
  fail "Please run as root: sudo bash scripts/vps-lite-setup.sh [options]"
  exit 1
fi

if [[ "$(uname -s)" != "Linux" ]] || ! command -v apt-get >/dev/null 2>&1; then
  fail "This setup script targets Debian/Ubuntu Linux servers."
  exit 1
fi

prompt_read() {
  local prompt_text="$1"
  local default_val="$2"
  local reply=""
  if (( NON_INTERACTIVE == 1 )); then
    printf "%s" "$default_val"
    return 0
  fi
  if [[ -r /dev/tty ]]; then
    read -r -p "$prompt_text [$default_val]: " reply </dev/tty || true
  fi
  printf "%s" "${reply:-$default_val}"
}

is_ip_or_localhost() {
  local val="$1"
  [[ "$val" == "localhost" || "$val" == "127.0.0.1" ]] && return 0
  [[ "$val" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]] && return 0
  return 1
}

step "RepLog Ultra-Lightweight Native VPS Setup (Zero Docker)"

if [[ -z "$DOMAIN" ]]; then
  DOMAIN="$(prompt_read "Public domain (e.g. fit.example.com) or VPS IP for HTTP" "localhost")"
fi

if [[ -z "$PUBLIC_SCHEME" ]]; then
  if is_ip_or_localhost "$DOMAIN"; then
    PUBLIC_SCHEME="http"
  else
    PUBLIC_SCHEME="https"
  fi
fi

if [[ "$PUBLIC_SCHEME" == "https" ]]; then
  COOKIE_SECURE="true"
else
  COOKIE_SECURE="false"
fi

if [[ -z "$ADMIN_EMAIL" && $NON_INTERACTIVE -eq 0 ]]; then
  ADMIN_EMAIL="$(prompt_read "Optional Super Admin email for /admin dashboard (blank to disable)" "")"
fi

info "Public URL:  ${PUBLIC_SCHEME}://${DOMAIN}"
info "Mode:        native-lite (zero Docker, zero build on VPS)"
info "Install dir: ${INSTALL_ROOT}"
info "Data dir:    ${DATA_DIR}"

gen_hex()    { openssl rand -hex "$1"; }
gen_b64()    { openssl rand -base64 "$1" | tr -d '\n'; }
gen_b64url() { openssl rand -base64 "$1" | tr '+/' '-_' | tr -d '=\n'; }

# ---------------------------------------------------------------------------
# 1. Base packages + Node.js 24 + PostgreSQL 17 + Caddy
# ---------------------------------------------------------------------------
step "Installing minimal runtime packages (Node.js 24, PostgreSQL, Caddy)"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq ca-certificates curl gnupg lsb-release openssl

install_node_24() {
  local current_major=0
  if command -v node >/dev/null 2>&1; then
    current_major="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
  fi
  if (( current_major >= 24 )); then
    ok "Node.js $(node -v) already installed"
    return 0
  fi
  info "Installing Node.js 24 LTS via NodeSource..."
  curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
  apt-get install -y -qq nodejs
  ok "Installed Node.js $(node -v)"
}

install_postgres() {
  if command -v psql >/dev/null 2>&1 && systemctl list-unit-files | grep -q '^postgresql'; then
    ok "PostgreSQL already installed ($(psql --version))"
    systemctl enable --now postgresql
    return 0
  fi

  local codename
  codename="$(. /etc/os-release && echo "${VERSION_CODENAME}")"
  info "Installing PostgreSQL 17 from PGDG repository (codename: ${codename})..."
  install -d /usr/share/postgresql-common/pgdg
  curl -fsSL -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc \
    https://www.postgresql.org/media/keys/ACCC4CF8.asc

  echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt ${codename}-pgdg main" \
    > /etc/apt/sources.list.d/pgdg.list

  if apt-get update -qq 2>/dev/null && apt-get install -y -qq postgresql-17 postgresql-contrib-17 2>/dev/null; then
    systemctl enable --now postgresql
    ok "Installed PostgreSQL 17 (PGDG)"
    return 0
  fi

  # Fallback for EOL Ubuntu codenames (e.g. focal) archived on apt-archive.postgresql.org.
  warn "Primary PGDG repo unavailable for '${codename}'; trying apt-archive / distro PostgreSQL..."
  echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt-archive.postgresql.org/pub/repos/apt ${codename}-pgdg main" \
    > /etc/apt/sources.list.d/pgdg.list

  if apt-get update -qq 2>/dev/null && apt-get install -y -qq postgresql-17 postgresql-contrib-17 2>/dev/null; then
    systemctl enable --now postgresql
    ok "Installed PostgreSQL 17 (PGDG archive)"
    return 0
  fi

  rm -f /etc/apt/sources.list.d/pgdg.list
  apt-get update -qq
  apt-get install -y -qq postgresql postgresql-contrib
  systemctl enable --now postgresql
  ok "Installed distro PostgreSQL ($(psql --version))"
}

install_caddy() {
  if command -v caddy >/dev/null 2>&1; then
    ok "Caddy already installed ($(caddy version | head -n1))"
    return 0
  fi
  info "Installing Caddy from official Cloudsmith repository..."
  apt-get install -y -qq debian-keyring debian-archive-keyring apt-transport-https
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' \
    | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' \
    > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -qq
  apt-get install -y -qq caddy
  systemctl enable --now caddy
  ok "Installed Caddy"
}

install_node_24
install_postgres
if (( USE_CADDY == 1 )); then
  install_caddy
fi

# ---------------------------------------------------------------------------
# 2. Optional swapfile sizing + sysctl + journald low-RAM tuning
# ---------------------------------------------------------------------------
step "Applying 1 GiB RAM host tuning (PostgreSQL, journald, sysctl)"

if (( SWAP_GB > 0 )); then
  local_swap_mb="$(free -m | awk '/^Swap:/ {print $2}')"
  target_swap_mb=$(( SWAP_GB * 1024 ))
  if (( local_swap_mb < target_swap_mb - 64 )); then
    info "Configuring ${SWAP_GB}G swapfile at /swapfile..."
    swapoff /swapfile 2>/dev/null || true
    rm -f /swapfile
    fallocate -l "${SWAP_GB}G" /swapfile || dd if=/dev/zero of=/swapfile bs=1M count="$target_swap_mb" status=none
    chmod 600 /swapfile
    mkswap /swapfile >/dev/null
    swapon /swapfile
    if ! grep -q '^/swapfile ' /etc/fstab; then
      echo '/swapfile none swap sw 0 0' >> /etc/fstab
    fi
    ok "Swapfile configured (${SWAP_GB}G)"
  else
    ok "Swap already >= ${SWAP_GB}G (${local_swap_mb} MiB)"
  fi
fi

mkdir -p /etc/systemd/journald.conf.d
cat > /etc/systemd/journald.conf.d/99-replog-lite.conf <<'EOF'
# Keep systemd-journald tiny on 1 GiB RAM VPSes
[Journal]
SystemMaxUse=50M
RuntimeMaxUse=16M
MaxRetentionSec=14day
EOF
systemctl restart systemd-journald || true
ok "Capped systemd-journald (50M disk / 16M RAM)"

cat > /etc/sysctl.d/99-replog-lite.conf <<'EOF'
# RepLog low-RAM VPS tuning: avoid premature swapping, reclaim dentry/inode cache cleanly
vm.swappiness=20
vm.vfs_cache_pressure=100
EOF
sysctl --system >/dev/null 2>&1 || true
ok "Applied vm.swappiness=20"

# Tune active PostgreSQL cluster for ~25-45 MiB RSS.
PG_VER="$(pg_lsclusters -h 2>/dev/null | awk 'NR==1 {print $1}' || true)"
PG_CLUSTER="$(pg_lsclusters -h 2>/dev/null | awk 'NR==1 {print $2}' || true)"
if [[ -n "$PG_VER" && -n "$PG_CLUSTER" && -d "/etc/postgresql/${PG_VER}/${PG_CLUSTER}/conf.d" ]]; then
  cat > "/etc/postgresql/${PG_VER}/${PG_CLUSTER}/conf.d/99-replog-lite.conf" <<'EOF'
# RepLog Ultra-Lightweight PostgreSQL tuning for ~1 GiB RAM VPS
listen_addresses = '127.0.0.1'
shared_buffers = 24MB
effective_cache_size = 96MB
work_mem = 2MB
maintenance_work_mem = 16MB
wal_buffers = 1MB
min_wal_size = 32MB
max_wal_size = 128MB
checkpoint_completion_target = 0.9
max_connections = 20
max_worker_processes = 2
max_parallel_workers = 0
max_parallel_workers_per_gather = 0
autovacuum_max_workers = 1
huge_pages = off
EOF
  systemctl restart postgresql
  ok "Tuned PostgreSQL ${PG_VER}/${PG_CLUSTER} (shared_buffers=24MB, max_connections=20)"
else
  warn "Could not auto-detect /etc/postgresql/<ver>/<cluster>/conf.d; skipped PostgreSQL tuning."
fi

# ---------------------------------------------------------------------------
# 3. System user, directories, secrets (/etc/replog/env), PostgreSQL DB
# ---------------------------------------------------------------------------
step "Configuring system user, directories, secrets, and PostgreSQL database"

if ! id -u replog >/dev/null 2>&1; then
  useradd --system --home-dir "$DATA_DIR" --create-home --shell /usr/sbin/nologin replog
  ok "Created system user 'replog'"
fi

mkdir -p "$INSTALL_ROOT" "$RELEASES_DIR" "$DATA_DIR/storage" "$CONFIG_DIR"
# /opt/replog must be traversable by 'caddy' so Caddy can serve /_next/static/* from disk.
chown replog:replog "$INSTALL_ROOT" "$RELEASES_DIR"
chmod 755 "$INSTALL_ROOT" "$RELEASES_DIR"

chown -R replog:replog "$DATA_DIR"
chmod 750 "$DATA_DIR" "$DATA_DIR/storage"

local_pg_pass=""
if [[ ! -f "$NATIVE_ENV_FILE" ]]; then
  local_pg_pass="$(gen_hex 24)"
  jwt_secret="$(gen_b64url 48)"
  photo_key="$(gen_b64 32)"
  drive_key="$(gen_b64 32)"
  cron_secret="$(gen_hex 32)"

  umask 027
  cat > "$NATIVE_ENV_FILE" <<EOF
# RepLog native-lite environment (generated by scripts/vps-lite-setup.sh)
NODE_ENV=production
HOST=127.0.0.1
PORT=4000
DATABASE_URL=postgres://replog:${local_pg_pass}@127.0.0.1:5432/replog
DB_POOL_MAX=5
DB_POOL_IDLE_MS=30000
TYPEORM_MIGRATIONS_RUN=true
STORAGE_DRIVER=local
LOCAL_STORAGE_DIR=${DATA_DIR}/storage
JWT_ACCESS_SECRET=${jwt_secret}
JWT_ACCESS_TTL_SECONDS=900
REFRESH_TOKEN_TTL_DAYS=30
COOKIE_SECURE=${COOKIE_SECURE}
COOKIE_DOMAIN=
CORS_ORIGINS=${PUBLIC_SCHEME}://${DOMAIN}
TRUST_PROXY=true
SWAGGER_ENABLED=false
DISABLE_SIGNUP=false
COACH_SELF_SERVE=true
SUPER_ADMIN_EMAILS=${ADMIN_EMAIL}
THROTTLE_TTL_MS=60000
THROTTLE_LIMIT=120
PHOTO_ENCRYPTION_KEY=${photo_key}
DRIVE_TOKEN_KEY=${drive_key}
CRON_SECRET=${cron_secret}
DRIVE_CRON_ENABLED=true
EOF
  chown root:replog "$NATIVE_ENV_FILE"
  chmod 640 "$NATIVE_ENV_FILE"
  ok "Generated persistent secrets at $NATIVE_ENV_FILE"
else
  ok "Reusing existing environment at $NATIVE_ENV_FILE"
  local_pg_pass="$(grep '^DATABASE_URL=' "$NATIVE_ENV_FILE" | sed -E 's|^DATABASE_URL=postgres://[^:]+:([^@]+)@.*|\1|')"
fi

escaped_pw="${local_pg_pass//\'/\'\'}"
if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='replog'" | grep -q 1; then
  sudo -u postgres psql -v ON_ERROR_STOP=1 -c "CREATE ROLE replog WITH LOGIN PASSWORD '${escaped_pw}';" >/dev/null
else
  sudo -u postgres psql -v ON_ERROR_STOP=1 -c "ALTER ROLE replog WITH PASSWORD '${escaped_pw}';" >/dev/null
fi
if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='replog'" | grep -q 1; then
  sudo -u postgres createdb -O replog replog
fi
ok "PostgreSQL role 'replog' and database 'replog' ready"

# ---------------------------------------------------------------------------
# 4. Hardened low-RAM systemd units + Caddy config
# ---------------------------------------------------------------------------
step "Installing low-RAM systemd services (replog-api, replog-web)"

NODE_BIN="$(command -v node)"

cat > /etc/systemd/system/replog-api.service <<EOF
[Unit]
Description=RepLog NestJS API (native-lite)
After=network-online.target postgresql.service
Requires=postgresql.service
Wants=network-online.target

[Service]
Type=simple
User=replog
Group=replog
WorkingDirectory=${CURRENT_LINK}/api
EnvironmentFile=${NATIVE_ENV_FILE}
Environment=NODE_OPTIONS=--max-old-space-size=160 --optimize-for-size
ExecStart=${NODE_BIN} ${CURRENT_LINK}/api/apps/api/dist/main.js
Restart=on-failure
RestartSec=5
MemoryHigh=192M
MemoryMax=288M
OOMScoreAdjust=100
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ReadWritePaths=${DATA_DIR}

[Install]
WantedBy=multi-user.target
EOF

cat > /etc/systemd/system/replog-web.service <<EOF
[Unit]
Description=RepLog Next.js Web (native-lite)
After=network-online.target replog-api.service
Wants=replog-api.service

[Service]
Type=simple
User=replog
Group=replog
WorkingDirectory=${CURRENT_LINK}/web
Environment=NODE_ENV=production
Environment=NEXT_TELEMETRY_DISABLED=1
Environment=PORT=3000
Environment=HOSTNAME=127.0.0.1
Environment=INTERNAL_API_URL=http://127.0.0.1:4000
Environment=COACH_SELF_SERVE=true
Environment=NODE_OPTIONS=--max-old-space-size=144 --optimize-for-size
ExecStart=${NODE_BIN} ${CURRENT_LINK}/web/apps/web/server.js
Restart=on-failure
RestartSec=5
MemoryHigh=176M
MemoryMax=256M
OOMScoreAdjust=200
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict

[Install]
WantedBy=multi-user.target
EOF

if (( USE_CADDY == 1 )); then
  step "Configuring Caddy (GOMEMLIMIT=32MiB + static asset offload)"
  mkdir -p /etc/systemd/system/caddy.service.d
  cat > /etc/systemd/system/caddy.service.d/replog-lite.conf <<'EOF'
[Service]
Environment=GOMEMLIMIT=32MiB
Environment=GOGC=50
MemoryHigh=48M
MemoryMax=96M
EOF

  if [[ -f /etc/caddy/Caddyfile && ! -f /etc/caddy/Caddyfile.pre-replog.bak ]]; then
    cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.pre-replog.bak
  fi

  if [[ "$PUBLIC_SCHEME" == "http" ]] && is_ip_or_localhost "$DOMAIN"; then
    SITE_ADDR=":${HTTP_PORT}"
  elif [[ "$PUBLIC_SCHEME" == "http" && "$HTTP_PORT" != "80" ]]; then
    SITE_ADDR="http://${DOMAIN}:${HTTP_PORT}"
  else
    SITE_ADDR="${PUBLIC_SCHEME}://${DOMAIN}"
  fi

  cat > /etc/caddy/Caddyfile <<EOF
# RepLog native-lite Caddyfile:
#   /_next/static/* -> served directly from disk (zero Node.js RAM/CPU)
#   /api/v1/*       -> NestJS API (127.0.0.1:4000)
#   /api/docs*      -> Swagger UI (when SWAGGER_ENABLED=true)
#   /*              -> Next.js standalone (127.0.0.1:3000)
${SITE_ADDR} {
	encode zstd gzip

	handle_path /_next/static/* {
		root * ${CURRENT_LINK}/web/apps/web/.next/static
		header Cache-Control "public, max-age=31536000, immutable"
		file_server
	}
	handle /api/v1/* {
		reverse_proxy 127.0.0.1:4000
	}
	handle /api/docs* {
		reverse_proxy 127.0.0.1:4000
	}
	handle {
		reverse_proxy 127.0.0.1:3000
	}
}
EOF
  caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null
  systemctl daemon-reload
  systemctl enable --now caddy
  systemctl restart caddy
  ok "Caddy configured for ${SITE_ADDR} (GOMEMLIMIT=32MiB)"
else
  systemctl daemon-reload
  info "Skipped Caddy (--no-caddy). Proxy /api/v1/* -> 127.0.0.1:4000 and /* -> 127.0.0.1:3000."
fi

systemctl enable replog-api replog-web >/dev/null
ok "Enabled replog-api.service and replog-web.service"

# Write install.conf for /usr/local/bin/replog CLI.
cat > "$INSTALL_CONF" <<EOF
# Managed by RepLog lightweight setup (scripts/vps-lite-setup.sh)
INSTALL_MODE="native-lite"
DOMAIN="${DOMAIN}"
PUBLIC_SCHEME="${PUBLIC_SCHEME}"
COOKIE_SECURE="${COOKIE_SECURE}"
HTTP_PORT="${HTTP_PORT}"
HTTPS_PORT="${HTTPS_PORT}"
DATA_DIR="${DATA_DIR}"
ENV_FILE="${NATIVE_ENV_FILE}"
INSTALL_ROOT="${INSTALL_ROOT}"
RELEASES_DIR="${RELEASES_DIR}"
CURRENT_LINK="${CURRENT_LINK}"
USE_CADDY="${USE_CADDY}"
SUPER_ADMIN_EMAILS="${ADMIN_EMAIL}"
EOF
chmod 600 "$INSTALL_CONF"

# Install management CLI if bundled alongside this script.
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [[ -f "$SCRIPT_DIR/replog-ctl.sh" ]]; then
  cp "$SCRIPT_DIR/replog-ctl.sh" /usr/local/bin/replog
  sed -i 's/\r$//' /usr/local/bin/replog
  chmod 755 /usr/local/bin/replog
  ok "Installed management CLI at /usr/local/bin/replog"
fi

# Start services immediately if a release is already deployed.
if [[ -f "${CURRENT_LINK}/api/apps/api/dist/main.js" && -f "${CURRENT_LINK}/web/apps/web/server.js" ]]; then
  systemctl restart replog-api replog-web
  ok "Restarted replog-api and replog-web"
fi

# ---------------------------------------------------------------------------
# 5. Summary & low-RAM VPS tips
# ---------------------------------------------------------------------------
step "RepLog native-lite VPS setup complete!"
printf "  URL:         %s://%s\n" "$PUBLIC_SCHEME" "$DOMAIN"
printf "  Env file:    %s\n" "$NATIVE_ENV_FILE"
printf "  Releases:    %s\n" "$RELEASES_DIR"
printf "  Data dir:    %s\n" "$DATA_DIR"
printf "\n  Current memory:\n"
free -h | sed 's/^/    /'

if command -v snap >/dev/null 2>&1 && snap list 2>/dev/null | awk '{print $1}' | grep -qx 'lxd'; then
  printf "\n"
  warn "Snap 'lxd' is installed (~80-120 MiB RAM). If you do not use LXD, reclaim RAM with:"
  info "  sudo snap remove lxd"
fi

if [[ ! -f "${CURRENT_LINK}/api/apps/api/dist/main.js" ]]; then
  printf "\n  Next step (from your PC — zero Docker, zero build on VPS):\n"
  printf "    npm run vps:lite:release\n\n"
fi
