---
phase: quick
plan: 2
subsystem: docs
tags: [podman, deploy, documentation]
dependency_graph:
  requires: []
  provides: ["DEPLOY.md Podman-based deployment guide"]
  affects: ["DEPLOY.md"]
tech_stack:
  added: []
  patterns: ["podman compose for all lifecycle operations"]
key_files:
  created: []
  modified:
    - DEPLOY.md
decisions:
  - "Podman rootful stores volumes at /var/lib/containers/storage/volumes/ (not /var/lib/docker)"
  - "Section 2 warning generalized to rootful container engines rather than Docker-specific"
  - "docker-compose.yml filename in troubleshooting table retained (literal filename, not a command)"
metrics:
  duration: 55 sec
  completed: 2026-03-10
---

# Quick Task 2: Replace Docker Instructions with Podman Equivalents in DEPLOY.md Summary

**One-liner:** Replaced Docker Engine install block and all `docker` CLI calls in DEPLOY.md with `podman`/`podman-compose` equivalents, including corrected volume storage paths.

## What Was Done

DEPLOY.md referenced Docker throughout despite the project using Podman (compose file already uses `Containerfile`). All Docker-specific content was replaced:

### Section 2 — Firewall Warning
Updated the warning from Docker-specific language to reference rootful container engines generically, which is accurate for Podman running as root.

### Section 3 — Install Podman (was: Install Docker Engine)
Replaced the entire Docker Engine install block (conflicting packages removal, GPG key setup, APT repo configuration, `docker-ce` install) with:
```sh
apt-get update
apt-get install -y podman podman-compose
```
Verify step changed from `docker compose version` to `podman compose version`.

### Section 8 — Volume Commands
- `docker volume create` → `podman volume create`
- `docker volume inspect` → `podman volume inspect`
- Volume path comment: `/var/lib/docker/volumes/...` → `/var/lib/containers/storage/volumes/...`
- Volume copy command path updated to match Podman rootful storage location

### All `docker compose` References (16 occurrences)
Every `docker compose` command replaced with `podman compose`:
- `podman compose up -d frontend` (Phase A bootstrap)
- `podman compose run --rm certbot ...` (3 certbot occurrences)
- `podman compose build ...`
- `podman compose up -d`
- `podman compose ps` (health checks)
- `podman compose exec certbot ...`
- `podman compose exec synapse ...`
- `podman compose down -v` (warnings in sections 6, 8)
- `podman compose restart sheet-service`
- `podman compose restart synapse`
- `podman compose ps frontend`

### Section 13 — Backup Prose
"all Docker named volumes" → "all named container volumes"

### Section 13 — Manual Volume Export
`docker run --rm` → `podman run --rm`

### Troubleshooting Table
`docker-compose.yml` filename reference retained as-is — it is the literal filename of the compose file.

## Verification

```
grep -c "docker compose|docker volume|docker run|docker-ce|docker.asc|docker.list|download.docker.com|Install Docker|## 3. Install Docker|/var/lib/docker/volumes" DEPLOY.md
0
```

Result: **0** — all legacy Docker patterns removed.

## Deviations from Plan

None — plan executed exactly as written.

## Commits

| Task | Description | Commit |
|------|-------------|--------|
| 1 | Replace Docker install and all docker CLI refs with Podman equivalents | aa7a25d |

## Self-Check

- [x] DEPLOY.md modified (1 file changed, 30 insertions, 50 deletions)
- [x] Commit aa7a25d exists
- [x] Section 3 heading reads "Install Podman"
- [x] `apt-get install -y podman podman-compose` present
- [x] `/var/lib/containers/storage/volumes/` path present
- [x] `podman compose run --rm` certbot commands present
- [x] `podman compose ps` and `podman compose exec` in health checks
- [x] `podman run --rm` in backup section
- [x] Zero grep hits for legacy Docker patterns

## Self-Check: PASSED
