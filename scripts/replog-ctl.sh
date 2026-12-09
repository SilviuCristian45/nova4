#!/usr/bin/env bash
# RepLog Self-Hosting Management CLI (installed at /usr/local/bin/replog)
# Supports both installation modes created by scripts/install.sh:
#   - docker-aio (single-container Docker All-in-One)
#   - native     (bare-metal Linux systemd + PostgreSQL + Caddy, zero Docker)
#
# Usage:
#   replog <command> [args...]
#
# Commands:
#   status                  Show installation info and service/container status
#   health                  Run PostgreSQL, API, Web, and Caddy healthchecks
#   logs [api|web|caddy]    Follow service or container logs
#   restart                 Restart RepLog services
#   stop                    Stop RepLog services
#   start                   Start RepLog services
#   backup [output-dir]     Create a full backup (pg_dump + encrypted storage + env)
#   restore <archive.tgz>   Restore from a backup archive created by 'replog backup'
#   update                  Pull latest image/code and apply updates cleanly
#   user <subcommand>       Manage users (list|add|passwd|role|disable|enable|logout)
#   admin <subcommand>      Manage Super Admins (list|add|remove)
#   env                     Show non-secret runtime configuration & storage summary
#   uninstall [--purge]     Remove RepLog services (keeps data unless --purge is passed)
#   help                    Show this help message

set -euo pipefail

CONFIG_FILE="${REPLOG_INSTALL_CONF:-/etc/replog/install.conf}"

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

require_root() {
  if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
    fail "This command requires root privileges. Re-run with: sudo replog $*"
    exit 1
  fi
}

load_config() {
  if [[ ! -f "$CONFIG_FILE" ]]; then
    fail "RepLog installation config not found at $CONFIG_FILE."
    info "Run scripts/install.sh first to install RepLog."
    exit 1
  fi
  # shellcheck disable=SC1090
  source "$CONFIG_FILE"
  INSTALL_MODE="${INSTALL_MODE:-docker-aio}"
  DOMAIN="${DOMAIN:-localhost}"
  PUBLIC_SCHEME="${PUBLIC_SCHEME:-http}"
  HTTP_PORT="${HTTP_PORT:-80}"
  HTTPS_PORT="${HTTPS_PORT:-443}"
  CONTAINER_NAME="${CONTAINER_NAME:-replog}"
  DATA_DIR="${DATA_DIR:-/var/lib/replog}"
  ENV_FILE="${ENV_FILE:-/etc/replog/env}"
  REPO_DIR="${REPO_DIR:-/opt/replog/src}"
  IMAGE_NAME="${IMAGE_NAME:-replog:aio}"
  USE_CADDY="${USE_CADDY:-1}"
}

cmd_status() {
  load_config
  step "RepLog Status ($INSTALL_MODE)"
  info "URL:         ${PUBLIC_SCHEME}://${DOMAIN}"
  info "Mode:        $INSTALL_MODE"
  info "Data dir:    $DATA_DIR"

  if [[ "$INSTALL_MODE" == "docker-aio" ]]; then
    docker ps -a --filter "name=^/${CONTAINER_NAME}$" --format "table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}"
  else
    for unit in postgresql replog-api replog-web; do
      if systemctl is-active --quiet "$unit" 2>/dev/null; then
        ok "$unit is active"
      else
        fail "$unit is NOT active"
      fi
    done
    if [[ "$USE_CADDY" == "1" ]]; then
      if systemctl is-active --quiet caddy 2>/dev/null; then
        ok "caddy is active"
      else
        fail "caddy is NOT active"
      fi
    fi
  fi
}

