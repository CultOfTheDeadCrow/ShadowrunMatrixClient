#!/usr/bin/env bash
# compose-stack.test.sh — Integration test for the compose stack.
#
# Starts CouchDB, PostgreSQL, and sheet-service using example credentials, runs health
# assertions against live containers, then tears down cleanly.
#
# Requirements:
#   - podman (preferred) or docker must be installed
#   - Run from any directory (script locates PROJECT_ROOT automatically)
#
# Usage:
#   ./tests/integration/compose-stack.test.sh
#
# Exit codes:
#   0 — all assertions passed
#   1 — one or more assertions failed (containers are still torn down)

set -euo pipefail

# ──────────────────────────────────────────
# Setup: locate project root
# ──────────────────────────────────────────

PROJECT_ROOT=$(cd "$(dirname "$0")/../.." && pwd)
OVERRIDE_FILE="$PROJECT_ROOT/tests/integration/docker-compose.test-override.yml"

# Detect compose command: prefer podman compose, fall back to docker compose
if command -v podman &> /dev/null && podman compose version &> /dev/null; then
  COMPOSE="podman compose"
  EXEC="podman exec"
elif command -v docker &> /dev/null; then
  COMPOSE="docker compose"
  EXEC="docker exec"
else
  echo "[ERROR] Neither podman nor docker found. Please install one to run this test."
  exit 1
fi

PASS=0
FAIL=0

pass() { echo "[PASS] $1"; ((++PASS)); }
fail() { echo "[FAIL] $1"; ((++FAIL)); }

# ──────────────────────────────────────────
# Cleanup tracking — record what this test creates so it can be removed on exit
# ──────────────────────────────────────────

CREATED_SECRETS=()
CREATED_ENV=false

cleanup() {
  echo ""
  echo "[CLEANUP] Tearing down containers..."
  $COMPOSE \
    -f "$PROJECT_ROOT/docker-compose.yml" \
    -f "$OVERRIDE_FILE" \
    --project-name shadowrun-test \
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

trap cleanup EXIT

# ──────────────────────────────────────────
# Setup: copy example secrets if real files do not exist
# ──────────────────────────────────────────

echo "[SETUP] Checking secrets..."

copy_secret_if_missing() {
  local dest="$1"
  local src="$2"
  if [ ! -f "$dest" ]; then
    # Strip comment lines (lines starting with #) from the example file
    grep -v '^#' "$src" > "$dest"
    CREATED_SECRETS+=("$dest")
    echo "[SETUP] Created $dest from $src"
  else
    echo "[SETUP] $dest already exists — skipping"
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

# ──────────────────────────────────────────
# Setup: create .env if it does not exist
# ──────────────────────────────────────────

if [ ! -f "$PROJECT_ROOT/.env" ]; then
  cat > "$PROJECT_ROOT/.env" <<'EOF'
VITE_HOMESERVER_URL=http://localhost
VITE_SHEET_SERVICE_URL=http://localhost/sheets
ALLOWED_ORIGIN=http://localhost
EOF
  CREATED_ENV=true
  echo "[SETUP] Created $PROJECT_ROOT/.env with test values"
else
  echo "[SETUP] $PROJECT_ROOT/.env already exists — skipping"
fi

# ──────────────────────────────────────────
# Compose lifecycle: bring up the stack
# ──────────────────────────────────────────

echo ""
echo "[SETUP] Starting containers..."
$COMPOSE \
  -f "$PROJECT_ROOT/docker-compose.yml" \
  -f "$OVERRIDE_FILE" \
  --project-name shadowrun-test \
  up -d --build

# ──────────────────────────────────────────
# Wait for CouchDB health (up to 60s)
# ──────────────────────────────────────────

echo ""
echo "[WAIT] Waiting for CouchDB to be ready (up to 60s)..."
COUCH_READY=false
for i in $(seq 1 20); do
  if curl -sf http://localhost:5984/ > /dev/null 2>&1; then
    COUCH_READY=true
    echo "[WAIT] CouchDB is ready."
    break
  fi
  echo "[WAIT] CouchDB not ready yet... (attempt $i/20)"
  sleep 3
done

if [ "$COUCH_READY" = false ]; then
  echo "[ERROR] CouchDB did not become ready within 60s — aborting assertions."
  exit 1
fi

# ──────────────────────────────────────────
# Wait for sheet-service health (up to 30s)
# ──────────────────────────────────────────

echo ""
echo "[WAIT] Waiting for sheet-service to be ready (up to 30s)..."
SHEET_READY=false
for i in $(seq 1 15); do
  HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:8080/sheets/x 2>/dev/null || echo "000")
  if [ "$HTTP_CODE" = "401" ]; then
    SHEET_READY=true
    echo "[WAIT] sheet-service is ready."
    break
  fi
  echo "[WAIT] sheet-service not ready yet (got $HTTP_CODE)... (attempt $i/15)"
  sleep 2
done

if [ "$SHEET_READY" = false ]; then
  echo "[ERROR] sheet-service did not become ready within 30s — aborting assertions."
  exit 1
fi

# ──────────────────────────────────────────
# Assertions
# ──────────────────────────────────────────

echo ""
echo "=== Assertions ==="

# A1 — CouchDB root responds 200
echo "[A1] CouchDB root responds 200..."
STATUS=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:5984/ 2>/dev/null || echo "000")
if [ "$STATUS" = "200" ]; then
  pass "A1: CouchDB root GET / returns 200"
