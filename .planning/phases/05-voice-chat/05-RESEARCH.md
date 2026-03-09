# Phase 5: Voice Chat - Research

**Researched:** 2026-02-22
**Domain:** WebRTC peer-to-peer audio mesh, Matrix signaling, speaking detection, persistent UI
**Confidence:** HIGH (core WebRTC APIs are stable and well-documented; Matrix SDK patterns verified)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **Voice entry point:** Auto-join on click — clicking the voice room in the sidebar immediately starts connecting. No intermediate join screen.
- **Voice room view:** Shows the regular chat timeline + composer (same as a text room) — for dice bots and in-session coordination. Voice is layered on top.
- **Voice persistence:** Voice persists while navigating to other rooms (text, forum). Audio continues when you switch rooms.
- **Disconnect mechanism:** [DISCONNECT] button in the persistent voice bar is the only disconnect mechanism. Navigating away does NOT end the session.
- **Peer panel position:** Right sidebar panel appears when in voice — same position as the Phase 3 member panel.
- **Peer panel contents:** Shows all connected peers with: profile avatar (Matrix profile image if set, styled initials fallback) + display name + speaking indicator.
- **Peer panel visibility:** Visible whenever you're in a voice session, regardless of which room you're viewing.
- **Avatar source:** Pull from Matrix `getUser().avatarUrl` — if absent, render styled initials in a circle (consistent with the terminal aesthetic).
- **Speaking indicator:** Pulsing phosphor green ring around the peer's avatar when speaking. Ring fades/dims when silent. Pulse animation runs while speaking, stops when audio drops below threshold.
- **Detection threshold:** Claude's discretion (smooth debounce to avoid flicker, probably ~200–300ms on, ~500ms decay).
- **Persistent voice bar:** Hidden when not in session — appears when voice connects, disappears when disconnected.
- **Voice bar visibility:** Must be visible regardless of active room (text, forum, or voice room).
- **Own mute state:** Clearly visible in the voice bar (e.g. [MIC ON] / [MIC OFF]).
- **Signaling protocol:** Matrix room messages as signaling channel (custom event type `net.shadownet.webrtc`)
- **Topology:** WebRTC mesh (already decided in Phase 1 planning)
- **TURN server:** MVP assumes same-network peers — no TURN server required, document limitation

### Claude's Discretion
- Voice bar exact layout and controls (mute, peer count/mini-avatars, disconnect)
- Speaking detection threshold (recommended: ~200ms on, ~500ms decay)
- Peer mute visibility (implement if achievable via signaling, skip if unreliable)
- How the chat timeline and voice panel coexist in the voice room view
- Avatar circle styling (border, size, initials font)

### Deferred Ideas (OUT OF SCOPE)
None — discussion stayed within phase scope.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| VOICE-01 | User can join a voice session in the designated voice room (WebRTC peer-to-peer mesh) | RTCPeerConnection perfect negotiation pattern; Matrix `net.shadownet.webrtc` signaling via `sendEvent` + `RoomEvent.Timeline` |
| VOICE-02 | User can mute/unmute their local microphone | `MediaStreamTrack.enabled = false/true` — no renegotiation required; sends mute-state signal for peer visibility |
| VOICE-03 | User can see list of connected peers with their mute status | Peer panel Zustand store tracking peerMap; mute state via signaling message; Matrix `getUser()` + `mxcUrlToHttp()` for avatars |
| VOICE-04 | User can see visual speaking indicator (pulsing glow) on active peers | AnalyserNode + RMS threshold on remote audio streams; CSS `@keyframes` pulse ring on avatar; debounce to avoid flicker |
| VOICE-05 | User can disconnect from voice session | [DISCONNECT] button: `RTCPeerConnection.close()` all peers + stop all tracks + clean up AnalyserNodes; broadcast disconnect signal |
| VOICE-06 | Persistent voice bar is visible at bottom of screen when in a voice session | New `VoiceBar` component in AppLayout grid; hidden via CSS `display:none` / conditional render when not in session; sits below main content above status bar |
</phase_requirements>

---

## Summary

This phase implements WebRTC peer-to-peer audio mesh with Matrix as the signaling channel. The core technical stack involves three distinct subsystems: (1) WebRTC `RTCPeerConnection` mesh where each peer maintains one connection to every other peer, (2) Matrix `sendEvent` + `RoomEvent.Timeline` listener for WebRTC signaling messages using custom event type `net.shadownet.webrtc`, and (3) Web Audio API `AnalyserNode` for real-time speaking detection on both local microphone and remote audio streams.