cmd_health() {
  load_config
  step "RepLog Healthchecks ($INSTALL_MODE)"
  local failures=0

  if [[ "$INSTALL_MODE" == "docker-aio" ]]; then
    local state health
    state="$(docker inspect --format '{{.State.Status}}' "$CONTAINER_NAME" 2>/dev/null || echo "missing")"
    health="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$CONTAINER_NAME" 2>/dev/null || echo "missing")"
    if [[ "$state" == "running" && ( "$health" == "healthy" || "$health" == "none" ) ]]; then
      ok "Container '$CONTAINER_NAME' state=$state health=$health"
    else
      fail "Container '$CONTAINER_NAME' state=$state health=$health"
      failures=$((failures + 1))
    fi

    if docker exec "$CONTAINER_NAME" pg_isready -h 127.0.0.1 -p 5432 -U postgres -d replog >/dev/null 2>&1; then
      ok "PostgreSQL 17 inside container is accepting connections"
    else
      fail "PostgreSQL 17 inside container is not ready"
      failures=$((failures + 1))
    fi

    if docker exec "$CONTAINER_NAME" curl -fsS http://127.0.0.1:4000/api/v1/health | grep -Eq '"status"[[:space:]]*:[[:space:]]*"ok"'; then
      ok "API (/api/v1/health) -> 200 ok"
    else
      fail "API (/api/v1/health) failed"
      failures=$((failures + 1))
    fi

    if docker exec "$CONTAINER_NAME" curl -fsS http://127.0.0.1:3000/offline >/dev/null 2>&1; then
      ok "Web (/offline) -> 200 ok"
    else
      fail "Web (/offline) failed"
      failures=$((failures + 1))
    fi
  else
    if sudo -u postgres pg_isready -d replog >/dev/null 2>&1; then
      ok "PostgreSQL is accepting connections"
    else
      fail "PostgreSQL is not ready"
      failures=$((failures + 1))
    fi

    if curl -fsS --max-time 5 http://127.0.0.1:4000/api/v1/health | grep -Eq '"status"[[:space:]]*:[[:space:]]*"ok"'; then
      ok "API (127.0.0.1:4000/api/v1/health) -> 200 ok"
    else
      fail "API (127.0.0.1:4000/api/v1/health) failed"
      failures=$((failures + 1))
    fi

    if curl -fsS --max-time 5 http://127.0.0.1:3000/offline >/dev/null 2>&1; then
      ok "Web (127.0.0.1:3000/offline) -> 200 ok"
    else
      fail "Web (127.0.0.1:3000/offline) failed"
      failures=$((failures + 1))
    fi

    if [[ "$USE_CADDY" == "1" ]]; then
      if systemctl is-active --quiet caddy 2>/dev/null; then
        ok "Caddy service is active"
      else
        fail "Caddy service is not active"
        failures=$((failures + 1))
      fi
    fi
  fi

  if (( failures > 0 )); then
    fail "Healthcheck failed ($failures error(s))."
    exit 1
  fi
  ok "All RepLog healthchecks passed."
}

cmd_logs() {
  load_config
  local target="${1:-all}"
  if [[ "$INSTALL_MODE" == "docker-aio" ]]; then
    exec docker logs -f --tail 200 "$CONTAINER_NAME"
  else
    case "$target" in
      api)   exec journalctl -u replog-api -f -n 100 ;;
      web)   exec journalctl -u replog-web -f -n 100 ;;
      caddy) exec journalctl -u caddy -f -n 100 ;;
      all|*) exec journalctl -u replog-api -u replog-web -u caddy -f -n 100 ;;
    esac
  fi
}

cmd_start() {
  require_root "start"
  load_config
  if [[ "$INSTALL_MODE" == "docker-aio" ]]; then
    docker start "$CONTAINER_NAME"
  else
    systemctl start replog-api replog-web
    [[ "$USE_CADDY" == "1" ]] && systemctl start caddy || true
  fi
  ok "RepLog started."
}

cmd_stop() {
  require_root "stop"
  load_config
  if [[ "$INSTALL_MODE" == "docker-aio" ]]; then
    docker stop "$CONTAINER_NAME"
  else
    systemctl stop replog-web replog-api
  fi
  ok "RepLog stopped."
}

