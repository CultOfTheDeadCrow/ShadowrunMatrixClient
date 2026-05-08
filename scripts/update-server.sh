#!/bin/sh
set -eu

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

REBOOT=0

section() {
    printf '\n=== [%s] %s ===\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$1"
}

usage() {
    printf 'Usage: %s [--reboot]\n' "$0"
    printf '  --reboot   Reboot the server after services are confirmed healthy\n'
    exit 1
}

for arg in "$@"; do
    case "$arg" in
        --reboot) REBOOT=1 ;;
        *) printf 'Unknown flag: %s\n' "$arg" >&2; usage ;;
    esac
done

cd "$PROJECT_DIR"

# ── Logrotate config (idempotent install) ──────────────────────────────────
LOGROTATE_DEST="/etc/logrotate.d/server-update"
LOGROTATE_SRC="$SCRIPT_DIR/server-update.logrotate"
if [ ! -f "$LOGROTATE_DEST" ] && [ -f "$LOGROTATE_SRC" ]; then
    cp "$LOGROTATE_SRC" "$LOGROTATE_DEST"
    printf 'Installed logrotate config at %s\n' "$LOGROTATE_DEST"
fi

# ── Step 1: OS package update ──────────────────────────────────────────────
section "OS Package Update"
apt-get update -qq
# WR-02: Run a dry-run first and log the pending changes before applying.
# This provides an audit trail and surfaces unexpected upgrades (e.g. kernel,
# libc) before they are applied non-interactively.
printf 'Packages to be upgraded (dry-run):\n'
DEBIAN_FRONTEND=noninteractive apt-get upgrade --dry-run -y 2>&1 | grep "^Inst" || true
DEBIAN_FRONTEND=noninteractive apt-get upgrade -y
apt-get autoremove -y
apt-get autoclean -y
printf 'OS packages updated.\n'

# ── Step 2: Pull updated upstream Docker images ────────────────────────────
section "Docker Image Pull"
docker compose pull
printf 'Upstream images pulled.\n'

# ── Step 3: Rebuild local images and restart all services ─────────────────
section "Compose Rebuild and Restart"
docker compose up --build -d --remove-orphans
printf 'Services restarted.\n'

# ── Step 4: Wait for healthchecks ─────────────────────────────────────────
section "Health Check"
TIMEOUT=120
ELAPSED=0
while [ "$ELAPSED" -lt "$TIMEOUT" ]; do
    UNHEALTHY=$(docker compose ps --format json 2>/dev/null \
        | grep -c '"Health":"unhealthy"' || true)
    STARTING=$(docker compose ps --format json 2>/dev/null \
        | grep -c '"Health":"starting"' || true)
    if [ "$UNHEALTHY" -gt 0 ]; then
        printf 'ERROR: one or more services are unhealthy. Aborting.\n' >&2
        docker compose ps
        exit 1
    fi
    if [ "$STARTING" -eq 0 ]; then
        printf 'All services healthy.\n'
        break
    fi
    sleep 5
    ELAPSED=$((ELAPSED + 5))
done
if [ "$ELAPSED" -ge "$TIMEOUT" ]; then
    printf 'WARNING: health check timed out after %ds — check "docker compose ps"\n' "$TIMEOUT"
fi

# ── Step 5: Optional reboot ────────────────────────────────────────────────
if [ "$REBOOT" -eq 1 ]; then
    section "Scheduled Reboot"
    printf 'Rebooting in 10 seconds. Services will restore via restart: unless-stopped.\n'
    sleep 10
    reboot
fi

printf '\nUpdate complete.\n'
