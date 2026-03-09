import { useConnectionStore } from '@/stores/connection-store'

export function ConnectionOverlay() {
  const { syncState, retryCountdown, isInitialSync } = useConnectionStore()

  // Only show during reconnection, not during initial sync
  const shouldShow =
    !isInitialSync && (syncState === 'RECONNECTING' || syncState === 'ERROR')

  if (!shouldShow) {
    return null
  }

  return (
    <div className="connection-overlay">
      <div className="connection-overlay-content">
        <div className="terminal-text" style={{ fontSize: '1.5rem' }}>
          CONNECTION LOST
        </div>
        <div className="terminal-dim" style={{ marginTop: '1rem' }}>
          {retryCountdown !== null ? (
            <>Reconnecting in {retryCountdown}s...</>
          ) : (
            <>Attempting to reconnect...</>
          )}
        </div>
      </div>
    </div>
  )
}