cmd_restart() {
  require_root "restart"
  load_config
  if [[ "$INSTALL_MODE" == "docker-aio" ]]; then
    docker restart "$CONTAINER_NAME"
  else
    systemctl restart replog-api replog-web
    [[ "$USE_CADDY" == "1" ]] && systemctl reload-or-restart caddy || true
  fi
  ok "RepLog restarted."
}

cmd_backup() {
  require_root "backup"
  load_config

  local out_dir="${1:-${DATA_DIR}/backups}"
  local stamp archive work_dir
  stamp="$(date +%Y-%m-%d-%H%M%S)"
  mkdir -p "$out_dir"
  archive="${out_dir%/}/replog-backup-${stamp}.tar.gz"
  work_dir="$(mktemp -d)"
  trap "rm -rf '$work_dir'" RETURN

  step "Creating RepLog backup ($archive)"

  if [[ "$INSTALL_MODE" == "docker-aio" ]]; then
    docker exec "$CONTAINER_NAME" su-exec postgres pg_dump -U postgres -Fc replog > "$work_dir/replog.dump"
    ok "Database dumped (pg_dump -Fc)"
    if [[ -d "$DATA_DIR/storage" ]]; then
      cp -a "$DATA_DIR/storage" "$work_dir/storage"
      ok "Encrypted photo storage copied"
    fi
    if [[ -f "$DATA_DIR/.env" ]]; then
      cp -a "$DATA_DIR/.env" "$work_dir/env"
      ok "Persisted secrets (.env) included"
    fi
  else
    sudo -u postgres pg_dump -Fc replog > "$work_dir/replog.dump"
    ok "Database dumped (pg_dump -Fc)"
    if [[ -d "$DATA_DIR/storage" ]]; then
      cp -a "$DATA_DIR/storage" "$work_dir/storage"
      ok "Encrypted photo storage copied"
    fi
    if [[ -f "$ENV_FILE" ]]; then
      cp -a "$ENV_FILE" "$work_dir/env"
      ok "Environment file ($ENV_FILE) included"
    fi
  fi

  umask 077
  tar -czf "$archive" -C "$work_dir" .
  chmod 600 "$archive"
  ok "Backup created: $archive ($(du -h "$archive" | cut -f1))"
  warn "Archive contains encryption keys & database dump — store it securely off-site."
}

cmd_restore() {
  require_root "restore"
  load_config

  local archive="${1:-}"
  if [[ -z "$archive" || ! -f "$archive" ]]; then
    fail "Usage: sudo replog restore <path/to/replog-backup-*.tar.gz>"
    exit 1
  fi

  local work_dir
  work_dir="$(mktemp -d)"
  trap "rm -rf '$work_dir'" RETURN

  step "Restoring RepLog from $archive"
  tar -xzf "$archive" -C "$work_dir"

  if [[ ! -f "$work_dir/replog.dump" ]]; then
    fail "Invalid backup archive: replog.dump not found."
    exit 1
  fi

  if [[ "$INSTALL_MODE" == "docker-aio" ]]; then
    if [[ -d "$work_dir/storage" ]]; then
      rm -rf "$DATA_DIR/storage"
      cp -a "$work_dir/storage" "$DATA_DIR/storage"
      ok "Storage directory restored"
    fi
    if [[ -f "$work_dir/env" ]]; then
      cp -a "$work_dir/env" "$DATA_DIR/.env"
      chmod 600 "$DATA_DIR/.env"
      ok "Persisted .env restored"
    fi
    docker exec -i "$CONTAINER_NAME" su-exec postgres pg_restore -U postgres -d replog --clean --if-exists < "$work_dir/replog.dump"
    ok "PostgreSQL database restored"
    docker restart "$CONTAINER_NAME" >/dev/null
  else
    systemctl stop replog-web replog-api
    if [[ -d "$work_dir/storage" ]]; then
      rm -rf "$DATA_DIR/storage"
      cp -a "$work_dir/storage" "$DATA_DIR/storage"
      chown -R replog:replog "$DATA_DIR/storage"
      ok "Storage directory restored"
    fi
    if [[ -f "$work_dir/env" ]]; then
      cp -a "$work_dir/env" "$ENV_FILE"
      chown root:replog "$ENV_FILE"
      chmod 640 "$ENV_FILE"
      ok "Environment file restored"
    fi
    sudo -u postgres pg_restore -d replog --clean --if-exists < "$work_dir/replog.dump"
    ok "PostgreSQL database restored"
    systemctl start replog-api replog-web
  fi

  sleep 5
  cmd_health
}

