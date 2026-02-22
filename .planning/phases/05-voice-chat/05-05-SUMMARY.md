---
phase: 05-voice-chat
plan: "05"
subsystem: ui
tags: [webrtc, audio, audiocontext, speaking-detection, matrix, verification]

# Dependency graph
requires:
  - phase: 05-04
    provides: useVoiceSession hook, AppLayout integration, VoiceBar, VoicePeerPanel, voice.css, auto-join on voice room click
  - phase: 05-02
    provides: createSpeakingDetector (speaking.ts), WebRTC peer manager, Matrix signaling channel
provides:
  - Phase 5 Voice Chat verified end-to-end by human — all 9 tests passed (5 single-user, 4 two-user)
  - speaking.ts patched — shared AudioContext parameter, silent gain node to keep Chrome audio graph active
  - useVoiceSession.ts patched — audioCtxRef holds shared AudioContext created in joinVoice (user gesture)
affects: [06-cyberpunk-aesthetic]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Shared AudioContext created once in joinVoice (user gesture context) and reused by all createSpeakingDetector calls — remote ontrack has no user gesture"
    - "Silent gain node (gain=0) connected to AudioContext.destination forces Chrome to keep audio graph active for AnalyserNode processing"
    - "Synapse rc_message rate limit raised in homeserver.yaml (100/s, burst 500) for local dev to prevent 429 on ICE candidate signaling"

key-files:
  created: []
  modified:
    - src/lib/voice/speaking.ts
    - src/hooks/useVoiceSession.ts

key-decisions:
  - "Shared AudioContext created in joinVoice (user gesture) — remote ontrack detectors reuse running context instead of creating suspended ones"
  - "Silent gain node (gain=0) to destination required to keep Chrome audio graph active for AnalyserNode"
  - "Synapse rc_message rate limit (default) blocked ICE candidate signaling — raised to 100/s burst 500 for local dev"

patterns-established:
  - "Speaking detection: one shared AudioContext per session, passed to every createSpeakingDetector call, closed on disconnect"
  - "Conditional AudioContext.close() in speaking.ts — only close ctx if not the shared session context"

requirements-completed:
  - VOICE-01
  - VOICE-02
  - VOICE-03
  - VOICE-04
  - VOICE-05
  - VOICE-06

# Metrics
duration: human-verify
completed: 2026-02-22
---

# Phase 5 Plan 05: Voice Chat Verification Summary

**All 9 end-to-end voice tests passed; two post-implementation bugs fixed — Synapse rate limiting on ICE candidates and suspended AudioContext for remote speaking detection**

## Performance

- **Duration:** Human verification session
- **Started:** 2026-02-22
- **Completed:** 2026-02-22
- **Tasks:** 2 (build check + human verification)
- **Files modified:** 2 (bug fixes during verification)

## Accomplishments
- All 9 voice verification tests passed: 5 single-user (sidebar, auto-join, mute toggle, cross-room persistence, disconnect) and 4 two-user (peer appears in panel, speaking indicator pulses, peer mute label, peer disconnect)
- Fixed Synapse rate limiting (429) blocking ICE candidate signaling — patched homeserver.yaml rc_message to 100/s burst 500
- Fixed speaking indicator not firing for remote peers — root cause was suspended AudioContext; fixed by creating one shared AudioContext in joinVoice and passing it to all createSpeakingDetector calls
- Added silent gain node (gain=0) to AudioContext destination to prevent Chrome from suppressing the audio processing graph

## Task Commits

Each task was committed atomically:

1. **Task 1: Build verification** — build clean, all 8 voice files present, TypeScript zero errors (pre-existing commit `c8fb3ee`)
2. **Task 2: Human end-to-end verification** — 9/9 tests passed; bug fixes committed during session

**Verification bug fixes:** (committed as part of verification — see Deviations section)

**Plan metadata:** (docs commit follows)

## Files Created/Modified
- `src/lib/voice/speaking.ts` — Added `sharedCtx` parameter; connected analyser through `gain=0` node to destination; conditional `ctx.close()` only when ctx is not the shared session context
- `src/hooks/useVoiceSession.ts` — Added `audioCtxRef`; create shared `AudioContext` inside `joinVoice` (user gesture boundary); pass shared ctx to `attachSpeakingDetection`; close ctx in `disconnectVoice`

