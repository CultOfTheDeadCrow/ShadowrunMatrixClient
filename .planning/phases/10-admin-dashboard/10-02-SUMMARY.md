---
phase: 10-admin-dashboard
plan: 02
subsystem: ui
tags: [admin, rooms, synapse, matrix-sdk, typescript, polling]

# Dependency graph
requires:
  - phase: 10-01
    provides: adminApi.ts with synapseAdminFetch(), AdminLayout with tab scaffold, admin.css styles
  - phase: 01-foundation
    provides: getMatrixClient() singleton, useAuthStore, net.shadowrun.room_type state event pattern
provides:
  - src/admin/RoomsPanel.tsx with room list, create modal, type-change, delete with async poll
  - AdminLayout.tsx updated to render RoomsPanel in rooms tab slot
affects:
  - 10-03-users-panel (AdminLayout now renders both panels)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Room list from /_synapse/admin/v2/rooms?limit=100&order_by=name via synapseAdminFetch"
    - "Room type resolved from local Matrix SDK state (room.currentState.getStateEvents) — not a separate API call"
    - "Matrix Client API (client.createRoom) for room creation — NOT Synapse Admin API — ensures proper membership"
    - "sendStateEvent('net.shadowrun.room_type', {type}, '') for inline type change with optimistic UI + revert"
    - "DELETE /_synapse/admin/v2/rooms/{encodeURIComponent(roomId)} returns delete_id; poll delete_status/1500ms until complete/failed"
    - "ReactDOM.createPortal for modals (z-index 10002, above dossier at 10001)"
    - "useGlitchHover(350) on all action buttons — [DELETE], [CONFIRM], [CANCEL], [CREATE], [+ NEW ROOM]"

key-files:
  created:
    - src/admin/RoomsPanel.tsx
  modified:
    - src/admin/AdminLayout.tsx

key-decisions:
  - "Room list loaded from Synapse Admin API (v2/rooms) — single call for all server rooms including those the admin is not a member of"
  - "Room type resolved locally from Matrix SDK in-memory state (currentState.getStateEvents) — no extra API call; defaults to text if room not in local state"
  - "Matrix Client API used for createRoom (not Synapse Admin API) — ensures admin is added as member with proper power level; Admin API creates rooms without membership"
  - "Inline type change uses optimistic update — select value flips immediately, reverts on sendStateEvent error with per-row error display"
  - "Delete polling: 1500ms interval, max 60 attempts (90s), breaks on complete/throws on failed — same pattern documented in STATE.md critical patterns"
  - "Separate RoomRow sub-component for per-row glitch hook instances — avoids combined-textContent artifact (Phase 08-03 precedent)"
  - "string literal presets used for createRoom ('private_chat', 'private') cast to SDK param types — avoids importing Preset/Visibility enum (SDK exports confirmed available but cast approach is cleaner)"

# Metrics
duration: 256 sec
completed: 2026-02-24
---

# Phase 10 Plan 02: RoomsPanel Summary

**RoomsPanel built with room list from Synapse Admin API, inline type-change via sendStateEvent, async-polled deletion, and create-room modal using Matrix Client API — wired into AdminLayout rooms tab**

## Performance

- **Duration:** ~4 min
- **Started:** 2026-02-24T16:06:37Z
- **Completed:** 2026-02-24
- **Tasks:** 2 of 2 complete
- **Files modified:** 2

## Accomplishments

- Created `src/admin/RoomsPanel.tsx` (499 lines) with full room management functionality
- Room list fetched from `/_synapse/admin/v2/rooms?limit=100&order_by=name` via synapseAdminFetch
- Room type resolved from local Matrix SDK room state (no extra API call per room)
- Inline type `<select>` with optimistic update; sendStateEvent writes type state event; sidebar re-groups automatically via existing room-store listener
- Delete with async poll: DELETE API returns `delete_id`; polls `delete_status/{delete_id}` every 1500ms; 90s max wait; removes room from local list on complete
- Create room modal: Matrix Client `createRoom()` API (preset: private_chat, visibility: private) followed by `sendStateEvent` to set room type
- Both modals use `ReactDOM.createPortal` to `document.body` at z-index 10002
- `useGlitchHover(350)` applied to all action buttons per project convention
- AdminLayout updated to render `<RoomsPanel />` in the rooms tab slot

## Task Commits

