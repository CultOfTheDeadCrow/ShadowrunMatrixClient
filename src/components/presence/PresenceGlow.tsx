import type { ReactNode } from 'react'
import type { PresenceState } from '@/types/presence'
import { getPresenceGlowClass } from '@/types/presence'

interface PresenceGlowProps {
  presence: PresenceState
  children: ReactNode
  className?: string
  /** When true, applies a low-intensity version of the glow suitable for inline chat use */
  subtle?: boolean
}

/**
 * Reusable wrapper that applies the correct presence glow CSS class to its children.
 * Use subtle={true} for inline chat timeline use to avoid overwhelming text readability.
 * Simple presentational component — no state, no effects.
 */
export function PresenceGlow({ presence, children, className = '', subtle = false }: PresenceGlowProps) {
  const glowClass = getPresenceGlowClass(presence)
  const subtleSuffix = subtle ? '--subtle' : ''
  return (
    <span className={`presence-glow ${glowClass}${subtleSuffix} ${className}`.trim()}>{children}</span>
  )
}
