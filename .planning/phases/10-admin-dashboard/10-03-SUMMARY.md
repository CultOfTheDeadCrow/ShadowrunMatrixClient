---
phase: 10-admin-dashboard
plan: 03
subsystem: admin-ui
tags: [admin, synapse, users, zustand, react-portal, typescript]

# Dependency graph
requires:
  - phase: 10-01
    provides: synapseAdminFetch helper, AdminLayout scaffold, admin.css, BrowserRouter
  - phase: 10-02
    provides: RoomsPanel (wired in AdminLayout alongside UsersPanel)
provides:
  - src/admin/UsersPanel.tsx with user list and deactivate confirmation modal
  - auth-store.ts isAdmin flag (session-scoped, not persisted)
  - StatusBar [SYSOP] nav link visible only to confirmed server admins
affects:
  - 10-04-polish (admin UX complete)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - ReactDOM.createPortal for deactivate confirmation modal at document.body z-index 10002
    - Separate DeactivateButton component per row so each gets its own useGlitchHover(350) instance
    - isAdmin Zustand flag set in AdminLayout on successful server_version probe; read in StatusBar
    - next_token pagination: [LOAD MORE] button appends additional pages to users list
    - encodeURIComponent(userId) in deactivate URL path — Matrix user IDs contain @ and : chars
    - Local state update on deactivate success — no refetch needed; sets deactivated:true in-place

key-files:
  created:
    - src/admin/UsersPanel.tsx
  modified:
    - src/admin/AdminLayout.tsx
    - src/components/layout/StatusBar.tsx
    - src/stores/auth-store.ts
    - src/admin/admin.css

key-decisions:
  - "isAdmin Zustand flag added to auth-store (not persisted) — set in AdminLayout after server_version 200 response; re-verified each session on /admin mount"
  - "StatusBar reads isAdmin via useAuthStore selector; admin.css imported in StatusBar so .admin-nav-link styles load outside /admin route"
  - "Separate DeactivateButton sub-component so each table row gets independent useGlitchHover(350) instance — avoids combined-textContent glitch artifact"
  - "deactivate POST uses erase:false per plan — soft deactivation, preserves user data"
  - "ReactDOM.createPortal renders confirmation modal at document.body — consistent with Lightbox/Dossier z-index pattern (10002 > DossierModal 10001 > Lightbox 10000)"
  - "next_token pagination handled with [LOAD MORE] button — graceful path for rare >100 user case"

requirements-completed:
  - ADMIN-06
  - ADMIN-07

# Metrics
duration: 151sec
completed: 2026-02-24
---

# Phase 10 Plan 03: UsersPanel and Admin Nav Link Summary

**UsersPanel built with user list (5 columns), deactivate confirmation modal with irreversibility warning, and [SYSOP] nav link in StatusBar driven by isAdmin Zustand flag set after server admin verification**

## Performance

- **Duration:** ~151 sec
- **Started:** 2026-02-24T16:06:51Z
- **Completed:** 2026-02-24
- **Tasks:** 2 of 2 complete
- **Files modified:** 5

## Accomplishments

- Created `src/admin/UsersPanel.tsx` (265 lines) — full user list panel with deactivate confirmation
- Fetches `GET /_synapse/admin/v2/users?from=0&limit=100&guests=false` via synapseAdminFetch
- Table columns: USERNAME | DISPLAY NAME | JOINED | STATUS | ACTION
- Deactivated rows rendered at `opacity: 0.4` with `[DEACTIVATED]` status label
- Own user (getMatrixClient().getUserId()) has no [DEACTIVATE] button — prevents self-deactivation
- Confirmation modal via `ReactDOM.createPortal` at `document.body` z-index 10002
- Modal body: "Deactivate {userId}? This cannot be undone. The account will be permanently disabled."
- Modal warning line (admin-modal-warning): "// WARNING: This action is irreversible."
- POST `/_synapse/admin/v1/deactivate/${encodeURIComponent(userId)}` with `{ erase: false }`
- Local state update on success — marks user deactivated without refetch; error re-enables [CONFIRM]
- next_token pagination with [LOAD MORE] button — appends pages to user list
- Separate `DeactivateButton` sub-component — each table row gets its own `useGlitchHover(350)` instance
- `isAdmin: boolean` field added to `auth-store.ts` (default false, NOT in partialize)
- `setIsAdmin(v)` action added; `clearAuth()` resets isAdmin to false
- AdminLayout calls `useAuthStore.getState().setIsAdmin(true)` on successful 200 admin probe
- StatusBar reads `isAdmin` from auth-store via selector; renders `[SYSOP]` anchor link conditionally
- admin.css imported in StatusBar.tsx so `.admin-nav-link` styles load outside /admin route
- `.admin-nav-link` styles added to admin.css: dim (rgba 0.5) default, bright green with text-shadow on hover

