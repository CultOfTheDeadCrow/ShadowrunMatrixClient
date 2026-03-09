---
phase: 14-dice-roll-system
plan: 02
subsystem: ui
tags: [shadowrun, dice, react, portal, css, matrix]

requires:
  - phase: 14-01
    provides: rollPool, countHits, isGlitch, isCritGlitch, applyLimit, limitTypeForAttr, deriveStats from src/lib/dice/sr5.ts
  - phase: 09-runner-dossier
    provides: ReactDOM.createPortal pattern from DossierModal.tsx
  - phase: 12-sheet-panel
    provides: SheetAttributes, SheetSkill interfaces from src/lib/sheets/api.ts

provides:
  - src/components/dice/DiceRollDialog.tsx — ReactDOM portal modal with SR5 pool builder UI
  - src/styles/dice.css — cyberpunk dialog styling at z-index 10003

affects:
  - 14-03 (SheetPanel wiring mounts DiceRollDialog on skill row click)

tech-stack:
  added: []
  patterns:
    - ReactDOM.createPortal for z-index isolation (above SheetPanel at 10002)
    - Component-local CSS import (dice.css in DiceRollDialog.tsx)
    - Per-button useGlitchHover instances to avoid combined-textContent glitch artifact
    - Direct client.sendEvent() bypassing message-store optimistic/dedup logic

key-files:
  created:
    - src/components/dice/DiceRollDialog.tsx
    - src/styles/dice.css
  modified: []

key-decisions:
  - "DiceRollDialog uses ReactDOM.createPortal at z-index 10003 — above SheetPanel (10002), dossier (10001), lightbox (10000)"
  - "Evaluation order in handleRoll: countHits → isGlitch → isCritGlitch → applyLimit (limit applied to raw hits last)"
  - "Direct client.sendEvent() for roll results — bypasses message-store optimistic/dedup logic which is correct for dice rolls"
  - "Pool floored at 1 via Math.max(1, basePool + modifier) — negative modifiers cannot reduce below 1 die"
  - "Separate glitch/no-channel/rolling button states — disabled label changes per state for clear UX"

metrics:
  duration: ~31 sec (verification pass; files pre-committed)
  completed: 2026-03-07
  tasks: 2
  files_created: 2
  files_modified: 0

requirements-completed:
  - DICE-03
  - DICE-04
  - DICE-05
---

# Phase 14 Plan 02: DiceRollDialog Portal Modal Summary

**ReactDOM portal modal DiceRollDialog.tsx with SR5 pool builder UI and dice.css cyberpunk styling, posting compact roll results directly to active Matrix room via client.sendEvent()**

## Performance

- **Duration:** ~31 sec (files were pre-committed; this session verified completeness)
- **Completed:** 2026-03-07T21:10:00Z
- **Tasks:** 2
- **Files created:** 2

## Accomplishments

- Created `src/styles/dice.css` — full cyberpunk palette at z-index 10003 with all required CSS classes: `.dice-overlay`, `.dice-panel`, `.dice-header`, `.dice-close-btn`, `.dice-body`, `.dice-row`, `.dice-label`, `.dice-value`, `.dice-total`, `.dice-limit-row`, `.dice-modifier-row`, `.dice-modifier-btn`, `.dice-modifier-input`, `.dice-divider`, `.dice-footer`, `.dice-btn`, `.dice-btn--roll`, `.dice-btn--cancel`, `.dice-no-channel`
- Created `src/components/dice/DiceRollDialog.tsx` — ReactDOM portal modal exporting `DiceRollDialog` and `DiceRollDialogProps`; pool builder with skill row, base pool display, modifier +/- spinner, total dice, limit row; handleRoll follows evaluation order countHits → isGlitch → isCritGlitch → applyLimit; posts formatted one-liner to active room
- Zero TypeScript errors; production build succeeds

## Task Commits

Each task was committed atomically:

1. **Task 1: Create src/styles/dice.css** - `73d9b51` (feat)
2. **Task 2: Create src/components/dice/DiceRollDialog.tsx** - `00eba85` (feat)

## Files Created/Modified

- `src/styles/dice.css` — Cyberpunk dialog styling: backdrop at z-index 10003, 400px panel, modifier spinner, all button states
- `src/components/dice/DiceRollDialog.tsx` — Portal modal: pool builder UI, SR5 dice math integration, Matrix sendEvent posting, Escape/backdrop-click close

## Decisions Made

- DiceRollDialog renders as ReactDOM portal into `document.body` at z-index 10003 — above SheetPanel (10002), above DossierModal (10001)
- Evaluation order in `handleRoll`: `countHits` → `isGlitch` → `isCritGlitch` → `applyLimit` — limit caps raw hits, not the other way
- `client.sendEvent()` called directly, not via message-store — roll results are events, not optimistic UI messages
- Pool is `Math.max(1, basePool + modifier)` — modifier can be arbitrarily negative, floor at 1
- Two separate `useGlitchHover(350)` instances (`glitchRoll` and `glitchCancel`) per Phase 08-03 per-button pattern

## Deviations from Plan

None — plan executed exactly as written. Both artifact files matched all `must_haves` truths:
- Portal at z-index 10003
- Modifier spinner with floor at 1
- Limit type inferred from linked_attr
- Correct result format for all 4 cases (normal/glitch/crit-glitch/zero-hits)
- [ROLL] disabled with `[NO ACTIVE CHANNEL]` label when activeRoomId is null
- Escape key and backdrop click both close dialog

## Issues Encountered

None.

## User Setup Required

None.

## Next Phase Readiness

- Plan 03 (SheetPanel wiring): `DiceRollDialog` and `DiceRollDialogProps` are exported and ready to be mounted in SheetPanel on skill row click
- `getMatrixClient()` pattern already used for sendEvent — no new auth setup needed
- No blockers

## Self-Check: PASSED

- `src/styles/dice.css` — FOUND
- `src/components/dice/DiceRollDialog.tsx` — FOUND
- Commit `73d9b51` — FOUND (Task 1: dice.css)
- Commit `00eba85` — FOUND (Task 2: DiceRollDialog.tsx)
- TypeScript compile: PASSED (zero errors)
- Production build: PASSED

---
*Phase: 14-dice-roll-system*
*Completed: 2026-03-07*
