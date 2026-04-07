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

  // Perform login
  const loginResponse = await tempClient.loginRequest({
    type: 'm.login.password',
    identifier: {
      type: 'm.id.user',
      user: username,
    },
    password,
  })

  // Extract session data
  return {
    accessToken: loginResponse.access_token,
    userId: loginResponse.user_id,
    deviceId: loginResponse.device_id,
    homeserverUrl: loginResponse.well_known?.['m.homeserver']?.base_url || homeserverUrl,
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
