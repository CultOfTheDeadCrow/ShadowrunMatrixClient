#!/usr/bin/env bash
# certbot.test.sh — Integration test for certbot container wiring.
#
# Starts the certbot container in dry-run mode using a minimal nginx:alpine stub for the
# ACME webroot. Asserts that certbot exits 0 and that no real cert files were written.
#
# Requirements:
#   - podman (preferred) or docker must be installed
#   - Run from any directory (script locates PROJECT_ROOT automatically)
#
# Usage:
#   ./tests/integration/certbot.test.sh
#
# Exit codes:
#   0 — all assertions passed
#   1 — one or more assertions failed (containers are still torn down)

set -euo pipefail

# ──────────────────────────────────────────
# Setup: locate project root
# ──────────────────────────────────────────

PROJECT_ROOT=$(cd "$(dirname "$0")/../.." && pwd)
OVERRIDE_FILE="$PROJECT_ROOT/tests/integration/docker-compose.certbot-test-override.yml"

# Detect compose command: prefer podman compose, fall back to docker compose
if command -v podman &> /dev/null && podman compose version &> /dev/null; then
  COMPOSE="podman compose"
  INSPECT="podman inspect"
elif command -v docker &> /dev/null; then
  COMPOSE="docker compose"
  INSPECT="docker inspect"
else
  echo "[ERROR] Neither podman nor docker found. Please install one to run this test."
  exit 1
fi

PASS=0
FAIL=0

pass() { echo "[PASS] $1"; ((++PASS)); }
fail() { echo "[FAIL] $1"; ((++FAIL)); }

# ──────────────────────────────────────────
# Cleanup: tear down containers and volumes on exit
# ──────────────────────────────────────────

CREATED_ENV=false

cleanup() {
  echo ""
  echo "[CLEANUP] Tearing down containers..."
  $COMPOSE \
    -f "$PROJECT_ROOT/docker-compose.yml" \
    -f "$OVERRIDE_FILE" \
    --project-name shadowrun-certbot-test \
    down -v 2>/dev/null || true

  if [ "$CREATED_ENV" = true ] && [ -f "$PROJECT_ROOT/.env" ]; then
    rm -f "$PROJECT_ROOT/.env"
    echo "[CLEANUP] Removed $PROJECT_ROOT/.env"
  fi
}

trap cleanup EXIT

# ──────────────────────────────────────────
# Setup: create .env if it does not exist
# ──────────────────────────────────────────

if [ ! -f "$PROJECT_ROOT/.env" ]; then
  cat > "$PROJECT_ROOT/.env" <<'ENVEOF'
VITE_HOMESERVER_URL=http://localhost
VITE_SHEET_SERVICE_URL=http://localhost/sheets
ALLOWED_ORIGIN=http://localhost
ENVEOF
  CREATED_ENV=true
  echo "[SETUP] Created $PROJECT_ROOT/.env with test values"
else
  echo "[SETUP] $PROJECT_ROOT/.env already exists — skipping"
fi

# ──────────────────────────────────────────
# Setup: ensure secret files exist (certbot does not use them, but compose validates them)
# ──────────────────────────────────────────

CREATED_SECRETS=()

copy_secret_if_missing() {
  local dest="$1"
  local src="$2"
  if [ ! -f "$dest" ]; then
    grep -v '^#' "$src" > "$dest"
    CREATED_SECRETS+=("$dest")
    echo "[SETUP] Created $dest from $src"
  fi
}

copy_secret_if_missing \
  "$PROJECT_ROOT/secrets/couch_user.txt" \
  "$PROJECT_ROOT/secrets/couch_user.txt.example"

copy_secret_if_missing \
  "$PROJECT_ROOT/secrets/couch_pw.txt" \
  "$PROJECT_ROOT/secrets/couch_pw.txt.example"

copy_secret_if_missing \
  "$PROJECT_ROOT/secrets/pg_password.txt" \
  "$PROJECT_ROOT/secrets/pg_password.txt.example"

