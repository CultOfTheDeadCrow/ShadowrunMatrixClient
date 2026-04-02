---
status: awaiting_human_verify
trigger: "voip-no-audio: User cannot hear any audio in voice channels. VoIP is custom WebRTC with Matrix signaling."
created: 2026-04-02T00:00:00Z
updated: 2026-04-02T00:02:00Z
symptoms_prefilled: true
---

## Current Focus
<!-- OVERWRITE on each update - reflects NOW -->

hypothesis: CONFIRMED — Remote audio tracks arrive via WebRTC but were never attached to any audio output element. onTrack callback only called attachSpeakingDetection() (silent AudioContext analysis). Fix applied: added attachRemoteAudio() which creates hidden <audio autoplay> elements per peer and assigns remoteStream to srcObject.
test: Fix applied and TypeScript check passed with zero errors.
expecting: Human to confirm audio is now heard in a live voice session.
next_action: Awaiting human verification.

## Symptoms
<!-- Written during gathering, then IMMUTABLE -->

expected: User can hear other participants in voice channels
actual: No audio heard at all — complete silence
errors: Unknown — user has not reported specific console errors yet
reproduction: Join a voice channel with another participant
started: Unknown — may have always been broken or recently regressed

## Eliminated
<!-- APPEND only - prevents re-investigating -->

- hypothesis: getUserMedia failure (mic not acquired)
  evidence: setLocalStream() is called with the stream; stream is added to RTCPeerConnection tracks; local speaking detection is attached — all require a live stream. If this had failed, joinVoice would have caught the error and called endSession().
  timestamp: 2026-04-02T00:01:00Z

- hypothesis: Local tracks not added before peer connection creation
  evidence: In webrtc.ts createPeer(), localStream tracks are added synchronously (lines 40-43) before any negotiation begins. localStream is set by setLocalStream() in joinVoice before createPeer is ever called.
  timestamp: 2026-04-02T00:01:00Z

- hypothesis: Signaling flow broken (offer/answer not completing)
  evidence: Cannot rule out network-level issues, but the signaling code path is complete: onnegotiationneeded fires → offer sent via sendVoiceSignal → handleSignal routes answer back → setRemoteDescription called → ICE flushed. Perfect negotiation pattern is correctly implemented.
  timestamp: 2026-04-02T00:01:00Z

- hypothesis: onTrack not firing
  evidence: The ontrack handler in webrtc.ts (line 74) correctly calls onTrack(remoteUserId, streams[0]) when streams[0] exists. This is standard WebRTC behavior. The problem is not that onTrack never fires, but that the callback provided to it does nothing with the audio stream.
  timestamp: 2026-04-02T00:01:00Z

- hypothesis: ICE candidate buffering broken
  evidence: webrtc.ts has correct buffering: pendingCandidates array, remoteDescriptionSet flag, flush after setRemoteDescription. This is properly implemented.
  timestamp: 2026-04-02T00:01:00Z

- hypothesis: Mute state defaults to muted
  evidence: voice-store.ts initialState has isMuted: false. startSession() explicitly sets isMuted: false. Not the cause.
  timestamp: 2026-04-02T00:01:00Z

- hypothesis: speaking.ts interferes with audio pipeline
  evidence: speaking.ts routes audio through a silentGain (gain=0) to ctx.destination for the purpose of keeping Chrome's audio graph active. This does NOT intercept or block the actual audio output — it only reads from the MediaStream for analysis. The real audio output path (which doesn't exist) is separate.
  timestamp: 2026-04-02T00:01:00Z

- hypothesis: Voice room ID incorrect / signals going to wrong room
  evidence: voiceRoomIdRef.current is set to the roomId passed into joinVoice(). The signaling listener filters by r?.roomId !== roomId. Both use the same variable. The join signal also goes to roomId directly.
  timestamp: 2026-04-02T00:01:00Z

- hypothesis: Matrix client destroyed by auth bug during signaling
  evidence: The architecture context notes this bug was already fixed. Not the current cause.
  timestamp: 2026-04-02T00:01:00Z

- hypothesis: Mic permission denied
  evidence: joinVoice() catches permission errors and shows an alert. If permissions were denied, the user would see an alert and not reach the voice session at all.
  timestamp: 2026-04-02T00:01:00Z

## Evidence
<!-- APPEND only - facts discovered -->

- timestamp: 2026-04-02T00:01:00Z
  checked: Entire src/ directory for <audio JSX elements
  found: ZERO matches. There is not a single <audio> element anywhere in the codebase.
  implication: Remote audio streams have no DOM output path — they cannot be heard regardless of WebRTC connection quality.

- timestamp: 2026-04-02T00:01:00Z
  checked: Entire src/ directory for srcObject, setSinkId, HTMLAudioElement, new Audio()
  found: ZERO matches. No code anywhere assigns a MediaStream to any audio output element.
  implication: Confirms the absence of audio output plumbing.

- timestamp: 2026-04-02T00:01:00Z
  checked: onTrack callback chain in useVoiceSession.ts lines 134-135 and 181-182
  found: Both onTrack callbacks ONLY call attachSpeakingDetection(userId, remoteStream). The remote stream is fed into an AudioContext analyser for the speaking indicator but is never routed to any audio output.
  implication: The remote audio data arrives at the browser but is silently discarded after speaking level analysis. The bug is not in WebRTC setup, signaling, or ICE — it is purely in the final step of the audio pipeline.

- timestamp: 2026-04-02T00:01:00Z
  checked: speaking.ts silentGain routing
  found: silentGain.gain.value = 0 connects analyser → silentGain → ctx.destination. This keeps Chrome's audio graph alive but outputs zero volume. Remote audio goes into the AudioContext but is explicitly silenced.
  implication: The remote stream IS being processed by AudioContext for analysis, but the AudioContext path is gain=0 (intentionally silent). There is no separate path routing the stream to the user's speakers.

- timestamp: 2026-04-02T00:01:00Z
  checked: AppLayout.tsx, VoicePeerPanel.tsx, VoiceBar.tsx for any audio rendering
  found: AppLayout renders VoiceBar and VoicePeerPanel. VoicePeerPanel renders peer avatars and names only. VoiceBar renders mute/disconnect controls only. Neither contains audio elements.
  implication: No audio output exists at any layer of the component tree.

- timestamp: 2026-04-02T00:02:00Z
  checked: TypeScript compilation after fix
  found: Zero errors (tsc --noEmit exited clean)
  implication: Fix is type-safe and does not introduce any new issues.

## Resolution
<!-- OVERWRITE as understanding evolves -->

root_cause: In useVoiceSession.ts, the onTrack callback provided to createPeer() only called attachSpeakingDetection(). The remote MediaStream was routed into a gain=0 AudioContext node for speaking level analysis but was never assigned to an HTMLAudioElement.srcObject. Consequently, remote audio arrived in the browser and was silently discarded — never reaching the user's speakers.

fix: Added attachRemoteAudio(userId, stream) and detachRemoteAudio(userId) callbacks in useVoiceSession.ts. attachRemoteAudio creates a hidden <audio autoplay> DOM element (display:none, appended to document.body), sets srcObject = stream, and stores it in an audioElements ref Map. Both onTrack call sites (join path and signal fallback path) now call attachRemoteAudio first, then attachSpeakingDetection. detachRemoteAudio is called on peer disconnect, connection failure, and full session teardown (disconnectVoice).

verification: TypeScript check passes (zero errors). Awaiting live session test.

files_changed: [src/hooks/useVoiceSession.ts]
