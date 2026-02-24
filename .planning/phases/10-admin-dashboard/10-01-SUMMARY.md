---
phase: 10-admin-dashboard
plan: 01
subsystem: ui
tags: [react-router, admin, synapse, cors, typescript]

# Dependency graph
requires:
  - phase: 09-runner-dossier
    provides: AppLayout, auth-store with isAuthenticated and accessToken/homeserverUrl, useGlitchHover hook
  - phase: 01-foundation
    provides: Zustand auth-store (useAuthStore) with persisted credentials
provides:
  - react-router@^7 installed as unified package
  - src/admin/adminApi.ts with synapseAdminFetch() targeting /_synapse/admin/* prefix
  - src/admin/AdminLayout.tsx with admin auth guard (server_version probe) and tab scaffold
  - src/admin/admin.css with full terminal cyberpunk theme
  - App.tsx wrapped in BrowserRouter + Routes with /admin/* and /* split
  - CORS confirmed working for /_synapse/admin/* before panel work begins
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
    - synapseAdminFetch reads from useAuthStore.getState() directly (not getMatrixClient()) — works on fresh page load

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
  - "synapseAdminFetch uses useAuthStore.getState() for credentials instead of getMatrixClient() — auth-store is persisted and available on fresh page load before Matrix client initializes"

patterns-established:
  - "synapseAdminFetch(): raw fetch with Bearer token for all /_synapse/admin/* calls — reads from auth-store not Matrix client"
  - "Admin route split: /admin/* -> AdminLayout, /* -> AppRoot — /admin must be before catch-all in Routes"
  - "Admin auth guard pattern: probe server_version, setIsAdmin(true)/setChecking(false) on 200, navigate replace on 403"

requirements-completed:
  - ADMIN-01
  - ADMIN-02

# Metrics
duration: 5min
completed: 2026-02-24
---

# Phase 10 Plan 01: Admin Dashboard Foundation Summary

**React Router v7 installed, synapseAdminFetch helper created with auth-store credentials, BrowserRouter wired into App, AdminLayout auth guard built — CORS verified working for /_synapse/admin/***

## Performance

- **Duration:** ~5 min (including checkpoint verification)
- **Started:** 2026-02-24T12:49:55Z
- **Completed:** 2026-02-24 (checkpoint approved)
- **Tasks:** 3 of 3 complete
- **Files modified:** 6

## Accomplishments
- Installed react-router@^7 (unified package) — BrowserRouter, Routes, Route, useNavigate all from 'react-router'
- Created synapseAdminFetch() helper targeting /_synapse/admin/* with Bearer token from auth-store
- Wrapped App.tsx in BrowserRouter + Routes with /admin/* route before catch-all /* route
- AdminLayout auth guard: probes server_version endpoint, redirects non-admins silently to /
- SYSOP CONSOLE header with [ROOMS] and [USERS] tab scaffold, glitch hover on back link
- Full admin.css terminal theme with tables, modals, buttons, inputs, badges
- CORS verified working for /_synapse/admin/* (human checkpoint approved)

## Task Commits

Each task was committed atomically:

1. **Task 1: Install react-router@^7 and create adminApi.ts helper** - `2143201` (feat)
2. **Task 2: Wire BrowserRouter into App.tsx and create AdminLayout with auth guard** - `b1084a5` (feat)
3. **Task 3: CORS and routing verification checkpoint** - human approved (no code commit — verification only)

**Deviation fix:** `40af184` (fix: use auth-store credentials in synapseAdminFetch instead of matrix client)

## Files Created/Modified
- `src/admin/adminApi.ts` - synapseAdminFetch() raw fetch helper for Synapse Admin API (reads from auth-store)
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
- synapseAdminFetch reads credentials from useAuthStore.getState() (not getMatrixClient()) — auth-store is Zustand persisted, available on fresh page load

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] synapseAdminFetch switched from getMatrixClient() to auth-store credentials**
- **Found during:** Task 1 post-commit (identified before CORS verification)
- **Issue:** Plan specified `getMatrixClient()` which may not be initialized on fresh page load when /admin is navigated directly; auth-store is persisted (Zustand persist middleware) and available immediately
- **Fix:** Replaced `getMatrixClient()` + `client.getHomeserverUrl()` + `client.getAccessToken()` with `useAuthStore.getState()` to read `accessToken` and `homeserverUrl` directly
- **Files modified:** `src/admin/adminApi.ts`
- **Verification:** TypeScript compiled clean; admin API calls succeed via CORS verification checkpoint
- **Committed in:** `40af184` (fix: use auth-store credentials in synapseAdminFetch instead of matrix client)

---

**Total deviations:** 1 auto-fixed (Rule 1 — bug fix for reliability on fresh page load)
**Impact on plan:** Fix improves reliability by using persisted credentials instead of runtime client singleton. No scope creep.

## CORS Verification Result

**VERIFIED WORKING** — Human checkpoint approved.

The /_synapse/admin/v1/server_version request succeeded with JSON response (not a CORS error). CORS for /_synapse/* was already pre-configured on the Synapse instance. Plans 10-02 and 10-03 are cleared to proceed.

Key finding: Synapse CORS for `/_synapse/*` was pre-configured — no homeserver.yaml changes were needed.

## Issues Encountered

None — TypeScript compiled clean with zero errors.

## Next Phase Readiness
- react-router@^7 installed — Plans 10-02 and 10-03 can use useNavigate, Link, useParams
- synapseAdminFetch() ready for RoomsPanel and UsersPanel to use (reads from auth-store)
- AdminLayout tab scaffold ready — replace placeholder divs with RoomsPanel/UsersPanel imports
- admin.css provides all shared classes panels will need (admin-table, admin-btn, admin-modal-*, admin-type-*)
- CORS confirmed working — panel UI work can begin immediately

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
- FOUND commit: 40af184 (fix(admin): use auth-store credentials in synapseAdminFetch instead of matrix client)
- Task 3 checkpoint: human approved (CORS verified working)
