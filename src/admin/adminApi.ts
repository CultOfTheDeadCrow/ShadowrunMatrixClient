import { getMatrixClient } from '@/lib/matrix/client'

/**
 * Raw fetch() helper for Synapse Admin API.
 * Uses /_synapse/admin/* prefix — NOT /_matrix/*.
 * Never use client.http.authedRequest() for admin routes (wrong prefix).
 */
export async function synapseAdminFetch(
  path: string,
  options: RequestInit = {}
): Promise<Response> {
  const client = getMatrixClient()
  if (!client) throw new Error('Matrix client not initialized')

  const baseUrl = client.getHomeserverUrl()
  const token = client.getAccessToken()
  if (!token) throw new Error('No access token')

  return fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  })
}
