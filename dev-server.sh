#!/usr/bin/env bash
set -euo pipefail

CONTAINER_NAME="shadowrun-synapse"
VOLUME_NAME="shadowrun-synapse-data"
IMAGE="docker.io/matrixdotorg/synapse:latest"
PORT=8008

NETWORK_NAME="shadowrun-net"
COUCH_NAME="shadowrun-couchdb"
COUCH_VOLUME="shadowrun-couchdb-data"
COUCH_IMAGE="docker.io/apache/couchdb:3"
COUCH_PORT=5984
SHEET_NAME="shadowrun-sheet-service"
SHEET_IMAGE="localhost/shadowrun-sheet-service:latest"
SHEET_PORT=8080
# CR-01: No hardcoded default. Export COUCHDB_PASSWORD before running this script.
# Example: export COUCHDB_PASSWORD=my-dev-password
COUCHDB_PASSWORD="${COUCHDB_PASSWORD:?COUCHDB_PASSWORD must be set (e.g. export COUCHDB_PASSWORD=my-dev-password)}"

usage() {
  echo "Usage: $0 {dev|start|stop|reset|register|logs [synapse|couchdb|sheet]|status}"
  echo ""
  echo "  dev                Start all containers + Vite dev server (full dev mode)"
  echo "  start              Start local Synapse, CouchDB, and sheet service (containers only)"
  echo "  stop               Stop and remove all three containers"
  echo "  reset              Destroy all data and start fresh"
  echo "  register USER PASS Create a test user"
  echo "  logs [svc]         Tail logs (svc: synapse [default], couchdb, sheet)"
  echo "  status             Check if Synapse is running"
}

start() {
  # Ensure named network exists (enables inter-container DNS)
  podman network exists "$NETWORK_NAME" || podman network create "$NETWORK_NAME"

  # Create volume if needed
  podman volume exists "$VOLUME_NAME" 2>/dev/null || podman volume create "$VOLUME_NAME"

  # Stop existing if running
  podman rm -f "$CONTAINER_NAME" 2>/dev/null || true

  # Check if config already exists by trying to read it inside a container
  if ! podman run --rm -v "$VOLUME_NAME:/data:Z" --entrypoint="" "$IMAGE" \
    test -f /data/homeserver.yaml 2>/dev/null; then

    echo "Generating Synapse config..."
    podman run --rm \
      -v "$VOLUME_NAME:/data:Z" \
      -e SYNAPSE_SERVER_NAME=localhost \
      -e SYNAPSE_REPORT_STATS=no \
      "$IMAGE" generate

    # Patch config inside the container (avoids host permission issues)
    echo "Patching config for local dev..."
    podman run --rm -v "$VOLUME_NAME:/data:Z" --entrypoint="" "$IMAGE" \
      sh -c '
        cfg=/data/homeserver.yaml
        sed -i "s/^#enable_registration: false/enable_registration: true/" "$cfg"
        grep -q "enable_registration_without_verification" "$cfg" || \
          echo "enable_registration_without_verification: true" >> "$cfg"
        grep -q "registration_shared_secret" "$cfg" || \
          echo "registration_shared_secret: \"shadowrun-dev-secret\"" >> "$cfg"
      '
  fi

  echo "Starting Synapse on http://localhost:$PORT ..."
  podman run -d \
    --name "$CONTAINER_NAME" \
    --network "$NETWORK_NAME" \
    -v "$VOLUME_NAME:/data:Z" \
    -p "$PORT:8008" \
    "$IMAGE"

  # Wait for Synapse to be ready
  echo -n "Waiting for Synapse"
  for i in $(seq 1 30); do
    if curl -sf "http://localhost:$PORT/_matrix/client/versions" > /dev/null 2>&1; then
      echo " ready!"
      echo ""
      echo "Synapse is running at http://localhost:$PORT"
      echo ""
      echo "Create a test user:"
      echo "  $0 register admin admin"
      echo ""
      echo "Then update .env:"
      echo "  VITE_HOMESERVER_URL=http://localhost:$PORT"
      break
    fi
    echo -n "."
    sleep 1
  done

  # Connect existing Synapse instance to network (idempotent fallback)
  podman network connect "$NETWORK_NAME" "$CONTAINER_NAME" 2>/dev/null || true

  # Start CouchDB
  echo "Starting CouchDB on port $COUCH_PORT..."
  podman volume exists "$COUCH_VOLUME" || podman volume create "$COUCH_VOLUME"
  podman rm -f "$COUCH_NAME" 2>/dev/null || true
  podman run -d \
    --name "$COUCH_NAME" \
    --network "$NETWORK_NAME" \
    -v "$COUCH_VOLUME:/opt/couchdb/data:Z" \
    -p "$COUCH_PORT:5984" \
    -e COUCHDB_USER=admin \
    -e "COUCHDB_PASSWORD=$COUCHDB_PASSWORD" \
    "$COUCH_IMAGE"

  # Wait for CouchDB
  echo -n "Waiting for CouchDB"
  for i in $(seq 1 30); do
    if curl -sf "http://localhost:$COUCH_PORT/" > /dev/null 2>&1; then
      echo " ready!"
      break
    fi
    echo -n "."; sleep 1
  done

  # Create system databases (idempotent — 412 = already exists)
  curl -sf -X PUT "http://admin:${COUCHDB_PASSWORD}@localhost:${COUCH_PORT}/_users" > /dev/null || true
  curl -sf -X PUT "http://admin:${COUCHDB_PASSWORD}@localhost:${COUCH_PORT}/_replicator" > /dev/null || true
  curl -sf -X PUT "http://admin:${COUCHDB_PASSWORD}@localhost:${COUCH_PORT}/_global_changes" > /dev/null || true
  echo "CouchDB system databases ready."

  # Build sheet service image
  echo "Building sheet service image..."
  podman build -t "$SHEET_IMAGE" "$(dirname "$0")/sheet-service/"

  # Start sheet service
  echo "Starting sheet service on port $SHEET_PORT..."
  podman rm -f "$SHEET_NAME" 2>/dev/null || true
  podman run -d \
    --name "$SHEET_NAME" \
    --network "$NETWORK_NAME" \
    -p "$SHEET_PORT:8080" \
    -e "COUCHDB_URL=http://admin:${COUCHDB_PASSWORD}@${COUCH_NAME}:5984" \
    -e "SYNAPSE_INTERNAL_URL=http://${CONTAINER_NAME}:8008" \
    -e "ALLOWED_ORIGIN=http://localhost:5173" \
    "$SHEET_IMAGE"

  # Brief wait for sheet service
  echo -n "Waiting for sheet service"
  for i in $(seq 1 15); do
    if curl -sf "http://localhost:$SHEET_PORT/sheets/healthcheck" > /dev/null 2>&1 || \
       curl -o /dev/null -s -w "%{http_code}" "http://localhost:$SHEET_PORT/sheets/x" | grep -q "401"; then
      echo " ready!"
      break
    fi
    echo -n "."; sleep 1
  done
  echo ""
  echo "Sheet service running at http://localhost:$SHEET_PORT"
}

