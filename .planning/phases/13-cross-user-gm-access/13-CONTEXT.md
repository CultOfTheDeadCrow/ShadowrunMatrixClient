# Phase 13: Cross-User Viewing & GM Access - Context

**Gathered:** 2026-03-07
**Status:** Ready for planning

<domain>
## Phase Boundary

Confirm party members can view any runner's sheet read-only (already built in Phase 12 via `isOwn` gating — this phase verifies it works end-to-end), and add GM designation that grants full edit access to all sheets globally. GM is identified by Matrix power level ≥50 in any joined room. No new screens — GM edits via the existing individual sheet panel.

</domain>

<decisions>
## Implementation Decisions

### GM designation mechanism
- GM = Matrix power level ≥50 in any joined room (moderator threshold)
- Power level is checked against any joined room — having ≥50 in at least one room makes the user GM globally
- No per-room GM scope — GM access applies to all sheets everywhere in the app

### GM status caching (client-side)
- GM status is resolved once at login/startup by reading power levels from the Matrix SDK (`client.getRooms()` already used in room-store; check `room.getMember(userId).powerLevel` across joined rooms)
- Cached in a store (extend auth-store with `isGm: boolean` and `checkGm()`, or a dedicated gm-store — Claude's discretion on where it lives)
- No per-sheet lookup — `isGm` is a session-level flag available app-wide

### Backend GM enforcement
- Backend verifies GM status on every cross-user PUT `/sheets/:userId` (where token userId ≠ target userId)
- Sheet service queries Synapse `/_matrix/client/v3/joined_rooms` for the requester, then checks power levels in any of those rooms via `/_matrix/client/v3/rooms/{roomId}/state/m.room.power_levels/`
- If requester has power level ≥50 in any joined room → allow cross-user PUT
- If not → 403 response
- Same authentication path as existing whoami check: Node communicates with Synapse via internal Podman network (`http://synapse:8008`)

### Edit access in SheetPanel
- Condition expands from `isOwn` to `isOwn || isGm` for showing [EDIT] button
- Same [EDIT] button label — no special "GM EDIT" or "OVERRIDE" styling
- Same [SAVE]/[CANCEL] flow as own sheet — no confirmation dialog before saving
- No visual indicator in the panel that the user is in "GM mode"

### Own sheet (no change)
- GM edits their own sheet via the existing `isOwn` path — no special handling needed

### Cross-user read-only for party members
- Already works from Phase 12 (`isOwn` gates edit; non-owners see read-only with no [EDIT])
- Phase 13 confirms this works end-to-end — no UI changes needed for regular members
- Backend GET `/sheets/:userId` remains open to any authenticated user — no changes

### No party overview screen
- No `GET /sheets` list-all UI in this phase
- GM accesses runner sheets via MemberPanel (same as any other user) and sees [EDIT]

### Claude's Discretion
- Whether `isGm` lives in auth-store (alongside existing `isAdmin`) or a new gm-store
- Exact Synapse API call sequence for power level verification in the backend
- In-memory caching of GM verification results on the backend (short TTL, analogous to whoami cache)
- How to handle Synapse API errors during GM check (fail-open vs fail-closed — suggest fail-closed: 403 on error)

</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/stores/auth-store.ts`: Already has `isAdmin: boolean` and `setIsAdmin()` pattern — `isGm` follows the same shape; simplest to add here
- `src/components/sheet/SheetPanel.tsx`: `isOwn` check at line ~52 gates [EDIT] visibility — change to `isOwn || isGm`
- `src/lib/sheets/api.ts`: `saveSheet()` already passes userId + auth token; backend change is the key work
- Room power level access: `getMatrixClient().getRooms()` already used in room-store; `room.getMember(userId)?.powerLevel` gives the power level value
- `src/stores/room-store.ts`: `loadRooms(client)` pattern — `checkGm(client)` would follow the same shape

### Established Patterns
- `isAdmin` in auth-store: resolved post-login, persisted in Zustand (but NOT in localStorage since it's a capability flag) — `isGm` should follow same approach (in-memory only, re-checked each login)
- Node backend auth pattern: `validateToken(bearerToken)` → `userId` via whoami cache → then action; GM check adds a second verification step after userId resolution
- `useAuthStore.getState()` for reading auth state in non-React contexts (already used in `api.ts`)

### Integration Points
- `src/stores/auth-store.ts` or new `src/stores/gm-store.ts`: add `isGm` + `checkGm()`
- `src/components/sheet/SheetPanel.tsx`: expand edit condition to `isOwn || isGm`
- `src/lib/sheets/api.ts`: no client changes needed (backend handles enforcement)
- Node sheet service (`src/` on the backend): modify PUT handler to call Synapse power level check when userId ≠ token owner
- `dev-server.sh` / env: no changes needed — same internal Synapse URL used for GM verification as for whoami

</code_context>

<specifics>
## Specific Ideas

- GM check flow: React calls `client.getRooms()` at startup, iterates joined rooms, checks `room.getMember(selfId)?.powerLevel >= 50` — if any room matches, `isGm = true`
- Backend GM check: after resolving `requesterId` from token, if `requesterId !== targetUserId`, query Synapse joined rooms for `requesterId` and verify power level ≥50 in any room before allowing PUT

</specifics>

<deferred>
## Deferred Ideas

- GET /sheets list-all UI (party overview screen) — explicitly out of scope for this phase
- Per-room GM scope (GM only edits members of their active room) — rejected in favor of global GM access

</deferred>

---

*Phase: 13-cross-user-gm-access*
*Context gathered: 2026-03-07*
