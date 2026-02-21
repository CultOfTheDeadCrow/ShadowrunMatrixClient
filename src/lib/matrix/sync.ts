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

export function startSync(
  client: MatrixClient,
  onStateChange: (state: SyncStatus) => void
): void {
  // Register sync state listener
  client.on(ClientEvent.Sync, (state: SyncState) => {
    const syncStatus = mapSyncState(state)
    onStateChange(syncStatus)
  })

  // Start the client
  client.startClient({ initialSyncLimit: 10 })
}

export function stopSync(client: MatrixClient): void {
  client.stopClient()
}
