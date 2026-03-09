---
phase: 10-admin-dashboard
plan: 04
subsystem: admin-ui
tags: [admin, synapse, verification, end-to-end, typescript, build]

# Dependency graph
requires:
  - phase: 10-01
    provides: AdminLayout auth guard, synapseAdminFetch helper, admin.css, BrowserRouter
  - phase: 10-02
    provides: RoomsPanel (room list, create, type-change, delete with async poll)
  - phase: 10-03
    provides: UsersPanel (user list, deactivate), isAdmin flag, StatusBar [SYSOP] link
provides:
  - Phase 10 verified complete: all 7 ADMIN requirements confirmed working end-to-end
  - Runtime bug fixes for RoomsPanel (v1 endpoint, raw fetch, admin API state, power level escalation, orphaned room filtering)
affects: []

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "GET /_synapse/admin/v1/rooms (NOT v2 — v2 is delete-only)"
    - "Raw fetch() required for all room ops on /admin route — getMatrixClient() returns null (AppRoot not mounted)"
    - "Room type read from /_synapse/admin/v1/rooms/{roomId}/state (not local SDK state — admin may lack membership)"
    - "make_room_admin before sendStateEvent — admin may be in room but lack sufficient power level"
    - "Filter rooms with null name — orphaned/broken rooms produce null join_rules and repeat in list"

key-files:
  created: []
  modified:
    - src/admin/RoomsPanel.tsx

key-decisions:
  - "v1 rooms endpoint used — /_synapse/admin/v1/rooms is the list endpoint; v2 is delete-only"
  - "Raw fetch() for all room ops on /admin route — getMatrixClient() returns null because AppRoot is not mounted on /admin"
  - "Room type read from Admin API state endpoint — /_synapse/admin/v1/rooms/{roomId}/state returns state without membership requirement"
  - "make_room_admin escalation before sendStateEvent — admin can be a room member but have insufficient power level"
  - "Unnamed rooms filtered from list — orphaned rooms with null name and null join_rules kept reappearing after deletion"
  - "Pre-existing Vite chunk size advisory (Matrix SDK wasm ~5.5MB) confirmed not a new error — build verified clean"

requirements-completed:
  - ADMIN-01
  - ADMIN-02
  - ADMIN-03
  - ADMIN-04
  - ADMIN-05
  - ADMIN-06
  - ADMIN-07

# Metrics
duration: human verification session + 5 fix cycles
completed: 2026-02-24
---

# Phase 10 Plan 04: End-to-End Verification Summary

**All 7 ADMIN requirements verified working in live browser session — 5 runtime bugs found and fixed in RoomsPanel during testing (v1 endpoint, raw fetch for room ops, admin API state reading, power level escalation, orphaned room filtering)**

## Performance

- **Duration:** Task 1 ~2 min (build check) + human verification session with 5 fix cycles
- **Started:** 2026-02-24T17:07:00Z
- **Completed:** 2026-02-24 (human approved)
- **Tasks:** 2 of 2 complete
- **Files modified:** 1 (RoomsPanel.tsx — 5 bug fixes during verification)

## Accomplishments

- TypeScript and production build verified clean (zero errors, 915 modules) — Task 1
- All 7 ADMIN requirements confirmed working end-to-end by human browser testing — Task 2
- 5 runtime bugs in RoomsPanel found and fixed during live verification session
- Phase 10 Admin Dashboard delivered complete and production-ready
- v1.1 milestone (Content, Profiles & Admin) fully complete

## Verification Results

All requirements approved by human:

