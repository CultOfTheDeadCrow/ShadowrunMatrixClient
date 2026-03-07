# Phase 13: Cross-User Viewing & GM Access - Research

**Researched:** 2026-03-07
**Domain:** Matrix power level API, Zustand store extension, Node backend authorization middleware
**Confidence:** HIGH

## Summary

Phase 13 is a small, targeted phase with two concerns: (1) verifying that party member read-only viewing already works from Phase 12 — it does, as `isOwn` at line 213 of `SheetPanel.tsx` already gates the `[EDIT]` button, so non-owners see read-only views with no code changes needed; and (2) adding GM edit access, which requires three coordinated changes: adding `isGm` to `auth-store.ts` following the exact `isAdmin` pattern, expanding the `SheetPanel` edit condition from `isOwn` to `isOwn || isGm`, and modifying the backend PUT handler in `sheet-service/src/routes/sheets.js` to call Synapse's power level API before allowing cross-user writes.

The Matrix JS SDK already provides `room.getMember(userId).powerLevel` for client-side GM detection — it returns a number directly from in-memory room state with no async call needed after initial sync. On the backend, the Node service must make two sequential Synapse API calls: `GET /_matrix/client/v3/joined_rooms` to get the requester's rooms, then `GET /_matrix/client/v3/rooms/{roomId}/state/m.room.power_levels/` for each room until one returns power level ≥50.

The fail-closed approach (403 on Synapse error) is the correct default. The `isGm` flag must NOT be persisted in localStorage — the existing `partialize` config in `auth-store.ts` already excludes `isAdmin` from persistence and `isGm` must follow the same pattern.

**Primary recommendation:** Extend `auth-store.ts` with `isGm`/`setIsGm()`, wire `checkGm(client)` in `App.tsx`'s post-sync `useEffect`, expand SheetPanel's edit gate, and modify the backend PUT handler — four surgical edits across four files.

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- GM = Matrix power level ≥50 in any joined room (moderator threshold)
- Power level is checked against any joined room — having ≥50 in at least one room makes the user GM globally
- No per-room GM scope — GM access applies to all sheets everywhere in the app
- GM status is resolved once at login/startup by reading power levels from the Matrix SDK (`client.getRooms()` already used in room-store; check `room.getMember(userId).powerLevel` across joined rooms)
- Cached in a store (extend auth-store with `isGm: boolean` and `checkGm()`, or a dedicated gm-store)
- No per-sheet lookup — `isGm` is a session-level flag available app-wide
- Backend verifies GM status on every cross-user PUT `/sheets/:userId` (where token userId ≠ target userId)
- Sheet service queries Synapse `/_matrix/client/v3/joined_rooms` for the requester, then checks power levels in any of those rooms via `/_matrix/client/v3/rooms/{roomId}/state/m.room.power_levels/`
- If requester has power level ≥50 in any joined room → allow cross-user PUT; if not → 403 response
- Same authentication path as existing whoami check: Node communicates with Synapse via internal Podman network (`http://synapse:8008`)
- Edit condition expands from `isOwn` to `isOwn || isGm` for showing [EDIT] button
- Same [EDIT] button label — no special "GM EDIT" or "OVERRIDE" styling
- Same [SAVE]/[CANCEL] flow as own sheet — no confirmation dialog before saving
- No visual indicator in the panel that the user is in "GM mode"
- GM edits their own sheet via the existing `isOwn` path — no special handling needed
- Cross-user read-only for party members already works from Phase 12 — no UI changes needed for regular members
- Backend GET `/sheets/:userId` remains open to any authenticated user — no changes
- No `GET /sheets` list-all UI in this phase — GM accesses runner sheets via MemberPanel

### Claude's Discretion
- Whether `isGm` lives in auth-store (alongside existing `isAdmin`) or a new gm-store
- Exact Synapse API call sequence for power level verification in the backend
- In-memory caching of GM verification results on the backend (short TTL, analogous to whoami cache)
- How to handle Synapse API errors during GM check (fail-open vs fail-closed — suggest fail-closed: 403 on error)

