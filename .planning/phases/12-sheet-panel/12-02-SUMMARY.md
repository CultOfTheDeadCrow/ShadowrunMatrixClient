---
phase: 12-sheet-panel
plan: "02"
subsystem: ui
tags: [react, zustand, character-sheet, panel, css, matrix, avatar, sr5]

requires:
  - phase: 12-sheet-panel-01
    provides: "useSheetStore Zustand store and sheet.css with all panel/section/input classes"
  - phase: 11-sheet-backend-service
    provides: "CharacterSheet TypeScript interfaces and fetchSheet/saveSheet API functions in src/lib/sheets/api.ts"

provides:
  - "SheetPanel component — full character sheet panel with view and edit modes"
  - "AppLayout wired to render SheetPanel when isSheetOpen and sheetUserId are truthy"

affects:
  - 12-03 (MemberPanel/StatusBar trigger buttons will call useSheetStore.open() to open this panel)

tech-stack:
  added: []
  patterns:
    - "Granular Zustand selectors (one selector per value) to avoid unnecessary re-renders"
    - "Conditional rendering in AppLayout for panel components (same pattern as DossierModal)"
    - "Per-button useGlitchHover(350) instances — avoids combined-textContent glitch artifact"
    - "Authenticated blob URL for avatar: mxcToHttp + useAuthenticatedBlobUrl (same as DossierModal AvatarViewOnly)"
    - "Functional state updates for editData to avoid stale closures"

key-files:
  created:
    - src/components/sheet/SheetPanel.tsx
  modified:
    - src/components/layout/AppLayout.tsx

key-decisions:
  - "sheet-panel--visible class added unconditionally — AppLayout uses conditional rendering so component is only mounted when open; --visible drives CSS transform slide-in on mount"
  - "activeAttrs/activeSkills/activeGear variables bridge view/edit modes without duplicating render logic"
  - "ATTR_ROWS flat()+ATTR_ROWS covers BOD/AGI/REA/STR/WIL/LOG/INT/CHA/EDG rows; ESS rendered separately for correct grid layout"
  - "deriveStats() defined at module level (not inside component) — pure function, no closure needed"
  - "Derived values section uses IIFE pattern (()=>{})() to keep derived computation co-located with its JSX"
  - "MAG and RES rendered conditionally based on activeAttrs.MAG !== undefined — optional attributes handled correctly"

patterns-established:
  - "SheetPanel follows DossierModal pattern: component-local CSS import, authenticated avatar blob URL, granular store selectors"
  - "Edit state pattern: editData is null in view mode, deep-copy of sheet (or DEFAULT_SHEET) in edit mode; cancelled by setting back to null"

requirements-completed:
  - SHEET-VIEW
  - SHEET-EDIT
  - SHEET-EMPTY

duration: 2min
completed: "2026-03-07"
---

# Phase 12 Plan 02: SheetPanel Component Summary

**Full-featured character sheet panel (view + edit) wired into AppLayout: SR5 attributes, derived stats, skills, and gear with authenticated avatar and per-section edit controls**

## Performance

- **Duration:** ~2 min
- **Started:** 2026-03-07T10:30:11Z
- **Completed:** 2026-03-07T10:31:55Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments
- SheetPanel.tsx with complete view and edit modes for all four sections (attributes, derived values, skills, gear)
- SR5 derived stat calculations (10 stats including limits, monitors, composure, initiative) computed at render time
- Attribute clamping in edit mode (ESS: 0–6, all others: 1–12), optional MAG/RES attributes rendered when present
- AppLayout wired: SheetPanel renders at z-index 10002 (above DossierModal at 10001) when isSheetOpen + sheetUserId

## Task Commits

Each task was committed atomically:

1. **Task 1: Create SheetPanel.tsx** - `b2105a1` (feat)
2. **Task 2: Wire SheetPanel into AppLayout** - `a1073da` (feat)

**Plan metadata:** (pending final commit)

## Files Created/Modified
- `src/components/sheet/SheetPanel.tsx` - Full character sheet panel component; exports SheetPanel; imports sheet.css component-locally
- `src/components/layout/AppLayout.tsx` - Added SheetPanel + useSheetStore imports and conditional render after DossierModal

## Decisions Made
- `sheet-panel--visible` applied unconditionally because AppLayout uses conditional render (`{isSheetOpen && sheetUserId && <SheetPanel>}`): component only mounts when open, so `--visible` fires the CSS translate(0) immediately on mount (slide-in effect). Matches VoicePeerPanel pattern.
- ATTR_ROWS handles BOD/AGI/REA/STR/WIL/LOG/INT/CHA/EDG in the 3-col grid; ESS is a separate cell below; MAG/RES rendered conditionally when defined.
- `deriveStats()` defined at module scope as pure function (no component state dependency).

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- Plan 03 (MemberPanel + StatusBar trigger buttons) can immediately call `useSheetStore().open(userId)` to open SheetPanel
- All CSS classes for external triggers (.member-sheet-btn, .status-sheet-btn) already defined in sheet.css (Plan 01)
- SheetPanel handles all states: loading, null/own (defaults), null/other (NO SHEET ON FILE.), and loaded data

---
*Phase: 12-sheet-panel*
*Completed: 2026-03-07*

## Self-Check: PASSED
- src/components/sheet/SheetPanel.tsx: EXISTS
- src/components/layout/AppLayout.tsx: EXISTS
- .planning/phases/12-sheet-panel/12-02-SUMMARY.md: EXISTS
- Commit b2105a1 (SheetPanel.tsx): EXISTS
- Commit a1073da (AppLayout wiring): EXISTS
