import { TypingText } from '@/components/shared/TypingText'

interface SystemMessageProps {
  message: string
}

/**
 * Terminal-style system message for connect/disconnect events.
 * Animates character-by-character via TypingText at 20ms/char.
 * No cursor after completion — feels like terminal output, not a loading state.
 */
export function SystemMessage({ message }: SystemMessageProps) {
  return (
    <div className="system-message">
      <TypingText text={message} speed={20} showCursor={false} />
    </div>
  )
}
