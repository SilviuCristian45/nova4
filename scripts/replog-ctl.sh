#!/usr/bin/env bash
# RepLog Self-Hosting Management CLI (installed at /usr/local/bin/replog)
# Supports all installation modes:
#   - docker-aio  (single-container Docker All-in-One)
#   - native      (bare-metal Linux systemd + PostgreSQL + Caddy, built locally on host)
#   - native-lite (ultra-lightweight bare-metal Linux, zero Docker, prebuilt atomic releases)
#
# Usage:
#   replog <command> [args...]
#
# Commands:
#   status                  Show installation info and service/container status
#   health                  Run PostgreSQL, API, Web, and Caddy healthchecks
#   mem                     Show real per-service RAM usage and host free -h
#   logs [api|web|caddy]    Follow service or container logs
#   restart                 Restart RepLog services
#   stop                    Stop RepLog services
#   start                   Start RepLog services
#   backup [output-dir]     Create a full backup (pg_dump + encrypted storage + env)
#   restore <archive.tgz>   Restore from a backup archive created by 'replog backup'
#   rollback                [native-lite] Switch back to the previous release atomically
#   update                  Pull latest image/code and apply updates cleanly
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
  RELEASES_DIR="${RELEASES_DIR:-/opt/replog/releases}"
  CURRENT_LINK="${CURRENT_LINK:-/opt/replog/current}"
  IMAGE_NAME="${IMAGE_NAME:-replog:aio}"
  USE_CADDY="${USE_CADDY:-1}"
}

cmd_status() {
  load_config
  step "RepLog Status ($INSTALL_MODE)"
  info "URL:         ${PUBLIC_SCHEME}://${DOMAIN}"
  info "Mode:        $INSTALL_MODE"
  info "Data dir:    $DATA_DIR"
  if [[ "$INSTALL_MODE" == "native-lite" ]]; then
    local active_rel
    active_rel="$(readlink -f "$CURRENT_LINK" 2>/dev/null || echo "none")"
    info "Release:     $(basename "$active_rel")"
  fi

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

cmd_mem() {
  load_config
  step "RepLog Memory Usage ($INSTALL_MODE)"
  if [[ "$INSTALL_MODE" == "docker-aio" ]]; then
    docker stats --no-stream "$CONTAINER_NAME"
  else
    local units=(postgresql replog-api replog-web)
    [[ "$USE_CADDY" == "1" ]] && units+=(caddy)
    printf "  %-16s %-10s %-12s %s\n" "SERVICE" "STATE" "CGROUP_MEM" "RSS_SUM"
    for unit in "${units[@]}"; do
      local state mem_bytes mem_fmt rss_kb rss_fmt
      state="$(systemctl is-active "$unit" 2>/dev/null || echo "inactive")"
      mem_bytes="$(systemctl show "$unit" -p MemoryCurrent --value 2>/dev/null || echo "")"
      if [[ "$mem_bytes" =~ ^[0-9]+$ && "$mem_bytes" -lt 18446744073709551615 ]]; then
        mem_fmt="$(awk -v b="$mem_bytes" 'BEGIN { printf "%.1f MiB", b/1048576 }')"
      else
        mem_fmt="n/a"
      fi
      local pids=""
      if [[ "$unit" == "postgresql" ]]; then
        pids="$(pgrep -d, -u postgres 2>/dev/null || true)"
      else
        local main_pid
        main_pid="$(systemctl show "$unit" -p MainPID --value 2>/dev/null || echo 0)"
        [[ "$main_pid" =~ ^[1-9][0-9]*$ ]] && pids="$main_pid"
      fi
      if [[ -n "$pids" ]]; then
        rss_kb="$(ps -o rss= -p "$pids" 2>/dev/null | awk '{s+=$1} END {print s+0}')"
        rss_fmt="$(awk -v k="$rss_kb" 'BEGIN { printf "%.1f MiB", k/1024 }')"
      else
        rss_fmt="0.0 MiB"
      fi
      printf "  %-16s %-10s %-12s %s\n" "$unit" "$state" "$mem_fmt" "$rss_fmt"
    done
  fi
  printf "\n"
  free -h
}

cmd_rollback() {
  require_root "rollback"
  load_config
  if [[ "$INSTALL_MODE" != "native-lite" ]]; then
    fail "'replog rollback' is only available in 'native-lite' mode (current: $INSTALL_MODE)."
    exit 1
  fi

  local current_real target_rel=""
  current_real="$(readlink -f "$CURRENT_LINK" 2>/dev/null || true)"
  mapfile -t all_releases < <(ls -1dt "${RELEASES_DIR}"/* 2>/dev/null || true)
  for rel in "${all_releases[@]}"; do
    if [[ "$rel" != "$current_real" && -d "$rel" ]]; then
      target_rel="$rel"
      break
    fi
  done

  if [[ -z "$target_rel" ]]; then
    fail "No previous release found in ${RELEASES_DIR} to roll back to."
    exit 1
  fi

  step "Rolling back RepLog to $(basename "$target_rel")"
  ln -sfn "$target_rel" "$CURRENT_LINK"
  systemctl restart replog-api replog-web
  [[ "$USE_CADDY" == "1" ]] && systemctl reload caddy 2>/dev/null || true
  ok "Switched ${CURRENT_LINK} -> ${target_rel}"
  sleep 3
  cmd_health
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
  trap 'rm -rf "$work_dir"' RETURN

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
  trap 'rm -rf "$work_dir"' RETURN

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
  elif [[ "$INSTALL_MODE" == "native-lite" ]]; then
    info "This VPS runs in 'native-lite' mode (zero building on VPS to protect 1 GiB RAM)."
    info "To deploy an update, run from your PC:"
    printf "\n    npm run vps:lite:release\n\n"
    info "To revert to the previous release on this VPS, run:"
    printf "    sudo replog rollback\n\n"
    return 0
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
    rm -f /etc/systemd/system/caddy.service.d/replog-lite.conf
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

main() {
  local cmd="${1:-help}"
  shift || true

  case "$cmd" in
    status)    cmd_status "$@" ;;
    health)    cmd_health "$@" ;;
    mem)       cmd_mem "$@" ;;
    logs)      cmd_logs "$@" ;;
    start)     cmd_start "$@" ;;
    stop)      cmd_stop "$@" ;;
    restart)   cmd_restart "$@" ;;
    backup)    cmd_backup "$@" ;;
    restore)   cmd_restore "$@" ;;
    rollback)  cmd_rollback "$@" ;;
    update)    cmd_update "$@" ;;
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