The group size (max ~8 people) is well within WebRTC mesh limits. Mesh topology becomes problematic at 4+ peers with video, but audio-only streams are far lighter — 8 audio streams at ~32kbps each is only ~256kbps upload, well within modern home broadband. The decision to skip TURN server is safe for same-network peers (home gaming group scenario) but must be documented as a known limitation for remote play.

The UI architecture requires a new Zustand `voice-store.ts` to manage voice session state globally (since voice persists across room navigation). The existing AppLayout grid needs a third row for the voice bar, and the peer panel slots into the same right-sidebar position as the Phase 3 member panel but shows voice peers instead of room members. The voice room view will show normal `ChatView` with the voice peer panel alongside it.

**Primary recommendation:** Build the voice Zustand store first, then WebRTC signaling via Matrix, then the UI components (voice bar + peer panel), then speaking detection last.

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Browser WebRTC (`RTCPeerConnection`) | Native W3C API | P2P audio mesh connections | No library needed — native browser API, stable since 2017 |
| Web Audio API (`AnalyserNode`) | Native W3C API | Speaking detection via RMS analysis | Native API, no deps, works on local + remote streams |
| `matrix-js-sdk` (already installed) | ^41.0.0-rc.0 | Signaling channel via `sendEvent` | Already in project, `RoomEvent.Timeline` + `event.getType()` pattern matches existing code |
| `zustand` (already installed) | ^5.0.11 | Global voice session state | Already in project, same pattern as presence-store.ts |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `navigator.mediaDevices.getUserMedia` | Native | Microphone access | Entry point for audio stream capture |
| CSS `@keyframes` animations | Native | Pulsing speaking ring | No library — simple box-shadow/scale pulse, same approach as existing glow effects |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Raw `RTCPeerConnection` | `simple-peer` npm library | simple-peer is 30KB+, adds abstraction; raw API is sufficient for mesh with ≤8 peers and gives full control |
| Raw `RTCPeerConnection` | PeerJS | PeerJS requires PeerJS server; adds external dependency; overkill for small group |
| `AnalyserNode` RMS | `@ricky0123/vad` VAD library | VAD library is ML-based (ONNX model, ~1MB+); overkill for speaking indicator use case |
| Matrix signaling | WebSocket signaling server | Would require new server infrastructure; Matrix is already the transport |

**Installation:** No new packages required. All APIs are browser-native or already in `package.json`.

---

## Architecture Patterns

### Recommended Project Structure
```
src/
├── stores/
│   └── voice-store.ts          # Global voice session state (isMuted, peers, isInSession)
├── lib/
│   └── voice/
│       ├── webrtc.ts            # RTCPeerConnection management, mesh lifecycle
│       ├── signaling.ts         # Matrix sendEvent wrappers for WebRTC signals
│       └── speaking.ts          # AnalyserNode speaking detection utilities
├── hooks/
│   └── useVoiceSession.ts       # Orchestrates join/leave, mute, peer events
├── components/
│   ├── voice/
│   │   ├── VoiceBar.tsx         # Persistent bottom bar (mute, peer count, disconnect)
│   │   └── VoicePeerPanel.tsx   # Right sidebar peer list with avatars + speaking rings
│   └── layout/
│       └── AppLayout.tsx        # Modified to include VoiceBar row + conditional peer panel
└── styles/
    └── voice.css                # Voice bar, peer panel, avatar circle, pulse ring keyframes
```

### Pattern 1: WebRTC Perfect Negotiation (Mesh)

**What:** Each peer pair uses the perfect negotiation pattern. When a new peer joins, the room creator (or alphabetically first userId) is "polite"; the joiner is "impolite". This eliminates caller/callee distinction.

**When to use:** Whenever two peers need to connect or renegotiate. The same code handles all peers.