1. **Task 1: Build RoomsPanel with list, type-change, and delete** — `d77f392`
2. **Task 2: Wire RoomsPanel into AdminLayout** — included in `f627674` (10-03 commit that updated AdminLayout before this plan ran — Task 2 work already present in HEAD)

## Files Created/Modified

- `src/admin/RoomsPanel.tsx` — Full room management panel: list, create modal, inline type select, delete confirm modal with async poll
- `src/admin/AdminLayout.tsx` — RoomsPanel imported and rendered in rooms tab slot (alongside UsersPanel from plan 10-03)

## Implementation Details

### Room list loading and type resolution

Room list comes from `synapseAdminFetch('/_synapse/admin/v2/rooms?limit=100&order_by=name')`. This endpoint returns all server rooms including ones the admin is not a member of.

For each room, `resolveRoomType(roomId)` checks `getMatrixClient()?.getRoom(roomId)?.currentState.getStateEvents('net.shadowrun.room_type', '')`. If the room is not in local SDK state (admin not a member), or if no state event exists, it defaults to `'text'`.

### Room creation API choice

`client.createRoom()` (Matrix Client API) is used — NOT the Synapse Admin API. The Matrix Client API adds the creator as a member with full power levels. The Synapse Admin API creates rooms without proper membership setup. After creation, `sendStateEvent(room_id, 'net.shadowrun.room_type', { type }, '')` sets the type, which the existing room-store listener picks up to add it to the sidebar.

### Delete polling implementation

1. `DELETE /_synapse/admin/v2/rooms/{encodeURIComponent(roomId)}` with body `{ block: false, purge: false }` — returns `{ delete_id }`
2. `pollDeleteStatus(deleteId)` loops up to 60 times at 1500ms intervals
3. `GET /_synapse/admin/v2/rooms/delete_status/{delete_id}` → checks `status` field
4. `'complete'` breaks the loop; `'failed'` throws; timeout after 90s throws
5. Room removed from `rooms` state array on success

### Type change and sidebar re-group mechanism

When the inline `<select>` changes:
1. Optimistic update: `setRooms()` updates `roomType` field immediately
2. `client.sendStateEvent(roomId, 'net.shadowrun.room_type', { type: newType }, '')` sends the state event
3. The Matrix client's sync listener in the existing room-store (`loadRooms`) picks up the `net.shadowrun.room_type` state event and re-groups the sidebar automatically
4. On error: `setRooms()` reverts using `resolveRoomType()` and sets a per-row error message

## Decisions Made

- Room type resolved from local SDK state (no extra API call per room) — fast and consistent with how the main app reads room types
- Matrix Client API for createRoom — proper membership setup vs. Admin API which creates headless rooms
- Separate `RoomRow` component for isolated `useGlitchHover` instances (Phase 08-03 precedent: per-button instances avoid combined-textContent glitch artifact)
- String literal presets cast to SDK param types — avoids extra enum imports, matches existing codebase style

## Deviations from Plan

### Observed context (not a deviation)

AdminLayout was already updated (in commit `f627674` — the 10-03 UsersPanel plan) to import and render `UsersPanel`. Task 2 of this plan (wire RoomsPanel into AdminLayout) added the `RoomsPanel` import and routing. Since plan 10-03 had been executed by the user before this plan ran, the AdminLayout at HEAD already contained the full panel routing including `<RoomsPanel />`. No actual deviation from plan intent.

**None — plan executed as written. All verification criteria met.**

---

*Phase: 10-admin-dashboard*
*Completed: 2026-02-24*

## Self-Check: PASSED

- FOUND: src/admin/RoomsPanel.tsx (499 lines, >150 minimum)
- FOUND: src/admin/AdminLayout.tsx (imports RoomsPanel, renders in rooms tab)
- FOUND commit: d77f392 (feat(10-02): build RoomsPanel with room list, inline type-change, and delete)
- TypeScript: npx tsc --noEmit passes with zero errors
- RoomsPanel.tsx: synapseAdminFetch at /_synapse/admin/v2/rooms CONFIRMED
- RoomsPanel.tsx: createRoom() call CONFIRMED
- RoomsPanel.tsx: delete_status polling CONFIRMED
- RoomsPanel.tsx: sendStateEvent net.shadowrun.room_type CONFIRMED
- RoomsPanel.tsx: encodeURIComponent in DELETE URL CONFIRMED
- RoomsPanel.tsx: ReactDOM.createPortal for modals CONFIRMED
- RoomsPanel.tsx: useGlitchHover(350) on action buttons CONFIRMED
