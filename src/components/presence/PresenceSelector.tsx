import type { ChangeEvent } from 'react'
import type { PresenceState } from '@/types/presence'
import { usePresenceStore } from '@/stores/presence-store'

/**
 * Dropdown for setting the current user's own presence state.
 * Wired to presence store — reads ownPresence, calls setOwnPresence on change.
 * "offline" is intentionally excluded — offline happens automatically on disconnect.
 */
export function PresenceSelector() {
  const ownPresence = usePresenceStore((s) => s.ownPresence)
  const setOwnPresence = usePresenceStore((s) => s.setOwnPresence)

  const handleChange = (e: ChangeEvent<HTMLSelectElement>) => {
    setOwnPresence(e.target.value as PresenceState)
  }

  return (
    <select
      className="presence-selector"
      value={ownPresence}
      onChange={handleChange}
    >
      <option value="online">ONLINE</option>
      <option value="busy">BUSY</option>
      <option value="unavailable">UNAVAILABLE</option>
    </select>
  )
}
