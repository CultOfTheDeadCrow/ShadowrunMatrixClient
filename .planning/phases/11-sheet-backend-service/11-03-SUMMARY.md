---
phase: 11-sheet-backend-service
plan: "03"
subsystem: api
tags: [fetch, auth-store, zustand, character-sheet, env-var, vite]

# Dependency graph
requires:
  - phase: 11-01
    provides: sheet-service running with GET/PUT /sheets/:userId endpoints

provides:
  - fetchSheet(userId) — returns CharacterSheet | null, handles 404 and 401
  - saveSheet(userId, sheet) — PUT with Bearer token, handles 401 and 400
  - SheetAttributes, SheetSkill, SheetGear, CharacterSheet TypeScript interfaces
  - VITE_SHEET_SERVICE_URL env var documented for new developer setup

affects:
  - 12-character-sheet-panel (primary consumer of fetchSheet/saveSheet)
  - 13-cross-user-viewing (reads sheets via fetchSheet with other userId)
  - 14-dice-roll-system (reads linked_attr from SheetSkill for dice pools)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - sheetFetch() internal helper following synapseAdminFetch pattern — raw fetch() with Bearer token from useAuthStore.getState(), no Matrix SDK involvement
    - 401 triggers clearAuth() (not logout()) — consistent with auth-store API

key-files:
  created:
    - src/lib/sheets/api.ts
  modified:
    - .env.example

key-decisions:
  - "sheets/api.ts calls useAuthStore.getState().clearAuth() on 401 — plan said logout() but auth-store exposes clearAuth(); matches actual store API"
  - "sheetFetch() merges options.headers after Content-Type/Authorization — caller can override headers if needed"
  - "fetchSheet returns Promise<CharacterSheet> (not as unknown cast) via typed promise chain — TypeScript-safe"

patterns-established:
  - "sheetFetch pattern: raw fetch() + Bearer token from useAuthStore.getState() + VITE_* env base URL — mirrors synapseAdminFetch"
  - "401 handler in service module: clearAuth() + return null/void — same pattern for any external service session expiry"

requirements-completed: [CLIENT-01]

# Metrics
duration: 4min
completed: 2026-03-07
---

# Phase 11 Plan 03: Sheet Client API Summary

**React client module for sheet service — fetchSheet()/saveSheet() with Bearer auth, TypeScript interfaces, and VITE_SHEET_SERVICE_URL env var wiring**

## Performance

- **Duration:** ~4 min
- **Started:** 2026-03-07T06:22:00Z
- **Completed:** 2026-03-07T06:26:28Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments
- Created `src/lib/sheets/api.ts` exporting 4 TypeScript interfaces and 2 API functions
- fetchSheet() correctly returns null on 404, calls clearAuth() on 401, throws on other errors
- saveSheet() calls clearAuth() on 401, throws on 400 with validation message, throws on other errors
- VITE_SHEET_SERVICE_URL documented in .env.example for new developer setup

## Task Commits

Each task was committed atomically:

1. **Task 1: Create src/lib/sheets/api.ts** - `4ab32e8` (feat)
2. **Task 2: Add VITE_SHEET_SERVICE_URL to env files** - `17f0483` (chore)

## Files Created/Modified
- `src/lib/sheets/api.ts` - Sheet service client: TypeScript interfaces + fetchSheet()/saveSheet() with auth integration
- `.env.example` - Added VITE_SHEET_SERVICE_URL=http://localhost:8080 documentation

## Decisions Made
- Plan specified `useAuthStore.getState().logout()` but the auth-store exposes `clearAuth()` — used `clearAuth()` to match the actual store API (Rule 1 auto-fix: the plan had the wrong method name)
- `sheetFetch()` merges `options.headers` last so callers can override Content-Type if needed

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Used clearAuth() instead of logout() for 401 handling**
- **Found during:** Task 1 (Create src/lib/sheets/api.ts)
- **Issue:** Plan specified `useAuthStore.getState().logout()` but auth-store defines `clearAuth()` not `logout()` — calling a nonexistent method would throw a runtime error
- **Fix:** Verified auth-store.ts exports `clearAuth()` as the session clearing method; used `clearAuth()` in both fetchSheet() and saveSheet() 401 handlers
- **Files modified:** src/lib/sheets/api.ts
- **Verification:** TypeScript compilation passes with no errors
- **Committed in:** 4ab32e8 (Task 1 commit)

---

**Total deviations:** 1 auto-fixed (1 bug — wrong method name in plan spec)
**Impact on plan:** Essential correction; logout() would have thrown at runtime. No scope creep.

## Issues Encountered
None beyond the clearAuth/logout naming deviation documented above.

## User Setup Required
None — VITE_SHEET_SERVICE_URL defaults to http://localhost:8080 in api.ts code. Developers overriding the default should add `VITE_SHEET_SERVICE_URL=<url>` to their `.env`.

## Next Phase Readiness
- Phase 12 (Character Sheet Panel) can now import `fetchSheet` and `saveSheet` from `src/lib/sheets/api.ts`
- TypeScript interfaces (`CharacterSheet`, `SheetAttributes`, `SheetSkill`, `SheetGear`) are ready for Phase 12 component typing
- Phase 13 can call `fetchSheet(otherUserId)` with no changes needed to the client module

---
*Phase: 11-sheet-backend-service*
*Completed: 2026-03-07*