**Example:**
```typescript
// Source: https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Perfect_negotiation
// lib/voice/webrtc.ts

let makingOffer = false
let ignoreOffer = false
let isSettingRemoteAnswerPending = false

// polite = our userId is alphabetically less than remote userId
const polite = localUserId < remoteUserId

pc.onnegotiationneeded = async () => {
  try {
    makingOffer = true
    await pc.setLocalDescription()
    signaler.send({ description: pc.localDescription, to: remoteUserId })
  } catch (err) {
    console.error('[webrtc] negotiation error:', err)
  } finally {
    makingOffer = false
  }
}

pc.onicecandidate = ({ candidate }) => {
  if (candidate) {
    signaler.send({ candidate, to: remoteUserId })
  }
}

// On incoming signal message:
async function handleSignal(description?: RTCSessionDescriptionInit, candidate?: RTCIceCandidate) {
  if (description) {
    const readyForOffer =
      !makingOffer && (pc.signalingState === 'stable' || isSettingRemoteAnswerPending)
    const offerCollision = description.type === 'offer' && !readyForOffer
    ignoreOffer = !polite && offerCollision
    if (ignoreOffer) return

    isSettingRemoteAnswerPending = description.type === 'answer'
    await pc.setRemoteDescription(description)
    isSettingRemoteAnswerPending = false

    if (description.type === 'offer') {
      await pc.setLocalDescription()
      signaler.send({ description: pc.localDescription, to: remoteUserId })
    }
  } else if (candidate) {
    try {
      await pc.addIceCandidate(candidate)
    } catch (err) {
      if (!ignoreOffer) throw err
    }
  }
}
```

### Pattern 2: Matrix as Signaling Channel

**What:** Use `client.sendEvent()` with custom event type `net.shadownet.webrtc` to send WebRTC signals (offers, answers, ICE candidates, mute state, disconnect). Filter incoming with `RoomEvent.Timeline` + `event.getType()`.

**When to use:** Whenever WebRTC needs to exchange signaling data between peers.

**Example:**
```typescript
// Source: https://matrix.org/docs/older/usage-of-the-matrix-js-sdk/
// lib/voice/signaling.ts

const SIGNAL_EVENT_TYPE = 'net.shadownet.webrtc'

export interface VoiceSignal {
  type: 'offer' | 'answer' | 'ice-candidate' | 'mute' | 'disconnect' | 'join'
  to: string        // target Matrix userId (for filtering — all peers receive, but only target acts)
  from: string      // sender Matrix userId
  description?: RTCSessionDescriptionInit
  candidate?: RTCIceCandidateInit
  muted?: boolean
}

// Send a signal to the voice room
export async function sendVoiceSignal(
  client: MatrixClient,
  voiceRoomId: string,
  signal: VoiceSignal
): Promise<void> {
  await client.sendEvent(voiceRoomId, SIGNAL_EVENT_TYPE, signal, '')
}

// In useVoiceSession.ts — listen for signals:
client.on(RoomEvent.Timeline, (event, room) => {
  if (room?.roomId !== voiceRoomId) return
  if (event.getType() !== SIGNAL_EVENT_TYPE) return
  if (event.getSender() === localUserId) return  // ignore own signals

  const signal = event.getContent() as VoiceSignal
  if (signal.to !== localUserId) return          // only handle signals addressed to us

  handleIncomingSignal(signal)
})
```

### Pattern 3: AnalyserNode Speaking Detection

**What:** Connect each `MediaStream` (local mic + each remote peer track) to a Web Audio `AnalyserNode`, poll RMS level with `requestAnimationFrame`, threshold with debounce to determine speaking state.

**When to use:** After `pc.ontrack` fires for remote peers; immediately after `getUserMedia` for local.

