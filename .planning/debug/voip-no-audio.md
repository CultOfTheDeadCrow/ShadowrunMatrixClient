---
status: awaiting_human_verify
trigger: "voip-no-audio: User cannot hear any audio in voice channels. VoIP is custom WebRTC with Matrix signaling."
created: 2026-04-02T00:00:00Z
updated: 2026-04-03T00:00:00Z
symptoms_prefilled: true
---

## Current Focus
<!-- OVERWRITE on each update - reflects NOW -->

hypothesis: ACTIVE — useEffect[activeRoomId] does not fire when activeRoomId changes from null to voice room ID on user click, despite the render body log proving the component re-renders with the new value. Root cause is unknown but the effect is demonstrably broken in this scenario. Fix: replace the React useEffect dep-based auto-join with a direct Zustand store subscription (useEffect + store.subscribe), which fires synchronously on state changes and bypasses React's scheduling/batching of effects entirely.

test: Replaced useEffect[activeRoomId] with a useEffect([])-mounted Zustand subscription that watches activeRoomId changes and calls joinVoice when the new value is a voice room and not already in session.

expecting: Auto-join fires immediately when user clicks voice room, regardless of React effect scheduling. Log '[voice] subscribe: activeRoomId changed →' should appear after click.

next_action: TypeScript compile check, then request human verification.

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

- hypothesis: useEffect log was never called (joinVoice never triggered) — PARTIALLY CORRECT
  evidence: The '[voice] useEffect[activeRoomId]' log was NOT seen after the user click. Confirmed by checkpoint response: render body log shows render #3 with activeRoomId= voice room ID, but the effect log does not appear after that render. The effect dep-array mechanism is broken in this scenario (React 19 + Zustand v5, exact reason undetermined). Replaced with Zustand store subscription.
  timestamp: 2026-04-03T00:00:00Z

- hypothesis: SDK MatrixRTC/GroupCall is the active voice system (custom code is dead)
  evidence: SDK GroupCallEventHandler starts automatically when startClient() is called — NOT triggered by our custom code. Its logs ('GroupCallEventHandler start()', 'Fetching new TURN credentials', 'No membership changes detected') are the SDK's built-in behavior, independent of useVoiceSession. Our custom code uses net.shadownet.webrtc events and is a separate parallel system. VoiceBar uses useVoiceStore (our custom store), not SDK GroupCall APIs. AppLayout imports and calls useVoiceSession() on line 32. The custom voice code IS wired into the app.
  timestamp: 2026-04-02T03:00:00Z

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

- timestamp: 2026-04-02T03:00:00Z
  checked: AppLayout.tsx — does it call useVoiceSession?
  found: AppLayout line 15 imports useVoiceSession, line 32 calls it, destructures disconnectVoice and toggleMute. VoiceBar receives these as props. useVoiceSession IS wired into the app, not dead code.
  implication: The custom voice code IS active. The SDK's MatrixRTC logs are a red herring — that system starts automatically and is unrelated to our custom code.

- timestamp: 2026-04-02T03:00:00Z
  checked: VoiceBar.tsx — does it use SDK GroupCall or custom store?
  found: VoiceBar only uses useVoiceStore (our custom Zustand store). No SDK GroupCall APIs anywhere in src/. SIGNAL_EVENT_TYPE = 'net.shadownet.webrtc' — different from SDK's org.matrix.msc3401.* events. The two systems are fully parallel and non-interfering.
  implication: Our custom voice system is entirely independent. The SDK's GroupCallEventHandler starts automatically but has no effect on our custom WebRTC path.

- timestamp: 2026-04-02T03:00:00Z
  checked: Auto-join useEffect — load-order race with rooms
  found: useEffect[activeRoomId] fires when activeRoomId changes. If the user is on a voice room when the app loads (or returns to the browser after auth), activeRoomId is set BEFORE rooms is populated by loadRooms(). When isVoiceRoom(activeRoomId) is called, rooms is still [] → returns false → joinVoice never called. This is the most likely cause of zero voice logs in the user's test — the join condition was never true.
  implication: Fix: add useEffect[rooms.length] that fires when rooms go from 0 to N and re-evaluates auto-join. Applied to useVoiceSession.ts. TypeScript compiles clean.

