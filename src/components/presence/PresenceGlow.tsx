import type { ReactNode } from 'react'
import type { PresenceState } from '@/types/presence'
import { getPresenceGlowClass } from '@/types/presence'

interface PresenceGlowProps {
  presence: PresenceState
  children: ReactNode
  className?: string
}

/**
 * Reusable wrapper that applies the correct presence glow CSS class to its children.
 * Simple presentational component — no state, no effects.
 */
export function PresenceGlow({ presence, children, className = '' }: PresenceGlowProps) {
  const glowClass = getPresenceGlowClass(presence)
  return (
    <span className={`presence-glow ${glowClass} ${className}`.trim()}>{children}</span>
  )
}