**Example:**
```typescript
// Source: https://developer.mozilla.org/en-US/docs/Web/API/AnalyserNode
// lib/voice/speaking.ts

export function createSpeakingDetector(
  stream: MediaStream,
  onSpeakingChange: (speaking: boolean) => void,
  threshold = 0.02,     // RMS level 0-1
  onDelay = 200,        // ms before marking speaking
  offDelay = 500        // ms silence before marking not-speaking
): () => void {
  const ctx = new AudioContext()
  const source = ctx.createMediaStreamSource(stream)
  const analyser = ctx.createAnalyser()
  analyser.fftSize = 512
  source.connect(analyser)

  const buffer = new Uint8Array(analyser.frequencyBinCount)
  let isSpeaking = false
  let onTimer: ReturnType<typeof setTimeout> | null = null
  let offTimer: ReturnType<typeof setTimeout> | null = null
  let rafId: number

  function calculateRMS(): number {
    analyser.getByteTimeDomainData(buffer)
    let sum = 0
    for (let i = 0; i < buffer.length; i++) {
      const normalized = (buffer[i] - 128) / 128
      sum += normalized * normalized
    }
    return Math.sqrt(sum / buffer.length)
  }

  function tick() {
    rafId = requestAnimationFrame(tick)
    const rms = calculateRMS()
    const loud = rms > threshold

    if (loud && !isSpeaking) {
      if (!onTimer) {
        onTimer = setTimeout(() => {
          isSpeaking = true
          onSpeakingChange(true)
          if (offTimer) { clearTimeout(offTimer); offTimer = null }
          onTimer = null
        }, onDelay)
      }
    } else if (!loud && isSpeaking) {
      if (!offTimer) {
        offTimer = setTimeout(() => {
          isSpeaking = false
          onSpeakingChange(false)
          if (onTimer) { clearTimeout(onTimer); onTimer = null }
          offTimer = null
        }, offDelay)
      }
    } else if (loud && isSpeaking) {
      if (offTimer) { clearTimeout(offTimer); offTimer = null }
    }
  }

  tick()

  // Return cleanup function
  return () => {
    cancelAnimationFrame(rafId)
    if (onTimer) clearTimeout(onTimer)
    if (offTimer) clearTimeout(offTimer)
    source.disconnect()
    ctx.close()
  }
}
```

### Pattern 4: Zustand Voice Store

**What:** Single store tracks the entire voice session state, accessed by VoiceBar, VoicePeerPanel, and RoomList (to detect voice room type).

**When to use:** Voice state must persist across room navigation — it cannot live in a component.

**Example:**
```typescript
// stores/voice-store.ts

export interface VoicePeer {
  userId: string
  displayName: string
  avatarUrl: string | null  // HTTP URL or null (show initials)
  isMuted: boolean
  isSpeaking: boolean
}

interface VoiceState {
  isInSession: boolean
  voiceRoomId: string | null
  isMuted: boolean
  peers: Map<string, VoicePeer>
  // actions
  startSession: (roomId: string) => void
  endSession: () => void
  setMuted: (muted: boolean) => void
  addPeer: (peer: VoicePeer) => void
  removePeer: (userId: string) => void
  updatePeerSpeaking: (userId: string, speaking: boolean) => void
  updatePeerMuted: (userId: string, muted: boolean) => void
}
```

### Pattern 5: AppLayout Grid Extension for Voice Bar

**What:** Add a third grid row between main content and status bar. Voice bar occupies `grid-row: 2 / 3`, status bar moves to `grid-row: 3 / 4`. Voice bar is `display: none` when `isInSession === false`.

**When to use:** Integrating the persistent voice bar into the existing layout grid.

```
grid-template-rows: 1fr auto auto;
// Row 1: main content
// Row 2: voice bar (hidden when not in session, no height)
// Row 3: status bar
```

### Anti-Patterns to Avoid

- **Storing RTCPeerConnection in Zustand/React state:** RTCPeerConnection is a non-serializable object that should not go into React state. Store connections in a module-level Map (like the existing `matrixClient` singleton pattern) and reference by userId.
- **Using `track.stop()` to mute:** `track.stop()` permanently ends the track and cannot be re-enabled. Use `track.enabled = false` to mute silently (sends silence frames) while keeping the track alive.
- **Removing tracks to mute:** `pc.removeTrack()` triggers renegotiation. `track.enabled = false` is silent and instant.
- **Not cleaning up AudioContext on disconnect:** Each `new AudioContext()` creates a system resource. Close them in disconnect cleanup or they leak.
- **Relying on `iceConnectionState` alone for disconnect detection:** Use `connectionstatechange` (shows `'failed'` or `'disconnected'`) as the primary signal; `iceConnectionState` is supplementary.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Signaling server | Custom WebSocket relay server | Matrix `sendEvent` in voice room | Matrix is already the transport; no new infrastructure needed |
| Race condition handling in offer/answer | Custom state machine | WebRTC Perfect Negotiation pattern | MDN-documented solution handles all collision cases including simultaneous offer |
| Voice activity detection | ML-based VAD | `AnalyserNode` RMS threshold | AnalyserNode is native, zero deps, sufficient for "pulsing ring" visual indicator (no transcription needed) |
| Peer connection library | Wrapper abstraction | Raw `RTCPeerConnection` | For ≤8 audio-only peers, raw API is simpler than any library abstraction |
| Avatar fallback | CSS background-image tricks | Styled initials with deterministic color | Match existing `deterministic user colors using hash-to-HSL` from Phase 2 |

