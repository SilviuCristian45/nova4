#!/usr/bin/env bash
# Shortcut to reset a RepLog user's password and revoke all active sessions.
# Usage:
#   sudo bash scripts/reset-password.sh [email] [new-password]
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [[ -x /usr/local/bin/replog ]]; then
  exec /usr/local/bin/replog user passwd "$@"
fi
exec bash "${SCRIPT_DIR}/replog-ctl.sh" user passwd "$@"
