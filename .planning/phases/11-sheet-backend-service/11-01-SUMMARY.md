---
phase: 11-sheet-backend-service
plan: "01"
subsystem: api
tags: [nodejs, express, couchdb, nano, matrix-auth, bash, containerfile]

requires: []
provides:
  - Express REST API service for SR5 character sheets on port 8080
  - CouchDB nano connection with ensureDb() and 412-tolerant creation
  - Matrix Bearer token validation with 60s in-memory TTL cache
  - SR5 sheet shape validator (attributes, skills, gear)
  - GET/PUT /sheets/:userId and GET /sheets endpoints with requireAuth middleware
  - Node 20 Alpine Containerfile for podman build
  - Bash integration test runner with health/auth/crud/network/devserver subcommands
affects:
  - 11-02 (dev-server.sh container orchestration uses this service)
  - 11-03 (React client lib imports VITE_SHEET_SERVICE_URL, calls these endpoints)
  - 12-character-sheet-panel (all sheet UI reads/writes via these endpoints)
  - 13-cross-user-viewing (GM auth gate will extend PUT/:userId + GET /)

tech-stack:
  added:
    - express@^5 (Node HTTP framework)
    - nano@^11 (CouchDB client)
    - cors@^2 (CORS middleware)
    - nodemon@^3 (dev dependency)
  patterns:
    - CommonJS (require/module.exports) throughout — no ESM in Node service
    - In-memory Map cache for token→userId with TTL (60s)
    - 412-tolerant CouchDB database creation (treats "already exists" as success)
    - Upsert pattern: db.get for _rev, then db.insert with optional _rev
    - requireAuth middleware reads Authorization header, calls validateToken(), sets req.userId

key-files:
  created:
    - sheet-service/package.json
    - sheet-service/Containerfile
    - sheet-service/src/index.js
    - sheet-service/src/db.js
    - sheet-service/src/auth.js
    - sheet-service/src/validate.js
    - sheet-service/src/routes/sheets.js
    - sheet-service/test.sh
  modified: []

key-decisions:
  - "CommonJS (require/module.exports) used throughout — no ESM in Node service per plan spec"
  - "Native fetch() used in auth.js for Synapse calls — Node 18+ built-in, no node-fetch dependency"
  - "412 status code from CouchDB db.create() treated as success (database already exists)"
  - "Upsert via db.get for _rev then db.insert — CouchDB conflict-safe write pattern"
  - "GET /sheets has no GM gate in Phase 11 — Phase 13 will add authorization"
  - "validateToken() deletes stale cache entry on Synapse rejection — prevents stale-token reuse"

patterns-established:
  - "sheet-service uses CommonJS throughout — consistent with Node 18+ CJS module loading"
  - "Auth cache pattern: Map<token, {userId, expiresAt}> checked before each Synapse call"
  - "Validation returns error string or null — 400 sent by route, not validator"

requirements-completed:
  - SHEET-01
  - SHEET-02
  - SHEET-03
  - SHEET-04
  - SHEET-05

duration: 2min
completed: 2026-03-07
---

# Phase 11 Plan 01: Sheet Backend Service — Node Source Files Summary

**Express REST API with Matrix Bearer token auth (60s TTL cache), CouchDB nano upsert, SR5 shape validation, and bash integration test runner — all seven source files plus Containerfile**

## Performance

- **Duration:** 2 min
- **Started:** 2026-03-07T06:21:36Z
- **Completed:** 2026-03-07T06:23:23Z
- **Tasks:** 2
- **Files modified:** 8

## Accomplishments

- Complete Node.js sheet service source tree in `sheet-service/` ready to `podman build`
- Matrix token validation via Synapse `/_matrix/client/v3/account/whoami` with 60s in-memory TTL cache
- SR5 character sheet validation covering attributes (numeric values), skills (name/rating/linked_attr), gear (name/notes)
- CouchDB upsert pattern using nano with 412-tolerant `ensureDb()` startup
- Bash test runner `test.sh` with five subcommands covering all VALIDATION.md Wave 0 requirements

## Task Commits

Each task was committed atomically:

1. **Task 1: Scaffold Node service source files** - `7ee833e` (feat)
2. **Task 2: Create bash integration test runner (test.sh)** - `c8e04b0` (feat)

## Files Created/Modified

- `sheet-service/package.json` - Package manifest with express, nano, cors dependencies
- `sheet-service/Containerfile` - Node 20 Alpine single-stage container build
- `sheet-service/src/index.js` - Express entry point on port 8080 with CORS
- `sheet-service/src/db.js` - nano CouchDB connection, ensureDb(), getDb()
- `sheet-service/src/auth.js` - validateToken() with 60s TTL in-memory Map cache via native fetch
- `sheet-service/src/validate.js` - SR5 sheet shape validator returning error string or null
- `sheet-service/src/routes/sheets.js` - GET/:userId, PUT/:userId, GET/ with requireAuth middleware
- `sheet-service/test.sh` - Bash integration test runner (health, auth, crud, network, devserver)

## Decisions Made

- Native `fetch()` used in `auth.js` (Node 18+ built-in) — no `node-fetch` dependency needed
- `412` from CouchDB `db.create()` treated as success — database already exists, continue normally
- Upsert pattern: fetch `_rev` first, include in insert — prevents CouchDB 409 conflicts on update
- `GET /sheets` has no GM gate in Phase 11 — authorization deferred to Phase 13 per context spec
- `validateToken()` deletes stale cache entry on Synapse rejection to prevent token reuse after expiry

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required at this step. CouchDB and Synapse container setup is handled in Plan 02 (dev-server.sh).

## Next Phase Readiness

- All seven source files complete with valid Node syntax (verified via `node --check`)
- `test.sh` is executable with valid bash syntax; Wave 0 test infrastructure satisfied
- Plan 02 (dev-server.sh container orchestration) can proceed immediately
- Plan 03 (React client lib) can reference these endpoint shapes

---
*Phase: 11-sheet-backend-service*
*Completed: 2026-03-07*