**Key insight:** The entire signaling layer already exists via Matrix. The only new infrastructure is the client-side WebRTC code.

---

## Common Pitfalls

### Pitfall 1: ICE Gathering Failures on Local Network
**What goes wrong:** If no ICE servers are configured, peers on different subnets (different routers, VPN users) cannot connect — ICE candidates are only `host` type (local IP).
**Why it happens:** Without a STUN server, the browser cannot discover its reflexive (public) IP address.
**How to avoid:** Configure at least a free public STUN server: `{ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] }`. This is free, no account needed, and solves 80% of connectivity issues for same-ISP peers.
**Warning signs:** `pc.iceConnectionState` stays at `'checking'` and never reaches `'connected'`.

### Pitfall 2: getUserMedia Fails on HTTP (Non-localhost)
**What goes wrong:** `navigator.mediaDevices` is `undefined` or `getUserMedia` throws `NotAllowedError` / `TypeError` even with user permission.
**Why it happens:** `getUserMedia` only works in secure contexts (HTTPS or localhost). If the dev server serves on HTTP from a non-localhost IP, it fails.
**How to avoid:** Use `localhost` for dev, or configure Vite with HTTPS for network access. Handle the error gracefully with a clear user message.
**Warning signs:** `navigator.mediaDevices` is `undefined` in the browser console.

### Pitfall 3: AudioContext Suspended by Browser Autoplay Policy
**What goes wrong:** `AnalyserNode` reports zero RMS; speaking never detected; no error thrown.
**Why it happens:** Browsers require a user gesture before `AudioContext` can resume. If created without a gesture (e.g., in a Zustand side effect), it starts in `'suspended'` state.
**How to avoid:** Create `AudioContext` inside the click handler that triggers joining voice, or call `audioCtx.resume()` immediately after creation. Check `audioCtx.state === 'suspended'` before starting.
**Warning signs:** `audioCtx.state === 'suspended'` after construction.

### Pitfall 4: Memory Leak from Unclosed Connections on Disconnect
**What goes wrong:** After disconnect, CPU stays elevated; subsequent voice sessions fail or behave erratically.
**Why it happens:** `RTCPeerConnection` objects continue ICE/DTLS work even after peers leave if not explicitly `.close()`d. Each `AudioContext` holds a system audio thread.
**How to avoid:** `endSession()` in voice-store must: (1) call `.close()` on every `RTCPeerConnection` in the peer map, (2) call cleanup function returned by every `createSpeakingDetector()`, (3) stop all `localStream` tracks with `.stop()`, (4) clear the peer Map.
**Warning signs:** Task Manager shows sustained CPU usage after leaving voice; multiple `AudioContext` instances in browser DevTools.

### Pitfall 5: Signaling Race — Receiving ICE Candidates Before Remote Description
**What goes wrong:** `addIceCandidate()` throws `InvalidStateError`; connection never establishes.
**Why it happens:** ICE candidates may arrive via Matrix timeline before the `setRemoteDescription()` for the offer/answer completes. Matrix delivery order is generally in-order but async processing can cause this.
**How to avoid:** Queue ICE candidates received before `setRemoteDescription` has been called. The perfect negotiation pattern handles this with the `ignoreOffer` flag; additionally buffer candidates: `const pendingCandidates: RTCIceCandidateInit[] = []` and flush after `setRemoteDescription`.
**Warning signs:** Console errors `InvalidStateError: Cannot add ICE candidate` early in connection setup.

### Pitfall 6: Track mute vs. Stream mute confusion
**What goes wrong:** Calling `stream.getAudioTracks()[0].stop()` instead of `.enabled = false` permanently ends the track, requiring a new `getUserMedia` call to re-enable.
**Why it happens:** "Stop" and "mute" sound equivalent but are different operations.
**How to avoid:** Always use `track.enabled = false` for mute, `track.enabled = true` for unmute. Never call `track.stop()` unless fully disconnecting.
**Warning signs:** After "unmuting", microphone LED stays on but no audio is transmitted.

---

## Code Examples

Verified patterns from official sources:

### Microphone Capture with Error Handling
```typescript
// Source: https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia
async function captureLocalAudio(): Promise<MediaStream> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    })
    return stream
  } catch (err) {
    if (err instanceof DOMException) {
      if (err.name === 'NotAllowedError') {
        throw new Error('Microphone permission denied. Allow microphone access to join voice.')
      } else if (err.name === 'NotFoundError') {
        throw new Error('No microphone found. Connect a microphone to join voice.')
      } else if (err.name === 'NotReadableError') {
        throw new Error('Microphone in use by another application.')
      }
    }
    throw err
  }
}
```

