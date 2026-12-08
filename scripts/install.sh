#!/usr/bin/env bash
# RepLog Self-Hosting Installer for Linux (Ubuntu / Debian)
#
# Supports two user-friendly self-hosting modes:
#   1. docker-aio : Single Docker container (PostgreSQL 17 + API + Web + Caddy + 1 data dir)
#   2. native     : Bare-metal Linux WITHOUT Docker (systemd + PostgreSQL 17 + Node 24 + Caddy)
#
# Usage:
#   curl -fsSL <raw-url>/scripts/install.sh | sudo bash
#   sudo bash scripts/install.sh [options]
#
# Options:
#   --mode <docker-aio|native>   Installation mode (prompts interactively if omitted)
#   --prebuilt <tar.gz>          [native] Pre-built Linux bundle from `npm run vps:native:build` (skips git clone & npm build)
#   --domain <domain>            Public domain (e.g. fit.example.com) or localhost
#   --scheme <http|https>        Public scheme (auto: http for localhost, https for real domains)
#   --http-port <port>           HTTP port (default: 80)
#   --https-port <port>          HTTPS port (default: 443)
#   --image <image>              [docker-aio] Prebuilt AIO image to pull instead of building locally
#   --repo <git-url>             Git repository URL (used when running via curl outside a clone)
#   --branch <branch>            Git branch/tag to install (default: main)
#   --admin-email <email>        Optional SUPER_ADMIN_EMAILS allowlist entry
#   --no-caddy                   [native] Skip Caddy installation/config (use your own reverse proxy)
#   --yes                        Non-interactive mode (accept defaults without prompting)
#   -h, --help                   Show this help message

set -euo pipefail

# ---------------------------------------------------------------------------
# Defaults
# ---------------------------------------------------------------------------
MODE=""
DOMAIN=""
PUBLIC_SCHEME=""
HTTP_PORT=80
HTTPS_PORT=443
PREBUILT_IMAGE=""
PREBUILT_BUNDLE=""
REPO_URL="${REPLOG_REPO_URL:-https://github.com/SilviuCristian45/nova4.git}"
REPO_BRANCH="${REPLOG_REPO_BRANCH:-main}"
ADMIN_EMAIL=""
USE_CADDY=1
NON_INTERACTIVE=0

INSTALL_ROOT="/opt/replog"
REPO_DIR="/opt/replog/src"
DATA_DIR="/var/lib/replog"
CONFIG_DIR="/etc/replog"
INSTALL_CONF="/etc/replog/install.conf"
NATIVE_ENV_FILE="/etc/replog/env"
CONTAINER_NAME="replog"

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
  sed -n '2,25p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
}

# ---------------------------------------------------------------------------
# Argument parsing
# ---------------------------------------------------------------------------
while [[ $# -gt 0 ]]; do
  case "$1" in
    --mode)        MODE="$2"; shift 2 ;;
    --domain)      DOMAIN="$2"; shift 2 ;;
    --scheme)      PUBLIC_SCHEME="$2"; shift 2 ;;
    --http-port)   HTTP_PORT="$2"; shift 2 ;;
    --https-port)  HTTPS_PORT="$2"; shift 2 ;;
    --image)       PREBUILT_IMAGE="$2"; shift 2 ;;
    --prebuilt)    PREBUILT_BUNDLE="$2"; shift 2 ;;
    --repo)        REPO_URL="$2"; shift 2 ;;
    --branch)      REPO_BRANCH="$2"; shift 2 ;;
    --admin-email) ADMIN_EMAIL="$2"; shift 2 ;;
    --no-caddy)    USE_CADDY=0; shift ;;
    --yes|-y)      NON_INTERACTIVE=1; shift ;;
    -h|--help)     usage; exit 0 ;;
    *)             fail "Unknown option: $1 (use --help)"; exit 1 ;;
  esac
done

if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
  fail "Please run this installer as root (e.g. sudo bash scripts/install.sh)."
  exit 1
fi

if [[ "$(uname -s)" != "Linux" ]]; then
  fail "This installer targets Linux servers. On Windows/macOS use Docker: docker compose -f docker-compose.aio.yml up -d --build"
  exit 1
