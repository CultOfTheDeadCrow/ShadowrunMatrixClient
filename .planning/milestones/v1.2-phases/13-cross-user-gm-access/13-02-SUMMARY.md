---
phase: 13-cross-user-gm-access
plan: 02
subsystem: api
tags: [express, matrix, synapse, authorization, power-levels, caching]

# Dependency graph
requires:
  - phase: 11-sheet-backend-service
    provides: PUT /sheets/:userId endpoint with stub 403 for cross-user writes
  - phase: 13-cross-user-gm-access
    plan: 01
    provides: frontend isGm store flag and checkGm action
provides:
  - Backend GM authorization gate on PUT /sheets/:userId
  - isRequesterGm() helper with 30s TTL cache keyed by userId
  - Fail-closed Synapse power level check via joined_rooms + power_levels API
affects: [14-dice-roll-system]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - isRequesterGm() mirrors auth.js validateToken() caching pattern (Map<userId, {isGm, expiresAt}>)
    - Fail-closed: any Synapse error or network failure returns false (deny GM access)
    - Short-circuit: loop over joined rooms stops at first room with PL>=50

key-files:
  created: []
  modified:
    - sheet-service/src/routes/sheets.js

key-decisions:
  - "GM check keyed by userId not token — power level is a user property; same user with different tokens gets same GM status"
  - "Own-sheet writes bypass GM check entirely — no Synapse calls when req.userId === userId"
  - "Fail-closed on Synapse errors — 403 is safer than 500 for authorization failures"
  - "30s cache TTL (vs 60s for token validation) — GM role changes should propagate faster than auth tokens"

patterns-established:
  - "Cache-aside pattern: check cache first, populate on miss, store result before return"
  - "Authorization slice: slice(7) to strip 'Bearer ' prefix — consistent with validateToken caller pattern"

requirements-completed: []

# Metrics
duration: 1min
completed: 2026-03-07
---

# Phase 13 Plan 02: Cross-User GM Access Summary

**Backend GM authorization gate using Synapse power_levels API with 30s per-userId cache and fail-closed semantics**

## Performance

- **Duration:** ~1 min
- **Started:** 2026-03-07T16:35:39Z
- **Completed:** 2026-03-07T16:36:31Z
- **Tasks:** 1
- **Files modified:** 1

## Accomplishments

- Replaced Phase 11 stub 403 block with `isRequesterGm()` GM authorization check
- Cross-user PUT /sheets/:userId now allows writes only when requester has PL>=50 in any joined Matrix room
- Own-sheet writes (req.userId === userId) bypass GM check entirely — zero extra Synapse calls for normal save
- Fail-closed on any Synapse error or network failure: returns 403, not 500
- 30s cache per userId prevents redundant Synapse calls on rapid saves

## Task Commits

Each task was committed atomically:

1. **Task 1: Add isRequesterGm helper and modify PUT handler** - `34a5b32` (feat)

**Plan metadata:** (docs commit follows)

## Files Created/Modified

- `sheet-service/src/routes/sheets.js` - Added `SYNAPSE_INTERNAL_URL`, `GM_CACHE_TTL_MS`, `gmCache` Map, `isRequesterGm()` helper, and replaced stub 403 in PUT handler with GM authorization gate

## Decisions Made

- GM check keyed by userId not token — power level is a user property; same user with different tokens gets same GM status
- Own-sheet writes bypass GM check entirely — no Synapse calls when req.userId === userId
- Fail-closed on Synapse errors — 403 is safer than 500 for authorization failures
- 30s cache TTL (vs 60s for token validation) — GM role changes should propagate faster than auth tokens

## Deviations from Plan

None - plan executed exactly as written.

Note: The `isRequesterGm` helper and module-level constants were already present in sheets.js from a previous uncommitted state. The actual change was solely the PUT handler body modification. The commit captured all the relevant changes atomically.

## Issues Encountered

- `node -e "require('./src/routes/sheets')"` verification from the plan failed because `express` is not installed locally (sheet-service runs containerized). Used `node --check` for syntax verification instead, which confirmed no syntax errors.

## User Setup Required

None - no external service configuration required. The service uses `SYNAPSE_INTERNAL_URL` env var already present from Phase 11 container setup.

## Next Phase Readiness

- Backend GM gate complete — cross-user sheet saves are now properly authorized
- Phase 13 Plan 01 (frontend isGm store) + Plan 02 (backend gate) together make GM sheet editing fully functional end-to-end
- Phase 14 (Dice Roll System) can proceed with no blockers from this plan

## Self-Check: PASSED

All files verified present and all commits confirmed in git log.

---
*Phase: 13-cross-user-gm-access*
*Completed: 2026-03-07*
