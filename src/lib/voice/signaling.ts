import type { MatrixClient } from 'matrix-js-sdk'

export const SIGNAL_EVENT_TYPE = 'net.shadownet.webrtc'

export interface VoiceSignal {
  type: 'offer' | 'answer' | 'ice-candidate' | 'mute' | 'disconnect' | 'join'
  to: string          // target Matrix userId
  from: string        // sender Matrix userId (set by caller)
  description?: RTCSessionDescriptionInit
  candidate?: RTCIceCandidateInit
  muted?: boolean
}

/**
 * Send a WebRTC signaling message via the Matrix voice room.
 * All peers receive all messages; each peer filters by signal.to === ownUserId.
 */
export async function sendVoiceSignal(
  client: MatrixClient,
  voiceRoomId: string,
  signal: VoiceSignal,
): Promise<void> {
  try {
    await client.sendEvent(voiceRoomId, SIGNAL_EVENT_TYPE, signal, '')
  } catch (err) {
    console.error('[signaling] failed to send signal:', signal.type, err)
    throw err
  }
}
