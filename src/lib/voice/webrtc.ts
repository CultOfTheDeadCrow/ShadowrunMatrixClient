import type { VoiceSignal } from './signaling'

// Module-level singletons — not in React state
const peerConnections = new Map<string, RTCPeerConnection>()
let localStream: MediaStream | null = null

const FALLBACK_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
]

export function setLocalStream(stream: MediaStream): void {
  localStream = stream
}

export function getLocalStream(): MediaStream | null {
  return localStream
}

/**
 * Create a new RTCPeerConnection for a remote peer.
 * Uses perfect negotiation pattern: polite = localUserId < remoteUserId (alphabetical).
 *
 * @param remoteUserId - The Matrix userId of the remote peer
 * @param localUserId - Our own Matrix userId
 * @param onSignal - Callback to send signaling data (offer/answer/ICE) via Matrix
 * @param onTrack - Callback when remote audio track arrives
 * @param onConnectionFailed - Callback when connection state is 'failed' or 'disconnected'
 */
export function createPeer(
  remoteUserId: string,
  localUserId: string,
  onSignal: (signal: Omit<VoiceSignal, 'from'>) => void,
  onTrack: (userId: string, stream: MediaStream) => void,
  onConnectionFailed: (userId: string) => void,
  iceServers?: RTCIceServer[],
): RTCPeerConnection {
  const pc = new RTCPeerConnection({ iceServers: iceServers ?? FALLBACK_ICE_SERVERS })

  // Add local audio tracks
  if (localStream) {
    for (const track of localStream.getTracks()) {
      pc.addTrack(track, localStream)
    }
  }

  // Perfect negotiation state
  const polite = localUserId < remoteUserId
  let makingOffer = false
  let ignoreOffer = false
  let isSettingRemoteAnswerPending = false

  // Pending ICE candidates buffered before remote description is set
  const pendingCandidates: RTCIceCandidateInit[] = []
  let remoteDescriptionSet = false

  console.log('[webrtc] createPeer:', remoteUserId, '(local:', localUserId, ') polite:', polite, 'localStream tracks:', localStream?.getTracks().length ?? 0)

  pc.onnegotiationneeded = async () => {
    console.log('[webrtc] onnegotiationneeded for', remoteUserId, '— signalingState:', pc.signalingState)
    try {
      makingOffer = true
      await pc.setLocalDescription()
      console.log('[webrtc] offer created for', remoteUserId)
      onSignal({ type: 'offer', to: remoteUserId, description: pc.localDescription! })
    } catch (err) {
      console.error('[webrtc] negotiation error:', err)
    } finally {
      makingOffer = false
    }
  }

  pc.onicecandidate = ({ candidate }) => {
    if (candidate) {
      console.log('[webrtc] ICE candidate for', remoteUserId, candidate.candidate.substring(0, 60))
      onSignal({ type: 'ice-candidate', to: remoteUserId, candidate: candidate.toJSON() })
    } else {
      console.log('[webrtc] ICE gathering complete for', remoteUserId)
    }
  }

  pc.onicegatheringstatechange = () => {
    console.log('[webrtc] ICE gathering state for', remoteUserId, ':', pc.iceGatheringState)
  }

  pc.oniceconnectionstatechange = () => {
    console.log('[webrtc] ICE connection state for', remoteUserId, ':', pc.iceConnectionState)
  }

  pc.ontrack = ({ streams }) => {
    console.log('[webrtc] ontrack for', remoteUserId, '— streams:', streams.length, 'tracks:', streams[0]?.getTracks().length ?? 0)
    if (streams[0]) {
      onTrack(remoteUserId, streams[0])
    }
  }

  pc.onconnectionstatechange = () => {
    console.log('[webrtc] connection state for', remoteUserId, ':', pc.connectionState)
    if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
      onConnectionFailed(remoteUserId)
    }
  }

  // Expose signal handler on the pc object via a custom property
  ;(pc as RTCPeerConnection & { handleSignal: (s: VoiceSignal) => Promise<void> }).handleSignal =
    async (signal: VoiceSignal) => {
      if (signal.type === 'ice-candidate' && signal.candidate) {
        if (!remoteDescriptionSet) {
          console.log('[webrtc] buffering ICE candidate for', remoteUserId, '(no remote desc yet)')
          pendingCandidates.push(signal.candidate)
          return
        }
        try {
          await pc.addIceCandidate(signal.candidate)
        } catch (err) {
          if (!ignoreOffer) console.error('[webrtc] addIceCandidate error:', err)
        }
      } else if (signal.description) {
        console.log('[webrtc] handling', signal.description.type, 'from', remoteUserId, '— signalingState:', pc.signalingState, 'makingOffer:', makingOffer)
        const readyForOffer =
          !makingOffer && (pc.signalingState === 'stable' || isSettingRemoteAnswerPending)
        const offerCollision = signal.description.type === 'offer' && !readyForOffer
        ignoreOffer = !polite && offerCollision
        if (ignoreOffer) {
          console.log('[webrtc] ignoring offer from', remoteUserId, '(impolite peer collision)')
          return
        }

        isSettingRemoteAnswerPending = signal.description.type === 'answer'
        await pc.setRemoteDescription(signal.description)
        isSettingRemoteAnswerPending = false
        remoteDescriptionSet = true
        console.log('[webrtc] setRemoteDescription complete for', remoteUserId, '— flushing', pendingCandidates.length, 'buffered candidates')

        // Flush buffered ICE candidates
        for (const candidate of pendingCandidates) {
          try {
            await pc.addIceCandidate(candidate)
          } catch (err) {
            console.error('[webrtc] flushed candidate error:', err)
          }
        }
        pendingCandidates.length = 0

        if (signal.description.type === 'offer') {
          await pc.setLocalDescription()
          console.log('[webrtc] answer created for', remoteUserId)
          onSignal({ type: 'answer', to: remoteUserId, description: pc.localDescription! })
        }
      }
    }

  peerConnections.set(remoteUserId, pc)
  return pc
}

/**
 * Get the handleSignal function for a peer connection.
 * Returns undefined if no connection exists for that userId.
 */
export function getPeerSignalHandler(
  remoteUserId: string,
): ((signal: VoiceSignal) => Promise<void>) | undefined {
  const pc = peerConnections.get(remoteUserId) as
    | (RTCPeerConnection & { handleSignal: (s: VoiceSignal) => Promise<void> })
    | undefined
  return pc?.handleSignal
}

/**
 * Close a single peer connection and remove from map.
 */
export function closePeer(userId: string): void {
  const pc = peerConnections.get(userId)
  if (pc) {
    pc.close()
    peerConnections.delete(userId)
  }
}

/**
 * Close all peer connections. Call on disconnect or logout.
 * WR-09: Snapshot entries and clear the map BEFORE calling pc.close() on each.
 * pc.close() can fire onconnectionstatechange synchronously in some browsers,
 * which calls onConnectionFailed -> closePeer -> peerConnections.delete() again.
 * Clearing first prevents those re-entrant calls from triggering redundant
 * store mutations and makes iteration safe regardless of browser timing.
 */
export function closeAllPeers(): void {
  const entries = Array.from(peerConnections.entries())
  peerConnections.clear()
  for (const [, pc] of entries) {
    pc.close()
  }
}

/**
 * Stop and release the local microphone stream.
 * Call after closeAllPeers() on full disconnect.
 */
export function releaseLocalStream(): void {
  if (localStream) {
    for (const track of localStream.getTracks()) {
      track.stop()  // OK here — fully disconnecting, not muting
    }
    localStream = null
  }
}