### RTCPeerConnection Creation
```typescript
// Source: https://webrtc.org/getting-started/peer-connections
function createPeerConnection(remoteUserId: string, localStream: MediaStream): RTCPeerConnection {
  const pc = new RTCPeerConnection({
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
  })

  // Add local audio tracks to the connection
  for (const track of localStream.getTracks()) {
    pc.addTrack(track, localStream)
  }

  // Handle incoming remote audio track
  pc.ontrack = ({ track, streams }) => {
    // Create Audio element for remote peer audio
    const audioEl = new Audio()
    audioEl.srcObject = streams[0]
    audioEl.autoplay = true
    // Attach speaking detection to remote stream
    // ...
  }

  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
      // Remove peer from store
    }
  }

  return pc
}
```

### Mute/Unmute Local Track
```typescript
// Source: https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/enabled
// Track.enabled = false sends silence frames — does NOT stop the track
function setLocalMute(localStream: MediaStream, muted: boolean): void {
  for (const track of localStream.getAudioTracks()) {
    track.enabled = !muted  // false = muted (silence), true = unmuted
  }
}
```

### Matrix Signal Send/Receive
```typescript
// Source: https://matrix.org/docs/older/usage-of-the-matrix-js-sdk/
// Send
await client.sendEvent(voiceRoomId, 'net.shadownet.webrtc', {
  type: 'offer',
  from: localUserId,
  to: remoteUserId,
  description: pc.localDescription,
}, '')

// Receive — in useEffect or useVoiceSession hook
client.on(RoomEvent.Timeline, (event, room) => {
  if (room?.roomId !== voiceRoomId) return
  if (event.getType() !== 'net.shadownet.webrtc') return
  if (event.getSender() === localUserId) return  // skip own events

  const signal = event.getContent()
  if (signal.to !== localUserId) return  // not addressed to us

  // dispatch to peer handler
})
```

### Get Peer Avatar URL from Matrix
```typescript
// Source: https://matrix-org.github.io/matrix-js-sdk/classes/matrix.User.html
function getPeerAvatarUrl(client: MatrixClient, userId: string): string | null {
  const user = client.getUser(userId)
  if (!user?.avatarUrl) return null
  // mxcUrlToHttp converts mxc:// to https:// thumbnail URL
  return client.mxcUrlToHttp(user.avatarUrl, 40, 40, 'crop') ?? null
}
```