### Deferred Ideas (OUT OF SCOPE)
- GET /sheets list-all UI (party overview screen) — explicitly out of scope for this phase
- Per-room GM scope (GM only edits members of their active room) — rejected in favor of global GM access
</user_constraints>

---

## Standard Stack

### Core (no new dependencies)
| Component | Location | Purpose |
|-----------|----------|---------|
| Zustand 5.x | `src/stores/auth-store.ts` | Extend with `isGm: boolean` + `setIsGm()` |
| matrix-js-sdk 41.x | `src/App.tsx` | `client.getRooms()` + `room.getMember(userId).powerLevel` |
| Express 5.x (Node CJS) | `sheet-service/src/routes/sheets.js` | Modify PUT handler for cross-user GM check |
| Native fetch (Node) | `sheet-service/src/auth.js` | Already used for Synapse whoami; same pattern for power level |

No new npm packages needed on either the frontend or backend.

### Installation
No new packages. No `npm install` step required.

---

## Architecture Patterns

### Existing Pattern: isAdmin in auth-store (Phase 10 analog)

The `isAdmin` flag in `auth-store.ts` is the direct model for `isGm`:

```typescript
// Current auth-store.ts structure (src/stores/auth-store.ts)
interface AuthState {
  // ... existing fields
  isAdmin: boolean
  setIsAdmin: (v: boolean) => void
}

// partialize excludes isAdmin from localStorage — isGm MUST follow the same exclusion
partialize: (state) => ({
  accessToken: state.accessToken,
  userId: state.userId,
  deviceId: state.deviceId,
  homeserverUrl: state.homeserverUrl,
  isAuthenticated: state.isAuthenticated,
  // isAdmin NOT included — isGm must NOT be included either
})
```

**Extend auth-store.ts:**
```typescript
interface AuthState {
  // ... existing fields
  isGm: boolean
  setIsGm: (v: boolean) => void
}

// In create() body:
isGm: false,
setIsGm: (v) => set({ isGm: v }),

// clearAuth() must also reset isGm:
clearAuth: () => set({
  // ... existing resets
  isAdmin: false,
  isGm: false,  // add this
}),
```

### Pattern: Matrix SDK Power Level Access

The SDK exposes power levels synchronously from in-memory state after initial sync completes.

```typescript
// Client-side GM check — runs once after sync (mirrors loadRooms() pattern in App.tsx)
function checkGm(client: MatrixClient): boolean {
  const selfId = client.getUserId()
  if (!selfId) return false
  return client.getRooms().some((room) => {
    if (room.getMyMembership() !== 'join') return false
    const member = room.getMember(selfId)
    return (member?.powerLevel ?? 0) >= 50
  })
}
```

**Confidence:** HIGH — `room.getMember(userId)` returning an object with `.powerLevel` is the established pattern already used in `MemberPanel.tsx` (indirectly via `getRoomMembersWithPresence`). The `isRoomAdmin` function in Phase 08 (STATE.md: "reads from SDK in-memory room state — no API call needed since power levels are already synced") confirms this is synchronous.

### Pattern: Wiring checkGm() in App.tsx

`checkGm()` should be called in the same `useEffect` that calls `loadRooms(client)`, since both run at post-sync startup:

```typescript
// App.tsx — extend the existing useEffect
useEffect(() => {
  if (client && isReady && syncState === 'SYNCING') {
    loadRooms(client)
    // New in Phase 13:
    const gmStatus = checkGm(client)
    useAuthStore.getState().setIsGm(gmStatus)
  }
}, [client, isReady, syncState, loadRooms])
```

Alternatively `checkGm()` can live in auth-store as a method that takes `client`. Either approach is valid. The important thing is it runs after `syncState === 'SYNCING'` so rooms and power levels are in memory.

### Pattern: SheetPanel Edit Gate Expansion

The single change in `SheetPanel.tsx` is at line 213:

```typescript
// Before (Phase 12):
{mode === 'view' && isOwn && (
  <button className="sheet-btn" {...glitchEdit} onClick={handleEditClick}>[EDIT]</button>
)}

// After (Phase 13):
{mode === 'view' && (isOwn || isGm) && (
  <button className="sheet-btn" {...glitchEdit} onClick={handleEditClick}>[EDIT]</button>
)}
```

`isGm` is read from the auth-store:
```typescript
const isGm = useAuthStore((s) => s.isGm)
```

Also, the "others' sheet — null" render path at line 234 must NOT gate on `isOwn` any more for showing defaults. Current code already handles this correctly: it shows `NO SHEET ON FILE` for non-owners when sheet is null — the GM will see the same message for runners without sheets, which is correct behavior (no override needed).

The sheet body render condition at line 248 (`!isLoading && (sheet !== null || isOwn) && activeAttrs`) also needs to include the GM: `(sheet !== null || isOwn || isGm)` — otherwise a GM viewing a runner with no sheet would see the "no sheet on file" message instead of being able to create one.

### Pattern: Backend GM Verification

The backend Node service uses CommonJS and native fetch. The GM check adds a two-step Synapse query after `validateToken()` resolves the requester's `userId`:

```javascript
// sheet-service/src/routes/sheets.js — modified PUT handler

// New helper: check if a userId has GM power level in any joined room
async function isRequesterGm(requesterId, token) {
  const SYNAPSE_URL = process.env.SYNAPSE_INTERNAL_URL || 'http://localhost:8008';
  try {
    // Step 1: get joined rooms for the requester
    const roomsRes = await fetch(
      `${SYNAPSE_URL}/_matrix/client/v3/joined_rooms`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!roomsRes.ok) return false; // fail-closed

    const { joined_rooms: roomIds } = await roomsRes.json();

    // Step 2: check power level in each room — stop at first match
    for (const roomId of roomIds) {
      const plRes = await fetch(
        `${SYNAPSE_URL}/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/state/m.room.power_levels/`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!plRes.ok) continue; // skip inaccessible rooms
      const plData = await plRes.json();
      const userPl = plData.users?.[requesterId] ?? plData.users_default ?? 0;
      if (userPl >= 50) return true;
    }
    return false;
  } catch {
    return false; // fail-closed: network error → deny GM access
  }
}

// Modified PUT handler:
router.put('/:userId', requireAuth, async (req, res) => {
  const { userId } = req.params;

  // Cross-user write requires GM status
  if (req.userId !== userId) {
    const token = req.headers.authorization.slice(7);
    const gmAllowed = await isRequesterGm(req.userId, token);
    if (!gmAllowed) {
      return res.status(403).json({ error: 'Forbidden' });
    }
  }

  // ... existing validation + upsert logic unchanged
});
```

### Pattern: Backend GM Check Caching

The `isRequesterGm()` check hits Synapse for every cross-user PUT. For a GM actively editing sheets this could mean multiple sequential requests. A short-TTL cache (30s) keyed by `requesterId` prevents redundant API calls without stale-GM risk:

```javascript
// In auth.js or inline in sheets.js
const GM_CACHE_TTL_MS = 30_000;
const gmCache = new Map(); // Map<userId, { isGm: boolean, expiresAt: number }>

async function isRequesterGm(requesterId, token) {
  const now = Date.now();
  const cached = gmCache.get(requesterId);
  if (cached && cached.expiresAt > now) return cached.isGm;

  const result = await checkGmViaSynapse(requesterId, token);
  gmCache.set(requesterId, { isGm: result, expiresAt: now + GM_CACHE_TTL_MS });
  return result;
}
```

Note: Cache keyed by `requesterId` (not token) since the same user may have multiple tokens. Power levels change rarely; 30s TTL is safe.

### Synapse API: Power Levels State Event

The `m.room.power_levels` state event content structure:

```json
{
  "users": {
    "@alice:example.com": 100,
    "@bob:example.com": 50
  },
  "users_default": 0,
  "events": { ... },
  "events_default": 0,
  "state_default": 50,
  "ban": 50,
  "kick": 50,
  "redact": 50,
  "invite": 0
}
```

