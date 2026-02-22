interface SystemMessageProps {
  message: string
}

/**
 * Terminal-style system message for connect/disconnect events.
 * Displays italic dim text inline in the chat timeline.
 */
export function SystemMessage({ message }: SystemMessageProps) {
  return <div className="system-message">{message}</div>
}