stop() {
  echo "Stopping $SHEET_NAME..."
  podman rm -f "$SHEET_NAME" 2>/dev/null || true
  echo "Stopping $COUCH_NAME..."
  podman rm -f "$COUCH_NAME" 2>/dev/null || true
  echo "Stopping $CONTAINER_NAME..."
  podman rm -f "$CONTAINER_NAME" 2>/dev/null || true
  echo "Stopped. Volumes preserved (data persists)."
  echo "To delete data: run '$0 reset'"
}

reset_all() {
  echo "Destroying all data..."
  podman rm -f "$SHEET_NAME" 2>/dev/null || true
  podman rm -f "$COUCH_NAME" 2>/dev/null || true
  podman volume rm "$COUCH_VOLUME" 2>/dev/null || true
  podman rm -f "$CONTAINER_NAME" 2>/dev/null || true
  podman volume rm "$VOLUME_NAME" 2>/dev/null || true
  echo "Clean slate. Run '$0 start' to set up fresh."
}

register() {
  local user="${1:?Usage: $0 register USERNAME PASSWORD}"
  local pass="${2:?Usage: $0 register USERNAME PASSWORD}"

  podman exec "$CONTAINER_NAME" \
    register_new_matrix_user \
    -u "$user" -p "$pass" -a \
    -c /data/homeserver.yaml \
    http://localhost:8008

  echo ""
  echo "User @${user}:localhost created. Log in with:"
  echo "  Username: $user"
  echo "  Password: $pass"
  echo "  Homeserver: http://localhost:$PORT"
}

logs() {
  local svc="${1:-synapse}"
  case "$svc" in
    couchdb) podman logs -f "$COUCH_NAME" ;;
    sheet)   podman logs -f "$SHEET_NAME" ;;
    *)       podman logs -f "$CONTAINER_NAME" ;;
  esac
}

status() {
  if podman ps --format "{{.Names}}" | grep -q "^${CONTAINER_NAME}$"; then
    echo "Synapse is running"
    curl -sf "http://localhost:$PORT/_matrix/client/versions" | python3 -m json.tool 2>/dev/null || true
  else
    echo "Synapse is not running. Start with: $0 start"
  fi
}

dev() {
  start
  echo ""
  echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
  echo " Starting Vite dev server → http://localhost:5173"
  echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
  echo " Containers: Synapse :8008  CouchDB :5984  Sheet :8080"
  echo " Press Ctrl+C to stop Vite (containers keep running)"
  echo " Run '$0 stop' to stop containers"
  echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
  echo ""
  npm run dev
}

case "${1:-}" in
  dev)      dev ;;
  start)    start ;;
  stop)     stop ;;
  reset)    reset_all ;;
  register) register "${2:-}" "${3:-}" ;;
  logs)     logs "${2:-}" ;;
  status)   status ;;
  *)        usage ;;
esac
