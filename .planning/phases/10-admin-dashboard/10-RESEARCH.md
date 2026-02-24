# Phase 10: Admin Dashboard - Research

**Researched:** 2026-02-24
**Domain:** Synapse Admin API, React Router v7, protected routing, async room deletion
**Confidence:** HIGH (critical patterns pre-validated in STATE.md; Synapse Admin API is stable)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Dashboard layout & navigation**
- Entry point: hidden nav link visible only to server admins (not shown to regular users)
- Structure: single `/admin` page with two tabs — **Rooms** | **Users**
- Admin header includes a clear `[BACK TO MATRIX]` (or equivalent) link returning to the main chat view
- Aesthetic: same terminal/cyberpunk theme as the main app, clearly marked as elevated access (e.g., `[[ SYSOP CONSOLE ]]` header treatment)

**Room management UX**
- Room list shows per row: room name + type badge + member count + `[DELETE]` action
- **Create room:** `[+ NEW ROOM]` button opens a modal dialog (name + type selector fields)
- **Delete room:** confirmation modal showing the room name — "Delete [room name]? This cannot be undone." with `[CONFIRM]` and `[CANCEL]`
- **Change room type:** inline dropdown selector in the room row — change auto-saves immediately, sidebar re-groups accordingly

**User management UX**
- User list shows per row: Matrix username + display name + joined date + `[DEACTIVATE]` action
- **Deactivate:** confirmation modal showing the username with explicit irreversibility warning — "Deactivate @user:server? This cannot be undone. The account will be permanently disabled."

**Routing**
- React Router v7 (`react-router@^7` — NOT `react-router-dom@^6`; unified package)
- Auth guard at AdminLayout mount: check if current user is server admin, redirect to `/` if not
- Non-admin redirect is silent (no error message needed)

### Claude's Discretion
- Exact tab styling and active tab indicator
- Modal design details (dimensions, animation)
- Room type badge styling (color per type vs label only)
- Loading/error states for Synapse API calls
- Polling strategy for async room deletion (Synapse returns a `delete_id`)

### Deferred Ideas (OUT OF SCOPE)
- None — discussion stayed within phase scope
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| ADMIN-01 | Server admin can navigate to a dedicated admin dashboard at `/admin` | React Router v7 route setup + AdminLayout component |
| ADMIN-02 | Non-admin users are redirected away from the admin route | Auth guard at AdminLayout mount using `/_synapse/admin/v1/server_version` check |
| ADMIN-03 | Admin can create new rooms and assign a room type (text/forum/voice) | Synapse Admin API `POST /_synapse/admin/v2/rooms` + `net.shadowrun.room_type` state event |
| ADMIN-04 | Admin can delete existing rooms | Synapse Admin API `DELETE /_synapse/admin/v2/rooms/{roomId}` + async polling on `delete_id` |
| ADMIN-05 | Admin can change the type of an existing room | PUT `net.shadowrun.room_type` state event via Matrix client API; sidebar re-reads store |
| ADMIN-06 | Admin can view a list of all registered users on the homeserver | Synapse Admin API `GET /_synapse/admin/v2/users` with pagination |
| ADMIN-07 | Admin can deactivate a user account | Synapse Admin API `POST /_synapse/admin/v1/deactivate/{userId}` |
</phase_requirements>

---

## Summary

Phase 10 adds a `/admin` route accessible only to Synapse server admins. The dashboard has two tabs — Rooms and Users — backed entirely by the Synapse Admin API. All API calls use raw `fetch()` with the current user's access token; the Matrix JS SDK's `authedRequest` cannot be used because it prefixes `/_matrix/` not `/_synapse/`.

The single largest technical risk is CORS: Synapse's default CORS headers cover `/_matrix/*` but the Admin API lives at `/_synapse/admin/*`. This MUST be verified (and Synapse configured if needed) before any UI work begins. Room deletion is asynchronous — Synapse returns a `delete_id` immediately and the actual deletion runs server-side; the planner must include a polling step before refreshing the room list.

