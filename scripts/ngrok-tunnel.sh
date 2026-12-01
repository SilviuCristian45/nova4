#!/usr/bin/env bash
# Runs healthchecks against the local dockerized RepLog stack and starts an ngrok HTTP tunnel:
#   ngrok http <port> --host-header=<host-header>
#
# Usage:
#   ./scripts/ngrok-tunnel.sh [options] [-- <extra ngrok args...>]
#
# Options:
#   -p, --port <port>          Local host port where Caddy listens (default: HTTP_PORT in .env.docker.local or 80)
#   -H, --host-header <host>   Host header sent by ngrok and healthchecks (default: localhost)
#       --project <name>       Docker Compose project name (auto-detects "replog-local", then default project)
#       --auto-start           Start the local Docker stack via local-docker.mjs if no containers are running
#       --rebuild              Used with --auto-start to rebuild Docker images
#       --wait <seconds>       Max seconds to wait for starting containers to become healthy (default: 90)
#       --poll <seconds>       Seconds between container health polls (default: 3)
#       --check-only           Run all healthchecks and exit without launching ngrok
#   -h, --help                 Show this help message
#
# Examples:
#   ./scripts/ngrok-tunnel.sh
#   ./scripts/ngrok-tunnel.sh --auto-start
#   ./scripts/ngrok-tunnel.sh --check-only
#   ./scripts/ngrok-tunnel.sh -- --domain=replog.ngrok-free.app

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
COMPOSE_FILE="$ROOT_DIR/docker-compose.yml"
LOCAL_ENV_FILE="$ROOT_DIR/.env.docker.local"
DEFAULT_LOCAL_PROJECT="replog-local"

CORE_SERVICES=(postgres minio api web caddy)
SERVICES_WITH_HEALTHCHECK=(postgres api web)

PORT=0
HOST_HEADER="localhost"
PROJECT_NAME=""
AUTO_START=0
REBUILD=0
WAIT_TIMEOUT_SEC=90
POLL_INTERVAL_SEC=3
CHECK_ONLY=0
NGROK_EXTRA_ARGS=()

# ---------------------------------------------------------------------------
# Output helpers
# ---------------------------------------------------------------------------
if [[ -t 1 && -z "${NO_COLOR:-}" ]]; then
  C_RESET=$'\033[0m'
  C_CYAN=$'\033[36m'
  C_GREEN=$'\033[32m'
  C_YELLOW=$'\033[33m'
  C_RED=$'\033[31m'
  C_GRAY=$'\033[90m'
else
  C_RESET="" C_CYAN="" C_GREEN="" C_YELLOW="" C_RED="" C_GRAY=""
fi

write_step() { printf "\n%s==> %s%s\n" "$C_CYAN" "$1" "$C_RESET"; }
write_ok()   { printf "  %s[OK]%s   %s\n" "$C_GREEN" "$C_RESET" "$1"; }
write_warn() { printf "  %s[WARN]%s %s\n" "$C_YELLOW" "$C_RESET" "$1"; }
write_fail() { printf "  %s[FAIL]%s %s\n" "$C_RED" "$C_RESET" "$1"; }
write_info() { printf "  %s[INFO]%s %s\n" "$C_GRAY" "$C_RESET" "$1"; }

usage() {
  sed -n '2,24p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
}

