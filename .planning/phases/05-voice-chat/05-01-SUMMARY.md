---
phase: 05-voice-chat
plan: "01"
subsystem: ui
tags: [zustand, typescript, webrtc, matrix, state-management]

# Dependency graph
requires:
  - phase: 04-forum-threading
    provides: RoomType type and room-store pattern established
provides:
  - Global voice session Zustand store (useVoiceStore, VoicePeer)
  - RoomType extended with 'voice' variant
  - room-store detects and groups voice rooms from net.shadowrun.room_type events
affects: [05-02, 05-03, 05-04]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - Serializable-only Zustand stores — RTCPeerConnection kept in module-level Map (webrtc.ts), not store
    - Immutable Map updates via new Map(state.peers) spread pattern

key-files:
  created:
    - src/stores/voice-store.ts
  modified:
    - src/types/matrix.d.ts
    - src/stores/room-store.ts

key-decisions:
  - "Store only serializable state in voice Zustand store — RTCPeerConnection objects go in module-level Map in webrtc.ts (Plan 02)"
  - "Peers keyed by userId in a Map for O(1) lookup and immutable update pattern"

patterns-established:
  - "Immutable Map updates: const peers = new Map(state.peers); peers.set/delete; return { peers }"
  - "Voice store reset() spreads initialState with fresh Map to avoid reference sharing"

requirements-completed: [VOICE-01, VOICE-03]

# Metrics
duration: 1min
completed: 2026-02-22
---

# Phase 5 Plan 01: Voice Chat Foundation Summary

**Zustand voice session store with VoicePeer type and 'voice' RoomType detection wired into room-store**

## Performance

- **Duration:** ~1 min
- **Started:** 2026-02-22T10:05:19Z
- **Completed:** 2026-02-22T10:05:57Z
- **Tasks:** 3
- **Files modified:** 3

## Accomplishments
- Extended `RoomType` union to include `'voice'` variant — TypeScript exhaustive checks catch missing cases in Record<RoomType, ...>
- Updated `room-store.ts` to detect voice rooms via `net.shadowrun.room_type` state event and group them in `roomsByType.voice`
- Created `voice-store.ts` with `VoicePeer` interface and all 8 actions: startSession, endSession, setMuted, addPeer, removePeer, updatePeerSpeaking, updatePeerMuted, reset

## Task Commits

Each task was committed atomically:

1. **Task 1: Extend RoomType to include 'voice'** - `8b23866` (feat)
2. **Task 2: Add 'voice' detection to room-store loadRooms** - `90b22cf` (feat)
3. **Task 3: Create voice Zustand store** - `2b65b65` (feat)

**Plan metadata:** (docs commit follows)

## Files Created/Modified
- `src/types/matrix.d.ts` - RoomType union now includes 'voice': `'text' | 'forum' | 'voice' | 'unknown'`
- `src/stores/room-store.ts` - Detection condition and roomsByType initialisation updated to include voice key
- `src/stores/voice-store.ts` - New Zustand store: VoicePeer interface + VoiceState + all 8 actions

## Decisions Made
- Store only serializable state in the Zustand store — RTCPeerConnection objects are non-serializable and will live in a module-level Map in `webrtc.ts` (Plan 02)
- `peers` stored as `Map<string, VoicePeer>` keyed by userId for O(1) lookup; each update creates a new Map (immutable pattern matching Zustand best practices)

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- Voice store interface is ready: Plans 02 (WebRTC), 03 (UI components), and 04 (voice hook) can all proceed
- `useVoiceStore` and `VoicePeer` are exported and typed — no breaking changes expected
- Voice rooms will be grouped under `roomsByType.voice` and available for Plan 03 room panel rendering

---
*Phase: 05-voice-chat*
*Completed: 2026-02-22*
