#!/bin/sh
set -e

USERS_FILE="$(dirname "$0")/users.txt"

if [ ! -f "$USERS_FILE" ]; then
  echo "ERROR: $USERS_FILE not found. Copy scripts/users.example.txt to scripts/users.txt and populate it." >&2
  exit 1
fi

while IFS=: read -r username password; do
  case "$username" in
    ''|\#*) continue ;;
  esac
  echo "Provisioning user: $username"
  # WR-01: Pass password via stdin (-p -) rather than as a CLI argument to avoid
  # exposure in ps(1) output and shell history.
  printf '%s' "$password" | podman compose exec -T synapse register_new_matrix_user \
    --config /data/homeserver.yaml \
    --user "$username" \
    --no-admin \
    -p -
done < "$USERS_FILE"

echo "Done."
