#!/usr/bin/env bash
# Shortcut to create a RepLog user account (works even when DISABLE_SIGNUP=true).
# Usage:
#   sudo bash scripts/add-user.sh [email] [password] [client|coach] [display-name]
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [[ -x /usr/local/bin/replog ]]; then
  exec /usr/local/bin/replog user add "$@"
fi
exec bash "${SCRIPT_DIR}/replog-ctl.sh" user add "$@"
