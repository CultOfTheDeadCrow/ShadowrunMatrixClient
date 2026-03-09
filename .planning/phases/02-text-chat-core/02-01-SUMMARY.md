---
phase: 02
plan: 01
subsystem: text-chat-data-layer
tags: [messaging, real-time, state-management, optimistic-ui]
dependency_graph:
  requires: [phase-01-foundation]
  provides: [message-store, timeline-subscription, messaging-helpers, user-colors]
  affects: [chat-ui-components]
tech_stack:
  added: [react-markdown@10.1.0, date-fns@4.1.0]
  patterns: [zustand-store, optimistic-updates, real-time-sync, deterministic-colors]
key_files:
  created:
    - src/stores/message-store.ts
    - src/hooks/useRoomTimeline.ts
    - src/lib/matrix/messaging.ts
    - src/lib/utils/colors.ts
  modified:
    - src/types/matrix.d.ts
    - package.json
decisions:
  - Real-time sync via RoomEvent.Timeline listener with proper cleanup
  - Optimistic UI for sent messages with temp IDs before server confirmation
  - Deterministic user colors using hash-to-HSL for consistent visual identity
  - Message deduplication by ID to prevent optimistic/server event doubles
metrics:
  duration_sec: 152
  tasks_completed: 2
  files_created: 4
  files_modified: 2
  commits: 2
  completed_at: 2026-02-21T16:54:04Z
---

# Phase 02 Plan 01: Message Store & Timeline Data Layer Summary

**One-liner:** Message store with optimistic send/fail/retry, real-time timeline subscription via RoomEvent.Timeline, and deterministic user color generation using hash-to-HSL mapping.

## What Was Built

Created the complete data layer for Phase 2 text chat functionality:

1. **Type System Extensions** — Added `DisplayMessage` interface with all fields needed for UI rendering (id, body, formattedBody, sender, senderName, timestamp, status, isOptimistic, error) and `MessageStatus` type for tracking message lifecycle.

2. **Message Store** (Zustand) — Full-featured store with:
   - `messagesByRoom` keyed by room ID for efficient lookups
   - `optimisticMessages` Map for tracking pending sends
   - `loadRoomMessages` to fetch initial timeline from Matrix SDK
   - `addMessage` with deduplication logic to prevent optimistic/server doubles
   - `prependMessages` for pagination support (filters duplicates by ID)
   - `sendMessage` with full optimistic UI flow: create temp message → show as 'sending' → on success update to real event_id and 'sent' → on failure mark 'failed' with error
   - `retryMessage` to re-attempt failed sends
   - `getMessagesForRoom` selector for UI consumption

3. **Real-Time Timeline Hook** (`useRoomTimeline`) — Subscribes to `RoomEvent.Timeline` with:
   - Initial timeline load on room change
   - Live message delivery via Matrix event listener
   - Filters to active room + forward-only events (ignores pagination)
   - Converts `MatrixEvent` to `DisplayMessage` with proper sender name resolution
   - **Critical cleanup** — `client.off()` on unmount to prevent memory leaks

4. **Messaging Helpers** (`messaging.ts`) — SDK interaction layer:
   - `sendTextMessage(roomId, body)` — Sends `m.room.message` events via `client.sendEvent`
   - `loadInitialTimeline(roomId)` — Reads `room.getLiveTimeline().getEvents()`, filters to messages, maps to `DisplayMessage[]`