# ---------------------------------------------------------------------------
# Argument parsing
# ---------------------------------------------------------------------------
while [[ $# -gt 0 ]]; do
  case "$1" in
    -p|--port)
      [[ $# -ge 2 ]] || { write_fail "Missing value for $1"; exit 1; }
      PORT="$2"
      shift 2
      ;;
    -H|--host-header)
      [[ $# -ge 2 ]] || { write_fail "Missing value for $1"; exit 1; }
      HOST_HEADER="$2"
      shift 2
      ;;
    --project)
      [[ $# -ge 2 ]] || { write_fail "Missing value for $1"; exit 1; }
      PROJECT_NAME="$2"
      shift 2
      ;;
    --auto-start)
      AUTO_START=1
      shift
      ;;
    --rebuild)
      REBUILD=1
      shift
      ;;
    --wait)
      [[ $# -ge 2 ]] || { write_fail "Missing value for $1"; exit 1; }
      WAIT_TIMEOUT_SEC="$2"
      shift 2
      ;;
    --poll)
      [[ $# -ge 2 ]] || { write_fail "Missing value for $1"; exit 1; }
      POLL_INTERVAL_SEC="$2"
      shift 2
      ;;
    --check-only)
      CHECK_ONLY=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    --)
      shift
      NGROK_EXTRA_ARGS=("$@")
      break
      ;;
    *)
      write_fail "Unknown option: $1 (use --help for usage, or pass extra ngrok flags after --)"
      exit 1
      ;;
  esac
done

# Validate numeric flags
if ! [[ "$PORT" =~ ^[0-9]+$ ]]; then
  write_fail "--port must be a non-negative integer (got: $PORT)"
  exit 1
fi
if ! [[ "$WAIT_TIMEOUT_SEC" =~ ^[0-9]+$ && "$POLL_INTERVAL_SEC" =~ ^[0-9]+$ && "$POLL_INTERVAL_SEC" -gt 0 ]]; then
  write_fail "--wait must be >= 0 and --poll must be > 0"
  exit 1
fi

TMP_DIR="$(mktemp -d)"
cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
read_env_value() {
  local file="$1"
  local key="$2"
  [[ -f "$file" ]] || return 1

  local line k v
  while IFS= read -r line || [[ -n "$line" ]]; do
    line="${line%$'\r'}"
    line="${line#"${line%%[![:space:]]*}"}"
    [[ -z "$line" || "$line" == \#* ]] && continue
    [[ "$line" == *"="* ]] || continue
    k="${line%%=*}"
    k="${k%"${k##*[![:space:]]}"}"
    if [[ "$k" == "$key" ]]; then
      v="${line#*=}"
      v="${v#"${v%%[![:space:]]*}"}"
      v="${v%"${v##*[![:space:]]}"}"
      if [[ ( "$v" == \"*\" && "$v" == *\" ) || ( "$v" == \'*\' && "$v" == *\' ) ]]; then
        v="${v:1:${#v}-2}"
      fi
      printf "%s" "$v"
      return 0
    fi
  done < "$file"
  return 1
}

has_docker_healthcheck() {
  local target="$1"
  local item
  for item in "${SERVICES_WITH_HEALTHCHECK[@]}"; do
    [[ "$item" == "$target" ]] && return 0
  done
  return 1
}

ACTIVE_PROJECT=""
USE_LOCAL_ENV=0
COMPOSE_BASE_ARGS=()

set_compose_base_args() {
  local project="$1"
  local use_local_env="$2"

  COMPOSE_BASE_ARGS=(compose)
  if [[ -n "$project" ]]; then
    COMPOSE_BASE_ARGS+=(-p "$project")
  fi
  if [[ "$use_local_env" -eq 1 && -f "$LOCAL_ENV_FILE" ]]; then
    COMPOSE_BASE_ARGS+=(--env-file "$LOCAL_ENV_FILE")
  fi
  COMPOSE_BASE_ARGS+=(-f "$COMPOSE_FILE")
}

get_compose_ps_lines() {
  local project="$1"
  local use_local_env="$2"
  set_compose_base_args "$project" "$use_local_env"

  # Pipe-delimited format avoids bash IFS whitespace collapsing when Health is empty.
  docker "${COMPOSE_BASE_ARGS[@]}" ps --all --format "{{.Service}}|{{.State}}|{{.Health}}|{{.Status}}" 2>/dev/null || true
}

resolve_active_compose_context() {
  local lines

  if [[ -n "$PROJECT_NAME" ]]; then
    ACTIVE_PROJECT="$PROJECT_NAME"
    if [[ "$PROJECT_NAME" == "$DEFAULT_LOCAL_PROJECT" ]]; then
      USE_LOCAL_ENV=1
    else
      USE_LOCAL_ENV=0
    fi
    return 0
  fi

  # Prefer the standard `npm run docker:local` stack (`replog-local`).
  lines="$(get_compose_ps_lines "$DEFAULT_LOCAL_PROJECT" 1)"
  if [[ -n "$lines" ]]; then
    ACTIVE_PROJECT="$DEFAULT_LOCAL_PROJECT"
    USE_LOCAL_ENV=1
    return 0
  fi

  # Fall back to the default compose project (e.g. started with plain `docker compose up -d`).
  lines="$(get_compose_ps_lines "" 0)"
  if [[ -n "$lines" ]]; then
    ACTIVE_PROJECT=""
    USE_LOCAL_ENV=0
    return 0
  fi

  ACTIVE_PROJECT="$DEFAULT_LOCAL_PROJECT"
  USE_LOCAL_ENV=1
}

test_tcp_port() {
  local port="$1"
  if command -v timeout >/dev/null 2>&1; then
    timeout 3 bash -c "exec 3<>/dev/tcp/127.0.0.1/$port" >/dev/null 2>&1
  else
    (exec 3<>"/dev/tcp/127.0.0.1/$port") >/dev/null 2>&1
  fi
}

LAST_HTTP_CODE=0
LAST_HTTP_BODY=""
LAST_HTTP_ERR=""

invoke_local_http_check() {
  local path="$1"
  local body_file="$TMP_DIR/body.tmp"
  local err_file="$TMP_DIR/err.tmp"
  local code

  : > "$body_file"
  : > "$err_file"

  if code="$(curl -sS --max-time 5 --connect-timeout 3 -H "Host: $HOST_HEADER" -o "$body_file" -w "%{http_code}" "http://127.0.0.1:${PORT}${path}" 2>"$err_file")"; then
    LAST_HTTP_CODE="$code"
    LAST_HTTP_BODY="$(cat "$body_file")"
    LAST_HTTP_ERR=""
  else
    LAST_HTTP_CODE=0
    LAST_HTTP_BODY=""
    LAST_HTTP_ERR="$(tr '\n' ' ' < "$err_file" | sed 's/[[:space:]]*$//')"
  fi
}

validate_api_health() {
  [[ "$LAST_HTTP_CODE" == "200" ]] || return 1
  printf "%s" "$LAST_HTTP_BODY" | grep -Eq '"status"[[:space:]]*:[[:space:]]*"ok"'
}

validate_web_health() {
  [[ "$LAST_HTTP_CODE" == "200" ]]
}

validate_s3_health() {
  # Private S3 bucket returns 403/404/400; 502/503/504 indicates Caddy cannot reach MinIO.
  [[ "$LAST_HTTP_CODE" =~ ^[0-9]+$ ]] && (( 10#$LAST_HTTP_CODE >= 200 && 10#$LAST_HTTP_CODE < 500 ))
}

wait_for_http_check() {
  local path="$1"
  local validator="$2"
  local max_wait="$3"
  local deadline=$(( $(date +%s) + max_wait ))

  while true; do
    invoke_local_http_check "$path"
    if "$validator"; then
      return 0
    fi
    if (( $(date +%s) >= deadline )); then
      return 1
    fi
    sleep 2
  done
}

# ---------------------------------------------------------------------------
# 1. Pre-flight checks
# ---------------------------------------------------------------------------
write_step "Pre-flight checks (environment, Docker, curl, ngrok)"

if (( PORT == 0 )); then
  env_port="$(read_env_value "$LOCAL_ENV_FILE" "HTTP_PORT" || true)"
  if [[ "$env_port" =~ ^[0-9]+$ && "$env_port" -gt 0 ]]; then
    PORT="$env_port"
  else
    PORT=80
  fi
fi

write_info "Workspace:   $ROOT_DIR"
write_info "Target:      http://127.0.0.1:$PORT (Host: $HOST_HEADER)"

if ! command -v docker >/dev/null 2>&1; then
  write_fail "Docker CLI was not found in PATH."
  exit 1
fi

docker_err_file="$TMP_DIR/docker_info.err"
docker_server_version="$(docker info --format '{{.ServerVersion}}' 2>"$docker_err_file" || true)"
docker_server_version="${docker_server_version//$'\r'/}"
if [[ -z "$docker_server_version" ]]; then
  write_fail "Docker daemon is not running or not reachable. Start Docker (or check docker group permissions) and retry."
  docker_err_text="$(cat "$docker_err_file" || true)"
  if [[ -n "$docker_err_text" ]]; then
    write_info "$docker_err_text"
  fi
  exit 1
fi
write_ok "Docker daemon is running (server $docker_server_version)"

if ! docker compose version >/dev/null 2>&1; then
  write_fail "Docker Compose v2 plugin ('docker compose') was not found."
  exit 1
fi

if ! command -v curl >/dev/null 2>&1; then
  write_fail "curl was not found in PATH (required for HTTP healthchecks)."
  exit 1
fi

if ! command -v ngrok >/dev/null 2>&1; then
  if (( CHECK_ONLY == 1 )); then
    write_warn "ngrok CLI was not found in PATH (skipped because --check-only is set)."
  else
    write_fail "ngrok CLI was not found in PATH. Install it from https://ngrok.com/download"
    exit 1
  fi
else
  ngrok_err_file="$TMP_DIR/ngrok.err"
  ngrok_ver="$(ngrok version 2>"$ngrok_err_file" || true)"
  if [[ -n "$ngrok_ver" ]]; then
    write_ok "ngrok CLI is available ($ngrok_ver)"
  elif (( CHECK_ONLY == 1 )); then
    write_warn "ngrok CLI found, but 'ngrok version' failed: $(cat "$ngrok_err_file" || true)"
  else
    write_fail "ngrok CLI found, but failed to execute: $(cat "$ngrok_err_file" || true)"
    exit 1
  fi
fi

# ---------------------------------------------------------------------------
# 2. Docker Compose container healthchecks
# ---------------------------------------------------------------------------
write_step "Docker stack healthchecks (postgres, minio, api, web, caddy)"

resolve_active_compose_context
initial_ps="$(get_compose_ps_lines "$ACTIVE_PROJECT" "$USE_LOCAL_ENV")"

if [[ -z "$initial_ps" ]]; then
  if (( AUTO_START == 1 )); then
    if ! command -v node >/dev/null 2>&1; then
      write_fail "Node.js was not found in PATH; cannot auto-start via scripts/local-docker.mjs."
      exit 1
    fi
    start_args=("$ROOT_DIR/scripts/local-docker.mjs" up)
    if (( REBUILD == 0 )); then
      start_args+=(--no-build)
    fi
    write_info "No running RepLog containers found. Starting stack: node ${start_args[*]}"
    node "${start_args[@]}"
    ACTIVE_PROJECT="$DEFAULT_LOCAL_PROJECT"
    USE_LOCAL_ENV=1
  else
    write_fail "No RepLog Docker containers found."
    write_info "Start the stack with: npm run docker:local"
    write_info "Or re-run this script with: ./scripts/ngrok-tunnel.sh --auto-start"
    exit 1
  fi
fi

project_label="${ACTIVE_PROJECT:-(default compose project)}"
write_info "Compose project: $project_label"

declare -A SVC_STATE=()
declare -A SVC_HEALTH=()
declare -A SVC_STATUS=()

deadline=$(( $(date +%s) + WAIT_TIMEOUT_SEC ))
all_containers_healthy=0

while true; do
  SVC_STATE=()
  SVC_HEALTH=()
  SVC_STATUS=()

  ps_output="$(get_compose_ps_lines "$ACTIVE_PROJECT" "$USE_LOCAL_ENV")"
  while IFS='|' read -r svc state health status; do
    [[ -z "$svc" ]] && continue
    SVC_STATE["$svc"]="${state%$'\r'}"
    SVC_HEALTH["$svc"]="${health%$'\r'}"
    SVC_STATUS["$svc"]="${status%$'\r'}"
  done <<< "$ps_output"

  pending=()
  hard_failures=()

  for svc in "${CORE_SERVICES[@]}"; do
    if [[ -z "${SVC_STATE[$svc]+x}" ]]; then
      hard_failures+=("$svc (missing)")
      continue
    fi

    state_lc="${SVC_STATE[$svc],,}"
    health_lc="${SVC_HEALTH[$svc],,}"

    if [[ "$state_lc" != "running" ]]; then
      if [[ "$state_lc" == "restarting" || "$state_lc" == "created" ]]; then
        pending+=("$svc ($state_lc)")
      else
        hard_failures+=("$svc (state: $state_lc)")
      fi
      continue
    fi

    if has_docker_healthcheck "$svc"; then
      if [[ "$health_lc" == "healthy" ]]; then
        continue
      elif [[ -z "$health_lc" || "$health_lc" == "starting" ]]; then
        pending+=("$svc (health: ${health_lc:-starting})")
      else
        pending+=("$svc (health: $health_lc)")
      fi
    fi
  done

  if (( ${#hard_failures[@]} == 0 && ${#pending[@]} == 0 )); then
    all_containers_healthy=1
    break
  fi

  if (( ${#hard_failures[@]} > 0 )) || (( $(date +%s) >= deadline )); then
    break
  fi

  pending_joined="$(printf ', %s' "${pending[@]}")"
  pending_joined="${pending_joined#, }"
  printf "  %s[WAIT]%s Waiting for services to become healthy: %s...\n" "$C_YELLOW" "$C_RESET" "$pending_joined"
  sleep "$POLL_INTERVAL_SEC"
done

for svc in "${CORE_SERVICES[@]}"; do
  if [[ -z "${SVC_STATE[$svc]+x}" ]]; then
    write_fail "$(printf '%-10s missing' "$svc")"
    continue
  fi

  state="${SVC_STATE[$svc]}"
  health="${SVC_HEALTH[$svc]}"
  status="${SVC_STATUS[$svc]}"
  health_display="${health:-n/a}"

  is_ok=0
  if [[ "${state,,}" == "running" ]]; then
    if ! has_docker_healthcheck "$svc" || [[ "${health,,}" == "healthy" ]]; then
      is_ok=1
    fi
  fi

  line="$(printf '%-10s state=%-8s health=%-8s (%s)' "$svc" "$state" "$health_display" "$status")"
  if (( is_ok == 1 )); then
    write_ok "$line"
  else
    write_fail "$line"
  fi
done

if [[ -n "${SVC_STATE[adminer]+x}" ]]; then
  write_info "$(printf '%-10s state=%-8s (%s) [optional]' "adminer" "${SVC_STATE[adminer]}" "${SVC_STATUS[adminer]}")"
fi

if (( all_containers_healthy == 0 )); then
  write_fail "One or more core Docker services are not healthy."
  write_info "Inspect logs with: npm run docker:local:logs"
  exit 1
fi

# ---------------------------------------------------------------------------
# 3. End-to-end HTTP healthchecks through Caddy
# ---------------------------------------------------------------------------
write_step "End-to-end HTTP healthchecks via Caddy (http://127.0.0.1:$PORT, Host: $HOST_HEADER)"

http_failures=0

if ! test_tcp_port "$PORT"; then
  write_fail "Port $PORT is not accepting TCP connections on 127.0.0.1. Check Caddy port mapping."
  exit 1
fi
write_ok "TCP port 127.0.0.1:$PORT is listening"

format_http_error() {
  if [[ "$LAST_HTTP_CODE" =~ ^[0-9]+$ ]] && (( 10#$LAST_HTTP_CODE > 0 )); then
    printf "HTTP %s" "$LAST_HTTP_CODE"
  else
    printf "%s" "${LAST_HTTP_ERR:-connection failed}"
  fi
}

if wait_for_http_check "/api/v1/health" validate_api_health 15; then
  write_ok "GET /api/v1/health -> HTTP 200 (status: ok, PostgreSQL connected)"
else
  write_fail "GET /api/v1/health failed ($(format_http_error))"
  http_failures=$((http_failures + 1))
fi

if wait_for_http_check "/offline" validate_web_health 15; then
  write_ok "GET /offline -> HTTP 200 (Next.js standalone web app reachable)"
else
  write_fail "GET /offline failed ($(format_http_error))"
  http_failures=$((http_failures + 1))
fi

if wait_for_http_check "/progress-photos/" validate_s3_health 10; then
  write_ok "GET /progress-photos/ -> HTTP $LAST_HTTP_CODE (Caddy -> MinIO S3 proxy reachable)"
else
  write_fail "GET /progress-photos/ failed ($(format_http_error)) - Caddy cannot reach MinIO"
  http_failures=$((http_failures + 1))
fi

if (( http_failures > 0 )); then
  write_fail "HTTP healthchecks failed ($http_failures error(s)). Fix the stack before exposing via ngrok."
  write_info "Inspect logs with: npm run docker:local:logs caddy api web"
  exit 1
fi

# ---------------------------------------------------------------------------
# 4. Summary & ngrok launch
# ---------------------------------------------------------------------------
printf "\n%sAll Docker and HTTP healthchecks passed.%s\n" "$C_GREEN" "$C_RESET"

if (( CHECK_ONLY == 1 )); then
  exit 0
fi

NGROK_CMD_ARGS=(http "$PORT" "--host-header=$HOST_HEADER")
if (( ${#NGROK_EXTRA_ARGS[@]} > 0 )); then
  NGROK_CMD_ARGS+=("${NGROK_EXTRA_ARGS[@]}")
fi

write_step "Starting ngrok tunnel"
write_info "Command: ngrok ${NGROK_CMD_ARGS[*]}"
write_info "Press Ctrl+C to stop the tunnel."
printf "\n"

exec ngrok "${NGROK_CMD_ARGS[@]}"
