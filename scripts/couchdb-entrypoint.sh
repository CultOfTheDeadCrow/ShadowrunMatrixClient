#!/bin/sh
# CouchDB credential bridge: reads Podman file-based secrets and exports as env vars.
# CouchDB 3.x does not support COUCHDB_USER_FILE / COUCHDB_PASSWORD_FILE natively.
# This wrapper reads /run/secrets/couch_user and /run/secrets/couch_pw and exports
# COUCHDB_USER / COUCHDB_PASSWORD before exec-ing the real entrypoint.
set -e

if [ -f /run/secrets/couch_user ]; then
  export COUCHDB_USER
  COUCHDB_USER=$(cat /run/secrets/couch_user)
fi

if [ -f /run/secrets/couch_pw ]; then
  export COUCHDB_PASSWORD
  COUCHDB_PASSWORD=$(cat /run/secrets/couch_pw)
fi

exec /docker-entrypoint.sh "$@"