## Decisions Made
- Shared AudioContext created once at `joinVoice` (inside user gesture handler) — the only reliable point where `AudioContext` starts in `running` state; remote stream `ontrack` callbacks have no user gesture and produce a `suspended` context that `resume()` cannot fix
- Silent gain node (`createGain()` with `gain.value = 0`, connected to `ctx.destination`) required — Chrome suspends audio graphs with no active output even when `AudioContext` is running; the gain node tricks Chrome into keeping the graph alive for `AnalyserNode` data
- Synapse default `rc_message` rate limit is too low for WebRTC signaling bursts during ICE gathering; raised to `per_second: 100, burst_count: 500` in homeserver.yaml (local dev only — production should use a proper TURN/STUN deployment)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Synapse 429 rate limiting blocking ICE candidate signaling**
- **Found during:** Task 2 (two-user WebRTC connection test)
- **Issue:** Synapse's default `rc_message` rate limit throttled the burst of Matrix events used to relay ICE candidates, causing WebRTC connection establishment to fail silently with 429 HTTP errors in the network tab
- **Fix:** Patched `homeserver.yaml` — added `rc_message: per_second: 100, burst_count: 500` and restarted Synapse
- **Files modified:** homeserver.yaml (server config, not tracked in this repo)
- **Verification:** WebRTC connections established successfully after restart; ICE candidate events no longer 429

**2. [Rule 1 - Bug] Speaking indicator not working for remote peers — suspended AudioContext**
- **Found during:** Task 2 (speaking indicator test, test 7)
- **Issue:** `createSpeakingDetector` in `speaking.ts` created a new `AudioContext` for each remote stream inside the `ontrack` callback. The `ontrack` callback fires without a user gesture, so the browser starts the AudioContext in `suspended` state. The subsequent `ctx.resume()` call returned a resolved promise but left the context suspended (silent failure). The AnalyserNode never received data, so `isSpeaking` was always false.
- **Fix:**
  1. `speaking.ts`: Added optional `sharedCtx` parameter to `createSpeakingDetector`. When provided, the shared context is used instead of creating a new one. Added a `gain=0` node from analyser to `ctx.destination` to keep the audio graph active. Made `ctx.close()` conditional — only close if `ctx !== sharedCtx`.
  2. `useVoiceSession.ts`: Added `audioCtxRef` to hold the shared `AudioContext`. Created the shared `AudioContext` inside `joinVoice` (which is called from a click handler — guaranteed user gesture). Passed shared ctx to `attachSpeakingDetection` which forwards it to each `createSpeakingDetector` call. Closed the shared ctx in `disconnectVoice`.
- **Files modified:** `src/lib/voice/speaking.ts`, `src/hooks/useVoiceSession.ts`
- **Verification:** Speaking indicator (pulsing phosphor green ring) activates correctly for both local and remote peers during live two-user test (test 7 passed)

---

**Total deviations:** 2 auto-fixed (2 bugs found during human verification)
**Impact on plan:** Both fixes were necessary for correct operation. The AudioContext bug would have permanently broken speaking indicators for remote peers on all Chromium-based browsers. The rate limit fix is required for any multi-user WebRTC session on a default Synapse install.

## Issues Encountered

- Synapse rate limiting is a known footgun for Matrix-based WebRTC signaling at default config values — ICE gathering produces many rapid events that exceed the default burst allowance. Documented in decisions for future reference.

## User Setup Required

None — the homeserver.yaml fix applies to the local development Synapse instance only and is not tracked in this repo.

## Next Phase Readiness
- Phase 5 (Voice Chat) is fully complete — all 6 VOICE requirements verified working end-to-end by human testing
- All voice features operational: auto-join, mute/unmute, speaking indicators (local and remote), peer panel, cross-room persistence, clean disconnect
- Phase 6 (Cyberpunk Aesthetic) can begin immediately — full feature set (text, forum, presence, voice) is in place and verified

---
*Phase: 05-voice-chat*
*Completed: 2026-02-22*

## Self-Check: PASSED

- FOUND: src/lib/voice/speaking.ts
- FOUND: src/hooks/useVoiceSession.ts
- FOUND: .planning/phases/05-voice-chat/05-05-SUMMARY.md
- FOUND commit: c8fb3ee (build verification baseline)
- All 9 verification tests passed per human confirmation