cmd_update() {
  require_root "update"
  load_config

  step "Updating RepLog ($INSTALL_MODE)"

  if [[ "$INSTALL_MODE" == "docker-aio" ]]; then
    if [[ "${IMAGE_SOURCE:-build}" == "registry" ]]; then
      docker pull "$IMAGE_NAME"
    else
      if [[ ! -d "$REPO_DIR/.git" ]]; then
        fail "Source repo not found at $REPO_DIR; cannot rebuild."
        exit 1
      fi
      git -C "$REPO_DIR" pull --ff-only
      docker build -f "$REPO_DIR/Dockerfile.aio" -t "$IMAGE_NAME" "$REPO_DIR"
    fi

    docker stop "$CONTAINER_NAME" >/dev/null 2>&1 || true
    docker rm "$CONTAINER_NAME" >/dev/null 2>&1 || true

    local run_args=(
      run -d
      --name "$CONTAINER_NAME"
      --restart unless-stopped
      -p "${HTTP_PORT}:80"
      -p "${HTTPS_PORT}:443"
      -v "${DATA_DIR}:/data"
      -e "DOMAIN=${DOMAIN}"
      -e "PUBLIC_SCHEME=${PUBLIC_SCHEME}"
    )
    [[ -n "${SUPER_ADMIN_EMAILS:-}" ]] && run_args+=(-e "SUPER_ADMIN_EMAILS=${SUPER_ADMIN_EMAILS}")
    [[ -n "${SITE_ADDRESS:-}" ]] && run_args+=(-e "SITE_ADDRESS=${SITE_ADDRESS}")
    [[ -n "${COOKIE_SECURE:-}" ]] && run_args+=(-e "COOKIE_SECURE=${COOKIE_SECURE}")

    docker "${run_args[@]}" "$IMAGE_NAME" >/dev/null
    ok "Recreated container '$CONTAINER_NAME' with updated image"
  else
    if [[ ! -d "$REPO_DIR/.git" ]]; then
      fail "Source repo not found at $REPO_DIR; cannot pull updates."
      exit 1
    fi
    git -C "$REPO_DIR" pull --ff-only
    (
      cd "$REPO_DIR"
      npm ci
      INTERNAL_API_URL="http://127.0.0.1:4000" NEXT_TELEMETRY_DISABLED=1 npm run build
      rm -rf "$REPO_DIR/apps/web/.next/standalone/apps/web/.next/static" "$REPO_DIR/apps/web/.next/standalone/apps/web/public"
      cp -r "$REPO_DIR/apps/web/.next/static" "$REPO_DIR/apps/web/.next/standalone/apps/web/.next/static"
      cp -r "$REPO_DIR/apps/web/public" "$REPO_DIR/apps/web/.next/standalone/apps/web/public"
    )
    chown -R replog:replog "$REPO_DIR"
    systemctl restart replog-api replog-web
    ok "Rebuilt and restarted replog-api and replog-web"
  fi

  sleep 5
  cmd_health
}

