---
phase: 13-cross-user-gm-access
plan: "01"
subsystem: auth + character sheet
tags: [gm-access, auth-store, sheet-panel, power-level]
dependency_graph:
  requires: [phase-12-sheet-panel]
  provides: [gm-edit-access, isGm-flag, checkGm-derivation]
  affects: [src/stores/auth-store.ts, src/App.tsx, src/components/sheet/SheetPanel.tsx]
tech_stack:
  added: []
  patterns: [zustand-selector, power-level-check, isAdmin-pattern-mirror]
key_files:
  created: []
  modified:
    - src/stores/auth-store.ts
    - src/App.tsx
    - src/components/sheet/SheetPanel.tsx
decisions:
  - "isGm derives from Matrix power level >=50 in any joined room — no new roles system"
  - "isGm not persisted (follows isAdmin pattern) — re-derived each login session"
  - "checkGm called in post-sync useEffect alongside loadRooms — single effect, both data-loading concerns"
  - "[EDIT] label unchanged for GM — no visual distinction between owner edit and GM edit per user decision"
metrics:
  duration: 78 sec
  completed: "2026-03-07"
  tasks: 2
  files: 3
---

# Phase 13 Plan 01: GM Access for Character Sheets Summary

GM status detection added to auth-store via Matrix power level check (>=50 in any joined room), wired into post-sync App.tsx startup, and SheetPanel expanded to allow GMs to edit any runner's sheet.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Extend auth-store with isGm, setIsGm, checkGm, clearAuth reset | f8e53c0 | src/stores/auth-store.ts |
| 2 | Wire checkGm in App.tsx and expand SheetPanel edit gate | 8275644 | src/App.tsx, src/components/sheet/SheetPanel.tsx |

## What Was Built

**auth-store.ts:**
- `isGm: boolean` added to `AuthState` interface (not persisted — follows isAdmin pattern)
- `setIsGm(v: boolean)` setter
- `checkGm(client: MatrixClient)` — iterates joined rooms, checks `member.powerLevel >= 50`
- `isGm: false` added to `clearAuth()` to prevent cross-session GM bleed

**App.tsx:**
- `checkGm(client)` called in post-sync `useEffect` alongside `loadRooms(client)`
- `checkGm` added to the effect dependency array

**SheetPanel.tsx:**
- `useAuthStore` import added
- `isGm = useAuthStore((s) => s.isGm)` selector derived
- `[EDIT]` gate: `isOwn` expanded to `(isOwn || isGm)`
- "NO SHEET ON FILE" condition: `!isOwn` expanded to `!isOwn && !isGm`
- Sheet body render condition: `(sheet !== null || isOwn)` expanded to `(sheet !== null || isOwn || isGm)`

## Decisions Made

- GM status derives from Matrix power levels — no new roles or permissions system required
- `isGm` intentionally not persisted (same as `isAdmin`) — re-derived each session at sync
- `checkGm` runs in same post-sync useEffect as `loadRooms` — both are data-loading concerns triggered by the same sync gate
- [EDIT] button label unchanged between owner and GM — no "GM EDIT" visual distinction per user decision

## Deviations from Plan

None — plan executed exactly as written. Task 1 (auth-store) was partially pre-applied in the working tree; committed as-is after TypeScript verification.

## Verification

- TypeScript: compiles with no errors (`npx tsc --noEmit`)
- Production build: succeeds (`npm run build`) — chunk size advisory is pre-existing Matrix SDK WASM issue

## Self-Check: PASSED

Files exist:
- src/stores/auth-store.ts: FOUND
- src/App.tsx: FOUND
- src/components/sheet/SheetPanel.tsx: FOUND

Commits:
- f8e53c0: FOUND
- 8275644: FOUND
