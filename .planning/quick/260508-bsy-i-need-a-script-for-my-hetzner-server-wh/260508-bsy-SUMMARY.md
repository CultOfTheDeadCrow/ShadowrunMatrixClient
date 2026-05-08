---
quick_id: 260508-bsy
description: Hetzner server update + docker restart script
date: 2026-05-08
commit: 14654a3
status: complete
---

# Quick Task 260508-bsy: Hetzner Server Update Script

## What was done

Created `scripts/update-server.sh` — a single-file POSIX sh maintenance script for the Hetzner VPS.

## Tasks completed

- **Task 1:** Wrote `scripts/update-server.sh` — passes `sh -n` syntax check, marked executable

## Script behaviour

1. Resolves its own directory at runtime (`cd "$(dirname "$0")"`) so it works from cron/systemd regardless of cwd
2. `set -eu` — aborts on any failure, no silent half-updates
3. OS update: `apt-get update + upgrade + autoremove + autoclean` (non-interactive)
4. `docker compose pull` — updates couchdb, postgres, synapse, certbot images
5. `docker compose up --build -d --remove-orphans` — rebuilds frontend/sheet-service Containerfiles, restarts all services
6. Health poll — 120s timeout, exits non-zero if any service goes unhealthy
7. `--reboot` flag — reboots after healthy confirmation (10s grace)

## Files created

- `scripts/update-server.sh` (commit 14654a3)

## Usage

```sh
# Manual update
sudo scripts/update-server.sh

# Update + reboot
sudo scripts/update-server.sh --reboot

# Syntax check (safe, no execution)
sh -n scripts/update-server.sh
```