cmd_uninstall() {
  require_root "uninstall"
  load_config

  local purge=0
  [[ "${1:-}" == "--purge" ]] && purge=1

  step "Uninstalling RepLog ($INSTALL_MODE)"
  if [[ "$INSTALL_MODE" == "docker-aio" ]]; then
    docker rm -f "$CONTAINER_NAME" >/dev/null 2>&1 || true
    ok "Removed Docker container '$CONTAINER_NAME'"
  else
    systemctl disable --now replog-web replog-api >/dev/null 2>&1 || true
    rm -f /etc/systemd/system/replog-api.service /etc/systemd/system/replog-web.service
    systemctl daemon-reload
    ok "Removed systemd services replog-api and replog-web"
  fi

  rm -f /usr/local/bin/replog "$CONFIG_FILE"

  if (( purge == 1 )); then
    rm -rf "$DATA_DIR" /etc/replog /opt/replog
    warn "Purged $DATA_DIR, /etc/replog, and /opt/replog."
  else
    info "Data preserved in $DATA_DIR (pass --purge to delete data as well)."
  fi
  ok "Uninstall complete."
}

run_psql() {
  if [[ "$INSTALL_MODE" == "docker-aio" ]]; then
    docker exec -i "$CONTAINER_NAME" su-exec postgres psql -U postgres -d replog -v ON_ERROR_STOP=1 "$@"
  else
    sudo -u postgres psql -d replog -v ON_ERROR_STOP=1 "$@"
  fi
}

hash_password_scrypt() {
  local raw_pass="$1"
  if [[ "$INSTALL_MODE" == "docker-aio" ]]; then
    docker exec -i -e NEW_PASS="$raw_pass" "$CONTAINER_NAME" node -e '
      const c = require("node:crypto");
      const salt = c.randomBytes(16);
      const derived = c.scryptSync(process.env.NEW_PASS, salt, 32, { N: 16384, r: 8, p: 1, maxmem: 64*1024*1024 });
      const b64 = (b) => b.toString("base64").replace(/=+$/, "");
      console.log(["", "scrypt", "N=16384,r=8,p=1", b64(salt), b64(derived)].join("$"));
    '
  else
    NEW_PASS="$raw_pass" node -e '
      const c = require("node:crypto");
      const salt = c.randomBytes(16);
      const derived = c.scryptSync(process.env.NEW_PASS, salt, 32, { N: 16384, r: 8, p: 1, maxmem: 64*1024*1024 });
      const b64 = (b) => b.toString("base64").replace(/=+$/, "");
      console.log(["", "scrypt", "N=16384,r=8,p=1", b64(salt), b64(derived)].join("$"));
    '
  fi
}

resolve_active_env_file() {
  if [[ "$INSTALL_MODE" == "docker-aio" ]]; then
    echo "${DATA_DIR}/.env"
  else
    echo "${ENV_FILE}"
  fi
}

cmd_env() {
  require_root "env"
  load_config
  local env_path
  env_path="$(resolve_active_env_file)"
  step "RepLog Runtime Config ($INSTALL_MODE)"
  info "Config file: $env_path"
  if [[ -f "$env_path" ]]; then
    for key in STORAGE_DRIVER LOCAL_STORAGE_DIR SUPER_ADMIN_EMAILS DISABLE_SIGNUP COACH_SELF_SERVE THROTTLE_LIMIT; do
      local val
      val="$(grep -E "^${key}=" "$env_path" | tail -n 1 | cut -d= -f2- || true)"
      info "${key}=${val:-<unset>}"
    done
    if grep -qE '^PHOTO_ENCRYPTION_KEY=.+' "$env_path"; then
      ok "PHOTO_ENCRYPTION_KEY is SET (AES-256-GCM encrypted photos)"
    else
      warn "PHOTO_ENCRYPTION_KEY is NOT set"
    fi
  else
    warn "Environment file not found at $env_path"
  fi
  if [[ -d "$DATA_DIR/storage" ]]; then
    local count
    count="$(find "$DATA_DIR/storage" -type f 2>/dev/null | wc -l | tr -d ' ')"
    info "Encrypted photo storage: $DATA_DIR/storage ($count files)"
  fi
}