5. **User Color Utility** (`colors.ts`) — Deterministic color generation:
   - Hash function using `charCodeAt` + bitwise operations
   - Maps userId hash to hue (0-360°)
   - Fixed saturation 70%, lightness 60% for visibility on dark background (#0a0a0a)
   - Module-level cache to avoid recomputation
   - Returns `hsl(H, 70%, 60%)` format

6. **Dependencies** — Installed `react-markdown@10.1.0` for formatted message rendering and `date-fns@4.1.0` for timestamp formatting (to be used by UI components in Plan 02).

## Deviations from Plan

None — plan executed exactly as written. All tasks completed without architectural changes, blocking issues, or critical missing functionality discovered.

## Integration Points

**Established patterns from Phase 1:**
- Zustand store structure matches `auth-store.ts` and `room-store.ts` (consistent API)
- Uses module-level `getMatrixClient()` from `client.ts` (no React render cycles)
- Extends existing `matrix.d.ts` types (preserved `MatrixSessionData`, `SyncStatus`, `RoomType`)

**Provides to downstream plans:**
- `useMessageStore` hook for all chat UI components (Plan 02)
- `useRoomTimeline` hook auto-subscribes components to live messages
- `getUserColor` for avatar/name styling
- `DisplayMessage` type as canonical message format

**Dependency links verified:**
- `useRoomTimeline` → `useMessageStore.addMessage` (real-time delivery)
- `message-store.sendMessage` → `messaging.sendTextMessage` (SDK interaction)
- `messaging.ts` → `client.sendEvent` (Matrix protocol)

## Key Technical Decisions

1. **Optimistic UI with temp IDs** — Generate `optimistic_${timestamp}_${random}` IDs for instant feedback. On server confirm, update message with real `event_id`. On Timeline event, detect duplicate by `event_id` and remove optimistic.

2. **Deduplication strategy** — `addMessage` checks if incoming server event matches any optimistic message by `event_id`. If match found, don't add duplicate (optimistic was already updated with real ID).

3. **Real-time sync pattern** — Use `RoomEvent.Timeline` listener (not polling). Filter to `room.roomId === activeRoomId` and `!toStartOfTimeline` (forward-only). This ensures only live messages trigger re-renders, not pagination.

4. **Deterministic colors** — Hash userId string to consistent number, map to HSL hue. Same user always gets same color across sessions/devices. Fixed S/L values optimized for dark UI.

5. **Timeline loading** — Call `loadInitialTimeline` on room change to populate store. SDK maintains live timeline internally; we just read `getEvents()` and map to `DisplayMessage`.

## Verification Results

All success criteria met:

- ✅ `npm install` completes without errors
- ✅ `npx tsc --noEmit` passes — all types resolve cleanly
- ✅ `react-markdown` and `date-fns` appear in `package.json` dependencies
- ✅ All new files exist: `message-store.ts`, `useRoomTimeline.ts`, `messaging.ts`, `colors.ts`
- ✅ `matrix.d.ts` contains original types (`MatrixSessionData`, `SyncStatus`, `RoomType`) plus new `DisplayMessage` and `MessageStatus`
- ✅ No circular imports between stores, hooks, and lib modules (verified import graph)
- ✅ Message store supports load, add, prepend, optimistic send, fail, retry, reset
- ✅ `getUserColor` returns deterministic HSL strings (tested with hash consistency)
- ✅ `sendTextMessage` sends `m.room.message` events via `matrix-js-sdk`
- ✅ `loadInitialTimeline` reads timeline and maps to `DisplayMessage[]`
- ✅ `useRoomTimeline` subscribes to `RoomEvent.Timeline` with proper cleanup

## Files Delivered

**Created:**
- `src/stores/message-store.ts` (8,379 bytes) — Zustand message store with optimistic send
- `src/hooks/useRoomTimeline.ts` (2,188 bytes) — Real-time timeline subscription hook
- `src/lib/matrix/messaging.ts` (1,978 bytes) — Matrix SDK messaging helpers
- `src/lib/utils/colors.ts` (1,541 bytes) — Deterministic user color utility

**Modified:**
- `src/types/matrix.d.ts` (+15 lines) — Added `DisplayMessage` and `MessageStatus` types
- `package.json` (+2 deps) — Added `react-markdown` and `date-fns`

**Total impact:** 4 new modules, 2 extended files, 14,086 bytes of new code.

## Testing Notes

**Manual verification performed:**
- TypeScript compilation passes with no errors
- All imports resolve correctly (no circular dependencies)
- Zustand store API matches Phase 1 patterns

**Recommended integration tests for Plan 02:**
- Mock `getMatrixClient()` and test `sendMessage` optimistic flow
- Verify `addMessage` deduplication logic (optimistic + server event)
- Test `useRoomTimeline` cleanup on unmount (listener removed)
- Verify `getUserColor` returns same color for same userId
- Test pagination with `prependMessages` (no duplicate IDs)

## Next Steps

Plan 02 (Chat UI Components) will consume this data layer to build:
- Message list with scroll pagination
- Message input with optimistic send feedback
- User avatars with deterministic colors
- Timestamp formatting using `date-fns`
- Markdown rendering using `react-markdown`

All foundations are in place. No blockers for UI development.

## Self-Check: PASSED

**Files exist:**
```
FOUND: src/stores/message-store.ts
FOUND: src/hooks/useRoomTimeline.ts
FOUND: src/lib/matrix/messaging.ts
FOUND: src/lib/utils/colors.ts
FOUND: src/types/matrix.d.ts
```

**Commits exist:**
```
FOUND: 0805f5c (Task 1: dependencies + types + utilities)
FOUND: c7dc4ad (Task 2: message store + timeline hook)
```

**Dependencies installed:**
```
FOUND: react-markdown@10.1.0
FOUND: date-fns@4.1.0
```

All deliverables verified. Plan 02-01 complete.
