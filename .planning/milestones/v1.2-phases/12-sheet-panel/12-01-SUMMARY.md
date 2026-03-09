---
phase: 12-sheet-panel
plan: "01"
subsystem: ui
tags: [zustand, css, character-sheet, panel, store]

requires:
  - phase: 11-sheet-backend-service
    provides: "fetchSheet/saveSheet API functions and CharacterSheet TypeScript interfaces in src/lib/sheets/api.ts"

provides:
  - "useSheetStore Zustand store with open/close panel state and per-user sheet data cache"
  - "sheet.css with full sheet panel layout, section styles, edit form inputs, and external trigger buttons"

affects:
  - 12-02 (SheetPanel component builds against this store and imports sheet.css)
  - 12-03 (MemberPanel and StatusBar use .member-sheet-btn and .status-sheet-btn classes)

tech-stack:
  added: []
  patterns:
    - "Per-user data cache with undefined=not-fetched / null=404 / T=loaded semantics"
    - "Auto-load on panel open: open() calls loadSheet() only when cache entry is undefined"
    - "Cache preservation on close: close() clears isOpen but not sheetsByUserId"
    - "saveSheet re-throws after updating error state — component shows inline error"
    - "Component-local CSS import pattern (like dossier.css in DossierModal.tsx)"

key-files:
  created:
    - src/stores/sheet-store.ts
    - src/styles/sheet.css
  modified: []

key-decisions:
  - "useSheetStore models dossier-store pattern extended with per-user data cache maps"
  - "Cache semantics: undefined=not fetched, null=404 (no sheet on file), CharacterSheet=loaded data"
  - "open() auto-loads only when sheetsByUserId[userId] === undefined — undefined check prevents re-fetch on reopen"
  - "close() preserves cache for fast reopen without network round-trip"
  - "saveSheet() re-throws after setting error state — component owns inline error display"
  - "sheet.css z-index: 10002 (above DossierModal portal at 10001, Lightbox at 10000, glitch-flash at 9999)"
  - "sheet.css imported component-local in SheetPanel.tsx (not App.tsx global entry)"

patterns-established:
  - "Per-user loading/error/data triple-state maps for async panel data"

requirements-completed:
  - SHEET-01
  - SHEET-STORE

duration: 2min
completed: "2026-03-07"
---

# Phase 12 Plan 01: Sheet Store and CSS Foundation Summary

**Zustand sheet store with undefined/null/data three-state per-user cache and complete CSS panel layout at z-index 10002**

## Performance

- **Duration:** ~2 min
- **Started:** 2026-03-07T11:07:08Z
- **Completed:** 2026-03-07T11:09:25Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments
- useSheetStore with auto-load on open, cache preservation on close, loadSheet/saveSheet async actions
- sheet.css with full panel, header, all section types (attributes, derived, skills, gear), edit-mode inputs, and external trigger buttons for Plan 03 integration

## Task Commits

Each task was committed atomically:

1. **Task 1: Create sheet-store.ts** - `86669d1` (feat)
2. **Task 2: Create sheet.css** - `d446b54` (feat)

**Plan metadata:** (pending final commit)

## Files Created/Modified
- `src/stores/sheet-store.ts` - Zustand store for sheet panel state and per-user data cache; exports useSheetStore
- `src/styles/sheet.css` - Full sheet panel CSS including all layout, section, input, and external-trigger classes

## Decisions Made
- Cache semantics: `undefined` = not yet fetched, `null` = fetched + 404 (no sheet on file), `CharacterSheet` = loaded. Mirrors how undefined/null distinguish "never tried" vs "tried and empty" — critical for the auto-load-on-open logic.
- `open()` auto-loads only when `sheetsByUserId[userId] === undefined` (strict equality). If null (404) or loaded data, skip fetch.
- `close()` clears `isOpen` and `targetUserId` but does NOT clear `sheetsByUserId`. Cache is retained for reopen.
- `saveSheet()` re-throws after setting error state — component controls inline error display, not the store.
- `sheet.css` at z-index 10002, one step above DossierModal portal at 10001.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- Plan 02 (SheetPanel component) can build against useSheetStore and import sheet.css immediately
- All CSS classes Plan 02 needs are defined: .sheet-panel, .sheet-panel--visible, .sheet-header, .sheet-section, .sheet-attr-grid, .sheet-skill-row, .sheet-gear-row
- External trigger classes (.member-sheet-btn, .status-sheet-btn) ready for Plan 03 MemberPanel and StatusBar wiring

---
*Phase: 12-sheet-panel*
*Completed: 2026-03-07*

## Self-Check: PASSED
- src/stores/sheet-store.ts: EXISTS
- src/styles/sheet.css: EXISTS
- .planning/phases/12-sheet-panel/12-01-SUMMARY.md: EXISTS
- Commit 86669d1 (sheet-store.ts): EXISTS
- Commit d446b54 (sheet.css): EXISTS