cmd_user() {
  require_root "user"
  load_config
  local sub="${1:-help}"
  shift || true

  case "$sub" in
    list)
      step "RepLog Users"
      run_psql -c "SELECT u.email, COALESCE(p.role, 'client') AS role, COALESCE(p.display_name, '') AS name, CASE WHEN u.disabled_at IS NULL THEN 'active' ELSE 'disabled' END AS status, to_char(u.created_at, 'YYYY-MM-DD HH24:MI') AS created FROM public.users u LEFT JOIN public.profiles p ON p.id = u.id ORDER BY u.created_at DESC;"
      ;;

    add)
      local email="${1:-}"
      local password="${2:-}"
      local role="${3:-client}"
      local display_name="${4:-}"

      if [[ -z "$email" ]]; then
        read -r -p "Email: " email
      fi
      email="$(echo "$email" | tr '[:upper:]' '[:lower:]' | xargs)"
      if [[ -z "$email" || "$email" != *@*.* ]]; then
        fail "Invalid email address."
        exit 1
      fi

      if [[ -z "$password" ]]; then
        read -r -s -p "Password (min 8 chars): " password
        echo ""
        local password2
        read -r -s -p "Confirm password: " password2
        echo ""
        if [[ "$password" != "$password2" ]]; then
          fail "Passwords do not match."
          exit 1
        fi
      fi
      if (( ${#password} < 8 )); then
        fail "Password must be at least 8 characters."
        exit 1
      fi

      if [[ "$role" != "client" && "$role" != "coach" ]]; then
        fail "Role must be 'client' or 'coach' (got '$role')."
        exit 1
      fi

      step "Creating user $email (role=$role)"
      local hash
      hash="$(hash_password_scrypt "$password")"
      local exists
      exists="$(run_psql -tAc "SELECT 1 FROM public.users WHERE lower(email) = lower('$(printf "%s" "$email" | sed "s/'/''/g")') LIMIT 1;")"
      if [[ "$exists" == "1" ]]; then
        fail "User '$email' already exists."
        exit 1
      fi

      run_psql \
        -v email="$email" \
        -v hash="$hash" \
        -v role="$role" \
        -v display_name="$display_name" <<'SQL'
BEGIN;
WITH new_user AS (
  INSERT INTO public.users (email, password_hash)
  VALUES (lower(:'email'), :'hash')
  RETURNING id
)
INSERT INTO public.profiles (id, role, display_name)
SELECT id, :'role', NULLIF(:'display_name', '')
FROM new_user;
COMMIT;
SQL
      ok "Created user '$email' with role '$role'."
      ;;

    passwd)
      local email="${1:-}"
      local password="${2:-}"
      if [[ -z "$email" ]]; then
        read -r -p "Email: " email
      fi
      email="$(echo "$email" | tr '[:upper:]' '[:lower:]' | xargs)"
      if [[ -z "$password" ]]; then
        read -r -s -p "New password (min 8 chars): " password
        echo ""
        local password2
        read -r -s -p "Confirm new password: " password2
        echo ""
        if [[ "$password" != "$password2" ]]; then
          fail "Passwords do not match."
          exit 1
        fi
      fi
      if (( ${#password} < 8 )); then
        fail "Password must be at least 8 characters."
        exit 1
      fi

      local hash updated
      hash="$(hash_password_scrypt "$password")"
      updated="$(run_psql -tA -v email="$email" -v hash="$hash" <<'SQL'
WITH u AS (
  UPDATE public.users
  SET password_hash = :'hash'
  WHERE lower(email) = lower(:'email')
  RETURNING id
), r AS (
  UPDATE public.refresh_tokens
  SET revoked_at = now()
  WHERE revoked_at IS NULL AND user_id IN (SELECT id FROM u)
)
SELECT count(*) FROM u;
SQL
)"
      if [[ "$updated" != "1" ]]; then
        fail "User '$email' not found."
        exit 1
      fi
      ok "Password updated and all active sessions revoked for '$email'."
      ;;

    role)
      local email="${1:-}"
      local role="${2:-}"
      if [[ -z "$email" || ( "$role" != "client" && "$role" != "coach" ) ]]; then
        fail "Usage: sudo replog user role <email> <client|coach>"
        exit 1
      fi
      local updated
      updated="$(run_psql -tA -v email="$email" -v role="$role" -c "WITH u AS (SELECT id FROM public.users WHERE lower(email) = lower(:'email')), p AS (UPDATE public.profiles SET role = :'role' WHERE id IN (SELECT id FROM u) RETURNING id) SELECT count(*) FROM p;")"
      if [[ "$updated" != "1" ]]; then
        fail "User '$email' not found."
        exit 1
      fi
      ok "Updated role of '$email' to '$role'."
      ;;

    disable)
      local email="${1:-}"
      if [[ -z "$email" ]]; then
        fail "Usage: sudo replog user disable <email>"
        exit 1
      fi
      local updated
      updated="$(run_psql -tA -v email="$email" <<'SQL'
WITH u AS (
  UPDATE public.users
  SET disabled_at = now()
  WHERE lower(email) = lower(:'email')
  RETURNING id
), r AS (
  UPDATE public.refresh_tokens
  SET revoked_at = now()
  WHERE revoked_at IS NULL AND user_id IN (SELECT id FROM u)
)
SELECT count(*) FROM u;
SQL
)"
      if [[ "$updated" != "1" ]]; then
        fail "User '$email' not found."
        exit 1
      fi
      ok "Disabled '$email' and revoked all active sessions."
      ;;

    enable)
      local email="${1:-}"
      if [[ -z "$email" ]]; then
        fail "Usage: sudo replog user enable <email>"
        exit 1
      fi
      local updated
      updated="$(run_psql -tA -v email="$email" -c "WITH u AS (UPDATE public.users SET disabled_at = NULL WHERE lower(email) = lower(:'email') RETURNING id) SELECT count(*) FROM u;")"
      if [[ "$updated" != "1" ]]; then
        fail "User '$email' not found."
        exit 1
      fi
      ok "Re-enabled '$email'."
      ;;

    logout)
      local email="${1:-}"
      if [[ -z "$email" ]]; then
        fail "Usage: sudo replog user logout <email>"
        exit 1
      fi
      run_psql -v email="$email" -c "UPDATE public.refresh_tokens SET revoked_at = now() WHERE revoked_at IS NULL AND user_id = (SELECT id FROM public.users WHERE lower(email) = lower(:'email'));" >/dev/null
      ok "Revoked all active sessions for '$email'."
      ;;

    help|-h|--help|*)
      cat <<'EOF'
