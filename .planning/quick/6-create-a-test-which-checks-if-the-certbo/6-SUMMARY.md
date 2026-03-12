---
phase: quick-6
plan: 6
subsystem: testing/integration
tags: [certbot, dry-run, integration-test, tls, lets-encrypt]
dependency_graph:
  requires: [docker-compose.yml, tests/integration/docker-compose.test-override.yml]
  provides: [tests/integration/certbot.test.sh, tests/integration/docker-compose.certbot-test-override.yml]
  affects: []
tech_stack:
  added: []
  patterns: [certbot dry-run, compose overlay, podman/docker detection, inspect polling]
key_files:
  created:
    - tests/integration/certbot.test.sh
    - tests/integration/docker-compose.certbot-test-override.yml
  modified: []
decisions:
  - certbot --dry-run (not --staging) used — dry-run issues no cert at all; safer for CI with no domain required
  - inspect polling (not compose ps --format json) for container exit detection — more portable across podman/docker
  - nginx:alpine stub for frontend — provides ACME webroot without a real TLS config or build step
metrics:
  duration: 139s
  completed: 2026-03-12
---

# Phase quick-6: Certbot Dry-Run Integration Test Summary

**One-liner:** Certbot integration test using `certbot renew --dry-run` in a one-shot container to verify volume wiring and entrypoint without issuing any real cert or consuming Let's Encrypt rate limits.

## Tasks Completed

| # | Task | Commit | Files |
|---|------|--------|-------|
| 1 | Create certbot test compose override | e7b8293 | tests/integration/docker-compose.certbot-test-override.yml |
| 2 | Create certbot.test.sh | 1f4c038 | tests/integration/certbot.test.sh |

## What Was Built

### tests/integration/docker-compose.certbot-test-override.yml

Compose override that layers on `docker-compose.yml`:
- `couchdb`, `postgres`, `synapse`, `sheet-service` moved to `profiles: [production]` — never started in the test
- `frontend` replaced with `nginx:alpine` stub: mounts both certbot volumes, creates ACME challenge directory, parks with `sleep infinity`
- `certbot` entrypoint overridden to `["certbot"]` with `command: ["renew", "--dry-run"]` — runs once and exits

### tests/integration/certbot.test.sh

Executable test script following the same patterns as `compose-stack.test.sh`:
- Detects `podman compose` vs `docker compose` automatically
- Creates stub `.env` and missing secret files if needed; cleans them up on exit
- Brings up the overlay stack with `--project-name shadowrun-certbot-test`
- Polls container status via `inspect --format='{{.State.Status}}'` for up to 120s (24 × 5s intervals)
- **A1:** asserts certbot container exited with code 0
- **A2:** asserts no real cert directories in `/etc/letsencrypt/live/` (dry-run safety check; treats container-gone as pass)
- `trap cleanup EXIT` tears down containers + volumes and removes any test-created files

## Decisions Made

1. **`--dry-run` not `--staging`** — `--staging` issues a staging cert (consumes quota on the staging server); `--dry-run` performs the ACME flow entirely in memory and writes no cert files. Zero rate-limit risk, no domain required.

2. **inspect polling over `compose ps --format json`** — `podman compose ps --format json` and `docker compose ps --format json` return inconsistent JSON shapes. Direct `podman/docker inspect` with Go template format is stable and portable.

3. **nginx:alpine stub for frontend** — The certbot container depends on a running nginx serving the ACME webroot. Using `nginx:alpine` with a one-line startup command avoids building the full frontend image while still mounting `acme_webroot:/var/www/certbot`.

## Deviations from Plan

None — plan executed exactly as written.

## Self-Check: PASSED

- tests/integration/certbot.test.sh: FOUND
- tests/integration/docker-compose.certbot-test-override.yml: FOUND
- Commit e7b8293 (Task 1): FOUND
- Commit 1f4c038 (Task 2): FOUND
