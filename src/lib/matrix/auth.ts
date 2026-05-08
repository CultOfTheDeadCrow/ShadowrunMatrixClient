import * as sdk from 'matrix-js-sdk'
import type { MatrixClient } from 'matrix-js-sdk'
import type { MatrixSessionData } from '@/types/matrix'
import { destroyMatrixClient } from './client'

export async function loginWithPassword(
  homeserverUrl: string,
  username: string,
  password: string
): Promise<MatrixSessionData> {
  // Create temporary client for authentication
  const tempClient = sdk.createClient({ baseUrl: homeserverUrl })

  try {
    // Perform login
    const loginResponse = await tempClient.loginRequest({
      type: 'm.login.password',
      identifier: {
        type: 'm.id.user',
        user: username,
      },
      password,
    })

    // WR-13: Do not use the homeserver URL from well_known — it is server-provided
    // and could redirect the client to an attacker-controlled homeserver. Always use
    // the URL the user explicitly entered.
    return {
      accessToken: loginResponse.access_token,
      userId: loginResponse.user_id,
      deviceId: loginResponse.device_id,
      homeserverUrl,
    }
  } finally {
    // WR-04: Always stop the temporary client so it does not leak resources
    // (timers, open connections) after login completes or fails.
    tempClient.stopClient()
  }
}

export async function logoutFromMatrix(client: MatrixClient): Promise<void> {
  try {
    // Invalidate token server-side
    await client.logout(true)
  } catch (error) {
    // Continue even if server-side logout fails
    console.error('Server-side logout failed:', error)
  } finally {
    // Always destroy local client
    destroyMatrixClient()
  }
}