## Task Commits

Each task was committed atomically:

1. **Task 1: Build UsersPanel with list and deactivate** - `7ab3ab0` (feat)
2. **Task 2: Wire UsersPanel into AdminLayout and add admin nav link to StatusBar** - `f627674` (feat)

## Files Created/Modified

- `src/admin/UsersPanel.tsx` — User list panel with deactivate confirmation modal (created, 265 lines)
- `src/admin/AdminLayout.tsx` — Imports and renders UsersPanel in users tab; calls setIsAdmin(true) on admin probe success
- `src/components/layout/StatusBar.tsx` — Reads isAdmin from auth-store; renders [SYSOP] link when true; imports admin.css
- `src/stores/auth-store.ts` — Adds isAdmin:boolean (false default, not persisted), setIsAdmin action, clears in clearAuth
- `src/admin/admin.css` — Adds .admin-nav-link and :hover styles for StatusBar SYSOP link

## isAdmin Zustand Flag Pattern

**Where set:** `AdminLayout.tsx` — on successful `/_synapse/admin/v1/server_version` 200 response:
```typescript
useAuthStore.getState().setIsAdmin(true)
```

**How StatusBar reads it:**
```typescript
const isAdmin = useAuthStore((s) => s.isAdmin)
// ...
{isAdmin && <a href="/admin" className="admin-nav-link">[SYSOP]</a>}
```

**Not persisted:** `isAdmin` is excluded from `partialize` — starts as `false` each page load. Re-verified on each `/admin` mount via server_version probe. This ensures the flag reflects the actual server state, not stale localStorage.

## User List Pagination Handling

The `/_synapse/admin/v2/users` response includes `next_token?: string`. UsersPanel handles this:
- First page: `?from=0&limit=100&guests=false`
- Subsequent pages: `?from=${encodeURIComponent(nextToken)}&limit=100&guests=false`
- `[LOAD MORE]` button shown only when `nextToken` is non-null
- Each page is appended to the existing list (not replaced)

For the expected RPG group (<100 users) this path is unlikely to trigger, but handled gracefully.

## Deactivate API Endpoint

- **Endpoint:** `/_synapse/admin/v1/deactivate/${encodeURIComponent(userId)}`
- **Method:** POST
- **Body:** `{ erase: false }` — soft deactivation, preserves user message history
- `encodeURIComponent` required because Matrix user IDs contain `@` and `:` characters

## StatusBar Layout for [SYSOP] Link

The `[SYSOP]` link is inserted as the first element inside `.status-bar-right`, before the `[CRT ON/OFF]` button. It uses `margin-right: 0.5rem` for spacing. The dim default color (`rgba(0, 255, 65, 0.5)`) keeps it present but unobtrusive — invisible to non-admins entirely.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] RoomsPanel import collision resolved**
- **Found during:** Task 2 (linter auto-added RoomsPanel import before file existed)
- **Issue:** A linter/formatter injected `import { RoomsPanel } from './RoomsPanel'` into AdminLayout.tsx. Since 10-02 had already been executed before 10-03 (despite STATE.md indicating 10-02 was next), RoomsPanel.tsx exists on disk.
- **Fix:** Allowed the linter's auto-import to stand since RoomsPanel.tsx was found to exist (10-02 had run). AdminLayout correctly renders `<RoomsPanel />` for rooms tab and `<UsersPanel />` for users tab.
- **Files modified:** `src/admin/AdminLayout.tsx` (linter auto-corrected)
- **Commit:** included in f627674

---

**Total deviations:** 1 auto-resolved (Rule 3 — linter import collision; resolved favorably since RoomsPanel existed)
**Impact on plan:** None — final state is cleaner than planned (both panels fully wired).

## Issues Encountered

None — TypeScript compiled clean with zero errors on both task verifications.

---

*Phase: 10-admin-dashboard*
*Completed: 2026-02-24*

## Self-Check: PASSED

- FOUND: src/admin/UsersPanel.tsx
- FOUND: src/admin/AdminLayout.tsx
- FOUND: src/components/layout/StatusBar.tsx
- FOUND: src/stores/auth-store.ts
- FOUND: src/admin/admin.css
- FOUND: .planning/phases/10-admin-dashboard/10-03-SUMMARY.md
- FOUND commit: 7ab3ab0 (feat(10-03): create UsersPanel with user list and deactivate confirmation modal)
- FOUND commit: f627674 (feat(10-03): wire UsersPanel into AdminLayout and add admin nav link to StatusBar)
