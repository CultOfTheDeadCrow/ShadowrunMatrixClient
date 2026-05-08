#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${SHEET_SERVICE_URL:-http://localhost:8080}"
# CR-01: No hardcoded default with embedded credentials.
# Set COUCHDB_URL in your environment before running: export COUCHDB_URL=http://admin:pw@localhost:5984
COUCH_URL="${COUCHDB_URL:?COUCHDB_URL must be set (e.g. export COUCHDB_URL=http://admin:pw@localhost:5984)}"
PASS=0
FAIL=0

pass() { echo "[PASS] $1"; ((PASS++)); }
fail() { echo "[FAIL] $1"; ((FAIL++)); }

summary() {
  echo "Tests: $PASS passed, $FAIL failed"
  if [ "$FAIL" -gt 0 ]; then
    exit 1
  fi
}

# ──────────────────────────────────────────
# Subcommand: health
# Verifies the service is reachable and CouchDB is up.
# ──────────────────────────────────────────
cmd_health() {
  echo "=== health ==="

  # Without auth, service should return 401 (not a connection error)
  STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/sheets/nonexistent" 2>/dev/null || echo "000")
  if [ "$STATUS" = "401" ]; then
    pass "Service reachable — GET /sheets/nonexistent returns 401 (no auth)"
  else
    fail "Service not reachable or returned unexpected status: $STATUS (expected 401)"
  fi

  # CouchDB root should respond 200
  COUCH_STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$COUCH_URL/" 2>/dev/null || echo "000")
  if [ "$COUCH_STATUS" = "200" ]; then
    pass "CouchDB reachable — root responds 200"
  else
    fail "CouchDB not reachable — status: $COUCH_STATUS (expected 200)"
  fi

  summary
}

# ──────────────────────────────────────────
# Subcommand: auth
# Verifies auth middleware rejects missing/invalid tokens.
# Note: valid token tests require a running Synapse — skip in CI; mark manual.
# ──────────────────────────────────────────
cmd_auth() {
  echo "=== auth ==="

  # GET without Authorization header → expect 401
  STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/sheets/@test:localhost" 2>/dev/null || echo "000")
  if [ "$STATUS" = "401" ]; then
    pass "Missing auth header returns 401"
  else
    fail "Missing auth header returned $STATUS (expected 401)"
  fi

  # GET with invalid Bearer token → expect 401 with M_UNKNOWN_TOKEN
  BODY=$(curl -s -w "\n%{http_code}" -H "Authorization: Bearer invalid-token-xyz" "$BASE_URL/sheets/@test:localhost" 2>/dev/null || echo -e "\n000")
  HTTP_CODE=$(echo "$BODY" | tail -n1)
  RESP_BODY=$(echo "$BODY" | head -n-1)

  if [ "$HTTP_CODE" = "401" ]; then
    pass "Invalid Bearer token returns 401"
  else
    fail "Invalid Bearer token returned $HTTP_CODE (expected 401)"
  fi

  if echo "$RESP_BODY" | grep -q "M_UNKNOWN_TOKEN"; then
    pass "401 body contains M_UNKNOWN_TOKEN"
  else
    fail "401 body missing M_UNKNOWN_TOKEN: $RESP_BODY"
  fi

  # Manual-only: valid token tests require a running Synapse session
  echo "[INFO] Skipping valid-token tests — requires live Synapse session (manual only)"

  summary
}

# ──────────────────────────────────────────
# Subcommand: crud
# Verifies basic CRUD path behaviours without a valid token.
# Real authenticated CRUD tests require a valid Matrix token — manual only.
# ──────────────────────────────────────────
cmd_crud() {
  echo "=== crud ==="

  # PUT without auth on a valid-looking URL → expect 401
  STATUS=$(curl -s -o /dev/null -w "%{http_code}" \
    -X PUT \
    -H "Content-Type: application/json" \
    -d '{}' \
    "$BASE_URL/sheets/@test:localhost" 2>/dev/null || echo "000")
  if [ "$STATUS" = "401" ]; then
    pass "PUT without auth returns 401"
  else
    fail "PUT without auth returned $STATUS (expected 401)"
  fi

  # Manual-only: authenticated GET 404, PUT create, GET success require a valid token
  echo "[INFO] Skipping authenticated CRUD tests — requires valid Matrix Bearer token (manual only)"

  summary
}

# ──────────────────────────────────────────
# Subcommand: network
# Verifies CouchDB connectivity and system databases are present.
# ──────────────────────────────────────────
cmd_network() {
  echo "=== network ==="

  # Check sheets database (may or may not exist yet — 200 or 404 both acceptable)
  STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$COUCH_URL/sheets" 2>/dev/null || echo "000")
  if [ "$STATUS" = "200" ] || [ "$STATUS" = "404" ]; then
    pass "CouchDB /sheets endpoint reachable (status: $STATUS)"
  else
    fail "CouchDB /sheets not reachable — status: $STATUS (expected 200 or 404)"
  fi

  # _users system database must always exist on a running CouchDB
  USERS_STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$COUCH_URL/_users" 2>/dev/null || echo "000")
  if [ "$USERS_STATUS" = "200" ]; then
    pass "CouchDB _users system database present"
  else
    fail "CouchDB _users not accessible — status: $USERS_STATUS (expected 200)"
  fi

  summary
}

# ──────────────────────────────────────────
# Subcommand: devserver
# Verifies that dev-server.sh brought up the expected containers.
# ──────────────────────────────────────────
cmd_devserver() {
  echo "=== devserver ==="

  if podman ps --format "{{.Names}}" 2>/dev/null | grep -q "shadowrun-couchdb"; then
    pass "shadowrun-couchdb container is running"
  else
    fail "shadowrun-couchdb container is NOT running"
  fi

  if podman ps --format "{{.Names}}" 2>/dev/null | grep -q "shadowrun-sheet-service"; then
    pass "shadowrun-sheet-service container is running"
  else
    fail "shadowrun-sheet-service container is NOT running"
  fi

  summary
}

# ──────────────────────────────────────────
# Main dispatch
# ──────────────────────────────────────────
CMD="${1:-all}"

case "$CMD" in
  health)
    cmd_health
    ;;
  auth)
    cmd_auth
    ;;
  crud)
    cmd_crud
    ;;
  network)
    cmd_network
    ;;
  devserver)
    cmd_devserver
    ;;
  all)
    cmd_health
    echo ""
    cmd_auth
    echo ""
    cmd_crud
    echo ""
    cmd_network
    echo ""
    cmd_devserver
    echo ""
    echo "=== Full Suite ==="
    echo "Tests: $PASS passed, $FAIL failed"
    if [ "$FAIL" -gt 0 ]; then
      exit 1
    fi
    ;;
  *)
    echo "Usage: $0 [health|auth|crud|network|devserver|all]"
    exit 1
    ;;
esac
