#!/bin/sh
# Periodic nginx reload for Let's Encrypt cert pickup after certbot renewal.
# Runs in background at container start via /docker-entrypoint.d/ hook.
# 8h interval ensures new certs (renewed every ~12h) are loaded within 8h.
while :; do
    sleep 8h & wait $!
    nginx -t && nginx -s reload
done &