fi

# Detect if running from an existing RepLog repo checkout.
LOCAL_REPO=""
if [[ -n "${BASH_SOURCE[0]:-}" && -f "${BASH_SOURCE[0]}" ]]; then
  candidate_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
  if [[ -f "$candidate_root/Dockerfile.aio" && -f "$candidate_root/package.json" ]]; then
    LOCAL_REPO="$candidate_root"
  fi
fi

# Helper to read prompts even when piped via `curl ... | sudo bash`.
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

# ---------------------------------------------------------------------------
# Interactive configuration
# ---------------------------------------------------------------------------
step "RepLog Self-Hosting Installer"

if [[ -z "$MODE" ]]; then
  if (( NON_INTERACTIVE == 1 )); then
    MODE="docker-aio"
  else
    printf "\nChoose installation mode:\n"
    printf "  1) Single-container Docker (All-in-One: PostgreSQL + API + Web + Caddy in 1 container) [recommended]\n"
    printf "  2) Native Linux WITHOUT Docker (systemd + PostgreSQL 17 + Node.js 24 + Caddy)\n\n"
    choice="$(prompt_read "Enter choice (1 or 2)" "1")"
    case "$choice" in
      1|docker|docker-aio) MODE="docker-aio" ;;
      2|native|bare-metal) MODE="native" ;;
      *) fail "Invalid selection: $choice"; exit 1 ;;
    esac
  fi
fi

if [[ "$MODE" != "docker-aio" && "$MODE" != "native" ]]; then
  fail "--mode must be 'docker-aio' or 'native' (got: $MODE)"
  exit 1
fi

if [[ -z "$DOMAIN" ]]; then
  DOMAIN="$(prompt_read "Public domain (e.g. fit.example.com) or 'localhost' for local HTTP" "localhost")"
fi

if [[ -z "$PUBLIC_SCHEME" ]]; then
  if [[ "$DOMAIN" == "localhost" || "$DOMAIN" == "127.0.0.1" ]]; then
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
  ADMIN_EMAIL="$(prompt_read "Optional Super Admin email for /admin dashboard (leave blank to disable)" "")"
fi

info "Mode:        $MODE"
info "Public URL:  ${PUBLIC_SCHEME}://${DOMAIN}"
info "Data dir:    $DATA_DIR"

# ---------------------------------------------------------------------------
# Common helpers
# ---------------------------------------------------------------------------
gen_hex()    { openssl rand -hex "$1"; }
gen_b64()    { openssl rand -base64 "$1" | tr -d '\n'; }
gen_b64url() { openssl rand -base64 "$1" | tr '+/' '-_' | tr -d '=\n'; }

ensure_apt_base() {
  if ! command -v apt-get >/dev/null 2>&1; then
    fail "Native installer requires Debian/Ubuntu (apt-get). Use --mode docker-aio on other Linux distros."
    exit 1
  fi
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq
  apt-get install -y -qq ca-certificates curl git gnupg lsb-release openssl
}

ensure_source_repo() {
  mkdir -p "$INSTALL_ROOT"
  if [[ -n "$LOCAL_REPO" ]]; then
    if [[ "$LOCAL_REPO" != "$REPO_DIR" ]]; then
      info "Syncing local repository ($LOCAL_REPO -> $REPO_DIR)..."
      rm -rf "$REPO_DIR"
      mkdir -p "$REPO_DIR"
      tar -C "$LOCAL_REPO" \
        --exclude='./node_modules' \
        --exclude='./apps/*/node_modules' \
        --exclude='./packages/*/node_modules' \
        --exclude='./apps/web/.next' \
        --exclude='./apps/api/dist' \
        --exclude='./packages/shared/dist' \
        --exclude='./.env*' \
        -cf - . | tar -C "$REPO_DIR" -xf -
    fi
    return 0
  fi

  if [[ -z "$REPO_URL" ]]; then
    fail "Not running inside a RepLog git checkout and --repo was not provided."
    info "Pass --repo https://github.com/<owner>/<repo>.git (or --image ghcr.io/<owner>/replog:aio for docker-aio)."
    exit 1
  fi

  if [[ -d "$REPO_DIR/.git" ]]; then
    info "Updating existing clone at $REPO_DIR..."
    git -C "$REPO_DIR" fetch --depth 1 origin "$REPO_BRANCH"
    git -C "$REPO_DIR" checkout -q FETCH_HEAD
  else
    info "Cloning $REPO_URL (branch $REPO_BRANCH) into $REPO_DIR..."
    git clone --depth 1 --branch "$REPO_BRANCH" "$REPO_URL" "$REPO_DIR"
  fi
}

