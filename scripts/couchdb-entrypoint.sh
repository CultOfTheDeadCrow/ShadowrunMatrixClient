#!/bin/sh
# CouchDB credential bridge + single-node cluster setup.
#
# CouchDB 3.x does not support COUCHDB_USER_FILE / COUCHDB_PASSWORD_FILE natively.
# This wrapper reads /run/secrets/couch_user and /run/secrets/couch_pw, exports them
# as COUCHDB_USER / COUCHDB_PASSWORD, then starts CouchDB and enables single-node mode
# so that system databases (_users, _replicator, _global_changes) are created.
set -e

if [ -f /run/secrets/couch_user ]; then
  export COUCHDB_USER
  COUCHDB_USER=$(cat /run/secrets/couch_user)
fi

if [ -f /run/secrets/couch_pw ]; then
  export COUCHDB_PASSWORD
  COUCHDB_PASSWORD=$(cat /run/secrets/couch_pw)
fi

# Start CouchDB in the background so we can do first-run cluster setup.
/docker-entrypoint.sh "$@" &
COUCH_PID=$!

# Forward termination signals to the background CouchDB process.
trap 'kill -TERM $COUCH_PID 2>/dev/null' TERM INT

# Wait until CouchDB is accepting HTTP requests.
until curl -sf "http://localhost:5984/" > /dev/null 2>&1; do
  sleep 1
done

# Create system databases if they don't exist. 412 = already exists, both are fine.
for db in _users _replicator _global_changes; do
  curl -sf -X PUT -u "$COUCHDB_USER:$COUCHDB_PASSWORD" "http://localhost:5984/$db" \
    > /dev/null 2>&1 || true
done

# Hand control back to the background CouchDB process.
wait $COUCH_PID
