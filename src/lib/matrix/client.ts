import * as sdk from 'matrix-js-sdk'
import type { MatrixClient } from 'matrix-js-sdk'
import type { MatrixSessionData } from '@/types/matrix'

let matrixClient: MatrixClient | null = null

export function createMatrixClient(config: MatrixSessionData): MatrixClient {
  // Stop existing client if any
  if (matrixClient) {
    matrixClient.stopClient()
    matrixClient.removeAllListeners()
  }

  // Create new client
  matrixClient = sdk.createClient({
    baseUrl: config.homeserverUrl,
    accessToken: config.accessToken,
    userId: config.userId,
    deviceId: config.deviceId,
    threadSupport: true,
  })

  return matrixClient
}

export function getMatrixClient(): MatrixClient | null {
  return matrixClient
}

export function destroyMatrixClient(): void {
  if (matrixClient) {
    matrixClient.stopClient()
    matrixClient.removeAllListeners()
    matrixClient = null
  }
}