install_management_cli() {
  local ctl_src=""
  if [[ -n "$LOCAL_REPO" && -f "$LOCAL_REPO/scripts/replog-ctl.sh" ]]; then
    ctl_src="$LOCAL_REPO/scripts/replog-ctl.sh"
  elif [[ -f "$REPO_DIR/scripts/replog-ctl.sh" ]]; then
    ctl_src="$REPO_DIR/scripts/replog-ctl.sh"
  fi

  if [[ -n "$ctl_src" ]]; then
    cp "$ctl_src" /usr/local/bin/replog
    sed -i 's/\r$//' /usr/local/bin/replog
    chmod 755 /usr/local/bin/replog
    ok "Installed management CLI at /usr/local/bin/replog"
  elif [[ "$MODE" == "docker-aio" ]] && docker cp "${CONTAINER_NAME}:/usr/local/share/replog/replog-ctl.sh" /usr/local/bin/replog >/dev/null 2>&1; then
    sed -i 's/\r$//' /usr/local/bin/replog
    chmod 755 /usr/local/bin/replog
    ok "Extracted management CLI from container to /usr/local/bin/replog"
  else
    warn "Could not locate scripts/replog-ctl.sh; skipping /usr/local/bin/replog install."
  fi
}

write_install_conf() {
  local image_name="$1"
  local image_source="$2"

  mkdir -p "$CONFIG_DIR"
  cat > "$INSTALL_CONF" <<EOF
# Managed by RepLog installer (scripts/install.sh)
INSTALL_MODE="${MODE}"
DOMAIN="${DOMAIN}"
PUBLIC_SCHEME="${PUBLIC_SCHEME}"
COOKIE_SECURE="${COOKIE_SECURE}"
HTTP_PORT="${HTTP_PORT}"
HTTPS_PORT="${HTTPS_PORT}"
CONTAINER_NAME="${CONTAINER_NAME}"
DATA_DIR="${DATA_DIR}"
ENV_FILE="${NATIVE_ENV_FILE}"
REPO_DIR="${REPO_DIR}"
IMAGE_NAME="${image_name}"
IMAGE_SOURCE="${image_source}"
USE_CADDY="${USE_CADDY}"
SUPER_ADMIN_EMAILS="${ADMIN_EMAIL}"
EOF
  chmod 600 "$INSTALL_CONF"
}