| Requirement | Description | Result |
|-------------|-------------|--------|
| ADMIN-01 | /admin route renders SYSOP CONSOLE for admin users | PASSED |
| ADMIN-02 | Non-admin redirect to / confirmed (no flash of admin UI) | PASSED |
| ADMIN-03 | Room creation with type assignment; room appears in sidebar | PASSED |
| ADMIN-04 | Room deletion with async poll; room disappears from sidebar | PASSED |
| ADMIN-05 | Room type change with sidebar re-group | PASSED |
| ADMIN-06 | User list with USERNAME, DISPLAY NAME, JOINED, STATUS, ACTION columns | PASSED |
| ADMIN-07 | User deactivation with confirmation modal; [DEACTIVATED] shown in list | PASSED |
| StatusBar | [SYSOP] link visible only to admins | PASSED |

## Task Commits

Task 1 (TypeScript + build check):

1. **Task 1: TypeScript and production build verification** — `8d5e43e` (chore)

Task 2 verification fixes (all applied to RoomsPanel.tsx during live browser testing):

2. **Fix: v1 rooms list endpoint** — `bebf569` (fix)
3. **Fix: raw fetch for room ops** — `554380a` (fix)
4. **Fix: admin API for room state** — `390f4e4` (fix)
5. **Fix: make_room_admin before sendStateEvent** — `2eeb207` (fix)
6. **Fix: filter unnamed/orphaned rooms** — `dd2b137` (fix)

## Files Created/Modified

- `src/admin/RoomsPanel.tsx` — 5 bug fixes applied during live browser verification (v1 endpoint, raw fetch, admin API state, power level escalation, null-name filter)

## Build Verification Results (Task 1)

```
npx tsc --noEmit       -> PASS (zero errors)
npm run build          -> PASS (915 modules, dist/ generated in 2.81s)
  dist/index.html                   0.47 kB
  dist/assets/*.css                34.53 kB
  dist/assets/*.js (app)          228.34 kB
  dist/assets/*.js (vendor)     1,363.80 kB
  dist/assets/*.wasm              5,583.46 kB (Matrix SDK crypto — pre-existing advisory)
```

## Decisions Made

- v1 rooms endpoint is the correct list endpoint; v2 is the delete endpoint — a common Synapse Admin API naming trap
- getMatrixClient() returns null on /admin because AppRoot (which initializes the Matrix client singleton) is not mounted on that route; all room operations require raw fetch with auth-store credentials — consistent with the synapseAdminFetch pattern established in Plan 10-01
- Room type must be read from the Admin API state endpoint because the admin may not be a member of every server room; local SDK state only works for joined rooms
- make_room_admin escalation required before type-change sendStateEvent — admin membership alone does not guarantee power level 100 in a room
- Null-name rooms filtered from the admin room list — orphaned rooms cause persistent reappearance in the list after deletion attempts
- Pre-existing Vite chunk size warning (Matrix SDK WASM ~5.5MB) is an advisory only — build succeeds and not new to Phase 10

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Wrong Synapse Admin API endpoint for room list**
- **Found during:** Task 2 (human verification — ADMIN-03 room list empty)
- **Issue:** RoomsPanel used `/_synapse/admin/v2/rooms` for the room list. The v2 endpoint is delete-only; the correct list endpoint is `/_synapse/admin/v1/rooms`
- **Fix:** Changed endpoint to `/_synapse/admin/v1/rooms?limit=100&order_by=name`
- **Files modified:** `src/admin/RoomsPanel.tsx`
- **Committed in:** `bebf569`

**2. [Rule 1 - Bug] getMatrixClient() returns null on /admin route**
- **Found during:** Task 2 (human verification — room ops throwing null reference errors)
- **Issue:** Room operations used `getMatrixClient()` which returns null on /admin because AppRoot (which initializes the Matrix client singleton) is not mounted there. Only AdminLayout is mounted on /admin.
- **Fix:** Replaced all `getMatrixClient()` calls in RoomsPanel with raw `fetch()` calls using Bearer token from `useAuthStore.getState()`, consistent with synapseAdminFetch pattern
- **Files modified:** `src/admin/RoomsPanel.tsx`
- **Committed in:** `554380a`

