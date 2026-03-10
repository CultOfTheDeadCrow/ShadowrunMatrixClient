---
phase: 17-synapse-postgresql-in-compose
plan: "01"
subsystem: infrastructure
tags: [synapse, matrix, postgresql, docker-compose, homeserver]
dependency_graph:
  requires: [16-compose-foundation-fix]
  provides: [synapse-service, postgres-service, homeserver-template]
  affects: [18-nginx-tls]
tech_stack:
  added:
    - matrixdotorg/synapse:v1.146.0
    - postgres:16-alpine
  patterns:
    - depends_on with condition: service_healthy
    - POSTGRES_PASSWORD_FILE file-based secret injection
    - Static config template with YOUR_* placeholders
key_files:
  modified:
    - docker-compose.yml
  created:
    - synapse/homeserver.yaml.template
decisions:
  - "No host port bindings on synapse or postgres — internal only; nginx proxies in Phase 18"
  - "start_period: 60s on Synapse healthcheck — DB schema init takes 30-60s on first run"
  - "Static template approach — deployer fills placeholders once before first start; no runtime substitution"
metrics:
  duration_seconds: 86
  tasks_completed: 2
  tasks_total: 2
  files_created: 1
  files_modified: 1
  completed_date: "2026-03-10"
---

# Phase 17 Plan 01: Synapse + PostgreSQL Services Summary

**One-liner:** PostgreSQL-backed Synapse Matrix homeserver wired into docker-compose with file-based secrets, health-gated startup, and static production config template.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Add postgres and synapse services to docker-compose.yml | 3476ed9 | docker-compose.yml |
| 2 | Create synapse/homeserver.yaml.template | e7aeccf | synapse/homeserver.yaml.template |

## What Was Built

**docker-compose.yml changes:**
- Added `postgres:16-alpine` service with `POSTGRES_INITDB_ARGS: "--encoding=UTF8 --lc-collate=C --lc-ctype=C"` (Synapse hard-fails without C locale)
- Added `matrixdotorg/synapse:v1.146.0` service with `depends_on: postgres: condition: service_healthy` (Synapse does not retry on DB connection failure)
- Neither service has host port bindings — internal only, nginx proxies in Phase 18
- Synapse healthcheck at `/_matrix/client/versions` with `start_period: 60s` (DB schema init window)
- `POSTGRES_PASSWORD_FILE: /run/secrets/pg_password` — pg_password secret was pre-declared in Phase 16, no compose-level changes needed
- Added `synapse_data` and `postgres_data` named volumes

**synapse/homeserver.yaml.template:**
- Static production config with all `YOUR_*` placeholders for deployer to fill before first start
- `x_forwarded: true` on listener — mandatory for per-user rate limiting via nginx proxy
- psycopg2 database block pointing to `postgres` compose service name
- `enable_registration: false` — private server, accounts pre-provisioned via script
- `rc_message: per_second: 100, burst_count: 500` — raised from default (0.2/s, 10) to prevent WebRTC ICE candidate exchange throttling
- `registration_shared_secret` placeholder for account provisioning script
- Warning comment: `server_name` and `public_baseurl` are PERMANENT — must be set before first `docker compose up`

## Deviations from Plan

None - plan executed exactly as written.

Note: `docker` binary not installed on this machine; compose YAML validation performed via Python yaml parser + string pattern checks. All required patterns confirmed present.

## Self-Check

Files exist:
- [x] docker-compose.yml — modified
- [x] synapse/homeserver.yaml.template — created

Commits exist:
- [x] 3476ed9 — feat(17-01): add postgres and synapse services to docker-compose.yml
- [x] e7aeccf — feat(17-01): create synapse/homeserver.yaml.template

## Self-Check: PASSED