A user's effective power level is `users[userId] ?? users_default ?? 0`. GM threshold is ≥50.

**Confidence:** HIGH — this is standard Matrix spec (not Synapse-specific). The `users_default` fallback is important for rooms where the user is not explicitly listed in `users`.

### Anti-Patterns to Avoid

- **Re-fetching power levels on every SheetPanel open:** Power levels are already in memory after sync. `room.getMember(userId).powerLevel` is synchronous. Do not make an async Synapse call from the React component.
- **Persisting `isGm` in localStorage:** The `partialize` function in `auth-store.ts` explicitly excludes capability flags. `isGm` must be excluded too — it must be re-checked each session.
- **Failing open on Synapse error:** If Synapse is unreachable during the backend GM check, `isRequesterGm()` must return `false` (deny), not `true`. A network partition should not grant edit access.
- **Changing the client-side `saveSheet()` call:** The frontend `src/lib/sheets/api.ts` `saveSheet(userId, sheet)` already sends the correct Bearer token and target userId. No changes needed — the backend handles the new authorization logic.
- **Showing GM-mode visual indicators:** CONTEXT.md explicitly forbids any "GM EDIT" label or mode indicator. The `[EDIT]` button is identical regardless of whether access is granted via `isOwn` or `isGm`.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead |
|---------|-------------|-------------|
| Power level reading (client) | Custom Synapse API call at component mount | `room.getMember(userId).powerLevel` — synchronous, already in memory |
| Backend token-to-userId resolution | Second whoami call | Existing `validateToken()` in `auth.js` already handles this with caching |
| GM status persistence across page loads | localStorage serialization | Re-derive at startup — same as `isAdmin` pattern; avoids stale state |

---

## Common Pitfalls

### Pitfall 1: `room.getMember()` Returns Null for Self
**What goes wrong:** `room.getMember(selfId)` can return null if the user left the room or the room state hasn't synced yet.
**Why it happens:** `getMember()` only returns members present in room state; a left member may be purged.
**How to avoid:** Guard with `member?.powerLevel ?? 0` — the nullish coalescing ensures the check returns false (not an error) when the member object is missing. Also check `room.getMyMembership() === 'join'` before calling `getMember()`.
**Warning signs:** `TypeError: Cannot read property 'powerLevel' of null` in console.

### Pitfall 2: Backend GM Cache Keyed by Token (Wrong Key)
**What goes wrong:** If the cache is keyed by Bearer token instead of userId, the same user with a new session token won't benefit from the cache — and worse, a revoked token's cache entry could linger.
**Why it happens:** The `validateToken()` cache in `auth.js` is keyed by token (correct there since tokens are unique identifiers). Copying that pattern for GM cache is wrong because power levels belong to a user, not a token.
**How to avoid:** Key the GM cache by `requesterId` (Matrix user ID), not by the Bearer token. GM status is a user-level property.

### Pitfall 3: Forgetting to Reset `isGm` on Logout
**What goes wrong:** A GM logs out; another user logs in on the same browser session; `isGm: true` is still in Zustand memory from the previous user.
**Why it happens:** Zustand in-memory state persists until the page reloads or `clearAuth()` explicitly resets it.
**How to avoid:** `clearAuth()` in `auth-store.ts` already resets `isAdmin: false` — add `isGm: false` to the same reset block. **This is easy to miss because `isAdmin` is reset there and `isGm` must be too.**

### Pitfall 4: GM Sees Empty Panel for Runners Without Sheets
**What goes wrong:** A GM opens a runner's SheetPanel but the runner has no sheet (CouchDB returns 404, store sets `null`). Current code at line 234 shows "NO SHEET ON FILE" and hides the sheet body — so there's nothing for the GM to edit.
**Why it happens:** Line 248: `(sheet !== null || isOwn)` — `isOwn` is false for GMs viewing others, so when sheet is `null`, the body is hidden.
**How to avoid:** Expand the sheet-body render condition to `(sheet !== null || isOwn || isGm)`. This lets a GM create a new sheet for a runner who doesn't have one yet, using the `DEFAULT_SHEET` fallback.