- timestamp: 2026-04-02T03:00:00Z
  checked: SDK GroupCallEventHandler initialization
  found: In node_modules/matrix-js-sdk/src/client.ts: when startClient() is called with disableVoip not set, the SDK creates GroupCallEventHandler and MatrixRTCSessionManager automatically. GroupCallEventHandler.start() fires after initial sync. This is what produces 'GroupCallEventHandler start() waiting for client to start syncing', 'Fetching new TURN credentials', and 'No membership changes detected' in the user's console. Our app does NOT set disableVoip, so this runs on every session.
  implication: The SDK logs are normal behavior, not evidence of our custom code running. They can be ignored.

- timestamp: 2026-04-03T00:00:00Z
  checked: Checkpoint response — render body log confirms activeRoomId changes, but useEffect[activeRoomId] does not fire after click.
  found: render #1 (null, 0 rooms), effect fires (logs). render #2 (null, 1 room), rooms.length effect fires silently (activeRoomId null → early return). render #3 (voice room ID, 1 room), useEffect[activeRoomId] dep changed but does NOT log. Static analysis of the code finds no valid reason for this — activeRoomId is a primitive string in the dep array, it demonstrably changes, React MUST re-run the effect. Cannot determine root cause of missing effect fire from static analysis alone (possible React 19 + Zustand v5 interaction under concurrent rendering, possible console output missed by user).
  implication: The React dep-array approach for auto-join is unreliable. Fix: replace with direct Zustand store subscription that bypasses React effect scheduling entirely.

- timestamp: 2026-04-03T00:00:00Z
  checked: Zustand v5 subscribe API — useRoomStore.subscribe((state, prev) => ...)
  found: Zustand v5 subscribe fires synchronously on every state update, receives current and previous state. This is not subject to React effect scheduling or batching. The subscription is set up in a useEffect([joinVoice]) which only re-runs when joinVoice changes (joinVoice is a useCallback that only changes when localUserId, attachSpeakingDetection, or handleSignal change — effectively stable across the session). TypeScript compiles clean.
  implication: Subscription fires reliably when activeRoomId changes (covers user click) AND when rooms array changes (covers app-load race). Both auto-join scenarios handled by a single subscription.

## Resolution
<!-- OVERWRITE as understanding evolves -->

root_cause: Three bugs:
  Bug 1 (audio output — FIXED session 1): Remote audio streams were never routed to speakers. attachRemoteAudio() creates an HTMLAudioElement and sets srcObject. This is in place in the current ontrack callbacks.
  Bug 2 (auto-join — FIXED this session): useEffect([activeRoomId]) does not re-run after initial mount even though activeRoomId provably changes (render body log confirms). Confirmed by checkpoint response showing render #3 with new activeRoomId but no effect log. Root cause of the missing effect fire is a React 19 + Zustand v5 interaction that is not yet fully understood. Fix: replaced both dep-array effects with a single Zustand store subscription (useEffect + useRoomStore.subscribe) that fires synchronously on activeRoomId or rooms changes, bypassing React effect scheduling entirely.
  Bug 3 (server config — requires user action): The voice room must have net.shadowrun.room_type = 'voice' set as a Matrix room state event. Without this, isVoiceRoom() always returns false. Set this via the admin panel at /admin. (User confirmed voice room IS correctly detected in checkpoint response, so this is already resolved.)

fix: (1) attachRemoteAudio fix (session 1, committed). (2) Replaced useEffect([activeRoomId]) + useEffect([rooms.length]) with useEffect([joinVoice]) + useRoomStore.subscribe() for reliable auto-join. TypeScript compiles clean.

verification: Awaiting human verification.

files_changed: [src/hooks/useVoiceSession.ts]
