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
  podman compose exec synapse register_new_matrix_user \
    --config /data/homeserver.yaml \
    --user "$username" \
    --password "$password" \
    --no-admin
done < "$USERS_FILE"

echo "Done."
