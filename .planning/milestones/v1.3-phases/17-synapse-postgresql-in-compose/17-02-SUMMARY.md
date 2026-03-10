---
phase: 17-synapse-postgresql-in-compose
plan: "02"
subsystem: infra
tags: [docker-compose, synapse, sheet-service, matrix, depends_on]

# Dependency graph
requires:
  - phase: 17-01
    provides: synapse and postgres services with healthchecks in docker-compose.yml
provides:
  - SYNAPSE_INTERNAL_URL env var wired to sheet-service pointing at http://synapse:8008
  - sheet-service waits for synapse healthy before starting
affects:
  - phase-18-nginx-synapse-proxy
  - sheet-service token validation

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "compose depends_on condition: service_healthy — waits for healthcheck before starting dependent service"
    - "Internal service URLs use compose service names (http://synapse:8008), never localhost"

key-files:
  created: []
  modified:
    - docker-compose.yml

key-decisions:
  - "SYNAPSE_INTERNAL_URL uses compose service name http://synapse:8008 — localhost fallback in auth.js does not resolve inside container"

patterns-established:
  - "Services that call internal APIs declare both env var (for URL) and depends_on condition: service_healthy (for startup order)"

requirements-completed: [SYN-05]

# Metrics
duration: <1min
completed: 2026-03-10
---

# Phase 17 Plan 02: Wire SYNAPSE_INTERNAL_URL to sheet-service Summary

**SYNAPSE_INTERNAL_URL: http://synapse:8008 added to sheet-service environment with synapse healthy dependency — fixes localhost fallback that does not resolve inside the container network**

## Performance

- **Duration:** 28 seconds
- **Started:** 2026-03-10T09:05:04Z
- **Completed:** 2026-03-10T09:05:32Z
- **Tasks:** 1
- **Files modified:** 1

## Accomplishments

- Added `SYNAPSE_INTERNAL_URL: http://synapse:8008` to sheet-service environment block — sheet-service auth.js reads this env var, falling back to `http://localhost:8008` which does not resolve inside a container
- Added `synapse: condition: service_healthy` to sheet-service depends_on — sheet-service will not start until synapse passes its healthcheck
- Compose config validated successfully with podman-compose

## Task Commits

Each task was committed atomically:

1. **Task 1: Wire SYNAPSE_INTERNAL_URL to sheet-service** - `ba44a60` (feat)

**Plan metadata:** (docs commit follows)

## Files Created/Modified

- `docker-compose.yml` - Added SYNAPSE_INTERNAL_URL env var and synapse depends_on to sheet-service block

## Decisions Made

None - followed plan as specified. The env var name (`SYNAPSE_INTERNAL_URL`) and URL (`http://synapse:8008`) were confirmed from auth.js source and compose service name respectively.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

`docker` command not found on this system; `podman-compose` used instead — same YAML spec, config validation passed identically.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- sheet-service is now fully wired to synapse for internal Matrix token validation
- Phase 18 (nginx Synapse proxy) can proceed — synapse service is healthy-gated and internally accessible at http://synapse:8008

---
*Phase: 17-synapse-postgresql-in-compose*
*Completed: 2026-03-10*
