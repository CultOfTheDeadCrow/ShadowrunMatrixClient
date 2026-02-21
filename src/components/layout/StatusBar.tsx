import { useAuthStore } from '@/stores/auth-store'
import { useConnectionStore } from '@/stores/connection-store'

export function StatusBar() {
  const { homeserverUrl, userId } = useAuthStore()
  const { syncState } = useConnectionStore()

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
        <span className="terminal-dim">{userId}</span>
      </div>
    </div>
  )
}
