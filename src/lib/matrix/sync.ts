import type { MatrixClient, SyncState } from 'matrix-js-sdk'
import { ClientEvent } from 'matrix-js-sdk'
import type { SyncStatus } from '@/types/matrix'

function mapSyncState(state: SyncState): SyncStatus {
  switch (state) {
    case 'PREPARED':
      return 'PREPARED'
    case 'SYNCING':
      return 'SYNCING'
    case 'RECONNECTING':
      return 'RECONNECTING'
    case 'CATCHUP':
      return 'CATCHUP'
    case 'ERROR':
      return 'ERROR'
    case 'STOPPED':
      return 'STOPPED'
    default:
      return 'INITIAL'
  }
}

// WR-03: startSync returns the handler so callers can use targeted off() removal
// instead of removeAllListeners(), which would strip SDK-internal listeners.
export function startSync(
  client: MatrixClient,
  onStateChange: (state: SyncStatus) => void
): (state: SyncState) => void {
  const handler = (state: SyncState) => {
    const syncStatus = mapSyncState(state)
    onStateChange(syncStatus)
  }

  client.on(ClientEvent.Sync, handler)
  client.startClient({ initialSyncLimit: 10 })

  return handler
}

// WR-03: Accept the handler returned by startSync for targeted removal.
export function stopSync(client: MatrixClient, handler: (state: SyncState) => void): void {
  client.off(ClientEvent.Sync, handler)
  client.stopClient()
}
