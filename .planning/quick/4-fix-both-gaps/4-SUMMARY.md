---
phase: quick-4
plan: 4
subsystem: deploy
tags: [bugfix, deploy, podman, nginx, credentials, gitignore]
dependency_graph:
  requires: []
  provides: [GAP-01-closed, GAP-02-closed, ADVISORY-01-closed, ADVISORY-02-closed]
  affects: [scripts/provision-users.sh, DEPLOY.md, .env.example, .gitignore]
tech_stack:
  added: []
  patterns: [podman-compose, nginx-root-config]
key_files:
  modified:
    - scripts/provision-users.sh
    - DEPLOY.md
    - .env.example
    - .gitignore
decisions:
  - provision-users.sh must use podman compose — production host has no docker binary
  - nginx.conf lives at repo root, not in nginx/ subdirectory
  - .env.example VITE_SHEET_SERVICE_URL uses YOUR_DOMAIN placeholder matching deploy docs
  - synapse/homeserver.yaml gitignored — contains plaintext registration_shared_secret
metrics:
  duration: 120 sec
  completed: 2026-03-10T10:44:47Z
  tasks: 2
  files: 4
---

# Quick Task 4: Fix Both Gaps Summary

**One-liner:** Closed GAP-01 (docker->podman in provision-users.sh), GAP-02 (nginx/nginx.conf->nginx.conf in DEPLOY.md), ADVISORY-01 (.env.example YOUR_DOMAIN placeholder), and ADVISORY-02 (synapse/homeserver.yaml gitignored) — v1.3 audit at 19/19.

## What Was Done

Four audit findings from v1.3-MILESTONE-AUDIT.md were closed with minimal, targeted edits to four files.

### GAP-01 — provision-users.sh (deploy-blocking)

`scripts/provision-users.sh` line 16 called `docker compose exec synapse` — the production host is podman-only with no docker binary. This would cause immediate runtime failure when any user runs the provisioning script.

Changed: `docker compose exec synapse` → `podman compose exec synapse`

### GAP-02 — DEPLOY.md nginx path (deploy-blocking)

DEPLOY.md contained 5 occurrences of `nginx/nginx.conf`. The actual file is `nginx.conf` at the repo root. The sed command in Section 9 and the step instructions in Sections 10-A1 and 10-B1 all referenced the wrong path — the sed would silently fail, leaving `YOUR_DOMAIN` placeholders unsubstituted in the nginx config.

Changed: all 5 occurrences of `nginx/nginx.conf` → `nginx.conf`

### ADVISORY-01 — .env.example VITE_SHEET_SERVICE_URL (advisory)

`.env.example` had `VITE_SHEET_SERVICE_URL=https://sheets.example.com` — a concrete-looking example value that doesn't match the `YOUR_DOMAIN/sheets` format used throughout DEPLOY.md. This could mislead deployers into setting the wrong URL format.

Changed: `https://sheets.example.com` → `https://YOUR_DOMAIN/sheets`

### ADVISORY-02 — synapse/homeserver.yaml gitignore (advisory)

`synapse/homeserver.yaml` is generated from the committed `homeserver.yaml.template` by the deployer who fills in `registration_shared_secret` and other plaintext credentials. Without a gitignore entry, a deployer could accidentally commit the populated file with real secrets.

Added to `.gitignore`:
```
# Synapse config — filled from template with plaintext credentials; must not be committed
synapse/homeserver.yaml
```

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Fix deploy-blocking gaps (GAP-01 and GAP-02) | 7443113 | scripts/provision-users.sh, DEPLOY.md |
| 2 | Fix advisory items (ADVISORY-01 and ADVISORY-02) | a9df71b | .env.example, .gitignore |

## Deviations from Plan

None — plan executed exactly as written.

## Self-Check

- [x] scripts/provision-users.sh — `podman compose exec` on line 16, zero `docker compose` occurrences
- [x] DEPLOY.md — zero occurrences of `nginx/nginx.conf`
- [x] .env.example — `VITE_SHEET_SERVICE_URL=https://YOUR_DOMAIN/sheets`
- [x] .gitignore — `synapse/homeserver.yaml` entry present
- [x] Commit 7443113 exists
- [x] Commit a9df71b exists

## Self-Check: PASSED
