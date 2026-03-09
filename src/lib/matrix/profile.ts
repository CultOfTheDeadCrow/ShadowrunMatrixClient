import type { AccountDataEvents } from 'matrix-js-sdk'
import { getMatrixClient } from '@/lib/matrix/client'

export interface RunnerDossierData {
  handle?: string
  role?: string
  bio?: string
}

const DOSSIER_EVENT_TYPE = 'net.shadowrun.runner_dossier'

export async function setDisplayName(name: string): Promise<void> {
  const client = getMatrixClient()
  if (!client) throw new Error('Matrix client not initialized')
  await client.setDisplayName(name)
  // SDK synthesises UserEvent.DisplayName locally — no manual emit needed
}

export async function setAvatarUrl(mxcUri: string): Promise<void> {
  const client = getMatrixClient()
  if (!client) throw new Error('Matrix client not initialized')
  // Accepts a mxc:// URI (NOT an HTTP URL)
  await client.setAvatarUrl(mxcUri)
}

export async function setRunnerDossier(data: RunnerDossierData): Promise<void> {
  const client = getMatrixClient()
  if (!client) throw new Error('Matrix client not initialized')

  const userId = client.getUserId()
  if (!userId) throw new Error('No authenticated user')

  const homeserverUrl = client.getHomeserverUrl()
  const token = client.getAccessToken()

  const url = `${homeserverUrl}/_matrix/client/v3/user/${encodeURIComponent(userId)}/account_data/${DOSSIER_EVENT_TYPE}`

  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  })

  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error((err as { error?: string }).error ?? `Failed to save dossier: ${res.status}`)
  }
}

export function getRunnerDossier(): RunnerDossierData {
  const client = getMatrixClient()
  if (!client) return {}
  const event = client.getAccountData(DOSSIER_EVENT_TYPE as keyof AccountDataEvents)
  return event?.getContent<RunnerDossierData>() ?? {}
}
