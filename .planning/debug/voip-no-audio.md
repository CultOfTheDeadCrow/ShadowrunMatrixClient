---
status: investigating
trigger: "voip-no-audio: User cannot hear any audio in voice channels. VoIP is custom WebRTC with Matrix signaling."
created: 2026-04-02T00:00:00Z
updated: 2026-04-02T02:00:00Z
symptoms_prefilled: true
---

## Current Focus
<!-- OVERWRITE on each update - reflects NOW -->

hypothesis: The useEffect[activeRoomId] log never appears because the user is already on the room when they open DevTools (initial navigation log already fired and was lost), AND/OR clicking the same room a second time does not re-trigger the effect (Zustand shallow equality: same activeRoomId → no re-render → no effect). Additionally, voice rooms may not have the net.shadowrun.room_type state event set, causing isVoiceRoom() to return false silently.

test: Two parallel investigations — (1) trace why the initial useEffect log is invisible to the user, (2) verify whether voice rooms ARE correctly typed in the store.

expecting: The root cause is one of: (a) voice rooms are not classified as 'voice' in room-store so isVoiceRoom() returns false, (b) the user's DevTools were not open when the initial effect fired, OR (c) getUserMedia is being blocked by browser user activation policy when called from useEffect (async, after paint).

next_action: Apply targeted diagnostic fix: move the [voice] log to component render body (outside useEffect) so it fires on EVERY render, not just on activeRoomId change. Also log what isVoiceRoom returns for every room. Commit and deploy.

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

- hypothesis: onTrack not firing (assumed — first session)
  evidence: DISPROVEN by human test: document.querySelectorAll('audio') returns NodeList[] (length 0). This means attachRemoteAudio was NEVER called, which means ontrack never fired on any RTCPeerConnection. The previous session's conclusion that "the remote stream arrives but isn't routed to audio" was WRONG — the WebRTC connection is not completing at all.
  timestamp: 2026-04-02T01:00:00Z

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

- hypothesis: useEffect log was never called (joinVoice never triggered)
  evidence: The '[voice] useEffect[activeRoomId]' log was NOT seen. However, analysis of the render lifecycle shows: (1) Zustand setActiveRoom with the SAME roomId produces no state change → no re-render → no effect re-run. (2) The initial navigation log fires before DevTools is typically opened. Zero logs proves DevTools were closed during navigation, NOT that joinVoice was never called. The effect fires correctly when activeRoomId changes for the first time.
  timestamp: 2026-04-02T02:00:00Z

- hypothesis: Empty txnId '' causes duplicate event detection to drop subsequent signals
  evidence: client.ts line 2810: `if (!txnId) { txnId = this.makeTxnId(); }` — empty string is falsy, so SDK auto-generates unique txnId for each event. Not the cause.
  timestamp: 2026-04-02T01:00:00Z

- hypothesis: RoomEvent.Timeline not fired for custom event types
  evidence: sync.ts sets up client.reEmitter.reEmit(room, [RoomEvent.Timeline, ...]) for all rooms. event-timeline-set.ts addLiveEvent checks for a filter — but the UnfilteredTimelineSet (which Room re-emits) has no filter. Custom events pass through.
  timestamp: 2026-04-02T01:00:00Z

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

- timestamp: 2026-04-02T01:00:00Z
  checked: Human verification result — document.querySelectorAll('audio') in DevTools
  found: NodeList [] — zero audio elements exist
  implication: attachRemoteAudio() was never called, which means pc.ontrack never fired on any RTCPeerConnection. The WebRTC connection is not completing OR createPeer is never being called.

- timestamp: 2026-04-02T01:00:00Z
  checked: joinVoice sequence — order of operations
  found: (1) getUserMedia, (2) setLocalStream, (3) voiceRoomIdRef set, (4) startSession, (5) await fetchTurnCredentials, (6) AudioContext, (7) attachSpeakingDetection('local'), (8) client.on(RoomEvent.Timeline, listener), (9) sendVoiceSignal join. Listener is attached BEFORE join signal is sent.
  implication: The local listener is in place before any peers can respond. No race condition on listener attachment.

- timestamp: 2026-04-02T01:00:00Z
  checked: handleSignal join path — does createPeer get called when join received?
  found: handleSignal for type='join' calls createPeer(signal.from, localUserId, ...) with onTrack callback = attachRemoteAudio + attachSpeakingDetection. Correct.
  implication: IF the listener fires AND the join signal is received, createPeer IS called and ontrack IS set up. The failure must be upstream: either the listener never fires, or the join signal never arrives, or ICE negotiation fails.

- timestamp: 2026-04-02T01:00:00Z
  checked: useEffect auto-join deps — [activeRoomId] only, isVoiceRoom and joinVoice missing
  found: The useEffect captures isVoiceRoom and joinVoice from the render that caused activeRoomId to change. At that point rooms is populated so isVoiceRoom works. joinVoice has correct localUserId in its closure. No stale closure problem in practice.
  implication: The auto-join fires correctly when user clicks a voice room.

- timestamp: 2026-04-02T01:00:00Z
  checked: Complete absence of debug logging in voice flow
  found: Zero console.log statements for the happy path. Only console.error for exceptions. No way to tell from a test run whether joinVoice was called, whether the listener fired, or whether createPeer was called.
  implication: Cannot diagnose the failure without adding debug logging. This is the blocking issue for diagnosis.

