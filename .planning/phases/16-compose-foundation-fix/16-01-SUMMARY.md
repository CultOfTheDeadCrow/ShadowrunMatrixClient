---
phase: 16-compose-foundation-fix
plan: "01"
subsystem: infra
tags: [podman, docker-compose, couchdb, secrets, shell]

# Dependency graph
requires: []
provides:
  - File-based compose secrets replacing broken external: true Swarm-only pattern
  - Custom CouchDB entrypoint that reads /run/secrets/ files and exports as COUCHDB_USER/COUCHDB_PASSWORD
  - Three .example placeholder secret files committed as templates
  - pg_password secret slot ready for Phase 17 PostgreSQL/Synapse
affects:
  - 17-synapse-postgres-setup
  - 18-nginx-tls-proxy

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "File-based secrets pattern: secrets/<name>.txt referenced via file: ./secrets/<name>.txt in compose top-level secrets block"
    - "Credential bridge pattern: custom entrypoint reads /run/secrets/* and exports as env vars for containers that do not natively support *_FILE conventions"

key-files:
  created:
    - secrets/couch_user.txt.example
    - secrets/couch_pw.txt.example
    - secrets/pg_password.txt.example
    - scripts/couchdb-entrypoint.sh
  modified:
    - docker-compose.yml
    - .gitignore

key-decisions:
  - "File-based secrets (file: ./secrets/name.txt) replace external: true — works on plain Podman host without secret store pre-registration"
  - "Custom entrypoint script bridges file-based secrets to CouchDB env vars since CouchDB 3.x does not support _FILE env var convention natively"
  - "secrets/*.txt gitignored, secrets/*.txt.example committed — real values never tracked, templates always available"
  - "pg_password secret added now (Phase 16) to unblock Phase 17 PostgreSQL wiring without another compose-level change"

patterns-established:
  - "Credential bridge pattern: sh wrapper reads /run/secrets/<name>, exports as env var, exec-s real entrypoint — reusable for any container lacking _FILE support"
  - "Secret slot pre-provision pattern: define secret slot in compose before the service that uses it exists (pg_password ready for Phase 17)"

requirements-completed: [STACK-01, STACK-02]

# Metrics
duration: 2min
completed: "2026-03-10"
---

# Phase 16 Plan 01: Compose Foundation Fix Summary

**File-based Podman compose secrets replacing broken `external: true` pattern, plus custom CouchDB entrypoint that bridges /run/secrets/ files to COUCHDB_USER/COUCHDB_PASSWORD env vars**

## Performance

- **Duration:** ~2 min
- **Started:** 2026-03-10T05:22:01Z
- **Completed:** 2026-03-10T05:23:40Z
- **Tasks:** 2
- **Files modified:** 6

## Accomplishments

- `podman-compose config` now completes without "secret not found" or "external secret" errors — compose runs on a plain Podman host
- CouchDB container uses a custom entrypoint that reads /run/secrets/couch_user and /run/secrets/couch_pw and exports them as COUCHDB_USER/COUCHDB_PASSWORD
- Three `.example` template files committed; `secrets/*.txt` real files gitignored; pg_password slot pre-provisioned for Phase 17

## Task Commits

Each task was committed atomically:

1. **Task 1: Create secrets/ placeholder files and update .gitignore** - `0b14558` (chore)
2. **Task 2: Fix compose secrets block and wire CouchDB custom entrypoint** - `d52cd22` (feat)

**Plan metadata:** _(docs commit follows)_

## Files Created/Modified

- `secrets/couch_user.txt.example` - Template for CouchDB admin username
- `secrets/couch_pw.txt.example` - Template for CouchDB admin password
- `secrets/pg_password.txt.example` - Template for PostgreSQL password (Phase 17 prep)
- `scripts/couchdb-entrypoint.sh` - Shell wrapper: reads /run/secrets/couch_user and /run/secrets/couch_pw, exports as env vars, exec-s /docker-entrypoint.sh
- `docker-compose.yml` - Top-level secrets block changed to file: references; couchdb service updated with entrypoint, secrets, and bind-mount; COUCHDB_USER/COUCHDB_PASSWORD env vars removed from couchdb service
- `.gitignore` - Added `secrets/*.txt` pattern to protect real secret values

## Decisions Made

- File-based secrets (`file: ./secrets/name.txt`) chosen over Docker Swarm `external: true` — Podman on a plain host has no secret store; file references work everywhere
- Custom entrypoint shell wrapper used because CouchDB 3.x has no native `_FILE` env var support (unlike PostgreSQL which does)
- `pg_password` secret slot defined in this plan so Phase 17 can wire PostgreSQL without requiring another compose-level secrets change

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None - all verifications passed cleanly on first attempt.

## User Setup Required

Before running `podman compose up`, copy the example files to real files and set strong values:

```sh
cp secrets/couch_user.txt.example secrets/couch_user.txt
cp secrets/couch_pw.txt.example secrets/couch_pw.txt
cp secrets/pg_password.txt.example secrets/pg_password.txt
# Edit each file, replacing placeholder values with real credentials
```

These `.txt` files are gitignored and will not be committed.

## Next Phase Readiness

- `podman-compose config` passes — all Phase 17 and Phase 18 compose work is unblocked
- `pg_password` secret slot is defined and ready for Phase 17 PostgreSQL/Synapse wiring
- `sheet-service` unchanged — still reads credentials via COUCHDB_USER_FILE/COUCHDB_PASSWORD_FILE correctly

---
*Phase: 16-compose-foundation-fix*
*Completed: 2026-03-10*
