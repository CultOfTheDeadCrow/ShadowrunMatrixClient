import { useAuthStore } from '@/stores/auth-store'

/**
 * Raw fetch() helper for Synapse Admin API.
 * Uses /_synapse/admin/* prefix — NOT /_matrix/*.
 * Reads credentials directly from auth store (works on fresh page load).
 */
export async function synapseAdminFetch(
  path: string,
  options: RequestInit = {}
): Promise<Response> {
  const { accessToken: token, homeserverUrl: baseUrl } = useAuthStore.getState()
  if (!token || !baseUrl) throw new Error('Not authenticated')

  return fetch(`${baseUrl.replace(/\/$/, '')}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  })
}