# ---------------------------------------------------------------------------
# MODE 1: Single-container Docker All-in-One
# ---------------------------------------------------------------------------
install_docker_aio() {
  step "Installing RepLog (Single-Container Docker AIO)"

  if ! command -v docker >/dev/null 2>&1; then
    info "Docker not found — installing Docker Engine via get.docker.com..."
    curl -fsSL https://get.docker.com | sh
    systemctl enable --now docker
    ok "Docker Engine installed and started"
  else
    ok "Docker is already installed ($(docker --version))"
  fi

  local image_name="replog:aio"
  local image_source="build"

  if [[ -n "$PREBUILT_IMAGE" ]]; then
    image_name="$PREBUILT_IMAGE"
    image_source="registry"
    info "Pulling prebuilt All-in-One image: $image_name..."
    docker pull "$image_name"
    ok "Pulled $image_name"
  else
    ensure_source_repo
    info "Building single-container image ($image_name) from $REPO_DIR/Dockerfile.aio..."
    docker build -f "$REPO_DIR/Dockerfile.aio" -t "$image_name" "$REPO_DIR"
    ok "Built $image_name"
  fi

  mkdir -p "$DATA_DIR"
  docker rm -f "$CONTAINER_NAME" >/dev/null 2>&1 || true

  local run_args=(
    run -d
    --name "$CONTAINER_NAME"
    --restart unless-stopped
    -p "${HTTP_PORT}:80"
    -p "${HTTPS_PORT}:443"
    -v "${DATA_DIR}:/data"
    -e "DOMAIN=${DOMAIN}"
    -e "PUBLIC_SCHEME=${PUBLIC_SCHEME}"
    -e "COOKIE_SECURE=${COOKIE_SECURE}"
  )
  if [[ -n "$ADMIN_EMAIL" ]]; then
    run_args+=(-e "SUPER_ADMIN_EMAILS=${ADMIN_EMAIL}")
  fi

  info "Starting container '$CONTAINER_NAME'..."
  docker "${run_args[@]}" "$image_name" >/dev/null
  ok "Container '$CONTAINER_NAME' started"

  write_install_conf "$image_name" "$image_source"
  install_management_cli

  step "Waiting for RepLog All-in-One to become healthy"
  local ready=0
  for _ in $(seq 1 60); do
    local health
    health="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}running{{end}}' "$CONTAINER_NAME" 2>/dev/null || echo "starting")"
    if [[ "$health" == "healthy" ]]; then
      ready=1
      break
    fi
    sleep 2
  done

  if (( ready == 0 )); then
    warn "Container is still starting; check status with: sudo replog logs"
  else
    ok "Container '$CONTAINER_NAME' is healthy"
  fi
}

# ---------------------------------------------------------------------------
# MODE 2: Native Linux WITHOUT Docker (systemd + PostgreSQL 17 + Node 24 + Caddy)
# ---------------------------------------------------------------------------
install_node_24() {
  local current_major=0
  if command -v node >/dev/null 2>&1; then
    current_major="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
  fi
  if (( current_major >= 22 )); then
    ok "Node.js $(node -v) already installed (leaving untouched)"
    return 0
  fi

  info "Installing Node.js 24 LTS via NodeSource..."
  curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
  apt-get install -y -qq nodejs
  ok "Installed Node.js $(node -v)"
}

install_postgres_17() {
  if command -v psql >/dev/null 2>&1 && systemctl list-unit-files | grep -q '^postgresql'; then
    ok "PostgreSQL already installed ($(psql --version))"
    systemctl enable --now postgresql
    return 0
  fi

  local codename
  codename="$(. /etc/os-release && echo "${VERSION_CODENAME}")"

  # Ubuntu 20.04 (focal) is EOL in PGDG; use distro PostgreSQL cleanly without breaking apt.
  if [[ "$codename" == "focal" || "$codename" == "bullseye" ]]; then
    info "Installing distro PostgreSQL for ${codename}..."
    apt-get update -qq
    apt-get install -y -qq postgresql postgresql-contrib
    systemctl enable --now postgresql
    ok "Installed and started $(psql --version)"
    return 0
  fi

  info "Installing PostgreSQL 17 from official PGDG repository..."
  install -d /usr/share/postgresql-common/pgdg
  curl -fsSL -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc \
    https://www.postgresql.org/media/keys/ACCC4CF8.asc
  echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt ${codename}-pgdg main" \
    > /etc/apt/sources.list.d/pgdg.list
  apt-get update -qq
  apt-get install -y -qq postgresql-17 postgresql-contrib-17
  systemctl enable --now postgresql
  ok "Installed and started PostgreSQL 17"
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
  ok "Installed and started Caddy"
}

