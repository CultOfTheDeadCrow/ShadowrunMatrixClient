// Presence type system for Shadowrun Matrix Client

export type PresenceState = 'online' | 'busy' | 'unavailable' | 'offline'

export type PresenceGlowClass =
  | 'glow-online'
  | 'glow-busy'
  | 'glow-unavailable'
  | 'glow-offline'

export interface MemberWithPresence {
  userId: string
  displayName: string
  presence: PresenceState
  powerLevel: number
}

/**
 * Maps a presence state to its corresponding CSS glow class.
 */
export function getPresenceGlowClass(presence: PresenceState): PresenceGlowClass {
  switch (presence) {
    case 'online':
      return 'glow-online'
    case 'busy':
      return 'glow-busy'
    case 'unavailable':
      return 'glow-unavailable'
    case 'offline':
      return 'glow-offline'
  }
}

/**
 * Ordered list of presence states for rendering member group sections.
 */
export const PRESENCE_SECTION_ORDER: PresenceState[] = [
  'online',
  'busy',
  'unavailable',
  'offline',
]

/**
 * Section header labels for each presence state.
 * Matches the existing "// TEXT CHANNELS" style from the room list.
 */
export const PRESENCE_SECTION_LABELS: Record<PresenceState, string> = {
  online: '// ONLINE',
  busy: '// BUSY',
  unavailable: '// UNAVAILABLE',
  offline: '// OFFLINE',
}

/**
 * Returns a role label string for a given power level, or null if no special role.
 */
export function getRoleLabel(powerLevel: number): string | null {
  if (powerLevel >= 100) return 'admin'
  if (powerLevel >= 50) return 'mod'
  return null
}
