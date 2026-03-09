---
phase: 14-dice-roll-system
plan: 01
subsystem: ui
tags: [shadowrun, dice, typescript, pure-functions]

requires:
  - phase: 11-sheet-backend-service
    provides: SheetAttributes interface from src/lib/sheets/api.ts
  - phase: 12-sheet-panel
    provides: private deriveStats implementation in SheetPanel.tsx (source to move)
provides:
  - src/lib/dice/sr5.ts with all 9 pure SR5 math exports
  - DerivedStats interface, LimitType type
  - deriveStats, limitTypeForAttr, rollPool, countHits, isGlitch, isCritGlitch, applyLimit
affects:
  - 14-02 (DiceRollDialog depends on these exports)
  - 14-03 (SheetPanel wiring depends on limitTypeForAttr)

tech-stack:
  added: []
  patterns:
    - Pure TypeScript math module (no React/DOM) in src/lib/dice/ — can be unit tested in isolation
    - Move-and-import refactor: extract private function to shared module, update call site to import

key-files:
  created:
    - src/lib/dice/sr5.ts
  modified:
    - src/components/sheet/SheetPanel.tsx

key-decisions:
  - "sr5.ts has zero React dependency — pure TypeScript only; enables future unit testing without jsdom"
  - "Glitch threshold: ones > Math.floor(pool/2) (strict greater-than, SR5 rules)"
  - "Evaluation order documented in comment: countHits → isGlitch → isCritGlitch → applyLimit (limit applied last)"
  - "limitTypeForAttr returns null for EDG/ESS/MAG/RES — no limit cap for those attributes"

patterns-established:
  - "Pure math library pattern: src/lib/dice/sr5.ts exports only functions and types, no side effects"
  - "Move-and-import: extract private utility from component into shared lib, update single call site"

requirements-completed: [DICE-01, DICE-02]

duration: 2min
completed: 2026-03-07
---

# Phase 14 Plan 01: SR5 Dice Math Library Summary

**Pure SR5 dice math library extracted from SheetPanel into src/lib/dice/sr5.ts with rollPool, countHits, isGlitch, isCritGlitch, applyLimit, limitTypeForAttr, and deriveStats**

## Performance

- **Duration:** ~2 min
- **Started:** 2026-03-07T20:38:01Z
- **Completed:** 2026-03-07T20:39:12Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments
- Created `src/lib/dice/sr5.ts` with all 9 exports required by Plans 02 and 03
- Moved `deriveStats` from private SheetPanel function to exported library function, maintaining identical math
- Updated `SheetPanel.tsx` to import `deriveStats` from the new location; removed private copy
- Zero TypeScript errors; production build succeeds

## Task Commits

Each task was committed atomically:

1. **Task 1: Create src/lib/dice/sr5.ts** - `bb347fd` (feat)
2. **Task 2: Update SheetPanel.tsx — import deriveStats from sr5.ts** - `ce8ba57` (feat)

**Plan metadata:** _(final docs commit — see below)_

## Files Created/Modified
- `src/lib/dice/sr5.ts` — New pure SR5 math library: DerivedStats, LimitType, deriveStats, limitTypeForAttr, rollPool, countHits, isGlitch, isCritGlitch, applyLimit
- `src/components/sheet/SheetPanel.tsx` — Added import, removed private deriveStats definition (net -55 lines)

## Decisions Made
- sr5.ts imports only SheetAttributes from api.ts — no React, no DOM, completely side-effect-free
- Glitch uses strict greater-than (`ones > Math.floor(pool / 2)`) matching SR5 5e rules precisely
- Evaluation order comment in file: countHits → isGlitch → isCritGlitch → applyLimit (limit applied last to raw hits)
- limitTypeForAttr returns null for EDG, ESS, MAG, RES (no limit cap for those attributes)

## Deviations from Plan

None — plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None — no external service configuration required.

## Next Phase Readiness
- All 9 exports available for Plan 02 (DiceRollDialog) and Plan 03 (SheetPanel wiring)
- SheetPanel continues to render derived values correctly via imported deriveStats
- No blockers

## Self-Check: PASSED

- `src/lib/dice/sr5.ts` — FOUND
- `src/components/sheet/SheetPanel.tsx` — FOUND (updated)
- Commit `bb347fd` — FOUND (Task 1)
- Commit `ce8ba57` — FOUND (Task 2)
- Commit `fb7e1ce` — FOUND (docs/metadata)
- TypeScript compile: PASSED (zero errors)
- Production build: PASSED

---
*Phase: 14-dice-roll-system*
*Completed: 2026-03-07*
