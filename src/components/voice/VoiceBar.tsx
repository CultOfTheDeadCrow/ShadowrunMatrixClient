// src/components/voice/VoiceBar.tsx
import { useVoiceStore } from '@/stores/voice-store'

interface VoiceBarProps {
  onDisconnect: () => void
  onToggleMute: () => void
}

export function VoiceBar({ onDisconnect, onToggleMute }: VoiceBarProps) {
  const { isInSession, isMuted, peers } = useVoiceStore()
  const peerCount = peers.size

  return (
    <div className={`voice-bar${isInSession ? ' voice-bar--active' : ''}`}>
      <div className="voice-bar-left">
        <span className="terminal-dim">// VOICE ACTIVE</span>
        <button
          className={`voice-mute-btn${isMuted ? ' voice-mute-btn--muted' : ''}`}
          onClick={onToggleMute}
          title={isMuted ? 'Unmute microphone' : 'Mute microphone'}
        >
          {isMuted ? '[MIC OFF]' : '[MIC ON]'}
        </button>
      </div>
      <div className="voice-bar-right">
        <span className="terminal-dim">
          {peerCount} {peerCount === 1 ? 'peer' : 'peers'}
        </span>
        <button
          className="voice-disconnect-btn"
          onClick={onDisconnect}
          title="Disconnect from voice session"
        >
          [DISCONNECT]
        </button>
      </div>
    </div>
  )
}
