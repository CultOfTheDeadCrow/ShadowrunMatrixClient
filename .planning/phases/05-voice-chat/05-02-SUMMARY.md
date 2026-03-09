---
phase: 05-voice-chat
plan: "02"
subsystem: voice
tags: [webrtc, matrix, web-audio, rtcpeerconnection, audiocontext, analysernode]

# Dependency graph
requires:
  - phase: 05-01
    provides: voice-store (VoicePeer, useVoiceStore), RoomType.Voice detection
provides:
  - WebRTC peer connection manager with perfect negotiation and ICE buffering (webrtc.ts)
  - Matrix signaling channel wrappers (signaling.ts)
  - AnalyserNode-based speaking detector with debounce (speaking.ts)
affects:
  - 05-03 (voice hook — imports all three lib files)
  - 05-04 (voice UI — depends on hook which depends on these libs)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - Module-level Map singleton for non-serializable browser objects (RTCPeerConnection)
    - Perfect negotiation pattern for WebRTC offer/answer collision avoidance
    - ICE candidate buffering before remote description set
    - handleSignal attached as custom property on RTCPeerConnection instance
    - Web Audio API RMS-based voice activity detection with debounce timers

key-files:
  created:
    - src/lib/voice/webrtc.ts
    - src/lib/voice/signaling.ts
    - src/lib/voice/speaking.ts
  modified: []

key-decisions:
  - "handleSignal attached as custom property on RTCPeerConnection — avoids separate Map, keeps signal handling collocated with connection state"
  - "Perfect negotiation: polite = localUserId < remoteUserId (alphabetical) — deterministic tie-breaking without coordination"
  - "ICE candidates buffered in pendingCandidates array until setRemoteDescription completes — prevents addIceCandidate race condition"
  - "speaking.ts creates its own AudioContext — caller must invoke inside user gesture so browser autoplay policy allows unmuted audio"
  - "track.enabled=false for muting (reversible), track.stop() only in releaseLocalStream (full disconnect)"

patterns-established:
  - "Module-level singleton pattern: non-serializable objects (RTCPeerConnection) stored in module-level Map, never in Zustand or React state"
  - "WebRTC perfect negotiation: polite peer defers on collision, impolite peer ignores colliding offer"
  - "RMS speaking detection: Uint8Array byte time domain data, normalized to -1..1, squared sum divided by length, sqrt"

requirements-completed:
  - VOICE-01
  - VOICE-02
  - VOICE-04
  - VOICE-05

# Metrics
duration: 2min
completed: 2026-02-22
---

# Phase 5 Plan 02: Voice Chat — Core Voice Libraries Summary

**RTCPeerConnection manager with perfect negotiation and ICE buffering, Matrix signaling via net.shadownet.webrtc, and AnalyserNode speaking detector with 200ms/500ms debounce — all pure browser API, no new npm deps**

## Performance

- **Duration:** ~2 min
- **Started:** 2026-02-22T10:08:26Z
- **Completed:** 2026-02-22T10:09:47Z
- **Tasks:** 2
- **Files modified:** 3

## Accomplishments

- `webrtc.ts`: Module-level `peerConnections` Map managing RTCPeerConnection lifecycle (create, close, closeAll) with perfect negotiation pattern and ICE candidate buffering
- `signaling.ts`: `VoiceSignal` interface and `sendVoiceSignal` wrapping `client.sendEvent` with `net.shadownet.webrtc` event type
- `speaking.ts`: `createSpeakingDetector` using Web Audio API AnalyserNode for RMS calculation, 200ms on-delay / 500ms off-delay debounce, returns cleanup function

## Task Commits

Each task was committed atomically:

1. **Task 1: WebRTC peer connection manager** - `f02e3f1` (feat)
2. **Task 2: Matrix signaling channel + speaking detector** - `381dd4c` (feat)

**Plan metadata:** `c62d2b0` (docs)

## Files Created/Modified

- `src/lib/voice/webrtc.ts` - RTCPeerConnection manager with perfect negotiation, ICE buffering, handleSignal per-connection
- `src/lib/voice/signaling.ts` - VoiceSignal type, SIGNAL_EVENT_TYPE constant, sendVoiceSignal wrapper
- `src/lib/voice/speaking.ts` - createSpeakingDetector with AudioContext, AnalyserNode, debounced speaking state

## Decisions Made

- `handleSignal` attached as custom property on the RTCPeerConnection object — keeps negotiation state (makingOffer, ignoreOffer, pendingCandidates) in closure scope, accessible via a single Map lookup
- Perfect negotiation polite role determined by alphabetical userId comparison — deterministic, no coordination required
- `speaking.ts` does not create AudioContext from a `window` reference — module creates it normally; caller's responsibility to invoke from a user gesture

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- All three voice lib files in place and TypeScript-clean
- Plan 03 (useVoice hook) can now import `createPeer`, `closePeer`, `closeAllPeers`, `setLocalStream`, `getLocalStream`, `releaseLocalStream`, `getPeerSignalHandler` from webrtc.ts
- Plan 03 can import `sendVoiceSignal`, `VoiceSignal`, `SIGNAL_EVENT_TYPE` from signaling.ts
- Plan 03 can import `createSpeakingDetector` from speaking.ts
- No blockers

## Self-Check: PASSED

- FOUND: src/lib/voice/webrtc.ts
- FOUND: src/lib/voice/signaling.ts
- FOUND: src/lib/voice/speaking.ts
- FOUND: .planning/phases/05-voice-chat/05-02-SUMMARY.md
- FOUND commit: f02e3f1 (Task 1)
- FOUND commit: 381dd4c (Task 2)
- FOUND commit: c62d2b0 (metadata)

---
*Phase: 05-voice-chat*
*Completed: 2026-02-22*
