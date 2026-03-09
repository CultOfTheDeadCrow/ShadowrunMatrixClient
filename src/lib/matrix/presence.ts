import { SetPresence } from 'matrix-js-sdk'
import { getMatrixClient } from '../matrix/client'
import type { PresenceState, MemberWithPresence } from '@/types/presence'

/**
 * Maps a raw presence string from the Matrix SDK User object to a PresenceState.
 * Any unknown/unrecognized state falls back to 'unavailable'.
 */
function mapSdkPresence(rawPresence: string | undefined | null): PresenceState {
  switch (rawPresence) {
    case 'online':
      return 'online'
    case 'offline':
      return 'offline'
    case 'unavailable':
      return 'unavailable'
    // 'busy' is not a standard Matrix presence state; map to 'unavailable'
    default:
      return 'unavailable'
  }
}

/**
 * Gets the current presence state for a user by their Matrix user ID.
 * Returns 'offline' if the user is not found or has no presence data.
 */
export function getUserPresence(userId: string): PresenceState {
  const client = getMatrixClient()
  if (!client) return 'offline'

  const user = client.getUser(userId)
  if (!user || !user.presence) return 'offline'

  return mapSdkPresence(user.presence)
}

/**
 * Sets the current user's own presence via the Matrix SDK sync presence mechanism.
 * Note: Matrix SDK only supports 'online', 'unavailable', and 'offline' natively.
 * 'busy' is mapped to 'unavailable' for SDK compatibility.
 */
export async function setUserPresence(
  presence: 'online' | 'unavailable' | 'offline' | 'busy'
): Promise<void> {
  const client = getMatrixClient()
  if (!client) return

  // Map 'busy' to 'unavailable' since Matrix SDK doesn't support it natively
  let sdkPresence: SetPresence
  switch (presence) {
    case 'online':
      sdkPresence = SetPresence.Online
      break
    case 'offline':
      sdkPresence = SetPresence.Offline
      break
    case 'busy':
    case 'unavailable':
      sdkPresence = SetPresence.Unavailable
      break
  }

  try {
    await client.setSyncPresence(sdkPresence)
  } catch (error) {
    console.error('[presence] Failed to set presence:', error)
  }
}

/**
 * Gets all joined members of a room with their current presence state and power level.
 * Results are sorted alphabetically within each presence group.
 */
export function getRoomMembersWithPresence(roomId: string): MemberWithPresence[] {
  const client = getMatrixClient()
  if (!client) return []

  const room = client.getRoom(roomId)
  if (!room) return []

  const joinedMembers = room.getJoinedMembers()

  const members: MemberWithPresence[] = joinedMembers.map((member) => {
    const user = client.getUser(member.userId)
    const rawPresence = user?.presence ?? null
    const presence = rawPresence ? mapSdkPresence(rawPresence) : 'offline'

    return {
      userId: member.userId,
      displayName: member.name || member.userId,
      presence,
      powerLevel: member.powerLevel,
    }
  })

  // Sort alphabetically by display name
  members.sort((a, b) => a.displayName.localeCompare(b.displayName))

  return members
}

/**
 * Counts actively-online members in a room (presence === 'online' only).
 * Excludes the current user from the count (self-presence shown separately in status bar).
 * Only counts members whose presence was explicitly reported by the server.
 * Used for the room sidebar count display.
 */
export function getOnlineMemberCount(roomId: string): number {
  const client = getMatrixClient()
  if (!client) return 0

  const room = client.getRoom(roomId)
  if (!room) return 0

  const selfId = client.getUserId()
  const joinedMembers = room.getJoinedMembers()

  return joinedMembers.filter((member) => {
    // Exclude self — own presence is shown in the status bar
    if (member.userId === selfId) return false

    const user = client.getUser(member.userId)
    // Only count members whose presence was explicitly reported by the server
    if (!user || !user.presence) return false

    return mapSdkPresence(user.presence) === 'online'
  }).length
}
