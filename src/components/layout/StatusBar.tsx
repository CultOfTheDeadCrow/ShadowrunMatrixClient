import { useAuthStore } from '@/stores/auth-store'
import { useConnectionStore } from '@/stores/connection-store'
import { usePresenceStore } from '@/stores/presence-store'
import { PresenceGlow } from '@/components/presence/PresenceGlow'
import { PresenceSelector } from '@/components/presence/PresenceSelector'
import { useCRTToggle } from '@/hooks/useCRTToggle'
import { useDossierStore } from '@/stores/dossier-store'
import { useSheetStore } from '@/stores/sheet-store'
import { useGlitchHover } from '@/hooks/useGlitchHover'
import '@/admin/admin.css'

export function StatusBar() {
  const { homeserverUrl, userId } = useAuthStore()
  const isAdmin = useAuthStore((s) => s.isAdmin)
  const { syncState } = useConnectionStore()
  const ownPresence = usePresenceStore((s) => s.ownPresence)
  const { crtEnabled, toggleCRT } = useCRTToggle()
  const { open: openDossier } = useDossierStore()
  const { open: openSheet } = useSheetStore()
  const glitchSheet = useGlitchHover(350)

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
        {isAdmin && (
          <a href="/admin" className="admin-nav-link" title="System console">
            [SYSOP]
          </a>
        )}
        <button
          className="crt-toggle-btn"
          onClick={toggleCRT}
          title="Toggle CRT scanline effect"
        >
          [CRT {crtEnabled ? 'ON' : 'OFF'}]
        </button>
        <PresenceSelector />
        <button
          className="status-sheet-btn"
          onClick={() => userId && openSheet(userId)}
          title="Open character sheet"
          {...glitchSheet}
        >
          [SHEET]
        </button>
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