else
  fail "A1: CouchDB root returned $STATUS (expected 200)"
fi

# A2 — CouchDB _users system database exists (requires admin auth in CouchDB 3.x)
echo "[A2] CouchDB _users system database exists..."
COUCH_USER_A2=$(grep -v '^#' "$PROJECT_ROOT/secrets/couch_user.txt" | tr -d '[:space:]')
COUCH_PW_A2=$(grep -v '^#' "$PROJECT_ROOT/secrets/couch_pw.txt" | tr -d '[:space:]')
STATUS=$(curl -s -o /dev/null -w "%{http_code}" -u "$COUCH_USER_A2:$COUCH_PW_A2" http://localhost:5984/_users 2>/dev/null || echo "000")
if [ "$STATUS" = "200" ]; then
  pass "A2: CouchDB _users database returns 200"
else
  fail "A2: CouchDB _users returned $STATUS (expected 200)"
fi

# A3 — CouchDB authenticates with example credentials (admin/changeme)
echo "[A3] CouchDB authenticates with admin/changeme credentials..."
COUCH_USER=$(grep -v '^#' "$PROJECT_ROOT/secrets/couch_user.txt" | tr -d '[:space:]')
COUCH_PW=$(grep -v '^#' "$PROJECT_ROOT/secrets/couch_pw.txt" | tr -d '[:space:]')
BODY=$(curl -sf -u "$COUCH_USER:$COUCH_PW" http://localhost:5984/_session 2>/dev/null || echo "")
if echo "$BODY" | grep -q "userCtx"; then
  pass "A3: CouchDB _session authenticated — body contains userCtx"
else
  fail "A3: CouchDB _session auth failed — body: $BODY"
fi

# A4 — PostgreSQL is ready
echo "[A4] PostgreSQL is ready..."
PG_OUT=$($EXEC shadowrun-test-postgres-1 pg_isready -U synapse 2>&1 || echo "exec-failed")
if echo "$PG_OUT" | grep -q "accepting connections"; then
  pass "A4: PostgreSQL pg_isready reports accepting connections"
else
  fail "A4: PostgreSQL not ready — output: $PG_OUT"
fi

# A5 — sheet-service reachable: unauthenticated request returns 401
echo "[A5] sheet-service returns 401 on unauthenticated request..."
STATUS=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:8080/sheets/@test:localhost 2>/dev/null || echo "000")
if [ "$STATUS" = "401" ]; then
  pass "A5: sheet-service GET /sheets/@test:localhost returns 401 (no auth)"
else
  fail "A5: sheet-service returned $STATUS (expected 401)"
fi

# A6 — sheet-service returns M_UNKNOWN_TOKEN on invalid bearer
echo "[A6] sheet-service returns M_UNKNOWN_TOKEN on invalid bearer token..."
BODY=$(curl -s -H "Authorization: Bearer bogus" http://localhost:8080/sheets/@test:localhost 2>/dev/null || echo "")
if echo "$BODY" | grep -q "M_UNKNOWN_TOKEN"; then
  pass "A6: sheet-service returns M_UNKNOWN_TOKEN for invalid bearer token"
else
  fail "A6: sheet-service body missing M_UNKNOWN_TOKEN — got: $BODY"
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
