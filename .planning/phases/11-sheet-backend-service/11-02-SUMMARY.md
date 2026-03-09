---
phase: 11-sheet-backend-service
plan: "02"
subsystem: infra
tags: [bash, podman, couchdb, container, networking, dev-server]

requires:
  - phase: 11-01
    provides: sheet-service/ directory with Containerfile and Node source ready for podman build

provides:
  - dev-server.sh managing three-container stack (Synapse + CouchDB + sheet service)
  - shadowrun-net named Podman network for inter-container DNS resolution
  - CouchDB container with persistent volume and system DB initialization
  - Sheet service container with COUCHDB_URL and SYNAPSE_INTERNAL_URL wired via container names
  - logs() accepting optional service argument (synapse/couchdb/sheet)

affects:
  - 11-03 (sheet service URL available at localhost:8080 after dev-server.sh start)
  - 12-character-sheet-panel (development requires this three-container stack)

tech-stack:
  added:
    - CouchDB 3 official container image (docker.io/apache/couchdb:3)
  patterns:
    - Named Podman network (shadowrun-net) for inter-container hostname DNS
    - Idempotent network creation via podman network exists check
    - CouchDB system DB initialization via PUT with 412-tolerant curl (|| true)
    - Sheet service image built inline during dev-server.sh start
    - Container readiness polling loop (curl with seq 1 N timeout)

key-files:
  created: []
  modified:
    - dev-server.sh

key-decisions:
  - "NETWORK_NAME variable used everywhere — literal 'shadowrun-net' string only in variable definition"
  - "podman network connect fallback after Synapse start for already-running instances (idempotent)"
  - "stop() tears down sheet → CouchDB → Synapse in reverse dependency order"
  - "reset_all() removes CouchDB volume alongside Synapse volume for full clean slate"
  - "logs() defaults to synapse for backward compatibility, accepts couchdb/sheet as positional arg"

patterns-established:
  - "Container readiness loop pattern: seq 1 N with curl -sf, echo dots, break on success"
  - "Idempotent container ops: podman rm -f before run, || true on all cleanup commands"

requirements-completed:
  - SHEET-06
  - INFRA

duration: 1min
completed: 2026-03-07
---

# Phase 11 Plan 02: Dev-Server Three-Container Stack Summary

**Extended dev-server.sh to orchestrate Synapse + CouchDB + sheet service on a named Podman network with container-name DNS, system DB init, and per-service log tailing**

## Performance

- **Duration:** 1 min
- **Started:** 2026-03-07T06:25:22Z
- **Completed:** 2026-03-07T06:26:32Z
- **Tasks:** 1
- **Files modified:** 1

## Accomplishments

- Single `bash dev-server.sh start` brings up Synapse, CouchDB, and sheet service in dependency order
- Named Podman network `shadowrun-net` enables container hostname DNS (CouchDB URL uses `shadowrun-couchdb:5984`, Synapse URL uses `shadowrun-synapse:8008`)
- CouchDB system databases (`_users`, `_replicator`, `_global_changes`) initialized idempotently on each start
- `stop` and `reset` commands cleanly handle all three containers; CouchDB volume only removed on reset
- `logs [couchdb|sheet|synapse]` routes to the correct container

## Task Commits

Each task was committed atomically:

1. **Task 1: Extend dev-server.sh for three-container stack** - `2ed1edb` (feat)

## Files Created/Modified

- `dev-server.sh` - Extended from single-Synapse script to full three-container orchestrator with network, CouchDB, and sheet service lifecycle management

## Decisions Made

- `NETWORK_NAME` variable used throughout; the literal `"shadowrun-net"` appears only in the variable assignment — this is correct (not a deviation)
- `podman network connect` fallback added after Synapse start to handle already-running Synapse instances that predate network creation
- `stop()` tears down in reverse dependency order: sheet service first, then CouchDB, then Synapse
- `logs()` defaults to `synapse` for backward compatibility with existing callers

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - dev-server.sh is the setup mechanism. Running `bash dev-server.sh start` handles all container and network creation automatically.

## Next Phase Readiness

- `bash dev-server.sh start` will spin up the complete dev environment once image builds are available
- Sheet service reachable at `http://localhost:8080` after start
- Plan 03 (React client lib with `VITE_SHEET_SERVICE_URL`) can proceed immediately

---
*Phase: 11-sheet-backend-service*
*Completed: 2026-03-07*
