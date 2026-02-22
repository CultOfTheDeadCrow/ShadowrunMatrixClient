---
phase: 05-voice-chat
plan: "04"
subsystem: ui
tags: [react, webrtc, matrix, zustand, hooks, voice]

# Dependency graph
requires:
  - phase: 05-01
    provides: voice-store (VoicePeer, useVoiceStore with addPeer/removePeer/updatePeerSpeaking/setMuted/startSession/endSession)
  - phase: 05-02
    provides: webrtc.ts (createPeer, closePeer, closeAllPeers, setLocalStream, getLocalStream, releaseLocalStream, getPeerSignalHandler), signaling.ts (sendVoiceSignal, SIGNAL_EVENT_TYPE, VoiceSignal), speaking.ts (createSpeakingDetector)
  - phase: 05-03
    provides: VoiceBar component, VoicePeerPanel component, voice.css styles
provides:
  - useVoiceSession hook — orchestrates WebRTC join/leave, mute, signaling, speaking detection
  - AppLayout integration — VoiceBar + VoicePeerPanel rendered, voice reset on logout
  - RoomList VOICE group — voice rooms appear in sidebar under // VOICE section
  - layout.css 3-row grid — status bar at row 3, voice bar slot at row 2
  - voice.css imported in App.tsx
affects: [06-final-polish]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - useVoiceStore.getState() in all event handlers (avoids stale closure issues — same pattern as Phase 4 forum)
    - to='*' broadcast convention for join/disconnect/mute signals; peers filter by to==='*' OR to===localUserId
    - Auto-join via useEffect watching activeRoomId: if voice room and not already in session, joinVoice()
    - VoicePeerPanel rendered as conditional child in AppLayout grid (position:fixed handles layout isolation)
    - track.enabled=false for mute (reversible); track.stop() only in releaseLocalStream (full disconnect)

key-files:
  created:
    - src/hooks/useVoiceSession.ts
  modified:
    - src/components/layout/AppLayout.tsx
    - src/styles/layout.css
    - src/components/rooms/RoomList.tsx
    - src/App.tsx

key-decisions:
  - "Signaling listener filters: to==='*' OR to===localUserId — broadcast join/disconnect/mute signals use to='*', directed WebRTC signals use userId"
  - "VoicePeerPanel rendered as conditional sibling in grid (isInSession guard); position:fixed in voice.css isolates it from grid layout"
  - "Auto-join triggered by activeRoomId useEffect in useVoiceSession, not by explicit sidebar handler — single responsibility"
  - "Logout disconnects voice first (await disconnectVoice) before Matrix logout to ensure clean signal broadcast"

patterns-established:
  - "Voice session lifecycle: getUserMedia -> setLocalStream -> startSession -> attach speaking -> listen signals -> broadcast join"
  - "Disconnect lifecycle: broadcast disconnect -> remove listener -> cleanup speaking detectors -> closeAllPeers -> releaseLocalStream -> endSession"

requirements-completed:
  - VOICE-01
  - VOICE-02
  - VOICE-05
  - VOICE-06

# Metrics
duration: 2min
completed: 2026-02-22
---

# Phase 5 Plan 04: Voice Chat Integration Summary

**useVoiceSession hook wiring Matrix signaling + WebRTC + speaking detection into AppLayout with auto-join on voice room click and persistent voice bar**

## Performance

- **Duration:** 2 min
- **Started:** 2026-02-22T09:56:00Z
- **Completed:** 2026-02-22T09:58:04Z
- **Tasks:** 2
- **Files modified:** 5

## Accomplishments
- useVoiceSession hook: auto-join on voice room selection, persists across room navigation, mute via track.enabled, disconnect cleans up all WebRTC resources
- AppLayout wired to useVoiceSession: VoiceBar (always rendered), VoicePeerPanel (conditional on isInSession), voice reset on logout
- RoomList shows VOICE group for voice rooms (conditionally rendered when voice rooms exist)
- layout.css updated to 3-row grid (1fr auto auto), status bar moved to row 3
- voice.css imported in App.tsx — voice styles now applied globally

## Task Commits

Each task was committed atomically:

1. **Task 1: useVoiceSession hook (WebRTC orchestration)** - `eac2b19` (feat)
2. **Task 2: AppLayout integration, layout CSS grid, RoomList voice group, CSS import** - `b0a4272` (feat)

**Plan metadata:** (docs commit follows)

## Files Created/Modified
- `src/hooks/useVoiceSession.ts` - Orchestrates getUserMedia, WebRTC signaling, speaking detection, store updates; returns disconnectVoice/toggleMute
- `src/components/layout/AppLayout.tsx` - Integrates useVoiceSession, renders VoiceBar + VoicePeerPanel, disconnects voice on logout
- `src/styles/layout.css` - grid-template-rows: 1fr auto auto; status-bar at grid-row: 3/4
- `src/components/rooms/RoomList.tsx` - Adds VOICE group for voice rooms below FORUMS
- `src/App.tsx` - Imports voice.css after forum.css

## Decisions Made
- Signaling listener accepts `to === '*'` OR `to === localUserId` — broadcast convention for join/disconnect/mute; directed for WebRTC offer/answer/ICE
- VoicePeerPanel rendered as conditional sibling in AppLayout grid; position:fixed in voice.css provides layout isolation without grid column changes
- Auto-join triggered by useEffect in useVoiceSession watching activeRoomId — hook lives in AppLayout so persists across room navigation
- Logout flow awaits disconnectVoice before Matrix logout to ensure disconnect signal is broadcast to peers

## Deviations from Plan

None — plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None — no external service configuration required.

## Next Phase Readiness
- Voice feature is fully integrated end-to-end: store, WebRTC libs, UI components, orchestration hook, and layout all connected
- Phase 5 (Voice Chat) is now complete — all 4 plans done
- Phase 6 (Final Polish) can begin: the entire feature set (text, forum, presence, voice) is in place

---
*Phase: 05-voice-chat*
*Completed: 2026-02-22*

## Self-Check: PASSED

- FOUND: src/hooks/useVoiceSession.ts
- FOUND: src/components/layout/AppLayout.tsx
- FOUND: src/styles/layout.css
- FOUND: src/components/rooms/RoomList.tsx
- FOUND: src/App.tsx
- FOUND: .planning/phases/05-voice-chat/05-04-SUMMARY.md
- FOUND commit: eac2b19
- FOUND commit: b0a4272
