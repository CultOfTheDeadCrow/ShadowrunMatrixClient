import { useAuthStore } from '@/stores/auth-store'
import { useConnectionStore } from '@/stores/connection-store'
import { usePresenceStore } from '@/stores/presence-store'
import { PresenceGlow } from '@/components/presence/PresenceGlow'
import { PresenceSelector } from '@/components/presence/PresenceSelector'

export function StatusBar() {
  const { homeserverUrl, userId } = useAuthStore()
  const { syncState } = useConnectionStore()
  const ownPresence = usePresenceStore((s) => s.ownPresence)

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
        <PresenceSelector />
        <PresenceGlow presence={ownPresence}>
          <span className="terminal-dim">{userId}</span>
        </PresenceGlow>
      </div>
    </div>
  )
}
