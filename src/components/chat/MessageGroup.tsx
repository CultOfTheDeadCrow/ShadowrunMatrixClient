import type { DisplayMessage } from '@/types/matrix'
import { MessageItem } from './MessageItem'

interface MessageGroupProps {
  messages: DisplayMessage[]
  onRetry?: (tempId: string) => void
}

export function MessageGroup({ messages, onRetry }: MessageGroupProps) {
  if (messages.length === 0) return null

  return (
    <div className="message-group">
      {messages.map((msg, index) => (
        <MessageItem
          key={msg.id}
          message={msg}
          showSender={index === 0}
          onRetry={onRetry ? () => onRetry(msg.id) : undefined}
        />
      ))}
    </div>
  )
}