### Pitfall 5: Synapse `/_matrix/client/v3/joined_rooms` Requires User Token
**What goes wrong:** The backend passes the wrong credential to Synapse for the joined_rooms lookup.
**Why it happens:** The backend has the requester's token (used for `requireAuth` middleware) and needs to use THAT token to query the requester's joined rooms — not an admin token or service token.
**How to avoid:** Pass the Bearer token from `req.headers.authorization` through to the Synapse call. The `requireAuth` middleware already validates this token maps to `req.userId`, so using it for the joined_rooms query is correct.

---

## Code Examples

### Complete checkGm client function

```typescript
// Source: Matrix JS SDK in-memory room state (synchronous)
import type { MatrixClient } from 'matrix-js-sdk'

export function checkGm(client: MatrixClient): boolean {
  const selfId = client.getUserId()
  if (!selfId) return false
  return client.getRooms().some((room) => {
    if (room.getMyMembership() !== 'join') return false
    const member = room.getMember(selfId)
    return (member?.powerLevel ?? 0) >= 50
  })
}
```

### auth-store.ts additions

```typescript
// Add to AuthState interface:
isGm: boolean
setIsGm: (v: boolean) => void

// Add to create() body:
isGm: false,
setIsGm: (v) => set({ isGm: v }),

// Modify clearAuth():
clearAuth: () => set({
  accessToken: null,
  userId: null,
  deviceId: null,
  homeserverUrl: null,
  isAuthenticated: false,
  isAdmin: false,
  isGm: false,   // new
}),

// partialize remains unchanged — isGm is intentionally not persisted
```

### SheetPanel.tsx edit gate

```typescript
// Add at top of component, alongside isOwn:
const isGm = useAuthStore((s) => s.isGm)

// Line 213 — change condition:
{mode === 'view' && (isOwn || isGm) && (
  <button className="sheet-btn" {...glitchEdit} onClick={handleEditClick}>[EDIT]</button>
)}

// Line 248 — change sheet body render condition:
{!isLoading && (sheet !== null || isOwn || isGm) && activeAttrs && (
```

---

## State of the Art

| Old Approach | Current Approach | Impact |
|--------------|------------------|--------|
| `req.userId !== userId → 403` (Phase 11/12 stub) | Phase 13 adds GM check before 403 | Unlocks cross-user edits for GMs |
| `isOwn` only gates edit | `isOwn || isGm` gates edit | GMs see [EDIT] on all sheets |

The comment in `sheets.js` at line 44 (`// Only the sheet owner can write their own sheet (GM access in Phase 13)`) is the exact stub this phase implements.

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | None detected — no vitest.config, jest.config, or test scripts in package.json |
| Config file | None — Wave 0 gap |
| Quick run command | N/A until framework installed |
| Full suite command | N/A until framework installed |

No test framework is currently installed on the frontend (no vitest, jest, etc. in `package.json` or devDependencies). The backend `sheet-service/package.json` also has no test runner.

### Phase Requirements → Test Map

| Behavior | Test Type | Notes |
|----------|-----------|-------|
| `checkGm()` returns `true` when any joined room has powerLevel ≥50 | Unit | Pure function — easy to unit test with mock MatrixClient |
| `checkGm()` returns `false` when no rooms have powerLevel ≥50 | Unit | Same |
| `checkGm()` returns `false` when `getMember()` returns null | Unit | Edge case guard |
| `isGm` reset to false in `clearAuth()` | Unit | Zustand store test |
| `isGm` not persisted to localStorage | Unit | Check `partialize` output |
| Backend PUT allows cross-user write when requester has PL ≥50 | Integration | Requires mock Synapse or live test environment |
| Backend PUT returns 403 when requester has PL <50 | Integration | Same |
| Backend PUT returns 403 on Synapse error (fail-closed) | Integration | Mock Synapse 500 |
| Backend GM cache returns cached result within TTL | Unit | Mock `Date.now()` |
| SheetPanel shows [EDIT] for GM viewing others' sheets | Component/smoke | Requires Zustand mock |

