import { useEffect, useState } from 'react'
import { TypingText } from '@/components/shared/TypingText'

interface SystemMessageProps {
  message: string
  onDismiss: () => void
}

/**
 * Terminal-style system message for connect/disconnect events.
 * Animates character-by-character via TypingText at 20ms/char.
 * Auto-dismisses after 4 seconds with a 500ms fade-out transition.
 */
export function SystemMessage({ message, onDismiss }: SystemMessageProps) {
  const [dismissing, setDismissing] = useState(false)

  useEffect(() => {
    // Begin fade-out after 4s, remove from DOM after fade completes (500ms)
    const fadeTimer = setTimeout(() => {
      setDismissing(true)
    }, 4000)

    const removeTimer = setTimeout(() => {
      onDismiss()
    }, 4500)

    return () => {
      clearTimeout(fadeTimer)
      clearTimeout(removeTimer)
    }
  }, [onDismiss])

  return (
    <div className={`system-message${dismissing ? ' system-message--dismissing' : ''}`}>
      <TypingText text={message} speed={20} showCursor={false} />
    </div>
  )
}
