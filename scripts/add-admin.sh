#!/usr/bin/env bash
# Shortcut to grant Super Admin (/admin) access to an email and restart replog-api.
# Usage:
#   sudo bash scripts/add-admin.sh [email]
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [[ -x /usr/local/bin/replog ]]; then
  exec /usr/local/bin/replog admin add "$@"
fi
exec bash "${SCRIPT_DIR}/replog-ctl.sh" admin add "$@"
