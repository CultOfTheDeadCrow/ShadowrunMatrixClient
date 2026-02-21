import { useEffect } from 'react'
import type { MatrixClient, SyncState } from 'matrix-js-sdk'
import { ClientEvent } from 'matrix-js-sdk'
import { useConnectionStore } from '@/stores/connection-store'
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

export function useSyncState(client: MatrixClient | null) {
  const { syncState, isInitialSync, setSyncState } = useConnectionStore()

  useEffect(() => {
    if (!client) return

    const handleSync = (state: SyncState) => {
      const syncStatus = mapSyncState(state)
      setSyncState(syncStatus)
    }

    client.on(ClientEvent.Sync, handleSync)

    return () => {
      client.removeListener(ClientEvent.Sync, handleSync)
    }
  }, [client, setSyncState])

  return { syncState, isInitialSync }
}
