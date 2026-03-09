---
phase: 12-sheet-panel
plan: "03"
subsystem: ui
tags: [react, zustand, sheet-panel, member-panel, status-bar, glitch-hover]

requires:
  - phase: 12-sheet-panel/12-02
    provides: SheetPanel component wired into AppLayout with useSheetStore

provides:
  - MemberPanel with per-member [SHEET] button opening SheetPanel via useSheetStore.open()
  - StatusBar with own-sheet [SHEET] button using userId from auth-store
  - MemberRow sub-component for per-instance useGlitchHover(350) in member rows

affects:
  - 12-sheet-panel
  - 13-cross-user-viewing

tech-stack:
  added: []
  patterns:
    - "MemberRow sub-component pattern: extract row to sub-component when hooks (useGlitchHover) cannot be called inside .map()"
    - "e.stopPropagation() on nested action buttons to prevent triggering parent row click handler"

key-files:
  created: []
  modified:
    - src/components/chat/MemberPanel.tsx
    - src/components/layout/StatusBar.tsx

key-decisions:
  - "MemberRow sub-component defined in same file as MemberPanel — gives each row its own useGlitchHover(350) hook instance without additional file proliferation"
  - "[SHEET] button in StatusBar positioned between PresenceSelector and userId/dossier span — consistent with plan layout spec"

patterns-established:
  - "Sub-component extraction for per-instance hooks inside .map() — same pattern used in AdminDashboard DeactivateButton and MessageActions"

requirements-completed:
  - SHEET-ACCESS

duration: 1min
completed: 2026-03-07
---

# Phase 12 Plan 03: Sheet Access Buttons Summary

**[SHEET] buttons wired into MemberPanel (per-member row) and StatusBar (own-sheet fallback) via useSheetStore.open() with per-button useGlitchHover(350)**

## Performance

- **Duration:** ~1 min
- **Started:** 2026-03-07T10:33:31Z
- **Completed:** 2026-03-07T10:34:21Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments
- MemberRow sub-component defined above MemberPanel with per-instance useGlitchHover(350), [SHEET] button with e.stopPropagation() preventing dossier open
- StatusBar gains [SHEET] button between PresenceSelector and identity span, calls openSheet(userId) on click
- TypeScript compiles cleanly with no errors across the whole project

## Task Commits

Each task was committed atomically:

1. **Task 1: Add [SHEET] button to MemberPanel member rows** - `da959c5` (feat)
2. **Task 2: Add [SHEET] button to StatusBar** - `9d3c58a` (feat)

## Files Created/Modified
- `src/components/chat/MemberPanel.tsx` - Added MemberRow sub-component and useSheetStore; replaced inline member div map with MemberRow
- `src/components/layout/StatusBar.tsx` - Added useSheetStore and useGlitchHover imports; added [SHEET] button to status-bar-right

## Decisions Made
- MemberRow sub-component in same file as MemberPanel avoids a separate file while satisfying the per-instance hook constraint — same pattern as DeactivateButton in AdminDashboard

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- All three plans of phase 12-sheet-panel are complete: store + API (P01), SheetPanel component (P02), access buttons (P03)
- Phase 13 (cross-user viewing and GM access) can proceed — useSheetStore.open(userId) entry point is established

---
*Phase: 12-sheet-panel*
*Completed: 2026-03-07*