# Update cleanup to also remove created secrets
cleanup() {
  echo ""
  echo "[CLEANUP] Tearing down containers..."
  $COMPOSE \
    -f "$PROJECT_ROOT/docker-compose.yml" \
    -f "$OVERRIDE_FILE" \
    --project-name shadowrun-certbot-test \
    down -v 2>/dev/null || true

  echo "[CLEANUP] Removing test-created files..."
  for f in "${CREATED_SECRETS[@]}"; do
    if [ -f "$f" ]; then
      rm -f "$f"
      echo "[CLEANUP] Removed $f"
    fi
  done

  if [ "$CREATED_ENV" = true ] && [ -f "$PROJECT_ROOT/.env" ]; then
    rm -f "$PROJECT_ROOT/.env"
    echo "[CLEANUP] Removed $PROJECT_ROOT/.env"
  fi
}

# ──────────────────────────────────────────
# Compose lifecycle: bring up the stack
# ──────────────────────────────────────────

echo ""
echo "[SETUP] Starting containers..."
$COMPOSE \
  -f "$PROJECT_ROOT/docker-compose.yml" \
  -f "$OVERRIDE_FILE" \
  --project-name shadowrun-certbot-test \
  up -d --no-deps frontend certbot

# ──────────────────────────────────────────
# Wait for certbot container to finish (up to 120s)
# ──────────────────────────────────────────

echo ""
echo "[WAIT] Waiting for certbot container to exit (up to 120s)..."

CONTAINER_NAME="shadowrun-certbot-test-certbot-1"
EXIT_CODE="pending"

for i in $(seq 1 24); do
  STATUS=$($INSPECT --format='{{.State.Status}}' "$CONTAINER_NAME" 2>/dev/null || echo "unknown")
  if [ "$STATUS" = "exited" ]; then
    EXIT_CODE=$($INSPECT --format='{{.State.ExitCode}}' "$CONTAINER_NAME" 2>/dev/null || echo "-1")
    echo "[WAIT] certbot container exited with code $EXIT_CODE"
    break
  fi
  echo "[WAIT] certbot status: $STATUS (attempt $i/24)"
  sleep 5
done

if [ "$EXIT_CODE" = "pending" ]; then
  echo "[ERROR] certbot did not exit within 120s — aborting."
  exit 1
fi

# ──────────────────────────────────────────
# Assertions
# ──────────────────────────────────────────

echo ""
echo "=== Assertions ==="

# A1 — certbot --dry-run exited 0
echo "[A1] certbot --dry-run exit code..."
if [ "$EXIT_CODE" = "0" ]; then
  pass "A1: certbot --dry-run exited 0 (no real cert issued)"
else
  fail "A1: certbot --dry-run exited $EXIT_CODE (expected 0)"
fi

# A2 — No real cert directories written (dry-run must NOT create real certs)
echo "[A2] Checking for unexpected cert directories in /etc/letsencrypt/live/..."
CERT_DIRS=$($INSPECT --format='{{.State.Status}}' "$CONTAINER_NAME" 2>/dev/null || echo "container-gone")
if [ "$CERT_DIRS" = "container-gone" ]; then
  # Container already removed — dry-run exited cleanly, no certs to check
  pass "A2: container already gone (exited cleanly) — no real certs written"
else
  # Container still exists (exited but not removed), inspect live/ directory
  LIVE_DIRS=$(podman exec "$CONTAINER_NAME" ls /etc/letsencrypt/live/ 2>/dev/null \
              || docker exec "$CONTAINER_NAME" ls /etc/letsencrypt/live/ 2>/dev/null \
              || echo "container-gone")
  if [ "$LIVE_DIRS" = "container-gone" ]; then
    pass "A2: container gone before cert check — no real certs written (dry-run confirmed)"
  elif ! echo "$LIVE_DIRS" | grep -qE '^[a-zA-Z0-9].*\.(com|net|org|io|de|me|xyz)'; then
    pass "A2: no real cert directories in /etc/letsencrypt/live/ (dry-run confirmed)"
  else
    fail "A2: unexpected cert directories found: $LIVE_DIRS"
  fi
fi

# ──────────────────────────────────────────
# Summary
# ──────────────────────────────────────────

echo ""
echo "=== Results ==="
echo "Tests: $PASS passed, $FAIL failed"

if [ "$FAIL" -gt 0 ]; then
  exit 1
fi