### CSS Pulsing Speaking Ring
```css
/* voice.css — speaking indicator ring on peer avatar */
/* Source: pattern from existing presence.css glow animations */

@keyframes speaking-pulse {
  0% {
    box-shadow: 0 0 0 0 rgba(0, 255, 65, 0.7);
  }
  70% {
    box-shadow: 0 0 0 6px rgba(0, 255, 65, 0);
  }
  100% {
    box-shadow: 0 0 0 0 rgba(0, 255, 65, 0);
  }
}

.peer-avatar {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  border: 2px solid transparent;
  transition: border-color 0.2s ease;
}

.peer-avatar--speaking {
  border-color: #00ff41;
  animation: speaking-pulse 1s ease-out infinite;
}

.peer-avatar--silent {
  border-color: #1a1a1a;
  animation: none;
}
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Caller/callee role assignment at connect time | Perfect Negotiation pattern (polite/impolite) | ~2020 (MDN-documented standard) | Same code for both sides, handles renegotiation automatically |
| `removeStream()` for muting | `track.enabled = false` | `removeStream()` deprecated | No renegotiation, instant, reversible |
| `setLocalDescription(offer)` with explicit offer object | `setLocalDescription()` with no args (implicit rollback support) | Chrome 80+, Firefox 75+ | Cleaner code, required for perfect negotiation rollback |
| Custom VAD libraries for speaking detection | `AnalyserNode` RMS for simple indicators | Always available — library overkill clarified | Zero dependencies for simple use case |

**Deprecated/outdated:**
- `RTCPeerConnection.removeStream()`: Deprecated, use `removeTrack()` if track removal is needed (but use `track.enabled = false` for mute)
- `navigator.getUserMedia()`: Legacy callback API, replaced by `navigator.mediaDevices.getUserMedia()` Promise API

---

## Open Questions

1. **Peer mute visibility via signaling**
   - What we know: `track.enabled = false` only mutes locally — remote peers cannot detect it without a signaling message. We can send a `net.shadownet.webrtc` event with `type: 'mute'` to broadcast mute state.
   - What's unclear: Reliability of mute state if a peer disconnects mid-mute (state stays muted indefinitely in peer panel).
   - Recommendation: Implement peer mute signaling. On peer disconnect/removal, treat their mute state as unknown (show neutral). This is achievable and worth doing.

2. **Voice room type identification**
   - What we know: The voice room is identified by `net.shadowrun.room_type` state event with type `'voice'` — but the current `RoomType` in `matrix.d.ts` only has `'text' | 'forum' | 'unknown'`. The room-store and type definitions need `'voice'` added.
   - What's unclear: Whether a `'voice'` type was already set on the Conduit server room or needs admin action.
   - Recommendation: Add `'voice'` to `RoomType` and `loadRooms()` detection. The existing pattern in `room-store.ts` handles this naturally. The server room state event may need updating by a server admin — document this as a setup step.

3. **Audio element lifecycle for remote streams**
   - What we know: Remote audio must be played via `new Audio()` elements that are not in the DOM (or `<audio>` elements in the DOM). Browser autoplay policy may block audio element playback without user interaction.
   - What's unclear: Whether the initial join click (user gesture) propagates far enough to allow subsequent `audio.play()` calls for peers who join later.
   - Recommendation: Call `audio.play()` inside the `pc.ontrack` handler (same async chain as user action where possible). If autoplay fails, display a "[CLICK TO ENABLE AUDIO]" affordance in the voice bar.

4. **STUN server fallback for non-LAN peers**
   - What we know: Project spec says "MVP assumes same-network peers". But using a free public STUN server (stun.l.google.com:19302) costs nothing and enables cross-network play without TURN.
   - What's unclear: Whether the group ever plays remotely.
   - Recommendation: Include the Google STUN server in ICE config. Zero cost, no setup, dramatically improves connectivity. Document TURN as the remaining limitation for symmetric NAT scenarios.

---

## Sources

### Primary (HIGH confidence)
- MDN Web Docs - WebRTC Perfect Negotiation: https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Perfect_negotiation
- MDN Web Docs - MediaDevices.getUserMedia(): https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia
- MDN Web Docs - AnalyserNode: https://developer.mozilla.org/en-US/docs/Web/API/AnalyserNode
- MDN Web Docs - MediaStreamTrack.enabled: https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/enabled
- WebRTC.org - Peer Connections Getting Started: https://webrtc.org/getting-started/peer-connections
- matrix-js-sdk API docs - MatrixClient: https://matrix-org.github.io/matrix-js-sdk/classes/matrix.MatrixClient.html
- matrix-js-sdk API docs - User: https://matrix-org.github.io/matrix-js-sdk/classes/matrix.User.html
- Matrix.org - Usage of matrix-js-sdk (sendEvent + RoomEvent.Timeline): https://matrix.org/docs/older/usage-of-the-matrix-js-sdk/

### Secondary (MEDIUM confidence)
- WebRTC Mesh Architecture overview (verified concept): https://webrtc.ventures/2021/06/webrtc-mesh-architecture/
- Best Practices for Closing RTCPeerConnections (cleanup patterns): https://medium.com/@BeingOttoman/best-practices-for-closing-webrtc-peerconnections-b60616b1352

### Tertiary (LOW confidence)
- CSS pulse animation techniques (multiple sources agree on keyframes + box-shadow approach)

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all APIs are native browser or already in package.json; no new dependencies needed
- WebRTC signaling via Matrix: HIGH — `sendEvent` + `RoomEvent.Timeline` + `getType()` pattern verified in existing codebase and matrix-js-sdk docs
- Speaking detection: HIGH — `AnalyserNode` API is stable W3C, RMS calculation pattern is standard
- Architecture patterns: HIGH — matches existing project patterns (Zustand store + module-level singleton + hook orchestration)
- Pitfalls: HIGH (AudioContext autoplay, getUserMedia HTTPS) / MEDIUM (ICE candidate race conditions — known issue, solution is documented pattern)

**Research date:** 2026-02-22
**Valid until:** 2026-05-22 (WebRTC APIs are stable; matrix-js-sdk v41 is current; 90-day window is safe)
