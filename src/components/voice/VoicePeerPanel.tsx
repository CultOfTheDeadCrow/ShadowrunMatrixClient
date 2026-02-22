// src/components/voice/VoicePeerPanel.tsx
import { useVoiceStore } from '@/stores/voice-store'
import type { VoicePeer } from '@/stores/voice-store'
import { getUserColor } from '@/lib/utils/colors'

function PeerAvatar({ peer }: { peer: VoicePeer }) {
  const speakingClass = peer.isSpeaking
    ? 'peer-avatar-wrap--speaking'
    : 'peer-avatar-wrap--silent'

  if (peer.avatarUrl) {
    return (
      <div className={`peer-avatar-wrap ${speakingClass}`}>
        <img
          className="peer-avatar-img"
          src={peer.avatarUrl}
          alt={peer.displayName}
        />
      </div>
    )
  }

  // Initials fallback — getUserColor provides deterministic HSL from Phase 2 pattern
  const initial = (peer.displayName.charAt(0) || '?').toUpperCase()
  const bgColor = getUserColor(peer.userId)

  return (
    <div className={`peer-avatar-wrap ${speakingClass}`}>
      <div
        className="peer-avatar-initials"
        style={{ backgroundColor: bgColor }}
        title={peer.displayName}
      >
        {initial}
      </div>
    </div>
  )
}

export function VoicePeerPanel() {
  const { isInSession, peers } = useVoiceStore()

  if (!isInSession) return null

  const peerList = Array.from(peers.values())

  return (
    <aside className="voice-peer-panel">
      <div className="voice-panel-header">// VOICE MESH</div>
      {peerList.length === 0 && (
        <div
          className="terminal-dim"
          style={{ fontSize: '0.7rem', textAlign: 'center', paddingTop: '0.5rem' }}
        >
          Awaiting peers...
        </div>
      )}
      {peerList.map((peer) => (
        <div key={peer.userId} className="voice-peer-item">
          <PeerAvatar peer={peer} />
          <span className="voice-peer-name" title={peer.displayName}>
            {peer.displayName}
          </span>
          {peer.isMuted && (
            <span className="voice-peer-muted">[MUTED]</span>
          )}
        </div>
      ))}
    </aside>
  )
}
