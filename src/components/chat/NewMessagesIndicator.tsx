interface NewMessagesIndicatorProps {
  visible: boolean
  onClick: () => void
}

/**
 * Floating indicator that appears when new messages arrive while scrolled up
 *
 * Renders a terminal-styled pill near the bottom of the message list
 * that scrolls to bottom when clicked.
 */
export function NewMessagesIndicator({
  visible,
  onClick,
}: NewMessagesIndicatorProps) {
  if (!visible) return null

  return (
    <div className="new-messages-indicator" onClick={onClick}>
      NEW TRANSMISSIONS
    </div>
  )
}
