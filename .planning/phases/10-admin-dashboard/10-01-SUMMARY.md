---
phase: 10-admin-dashboard
plan: 01
subsystem: ui
tags: [react-router, admin, synapse, cors, typescript]

# Dependency graph
requires:
  - phase: 09-runner-dossier
    provides: AppLayout, auth-store with isAuthenticated, useGlitchHover hook
  - phase: 01-foundation
    provides: Matrix client singleton (getMatrixClient, getHomeserverUrl, getAccessToken)
provides:
  - react-router@^7 installed as unified package
  - src/admin/adminApi.ts with synapseAdminFetch() targeting /_synapse/admin/* prefix
  - src/admin/AdminLayout.tsx with admin auth guard (server_version probe) and tab scaffold
  - src/admin/admin.css with full terminal cyberpunk theme
  - App.tsx wrapped in BrowserRouter + Routes with /admin/* and /* split
affects:
  - 10-02-rooms-panel
  - 10-03-users-panel

# Tech tracking
tech-stack:
  added:
    - react-router@^7.13.1 (unified package — NOT react-router-dom)
  patterns:
    - BrowserRouter at App root; existing conditional render extracted to AppRoot component
    - Admin auth guard: synapseAdminFetch probe at mount → 200 = admin; 403/error = navigate('/', replace:true)
    - Raw fetch() for Synapse Admin API (not client.http.authedRequest — wrong path prefix)
    - Admin CSS custom properties: --bg-primary, --terminal-green, --font-mono

key-files:
  created:
    - src/admin/adminApi.ts
    - src/admin/AdminLayout.tsx
    - src/admin/admin.css
  modified:
    - src/App.tsx
    - package.json
    - package-lock.json

key-decisions:
  - "react-router@^7 (unified package) used instead of react-router-dom@^6 — single import for BrowserRouter, Routes, Route, useNavigate"
  - "Existing App conditional render extracted to AppRoot component, wrapped in BrowserRouter at top level — minimal change to existing logic"
  - "Admin auth guard uses raw synapseAdminFetch probe to /_synapse/admin/v1/server_version (not SDK getWhoAmI) — correctly targets admin prefix and confirms admin role via 403 response"
  - "AdminLayout returns null while checking — no flash of content before redirect for non-admins"
  - "admin.css co-located in src/admin/ (not src/styles/) — imported in AdminLayout.tsx, not App.tsx global entry"
  - "CSS custom properties used: --bg-primary (#0a0a0a fallback), --terminal-green (#00ff41 fallback), --font-mono (Courier New fallback)"
  - "glitchBack applied to [BACK TO MATRIX] anchor via useGlitchHover(350) spread — consistent with interactive element pattern"

patterns-established:
  - "synapseAdminFetch(): raw fetch with Bearer token for all /_synapse/admin/* calls — never use SDK authedRequest for admin routes"
  - "Admin route split: /admin/* -> AdminLayout, /* -> AppRoot — /admin must be before catch-all in Routes"
  - "Admin auth guard pattern: probe server_version, setIsAdmin(true)/setChecking(false) on 200, navigate replace on 403"

requirements-completed:
  - ADMIN-01
  - ADMIN-02

# Metrics
duration: 2min
completed: 2026-02-24
---

# Phase 10 Plan 01: Admin Dashboard Foundation Summary

**React Router v7 installed, synapseAdminFetch helper created, BrowserRouter wired into App, and AdminLayout auth guard built with SYSOP CONSOLE tab scaffold — paused at CORS verification checkpoint**

## Performance

- **Duration:** ~2 min
- **Started:** 2026-02-24T12:49:55Z
- **Completed:** 2026-02-24T12:51:52Z (checkpoint)
- **Tasks:** 2 of 3 complete (Task 3 is human-verify checkpoint)
- **Files modified:** 6

## Accomplishments
- Installed react-router@^7 (unified package) — BrowserRouter, Routes, Route, useNavigate all from 'react-router'
- Created synapseAdminFetch() helper targeting /_synapse/admin/* with Bearer token auth
- Wrapped App.tsx in BrowserRouter + Routes with /admin/* route before catch-all /* route
- AdminLayout auth guard: probes server_version endpoint, redirects non-admins silently to /
- SYSOP CONSOLE header with [ROOMS] and [USERS] tab scaffold, glitch hover on back link
- Full admin.css terminal theme with tables, modals, buttons, inputs, badges

## Task Commits

Each task was committed atomically:

1. **Task 1: Install react-router@^7 and create adminApi.ts helper** - `2143201` (feat)
2. **Task 2: Wire BrowserRouter into App.tsx and create AdminLayout with auth guard** - `b1084a5` (feat)
3. **Task 3: CORS and routing verification checkpoint** - awaiting human approval

## Files Created/Modified
- `src/admin/adminApi.ts` - synapseAdminFetch() raw fetch helper for Synapse Admin API
- `src/admin/AdminLayout.tsx` - Admin console route with auth guard, tab scaffold, SYSOP CONSOLE header
- `src/admin/admin.css` - Terminal cyberpunk theme for admin console (tables, modals, buttons, badges)
- `src/App.tsx` - Wrapped in BrowserRouter; existing logic extracted to AppRoot; /admin/* route added
- `package.json` - react-router@^7.13.1 added to dependencies
- `package-lock.json` - Updated lockfile

## Decisions Made
- react-router@^7 unified package used (not react-router-dom) — per plan and STATE.md critical patterns
- Existing App conditional render extracted to AppRoot component inside BrowserRouter wrapper — minimal change, existing behavior preserved exactly
- Admin auth guard uses synapseAdminFetch probe to /_synapse/admin/v1/server_version — correctly tests admin access at the right prefix before any panel UI loads
- AdminLayout returns null while checking — silent redirect, no flash of content before redirect
- admin.css co-located in src/admin/ and imported locally in AdminLayout.tsx (not global App.tsx entry)
- CSS custom properties match app palette: --bg-primary, --terminal-green, --font-mono with hardcoded fallbacks

## Deviations from Plan

None — plan executed exactly as written.

## Issues Encountered

None — TypeScript compiled clean with zero errors.

## CORS Verification Status

**PENDING HUMAN VERIFICATION** (Task 3 checkpoint)

The plan requires human CORS verification before panel work begins (Plans 10-02 and 10-03). Key CORS concern documented in STATE.md:
- Synapse CORS covers `/_matrix/*` but NOT `/_synapse/*` by default
- If CORS is missing for `/_synapse/*`, every Admin API call will silently fail with a CORS error in the browser
- Human must navigate to /admin, open DevTools Network tab, verify the server_version request succeeds with JSON (not CORS error)

## Next Phase Readiness
- react-router@^7 installed — Plans 10-02 and 10-03 can use useNavigate, Link, useParams
- synapseAdminFetch() ready for RoomsPanel and UsersPanel to use
- AdminLayout tab scaffold ready — replace placeholder divs with RoomsPanel/UsersPanel imports
- admin.css provides all shared classes panels will need (admin-table, admin-btn, admin-modal-*, admin-type-*)
- CORS must be confirmed working (Task 3 checkpoint) before Plans 10-02 and 10-03 begin

---
*Phase: 10-admin-dashboard*
*Completed: 2026-02-24*

## Self-Check: PASSED

- FOUND: src/admin/adminApi.ts
- FOUND: src/admin/AdminLayout.tsx
- FOUND: src/admin/admin.css
- FOUND: src/App.tsx (modified)
- FOUND: .planning/phases/10-admin-dashboard/10-01-SUMMARY.md
- FOUND commit: 2143201 (feat(10-01): install react-router@^7 and create synapseAdminFetch helper)
- FOUND commit: b1084a5 (feat(10-01): wire BrowserRouter into App.tsx and create AdminLayout with auth guard)
