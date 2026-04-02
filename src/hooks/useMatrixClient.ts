import { useEffect, useRef, useState } from 'react'
import type { MatrixClient } from 'matrix-js-sdk'
import { useAuthStore } from '@/stores/auth-store'
import { useConnectionStore } from '@/stores/connection-store'
import { createMatrixClient, destroyMatrixClient } from '@/lib/matrix/client'
import { startSync, stopSync } from '@/lib/matrix/sync'

export function useMatrixClient() {
  const [client, setClient] = useState<MatrixClient | null>(null)
  const [isReady, setIsReady] = useState(false)
  const isReadyRef = useRef(false)

  const { accessToken, userId, deviceId, homeserverUrl } = useAuthStore()
  const { setSyncState } = useConnectionStore()

  useEffect(() => {
    // Check if we have complete credentials
    if (!accessToken || !userId || !deviceId || !homeserverUrl) {
      setClient(null)
      setIsReady(false)
      isReadyRef.current = false
      return
    }

    // Create and start client
    const matrixClient = createMatrixClient({
      accessToken,
      userId,
      deviceId,
      homeserverUrl,
    })

    startSync(matrixClient, (state) => {
      setSyncState(state)

      // Mark as ready once we complete initial sync.
      // Use a ref so the callback always sees the current value, not the
      // stale value captured at effect-creation time.
      if ((state === 'PREPARED' || state === 'SYNCING') && !isReadyRef.current) {
        isReadyRef.current = true
        setIsReady(true)
      }
    })

    setClient(matrixClient)

    // Cleanup on unmount or credential change
    return () => {
      stopSync(matrixClient)
      destroyMatrixClient()
      setClient(null)
      setIsReady(false)
      isReadyRef.current = false
    }
  }, [accessToken, userId, deviceId, homeserverUrl])

  return { client, isReady }
}
