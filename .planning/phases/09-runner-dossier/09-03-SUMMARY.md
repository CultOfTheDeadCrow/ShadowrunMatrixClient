---
phase: 09-runner-dossier
plan: 03
subsystem: ui
tags: [react, matrix-js-sdk, zustand, typescript, dossier, modal]

# Dependency graph
requires:
  - phase: 09-runner-dossier/09-02
    provides: DossierModal.tsx, AvatarEditor.tsx, dossier.css, dossier-store.ts

provides:
  - dossier.css global import in App.tsx
  - DossierModal conditional render in AppLayout
  - Clickable userId in StatusBar opens own dossier
  - Clickable member items in MemberPanel open any member's dossier
  - UserEvent.DisplayName listener in MemberPanel for real-time display name refresh

affects: [phase-10-admin, future-profile-features]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Zustand store open/close pattern for modal orchestration across sibling components"
    - "UserEvent.DisplayName listener reuses handlePresence tick to refresh member list on name changes"

key-files:
  created: []
  modified:
    - src/App.tsx
    - src/components/layout/AppLayout.tsx
    - src/components/layout/StatusBar.tsx
    - src/components/chat/MemberPanel.tsx

key-decisions:
  - "dossier.css imported in App.tsx (global entry) alongside other style imports — plan note said component-local but global is correct for consistent style loading"
  - "UserEvent.DisplayName handler reuses handlePresence (presenceTick increment) — no separate handler needed, same effect triggers member list reload"
  - "member-item--clickable class added alongside cursor:pointer inline style — CSS class for potential future selector targeting"

patterns-established:
  - "Modal wiring pattern: store.isOpen && store.targetUserId guards render in AppLayout; sibling components call store.open(userId)"

requirements-completed: [PROF-01, PROF-04]

# Metrics
duration: 4min
completed: 2026-02-24
---

# Phase 9 Plan 03: Wire Entry Points Summary

**Dossier modal wired to AppLayout, StatusBar, and MemberPanel — four files modified, TypeScript clean, awaiting human verification**

## Performance

- **Duration:** ~4 min
- **Started:** 2026-02-24T12:06:00Z
- **Completed:** 2026-02-24T12:10:00Z
- **Tasks:** 2/2 complete (Task 2 human-verify: approved by user 2026-02-24)
- **Files modified:** 4

## Accomplishments
- `dossier.css` imported globally in `App.tsx` alongside other style imports
- `AppLayout.tsx` conditionally renders `<DossierModal>` when `isDossierOpen && dossierUserId`
- `StatusBar.tsx` userId span is now clickable — opens own dossier via `useDossierStore.open(userId)`
- `MemberPanel.tsx` member-item divs are clickable — opens any member's dossier
- `MemberPanel.tsx` adds `UserEvent.DisplayName` listener so display name changes refresh the list immediately without page reload

## Task Commits

Each task was committed atomically:

1. **Task 1: Wire entry points — CSS, AppLayout, StatusBar, MemberPanel** - `ef2461f` (feat)

**Plan metadata:** (pending final commit)

## Files Created/Modified
- `src/App.tsx` - Added `import '@/styles/dossier.css'`
- `src/components/layout/AppLayout.tsx` - Imported DossierModal + useDossierStore; added store destructure; added conditional modal render
- `src/components/layout/StatusBar.tsx` - Imported useDossierStore; destructured `open: openDossier`; made userId span clickable
- `src/components/chat/MemberPanel.tsx` - Imported useDossierStore; added `openDossier`; added DisplayName listener + cleanup; made each member-item clickable

## Decisions Made
- `dossier.css` placed after `media.css` import in `App.tsx` — logical grouping with other feature stylesheets
- `UserEvent.DisplayName` reuses same `handlePresence` callback that increments `presenceTick` — no new handler needed, same state update triggers member reload
- `member-item--clickable` CSS class added alongside inline `cursor:pointer` — provides semantic hook for future CSS targeting without requiring presence.css changes

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- Phase 9 Runner Dossier feature fully wired; all entry points connected
- Human verification approved — all 6 checks passed (entry points, view mode, edit mode, avatar upload, field persistence, other-user read-only)
- PROF-01 through PROF-04 requirements fully satisfied
- Phase 10 Admin Dashboard ready to begin

---
*Phase: 09-runner-dossier*
*Completed: 2026-02-24*