Usage: sudo replog user <subcommand>

Subcommands:
  list                                        List all users with role and status
  add [email] [password] [client|coach] [name] Create a new user account (works even with DISABLE_SIGNUP=true)
  passwd [email] [new-password]               Reset a user's password and revoke active sessions
  role <email> <client|coach>                 Change user role between client and coach
  disable <email>                             Disable user account and revoke active sessions
  enable <email>                              Re-enable a disabled user account
  logout <email>                              Revoke all active sessions without disabling account
EOF
      ;;
  esac
}

cmd_admin() {
  require_root "admin"
  load_config
  local sub="${1:-list}"
  shift || true

  local env_path
  env_path="$(resolve_active_env_file)"
  if [[ ! -f "$env_path" ]]; then
    fail "Environment file not found at $env_path"
    exit 1
  fi

  local current
  current="$(grep -E '^SUPER_ADMIN_EMAILS=' "$env_path" | tail -n 1 | cut -d= -f2- || true)"

  case "$sub" in
    list)
      step "Super Admin Emails ($env_path)"
      if [[ -z "$current" ]]; then
        info "(none configured — /admin is disabled)"
      else
        echo "$current" | tr ',' '\n' | sed 's/^[[:space:]]*//;s/[[:space:]]*$//' | while IFS= read -r e; do
          [[ -n "$e" ]] && ok "$e"
        done
      fi
      ;;

    add)
      local email="${1:-}"
      if [[ -z "$email" ]]; then
        read -r -p "Admin email to add: " email
      fi
      email="$(echo "$email" | tr '[:upper:]' '[:lower:]' | xargs)"
      if [[ -z "$email" || "$email" != *@*.* ]]; then
        fail "Invalid email address."
        exit 1
      fi

      local next
      next="$(CURRENT="$current" TARGET="$email" node -e '
        const list = (process.env.CURRENT || "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
        const target = process.env.TARGET.trim().toLowerCase();
        if (!list.includes(target)) list.push(target);
        console.log(list.join(","));
      ')"

      if grep -q '^SUPER_ADMIN_EMAILS=' "$env_path"; then
        sed -i "s|^SUPER_ADMIN_EMAILS=.*|SUPER_ADMIN_EMAILS=${next}|" "$env_path"
      else
        printf '\nSUPER_ADMIN_EMAILS=%s\n' "$next" >> "$env_path"
      fi

      if [[ "$INSTALL_MODE" == "docker-aio" ]]; then
        docker restart "$CONTAINER_NAME" >/dev/null
      else
        systemctl restart replog-api
      fi
      ok "SUPER_ADMIN_EMAILS=${next} (replog-api restarted)"

      local exists
      exists="$(run_psql -tAc "SELECT 1 FROM public.users WHERE lower(email) = lower('$(printf "%s" "$email" | sed "s/'/''/g")') LIMIT 1;" 2>/dev/null || true)"
      if [[ "$exists" != "1" ]]; then
        warn "No user account exists yet for '$email'. Create it via /register or run: sudo replog user add $email"
      fi
      ;;

    remove)
      local email="${1:-}"
      if [[ -z "$email" ]]; then
        read -r -p "Admin email to remove: " email
      fi
      email="$(echo "$email" | tr '[:upper:]' '[:lower:]' | xargs)"

      local next
      next="$(CURRENT="$current" TARGET="$email" node -e '
        const target = process.env.TARGET.trim().toLowerCase();
        const list = (process.env.CURRENT || "").split(",").map(s => s.trim().toLowerCase()).filter(s => s && s !== target);
        console.log(list.join(","));
      ')"

      if grep -q '^SUPER_ADMIN_EMAILS=' "$env_path"; then
        sed -i "s|^SUPER_ADMIN_EMAILS=.*|SUPER_ADMIN_EMAILS=${next}|" "$env_path"
      fi

      if [[ "$INSTALL_MODE" == "docker-aio" ]]; then
        docker restart "$CONTAINER_NAME" >/dev/null
      else
        systemctl restart replog-api
      fi
      ok "SUPER_ADMIN_EMAILS=${next} (replog-api restarted)"
      ;;

    help|-h|--help|*)
      cat <<'EOF'
Usage: sudo replog admin <subcommand>

Subcommands:
  list              Show configured SUPER_ADMIN_EMAILS
  add [email]       Grant Super Admin (/admin) access to email and restart API
  remove [email]    Revoke Super Admin (/admin) access from email and restart API
EOF
      ;;
  esac
}

main() {
  local cmd="${1:-help}"
  shift || true

  case "$cmd" in
    status)    cmd_status "$@" ;;
    health)    cmd_health "$@" ;;
    logs)      cmd_logs "$@" ;;
    start)     cmd_start "$@" ;;
    stop)      cmd_stop "$@" ;;
    restart)   cmd_restart "$@" ;;
    backup)    cmd_backup "$@" ;;
    restore)   cmd_restore "$@" ;;
    update)    cmd_update "$@" ;;
    user)      cmd_user "$@" ;;
    admin)     cmd_admin "$@" ;;
    env)       cmd_env "$@" ;;
    uninstall) cmd_uninstall "$@" ;;
    help|-h|--help) usage ;;
    *)
      fail "Unknown command: $cmd"
      usage
      exit 1
      ;;
  esac
}

main "$@"