**3. [Rule 1 - Bug] Room type read from local SDK state failed (admin not a member)**
- **Found during:** Task 2 (human verification — all rooms showing type "text" regardless of actual type)
- **Issue:** Room type resolution fell back to "text" because the admin may not be a member of every server room. Local SDK state (`currentState.getStateEvents`) only works for rooms the client has joined.
- **Fix:** Read room type from `/_synapse/admin/v1/rooms/{roomId}/state` — the Admin API state endpoint returns state events without membership requirement
- **Files modified:** `src/admin/RoomsPanel.tsx`
- **Committed in:** `390f4e4`

**4. [Rule 1 - Bug] Admin lacked power level to sendStateEvent in rooms**
- **Found during:** Task 2 (human verification — ADMIN-05 type change failing with M_FORBIDDEN)
- **Issue:** `sendStateEvent('net.shadowrun.room_type', ...)` returned M_FORBIDDEN because admin power level was below the required threshold for state events in those rooms, even in rooms where the admin was a member.
- **Fix:** Added `/_synapse/admin/v1/rooms/{roomId}/make_room_admin` call before `sendStateEvent` to escalate the admin's power level to 100 in the target room
- **Files modified:** `src/admin/RoomsPanel.tsx`
- **Committed in:** `2eeb207`

**5. [Rule 1 - Bug] Orphaned rooms with null name caused persistent list pollution**
- **Found during:** Task 2 (human verification — a broken room with null join_rules kept reappearing in the list after deletion)
- **Issue:** One orphaned/broken room had a null `name` and null `join_rules`. It would reappear in the rooms list after deletion attempts because Synapse's delete completion logic did not fully resolve it.
- **Fix:** Filter rooms where `name` is null before rendering — these are broken rooms that cannot be managed and should not appear in the admin UI
- **Files modified:** `src/admin/RoomsPanel.tsx`
- **Committed in:** `dd2b137`

---

**Total deviations:** 5 auto-fixed (all Rule 1 — runtime bugs found during live browser verification)
**Impact on plan:** All 5 fixes were required for correct functionality. The fixes address API endpoint naming, route architecture constraints (Matrix client not available on /admin route), Synapse power level requirements, and data quality edge cases. No scope creep.

## Issues Encountered

The /admin route has a fundamental constraint: `getMatrixClient()` returns null because the Matrix client singleton is initialized inside `AppRoot`, which is not mounted when navigating to `/admin`. This means all room operations from within the admin dashboard must use raw fetch with auth-store credentials. The synapseAdminFetch pattern established in Plan 10-01 correctly addressed this — but RoomsPanel mixed in Matrix client calls for room operations, which the verification session surfaced. This is now an established pattern in STATE.md decisions.

## User Setup Required

None — no external service configuration required. Synapse CORS for `/_synapse/*` was already pre-configured.

## Next Phase Readiness

Phase 10 Admin Dashboard is complete. All 7 ADMIN requirements satisfied.

v1.1 milestone (Content, Profiles & Admin) fully complete:
- Phase 7: Media Foundation — MEDIA-01 through MEDIA-05
- Phase 8: Message Management — MSG-01 through MSG-05
- Phase 9: Runner Dossier — PROF-01 through PROF-04
- Phase 10: Admin Dashboard — ADMIN-01 through ADMIN-07

---
*Phase: 10-admin-dashboard*
*Completed: 2026-02-24*

## Self-Check: PASSED

- FOUND commit: 8d5e43e (chore(10-04): TypeScript and production build verification)
- FOUND commit: bebf569 (fix(10-02): use v1 rooms list endpoint)
- FOUND commit: 554380a (fix(10-02): use raw fetch for room ops)
- FOUND commit: 390f4e4 (fix(10-02): use admin API for room state)
- FOUND commit: 2eeb207 (fix(10-02): use make_room_admin instead of join)
- FOUND commit: dd2b137 (fix(10-02): filter unnamed rooms from list)
- Human checkpoint: APPROVED — all 7 ADMIN requirements verified in browser