### Sampling Rate
- No automated test runner configured — tests are manual verification only until Wave 0 gaps are resolved
- **Phase gate:** Manual smoke test: log in as user with PL=50, open another user's sheet, verify [EDIT] appears; save a change; verify change persists

### Wave 0 Gaps
- [ ] No test framework installed on frontend or backend
- [ ] `checkGm()` should be placed in a dedicated `src/lib/matrix/gm.ts` for clean unit testability (pure function, importable without full app context)
- [ ] Backend: consider adding a `test/` directory with a simple Node test for `isRequesterGm()` using a mock Synapse server (or `nock`) — the logic is complex enough to warrant a unit test

*(No existing test infrastructure to extend — all testing is currently manual.)*

---

## Open Questions

1. **Where exactly does `checkGm()` get defined and called?**
   - What we know: CONTEXT.md says "extend auth-store with `isGm: boolean` and `checkGm()`" — but `checkGm()` takes a `MatrixClient` and the auth-store is initialized without access to the client
   - What's unclear: Whether `checkGm()` is a standalone function in `src/lib/matrix/gm.ts` called from `App.tsx`, or a store method that takes `client` as argument (like `loadRooms(client)` in room-store)
   - **Recommendation:** Mirror the `loadRooms(client: MatrixClient)` pattern in room-store exactly. Add `checkGm: (client: MatrixClient) => void` to the auth-store interface — it reads rooms, checks power levels, calls `set({ isGm: ... })`. Called from the same `useEffect` in `App.tsx` as `loadRooms(client)`. Simplest, consistent with existing patterns.

2. **Backend GM cache invalidation on role change**
   - What we know: 30s TTL means a GM who loses moderator status retains access for up to 30 seconds after demotion
   - What's unclear: Whether this is acceptable for the RPG use case
   - **Recommendation:** 30s TTL is acceptable for a group RPG tool — real power level changes are infrequent and human-initiated; the brief window is not a security concern at this scale. Document the TTL in a comment.

---

## Sources

### Primary (HIGH confidence)
- `src/stores/auth-store.ts` — Exact `isAdmin`/`setIsAdmin`/`clearAuth`/`partialize` pattern that `isGm` must mirror
- `src/components/sheet/SheetPanel.tsx` — Exact `isOwn` check locations (lines 47, 213, 234, 248)
- `sheet-service/src/routes/sheets.js` — Existing stub comment at line 44: "GM access in Phase 13"
- `sheet-service/src/auth.js` — `validateToken()` caching pattern (model for GM cache)
- `src/App.tsx` — Post-sync `useEffect` where `loadRooms(client)` is called — the integration point for `checkGm()`
- Matrix specification: `m.room.power_levels` state event — stable spec, not Synapse-specific
- STATE.md Phase 08 note: "isRoomAdmin is synchronous — reads from SDK in-memory room state (no API call needed since power levels are already synced)" — confirms power level access pattern

### Secondary (MEDIUM confidence)
- Matrix JS SDK API: `room.getMember(userId).powerLevel` — inferred from `getRoleLabel(member.powerLevel)` usage in `MemberPanel.tsx`; matches known SDK API
- Synapse `/_matrix/client/v3/joined_rooms` endpoint — standard Matrix CS API r0.6+; same internal Synapse URL pattern as `/_matrix/client/v3/account/whoami` already used in `auth.js`

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — no new dependencies; all patterns are direct extensions of existing code
- Architecture: HIGH — every pattern has a direct analog in the codebase (isAdmin, loadRooms, validateToken cache)
- Pitfalls: HIGH — pitfalls identified from direct code inspection (the sheet body render condition, the logout reset gap, the cache key question)

**Research date:** 2026-03-07
**Valid until:** 2026-04-07 (stable tech, no fast-moving dependencies)