install_native() {
  step "Installing RepLog (Native Linux WITHOUT Docker)"
  ensure_apt_base
  install_node_24
  install_postgres_17
  if (( USE_CADDY == 1 )); then
    install_caddy
  fi

  if ! id -u replog >/dev/null 2>&1; then
    useradd --system --home-dir "$DATA_DIR" --create-home --shell /usr/sbin/nologin replog
    ok "Created system user 'replog'"
  fi

  mkdir -p "$DATA_DIR/storage" "$CONFIG_DIR"
  chown -R replog:replog "$DATA_DIR"
  chmod 750 "$DATA_DIR" "$DATA_DIR/storage"

  # Generate persistent secrets once in /etc/replog/env.
  local pg_pass jwt_secret photo_key drive_key cron_secret
  if [[ ! -f "$NATIVE_ENV_FILE" ]]; then
    pg_pass="$(gen_hex 24)"
    jwt_secret="$(gen_b64url 48)"
    photo_key="$(gen_b64 32)"
    drive_key="$(gen_b64 32)"
    cron_secret="$(gen_hex 32)"

    (
      umask 027
      cat > "$NATIVE_ENV_FILE" <<EOF
# RepLog native Linux environment (generated by scripts/install.sh)
NODE_ENV=production
PORT=4000
DATABASE_URL=postgres://replog:${pg_pass}@127.0.0.1:5432/replog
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
THROTTLE_LIMIT=600
PHOTO_ENCRYPTION_KEY=${photo_key}
DRIVE_TOKEN_KEY=${drive_key}
CRON_SECRET=${cron_secret}
DRIVE_CRON_ENABLED=true
EOF
    )
    chown root:replog "$NATIVE_ENV_FILE"
    chmod 640 "$NATIVE_ENV_FILE"
    ok "Generated environment & secrets at $NATIVE_ENV_FILE"
  else
    ok "Reusing existing environment at $NATIVE_ENV_FILE"
    pg_pass="$(grep '^DATABASE_URL=' "$NATIVE_ENV_FILE" | sed -E 's|^DATABASE_URL=postgres://[^:]+:([^@]+)@.*|\1|')"
  fi

  # Configure PostgreSQL user and database idempotently.
  local escaped_pw="${pg_pass//\'/\'\'}"
  if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='replog'" | grep -q 1; then
    sudo -u postgres psql -v ON_ERROR_STOP=1 -c "CREATE ROLE replog WITH LOGIN PASSWORD '${escaped_pw}';" >/dev/null
  else
    sudo -u postgres psql -v ON_ERROR_STOP=1 -c "ALTER ROLE replog WITH PASSWORD '${escaped_pw}';" >/dev/null
  fi
  if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='replog'" | grep -q 1; then
    sudo -u postgres createdb -O replog replog
  fi
  sudo -u postgres psql -d replog -v ON_ERROR_STOP=1 -c "CREATE EXTENSION IF NOT EXISTS pgcrypto;" >/dev/null
  ok "PostgreSQL role 'replog' and database 'replog' configured (with pgcrypto)"

  # Tune PostgreSQL for low-memory VPS hosts (<= 1.5 GiB RAM) so 1 GB VPS stays well within RAM.
  local total_mem_mb
  total_mem_mb="$(awk '/MemTotal:/ { printf "%d", $2 / 1024 }' /proc/meminfo 2>/dev/null || echo 2048)"
  local api_heap_mb=256
  local web_heap_mb=256
  if (( total_mem_mb <= 1536 )); then
    api_heap_mb=224
    web_heap_mb=192
    local pg_conf_dir=""
    for candidate in /etc/postgresql/*/main/conf.d; do
      if [[ -d "$candidate" ]]; then pg_conf_dir="$candidate"; break; fi
    done
    if [[ -n "$pg_conf_dir" ]]; then
      cat > "${pg_conf_dir}/99-replog-lowmem.conf" <<'PGCONF'
# Auto-generated by RepLog install.sh for low-RAM VPS (<= 1.5 GiB)
shared_buffers = 32MB
effective_cache_size = 128MB
work_mem = 2MB
maintenance_work_mem = 32MB
wal_buffers = 2MB
max_connections = 25
PGCONF
      systemctl reload-or-restart postgresql
      ok "Applied low-memory PostgreSQL tuning (${total_mem_mb} MiB RAM detected)"
    fi
  fi

  # Either extract a pre-built bundle (ZERO compilation on VPS) or clone & build from source.
  if [[ -n "$PREBUILT_BUNDLE" ]]; then
    if [[ ! -f "$PREBUILT_BUNDLE" ]]; then
      fail "Prebuilt bundle not found: $PREBUILT_BUNDLE"
      exit 1
    fi
    step "Extracting pre-built RepLog bundle (zero compilation on VPS)"
    mkdir -p "$INSTALL_ROOT"
    chmod 755 "$INSTALL_ROOT"
    rm -rf "$REPO_DIR"
    mkdir -p "$REPO_DIR"
    tar -xzf "$PREBUILT_BUNDLE" -C "$REPO_DIR"
    chown -R replog:replog "$REPO_DIR"
    chmod 755 "$REPO_DIR"
    ok "Extracted pre-built bundle into $REPO_DIR"
  else
    ensure_source_repo
    step "Installing npm dependencies and building RepLog (shared + api + web)"
    (
      cd "$REPO_DIR"
      npm ci
      INTERNAL_API_URL="http://127.0.0.1:4000" NEXT_TELEMETRY_DISABLED=1 npm run build
      rm -rf "$REPO_DIR/apps/web/.next/standalone/apps/web/.next/static" "$REPO_DIR/apps/web/.next/standalone/apps/web/public"
      cp -r "$REPO_DIR/apps/web/.next/static" "$REPO_DIR/apps/web/.next/standalone/apps/web/.next/static"
      cp -r "$REPO_DIR/apps/web/public" "$REPO_DIR/apps/web/.next/standalone/apps/web/public"
    )
    chown -R replog:replog "$REPO_DIR"
    ok "Build complete"
  fi

  # Install hardened systemd units.
  step "Configuring systemd services (replog-api, replog-web)"

  cat > /etc/systemd/system/replog-api.service <<EOF
[Unit]
Description=RepLog NestJS API
After=network-online.target postgresql.service
Requires=postgresql.service
Wants=network-online.target

[Service]
Type=simple
User=replog
Group=replog
WorkingDirectory=${REPO_DIR}
EnvironmentFile=${NATIVE_ENV_FILE}
Environment=NODE_OPTIONS=--max-old-space-size=${api_heap_mb}
ExecStart=$(command -v node) ${REPO_DIR}/apps/api/dist/main.js
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ReadWritePaths=${DATA_DIR}

[Install]
WantedBy=multi-user.target
EOF

  cat > /etc/systemd/system/replog-web.service <<EOF
[Unit]
Description=RepLog Next.js Web
After=network-online.target replog-api.service
Wants=replog-api.service

[Service]
Type=simple
User=replog
Group=replog
WorkingDirectory=${REPO_DIR}/apps/web/.next/standalone
Environment=NODE_ENV=production
Environment=NEXT_TELEMETRY_DISABLED=1
Environment=PORT=3000
Environment=HOSTNAME=127.0.0.1
Environment=INTERNAL_API_URL=http://127.0.0.1:4000
Environment=COACH_SELF_SERVE=true
Environment=NODE_OPTIONS=--max-old-space-size=${web_heap_mb}
ExecStart=$(command -v node) ${REPO_DIR}/apps/web/.next/standalone/apps/web/server.js
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ReadWritePaths=${REPO_DIR}/apps/web/.next

[Install]
WantedBy=multi-user.target
EOF

  systemctl daemon-reload
  systemctl enable replog-api
  systemctl restart replog-api
  ok "Enabled and started replog-api.service"

  # Wait for API migrations + health before starting Web.
  for _ in $(seq 1 45); do
    if curl -fsS http://127.0.0.1:4000/api/v1/health >/dev/null 2>&1; then
      break
    fi
    sleep 1
  done

  systemctl enable replog-web
  systemctl restart replog-web
  ok "Enabled and started replog-web.service"

  if (( USE_CADDY == 1 )); then
    step "Configuring Caddy reverse proxy (preserving existing sites)"
    if [[ -f /etc/caddy/Caddyfile && ! -f /etc/caddy/Caddyfile.pre-replog.bak ]]; then
      cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.pre-replog.bak
    fi
    local site_addr="${PUBLIC_SCHEME}://${DOMAIN}"
    if [[ "$PUBLIC_SCHEME" == "http" && "$HTTP_PORT" != "80" ]]; then
      site_addr="${PUBLIC_SCHEME}://${DOMAIN}:${HTTP_PORT}"
    fi
    local block_file
    block_file="$(mktemp)"
    cat > "$block_file" <<EOF
# BEGIN replog
# Managed by RepLog installer; other sites in /etc/caddy/Caddyfile stay untouched.
${site_addr} {
	encode zstd gzip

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
# END replog
EOF
    local tmp_caddy
    tmp_caddy="$(mktemp)"
    if [[ -f /etc/caddy/Caddyfile ]] && grep -qE 'reverse_proxy|file_server|import ' /etc/caddy/Caddyfile; then
      # Strip any previous # BEGIN replog ... # END replog block and append the new one safely.
      awk '
        /^# BEGIN replog$/ { skip=1; next }
        /^# END replog$/   { skip=0; next }
        !skip { print }
      ' /etc/caddy/Caddyfile > "$tmp_caddy"
      printf "\n" >> "$tmp_caddy"
      cat "$block_file" >> "$tmp_caddy"
    else
      cat "$block_file" > "$tmp_caddy"
    fi
    rm -f "$block_file"
    local caddy_env_args=()
    while IFS= read -r kv; do
      [[ "$kv" == *=* ]] && caddy_env_args+=("$kv")
    done < <(systemctl show -p Environment --value caddy 2>/dev/null | tr ' ' '\n')
    env "${caddy_env_args[@]}" caddy validate --config "$tmp_caddy" --adapter caddyfile >/dev/null
    mv "$tmp_caddy" /etc/caddy/Caddyfile
    chmod 644 /etc/caddy/Caddyfile
    systemctl reload-or-restart caddy
    ok "Caddy configured for ${site_addr} (other sites untouched)"
  else
    info "Skipped Caddy (--no-caddy). Proxy /api/v1/* -> 127.0.0.1:4000 and /* -> 127.0.0.1:3000."
  fi

  write_install_conf "native" "native"
  install_management_cli

  # Automated weekly backup (PostgreSQL + encrypted photos + env), retaining the 4 newest archives.
  cat > /etc/systemd/system/replog-backup.service <<EOF
[Unit]
Description=RepLog weekly backup (PostgreSQL + encrypted storage + env)
After=postgresql.service
Requires=postgresql.service

[Service]
Type=oneshot
Nice=15
IOSchedulingClass=idle
ExecStart=/usr/local/bin/replog backup ${DATA_DIR}/backups
ExecStartPost=/bin/bash -c 'ls -1t ${DATA_DIR}/backups/replog-backup-*.tar.gz 2>/dev/null | tail -n +5 | xargs -r rm -f'
EOF

  cat > /etc/systemd/system/replog-backup.timer <<'EOF'
[Unit]
Description=Run RepLog weekly backup every Sunday at 03:30 UTC

[Timer]
OnCalendar=Sun *-*-* 03:30:00
RandomizedDelaySec=900
Persistent=true

[Install]
WantedBy=timers.target
EOF

  systemctl daemon-reload
  systemctl enable --now replog-backup.timer
  ok "Enabled weekly backup timer (replog-backup.timer, retains 4 newest archives)"
}

# ---------------------------------------------------------------------------
# Run selected mode + final healthcheck & summary
# ---------------------------------------------------------------------------
if [[ "$MODE" == "docker-aio" ]]; then
  install_docker_aio
else
  install_native
fi

if [[ -x /usr/local/bin/replog ]]; then
  /usr/local/bin/replog health || true
fi

step "RepLog installation complete!"
printf "  URL:         %s://%s\n" "$PUBLIC_SCHEME" "$DOMAIN"
printf "  Mode:        %s\n" "$MODE"
printf "  Data dir:    %s\n" "$DATA_DIR"
printf "\n  Useful commands:\n"
printf "    sudo replog status\n"
printf "    sudo replog health\n"
printf "    sudo replog logs\n"
printf "    sudo replog backup\n"
printf "    sudo replog update\n\n"
