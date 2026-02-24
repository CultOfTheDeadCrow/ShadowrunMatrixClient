import { useAuthStore } from '@/stores/auth-store'
import { useConnectionStore } from '@/stores/connection-store'
import { usePresenceStore } from '@/stores/presence-store'
import { PresenceGlow } from '@/components/presence/PresenceGlow'
import { PresenceSelector } from '@/components/presence/PresenceSelector'
import { useCRTToggle } from '@/hooks/useCRTToggle'
import { useDossierStore } from '@/stores/dossier-store'

export function StatusBar() {
  const { homeserverUrl, userId } = useAuthStore()
  const { syncState } = useConnectionStore()
  const ownPresence = usePresenceStore((s) => s.ownPresence)
  const { crtEnabled, toggleCRT } = useCRTToggle()
  const { open: openDossier } = useDossierStore()

  const isReconnecting = syncState === 'RECONNECTING' || syncState === 'ERROR'

  return (
    <div className="status-bar">
      <div className="status-bar-left">
        {isReconnecting ? (
          <span className="terminal-dim">RECONNECTING...</span>
        ) : (
          <span className="terminal-dim">CONNECTED: {homeserverUrl}</span>
        )}
      </div>
      <div className="status-bar-right">
        <button
          className="crt-toggle-btn"
          onClick={toggleCRT}
          title="Toggle CRT scanline effect"
        >
          [CRT {crtEnabled ? 'ON' : 'OFF'}]
        </button>
        <PresenceSelector />
        <PresenceGlow presence={ownPresence}>
          <span
            className="terminal-dim status-bar-identity"
            style={{ cursor: 'pointer' }}
            onClick={() => userId && openDossier(userId)}
            title="Open runner dossier"
          >
            {userId}
          </span>
        </PresenceGlow>
      </div>
    </div>
  )
}