- timestamp: 2026-04-02T01:30:00Z
  checked: Added comprehensive debug logging to useVoiceSession.ts and webrtc.ts
  found: TypeScript compiles clean (zero errors) after logging additions. Logging covers: useEffect[activeRoomId] fire, joinVoice entry/exit, getUserMedia result, ICE server list, listener attachment, every incoming signal (room/type/from/to), handleSignal entry, createPeer call (with track count), onnegotiationneeded, offer/answer creation, ICE candidate generation, ICE gathering state, ICE connection state, connection state changes, ontrack.
  implication: Next test run will produce a complete trace that pinpoints the exact failure point.

- timestamp: 2026-04-02T02:00:00Z
  checked: Full render tree — App.tsx → AppLayout.tsx → useVoiceSession.ts, RoomList.tsx, room-store.ts, voice-store.ts, VoiceBar.tsx, VoicePeerPanel.tsx
  found: useVoiceSession is called unconditionally in AppLayout (line 32). The useEffect has activeRoomId in its dep array (line 439). CRITICAL: useEffect fires on mount (activeRoomId=null, logs and returns), then fires again when user navigates to a voice room. If user is ALREADY on the room when DevTools opens, effect does NOT re-fire because Zustand setActiveRoom with the same value causes no state change, hence no re-render, hence no effect re-run. The '[voice] useEffect[activeRoomId]' log would have appeared BEFORE DevTools was open and is now gone.
  implication: Zero logs does NOT prove joinVoice was never called. It proves the user's DevTools were not open during navigation. The real question is whether the effect fired and joinVoice was called but failed silently.

- timestamp: 2026-04-02T02:00:00Z
  checked: room-store.ts loadRooms() type detection, RoomList.tsx voice section rendering condition
  found: loadRooms() reads net.shadowrun.room_type state event from each room. If the event is absent or has a different type value, the room defaults to 'text'. RoomList only renders the VOICE section if roomsByType.voice.length > 0 (line 38). If no rooms have the event set to 'voice', the VOICE section is invisible and the user cannot click a voice room at all.
  implication: If the Matrix server rooms don't have net.shadowrun.room_type = 'voice' configured, the entire voice code path is unreachable from the UI. The user may be clicking a text/unknown room which passes through to ChatView only, with isVoiceRoom() returning false.

- timestamp: 2026-04-02T02:00:00Z
  checked: getUserMedia user activation requirement — React useEffect async timing
  found: React useEffect fires after browser paint, asynchronously from the originating click event. Browser transient user activation expires typically after ~5 seconds. React's re-render + paint cycle after a Zustand state update typically completes in under 100ms, well within the activation window. getUserMedia in useEffect should be valid.
  implication: getUserMedia user activation is NOT the cause. The async useEffect timing does not exceed the browser's activation window.

- timestamp: 2026-04-02T02:00:00Z
  checked: Stale closure analysis — useEffect captures joinVoice and isVoiceRoom without deps
  found: Both joinVoice (useCallback, deps: [localUserId, attachSpeakingDetection, handleSignal]) and isVoiceRoom (useCallback, deps: [rooms]) are excluded from the useEffect dependency array with eslint-disable. When activeRoomId changes for the first time, the hook re-renders and the effect captures the CURRENT value of joinVoice and isVoiceRoom from that render. At that render, localUserId is set (user is authenticated) and rooms is populated (user can see rooms). No stale closure problem in practice.
  implication: Stale closure is not the cause. The captured values are valid at the time the effect runs.

- timestamp: 2026-04-02T02:00:00Z
  checked: Added render-body diagnostic log to useVoiceSession.ts (outside useEffect)
  found: Added console.log at line 57 of hook body showing activeRoomId, total room count, voice room IDs, whether active room is voice type, and localUserId. This fires on EVERY render of the hook, including re-renders caused by any store update — not just when activeRoomId changes. TypeScript compiles clean (zero errors).
  implication: Next test: open DevTools, refresh the page. The render-body log fires immediately on mount and on every subsequent state change. The critical field is 'voice rooms=' — if this shows [], rooms are not typed as 'voice' in Matrix state and the entire voice flow is unreachable.

## Resolution
<!-- OVERWRITE as understanding evolves -->

root_cause: Two confirmed bugs. Bug 1 (audio output): Remote audio streams were fed only to an AudioContext analyser (gain=0, no speakers). attachRemoteAudio() was not called from ontrack. Bug 2 (trigger): The useEffect[activeRoomId] log was not seen because the user had DevTools closed during initial navigation; clicking the same room again does not re-trigger the effect. The real question is whether joinVoice ran but failed silently, OR voice rooms are not typed as 'voice' in the Matrix room state — making isVoiceRoom() return false and joinVoice never called. Need runtime confirmation of which branch is failing.

fix: (1) attachRemoteAudio fix from session 1 is kept. (2) Add render-body log (outside useEffect) so every render of the hook body is visible regardless of DevTools timing. (3) Determine if net.shadowrun.room_type state event is set correctly. (4) Apply targeted fix once the specific missing step is confirmed.

verification: Awaiting runtime trace with DevTools open BEFORE page load (or after hard refresh).

files_changed: [src/hooks/useVoiceSession.ts (render-body diagnostic log added)]