React Router v7 (unified `react-router@^7` package — NOT the old `react-router-dom@^6`) is installed fresh for this phase. The existing app uses conditional React rendering for routing (Phase 01 decision), so React Router is being introduced specifically for the `/admin` protected route. Admin-check at `AdminLayout` mount calls the Synapse server_version endpoint; a 403 means the current token is not a server admin and the component redirects to `/`.

**Primary recommendation:** Verify Synapse CORS for `/_synapse/*` in Wave 0 (Task 1) before writing any UI — a failed CORS preflight will block every Admin API call from the browser.

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| react-router | ^7 (unified) | `/admin` route + redirect guard | Locked decision; unified package replaces react-router-dom@6 |
| Synapse Admin API | v1/v2 REST | All room/user management | Only server-side API for Synapse admin operations |
| raw `fetch()` | browser built-in | Call `/_synapse/admin/*` endpoints | SDK authedRequest uses wrong path prefix |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| Zustand (existing) | project version | Share admin-is-checked state | Avoid re-checking on every render |
| net.shadowrun.room_type (existing) | custom state event | Change room type from admin panel | Already used by sidebar grouping logic |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| raw fetch() | client.http.authedRequest | authedRequest prepends /_matrix/ — wrong prefix for /_synapse/admin/* |
| React Router v7 | Conditional rendering (existing) | Existing pattern lacks URL-addressable routes; React Router needed for /admin path |

**Installation:**
```bash
npm install react-router@^7
```

---

## Architecture Patterns

### Recommended Project Structure
```
src/
├── admin/
│   ├── AdminLayout.tsx      # Route wrapper + admin auth guard
│   ├── AdminLayout.css      # Cyberpunk terminal styling
│   ├── RoomsPanel.tsx       # Rooms tab: list, create, delete, change type
│   ├── UsersPanel.tsx       # Users tab: list, deactivate
│   └── adminApi.ts          # Raw fetch() helpers for Synapse Admin API
├── components/
│   └── (existing modals reuse pattern from Phase 07/09)
```

### Pattern 1: Admin Auth Guard at Layout Mount
**What:** On AdminLayout mount, call `GET /_synapse/admin/v1/server_version`. A 200 means admin access; a 403 means not admin — redirect to `/` silently.
**When to use:** Every render of AdminLayout (use `useEffect` with navigate on 403).

```typescript
// Source: STATE.md critical patterns + Synapse Admin API docs
import { useEffect } from 'react';
import { useNavigate } from 'react-router';

export function AdminLayout() {
  const navigate = useNavigate();

  useEffect(() => {
    const client = getMatrixClient();
    const baseUrl = client.getHomeserverUrl();
    const token = client.getAccessToken();

    fetch(`${baseUrl}/_synapse/admin/v1/server_version`, {
      headers: { Authorization: `Bearer ${token}` },
    }).then(res => {
      if (res.status === 403) navigate('/', { replace: true });
    }).catch(() => navigate('/', { replace: true }));
  }, [navigate]);

  return <div className="admin-layout">...</div>;
}
```

### Pattern 2: Raw fetch() for Synapse Admin API
**What:** All Admin API calls use `fetch()` directly with Bearer token. Never use `client.http.authedRequest` (wrong path prefix).
**When to use:** Every ADMIN-03 through ADMIN-07 operation.

```typescript
// Source: STATE.md + Synapse Admin API reference
function synapseAdminFetch(path: string, options: RequestInit = {}) {
  const client = getMatrixClient();
  const baseUrl = client.getHomeserverUrl();
  const token = client.getAccessToken();
  return fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });
}
```

### Pattern 3: Async Room Deletion with Poll
**What:** `DELETE /_synapse/admin/v2/rooms/{roomId}` returns `{ delete_id }` immediately. Poll `GET /_synapse/admin/v2/rooms/delete_status/{delete_id}` until `status === "complete"` before refreshing room list.
**When to use:** ADMIN-04 delete flow.

```typescript
// Source: STATE.md + Synapse Admin API async delete docs
async function deleteRoom(roomId: string): Promise<void> {
  const res = await synapseAdminFetch(
    `/_synapse/admin/v2/rooms/${encodeURIComponent(roomId)}`,
    { method: 'DELETE', body: JSON.stringify({ block: false }) }
  );
  const { delete_id } = await res.json();

  // Poll until complete
  while (true) {
    await new Promise(r => setTimeout(r, 1000));
    const status = await synapseAdminFetch(
      `/_synapse/admin/v2/rooms/delete_status/${delete_id}`
    );
    const { status: s } = await status.json();
    if (s === 'complete') break;
    if (s === 'failed') throw new Error('Room deletion failed');
  }
}
```

### Pattern 4: Change Room Type via State Event
**What:** Room type changes use the existing Matrix client API (not Synapse Admin API) to send `net.shadowrun.room_type` state event. This matches the existing sidebar grouping mechanism.

```typescript
// Source: STATE.md Phase 01 decisions
const client = getMatrixClient();
await client.sendStateEvent(roomId, 'net.shadowrun.room_type', { type: newType }, '');
// Zustand room store re-reads state → sidebar re-groups automatically
```

### Pattern 5: React Router v7 Setup
**What:** Install `react-router@^7` (unified package). Wrap app with `<BrowserRouter>`, define `/admin` route pointing to `AdminLayout`.

```typescript
// Source: React Router v7 docs (unified package)
import { BrowserRouter, Routes, Route, Navigate } from 'react-router';

// In App.tsx or index.tsx:
<BrowserRouter>
  <Routes>
    <Route path="/" element={<AppLayout />} />
    <Route path="/admin/*" element={<AdminLayout />} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
</BrowserRouter>
```

**IMPORTANT:** The existing app uses conditional rendering for routing (Phase 01 decision). Adding React Router wraps the root — but the existing `AppLayout` conditional render logic for rooms/forums/voice can remain unchanged inside its route. React Router only manages the top-level `/` vs `/admin` split.

### Anti-Patterns to Avoid
- **Using `react-router-dom`:** The Phase 10 decision locks `react-router@^7` (unified). Do not import from `react-router-dom`.
- **Using `client.http.authedRequest` for Admin API:** Wrong path prefix (`/_matrix/` not `/_synapse/`). Always use raw `fetch()`.
- **Assuming room deletion is synchronous:** `DELETE /rooms/{id}` returns `delete_id`, not a completion signal. Always poll `delete_status`.
- **Skipping CORS verification:** Synapse CORS may not cover `/_synapse/*` by default. Browser fetch will silently fail with CORS error before reaching 403 logic.
- **Showing admin nav to non-admins:** The admin nav link must only render after admin check succeeds — not based on a local guess.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Admin status check | Custom role system | Synapse Admin API 403 check | Synapse is the authority; local roles can be stale |
| Room deletion polling | Custom WebSocket listener | Simple setInterval/while poll on delete_status | Synapse doesn't push completion; poll is the documented approach |
| Room type storage | Custom database | `net.shadowrun.room_type` state event (existing) | Already implemented and read by sidebar — reuse exactly |
| User list pagination | Custom scroll tracking | Synapse `from` + `total` pagination params | API handles pagination server-side |

**Key insight:** The Synapse Admin API is a complete, stable REST API. Every admin operation has a documented endpoint. The only integration work is calling the right URL with `fetch()` and handling the async delete pattern.

---

## Common Pitfalls

### Pitfall 1: CORS Not Configured for /_synapse/*
**What goes wrong:** Browser preflight OPTIONS request to `/_synapse/admin/v1/*` returns no CORS headers → every Admin API call fails with "CORS error" in browser console, regardless of whether the token is valid.
**Why it happens:** Synapse's default `cors` config covers `/_matrix/*` routes but admin routes at `/_synapse/*` are not always included.
**How to avoid:** In Wave 0 Task 1, call `/_synapse/admin/v1/server_version` from the browser (via DevTools fetch or a test component) and check for CORS errors. If blocked, add to `homeserver.yaml`:
```yaml
listeners:
  - type: http
    ...
    resources:
      - names: [client, federation]
cors_config:
  allowed_origins: ["http://localhost:5173"]
```
Or set `x_forwarded: true` and configure the reverse proxy to add CORS headers for `/_synapse/*`.
**Warning signs:** DevTools Network tab shows `Access-Control-Allow-Origin` missing on OPTIONS response.

### Pitfall 2: Redirecting Before Client Is Initialized
**What goes wrong:** AdminLayout mounts before Matrix client finishes init → `getAccessToken()` returns null → fetch fails with 401, not 403 → redirect fires even for valid admins.
**Why it happens:** React renders before async client init resolves.
**How to avoid:** Gate the admin check on the same `isAuthenticated` Zustand flag used by the rest of the app. If not authenticated, redirect to `/` immediately without calling Synapse.
**Warning signs:** Admin redirect fires immediately on page load even with valid admin credentials.

### Pitfall 3: Room List Out of Sync After Type Change
**What goes wrong:** Admin changes room type via state event → sidebar still shows old grouping.
**Why it happens:** Zustand room store may cache the old type and not re-read state events sent by the admin panel.
**How to avoid:** After `sendStateEvent` for room type change, call the existing store refresh mechanism (same as sidebar uses after Matrix sync). The existing `net.shadowrun.room_type` listener in the sidebar store should pick it up automatically via SDK room state — verify the listener fires for locally-sent state events.
**Warning signs:** Room type badge in admin panel updates but sidebar grouping stays the same until page reload.

### Pitfall 4: Deactivation Is Permanent — No Soft Disable
**What goes wrong:** Deactivation via `POST /_synapse/admin/v1/deactivate/{userId}` permanently disables the account. There is no "reactivate" endpoint in Synapse.
**Why it happens:** Synapse design — deactivation is a terminal action.
**How to avoid:** The confirmation modal copy must include "This cannot be undone. The account will be permanently disabled." (already in CONTEXT.md). Disable the `[DEACTIVATE]` button during the API call to prevent double-submit.
**Warning signs:** Not a runtime warning — a product/UX concern. Ensure the warning text is prominent.

### Pitfall 5: Synapse User List Pagination
**What goes wrong:** `GET /_synapse/admin/v2/users` returns a maximum of 100 users by default. A homeserver with more users will silently show an incomplete list.
**Why it happens:** API uses cursor-based pagination (`from` + `next_token` in response).
**How to avoid:** For a small RPG group (< 100 users), `limit=100` is sufficient. Implement simple pagination or "load more" only if `next_token` is present in the response.
**Warning signs:** `next_token` field appears in API response.

---

## Code Examples

### Create Room via Synapse Admin API (ADMIN-03)
```typescript
// Source: Synapse Admin API docs - https://matrix-org.github.io/synapse/latest/admin_api/rooms.html
async function createRoom(name: string, roomType: 'text' | 'forum' | 'voice') {
  const res = await synapseAdminFetch('/_synapse/admin/v1/rooms', {
    method: 'POST',
    body: JSON.stringify({
      name,
      preset: 'private_chat',
      creation_content: {},
    }),
  });
  const { room_id } = await res.json();

  // Set room type via existing state event mechanism
  const client = getMatrixClient();
  await client.sendStateEvent(room_id, 'net.shadowrun.room_type', { type: roomType }, '');
  return room_id;
}
```

### List All Users (ADMIN-06)
```typescript
// Source: Synapse Admin API docs - GET /_synapse/admin/v2/users
async function listUsers(from = 0, limit = 100) {
  const res = await synapseAdminFetch(
    `/_synapse/admin/v2/users?from=${from}&limit=${limit}&guests=false`
  );
  const data = await res.json();
  // data.users: Array<{ name, displayname, creation_ts, deactivated }>
  // data.next_token: present if more pages exist
  return data;
}
```

### Deactivate User (ADMIN-07)
```typescript
// Source: Synapse Admin API docs - POST /_synapse/admin/v1/deactivate/{userId}
async function deactivateUser(userId: string) {
  const res = await synapseAdminFetch(
    `/_synapse/admin/v1/deactivate/${encodeURIComponent(userId)}`,
    {
      method: 'POST',
      body: JSON.stringify({ erase: false }), // false = keep messages; true = scrub
    }
  );
  if (!res.ok) throw new Error(`Deactivate failed: ${res.status}`);
}
```

### Admin Nav Link (visible only to admins)
```typescript
// Pattern: show admin link only after isAdmin state confirmed
// Use isAdmin Zustand flag set after successful server_version check
{isAdmin && (
  <a href="/admin" className="admin-nav-link glitch-hover">
    [[ SYSOP CONSOLE ]]
  </a>
)}
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| react-router-dom@6 (separate package) | react-router@7 (unified) | v7 release | Single import, no dom vs native split |
| Synapse Admin API v1 rooms | Synapse Admin API v2 rooms | Synapse 1.34+ | v2 adds async delete with delete_id |

**Deprecated/outdated:**
- `react-router-dom`: Merged into `react-router@7`. Do not install `react-router-dom` for this phase.
- Synapse Admin API v1 room delete: v1 was synchronous but limited. v2 is the current endpoint and handles async deletion.

---

## Open Questions

1. **CORS configuration for /_synapse/* on the dev server**
   - What we know: Synapse CORS covers `/_matrix/*` by default; `/_synapse/*` may not be covered
   - What's unclear: Whether the dev homeserver already has CORS configured for admin routes
   - Recommendation: Make Wave 0 Task 1 a CORS verification step — call `/_synapse/admin/v1/server_version` from the browser and check DevTools before writing any UI. Document result in plan.

2. **React Router v7 integration with existing conditional rendering**
   - What we know: Phase 01 decision used conditional rendering instead of React Router (simpler for the app at the time); Phase 10 decision locks React Router v7 for `/admin`
   - What's unclear: Whether wrapping `<BrowserRouter>` around the existing `<AppLayout>` conditional render system will cause any conflicts
   - Recommendation: Keep `AppLayout` as the catch-all `/` route. React Router only manages the top-level split between `/` (existing app) and `/admin` (new). No internal AppLayout routing changes needed.

3. **Room creation via Admin API vs Client API**
   - What we know: `POST /_synapse/admin/v1/rooms` creates a room owned by the admin; Matrix Client API `POST /_matrix/client/v3/createRoom` also works
   - What's unclear: Whether admin-API-created rooms behave identically to client-API-created rooms for the sidebar grouping and type-setting flow
   - Recommendation: Use Client API `createRoom` (via SDK) for room creation since it handles proper room setup + membership; use Admin API only for delete, user list, and user deactivation. Then immediately send `net.shadowrun.room_type` state event.

---

## Sources

### Primary (HIGH confidence)
- STATE.md `## Accumulated Context` - Phase 10 critical patterns (CORS, 403 guard, async delete, raw fetch requirement) — pre-validated by project team
- STATE.md `## Decisions` - `react-router@^7` unified package decision, `net.shadowrun.room_type` state event pattern
- CONTEXT.md `<decisions>` - All locked UX decisions for rooms panel, users panel, routing

### Secondary (MEDIUM confidence)
- Synapse Admin API reference: https://matrix-org.github.io/synapse/latest/admin_api/rooms.html — room create/delete/list endpoints
- Synapse Admin API reference: https://matrix-org.github.io/synapse/latest/admin_api/user_admin_api.html — user list + deactivate endpoints
- React Router v7 docs: https://reactrouter.com/home — unified package, BrowserRouter + Routes setup

### Tertiary (LOW confidence)
- Synapse CORS default behavior — LOW; actual CORS configuration depends on deployment; must be verified empirically in Wave 0

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — react-router@^7 locked in decisions; raw fetch() for Admin API locked in STATE.md critical patterns
- Architecture: HIGH — AdminLayout guard pattern, synapseAdminFetch helper, async delete polling all derived from STATE.md verified decisions
- Pitfalls: HIGH for CORS/async delete (documented in STATE.md); MEDIUM for React Router integration (conditional render + router coexistence not yet tested in this project)

**Research date:** 2026-02-24
**Valid until:** 2026-03-24 (Synapse Admin API is stable; React Router v7 stable release)
