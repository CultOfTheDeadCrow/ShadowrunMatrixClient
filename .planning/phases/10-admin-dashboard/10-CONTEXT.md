# Phase 10: Admin Dashboard - Context

**Gathered:** 2026-02-24
**Status:** Ready for planning

<domain>
## Phase Boundary

A dedicated `/admin` route where server admins can manage rooms (create, delete, change type) and users (view list, deactivate) via the Synapse Admin API. Non-admin users are redirected to `/`. No new room features, no moderation logs, no analytics — pure CRUD admin operations.

</domain>

<decisions>
## Implementation Decisions

### Dashboard layout & navigation
- Entry point: hidden nav link visible only to server admins (not shown to regular users)
- Structure: single `/admin` page with two tabs — **Rooms** | **Users**
- Admin header includes a clear `[BACK TO MATRIX]` (or equivalent) link returning to the main chat view
- Aesthetic: same terminal/cyberpunk theme as the main app, clearly marked as elevated access (e.g., `[[ SYSOP CONSOLE ]]` header treatment)

### Room management UX
- Room list shows per row: room name + type badge + member count + `[DELETE]` action
- **Create room:** `[+ NEW ROOM]` button opens a modal dialog (name + type selector fields)
- **Delete room:** confirmation modal showing the room name — "Delete [room name]? This cannot be undone." with `[CONFIRM]` and `[CANCEL]`
- **Change room type:** inline dropdown selector in the room row — change auto-saves immediately, sidebar re-groups accordingly

### User management UX
- User list shows per row: Matrix username + display name + joined date + `[DEACTIVATE]` action
- **Deactivate:** confirmation modal showing the username with explicit irreversibility warning — "Deactivate @user:server? This cannot be undone. The account will be permanently disabled."

### Routing
- React Router v7 (`react-router@^7` — NOT `react-router-dom@^6`; unified package)
- Auth guard at AdminLayout mount: check if current user is server admin, redirect to `/` if not
- Non-admin redirect is silent (no error message needed)

### Claude's Discretion
- Exact tab styling and active tab indicator
- Modal design details (dimensions, animation)
- Room type badge styling (color per type vs label only)
- Loading/error states for Synapse API calls
- Polling strategy for async room deletion (Synapse returns a `delete_id`)

</decisions>

<specifics>
## Specific Ideas

- Header should feel like "you've entered a system console" — `[[ SYSOP CONSOLE ]]` or `// ADMIN ACCESS //` style marker fits the Shadowrun megacorp aesthetic
- The app already uses `useGlitchHover` on interactive elements — admin action buttons (`[CONFIRM]`, `[+ NEW ROOM]`) should follow the same pattern

</specifics>

<deferred>
## Deferred Ideas

- None — discussion stayed within phase scope

</deferred>

---

*Phase: 10-admin-dashboard*
*Context gathered: 2026-02-24*
