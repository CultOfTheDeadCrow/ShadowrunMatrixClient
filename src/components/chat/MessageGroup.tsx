import type { DisplayMessage } from '@/types/matrix'
import { MessageItem } from './MessageItem'

interface MessageGroupProps {
  messages: DisplayMessage[]
  onRetry?: (tempId: string) => void
  roomId: string
  localUserId: string | null
  isAdmin: boolean
}

export function MessageGroup({ messages, onRetry, roomId, localUserId, isAdmin }: MessageGroupProps) {
  if (messages.length === 0) return null

  return (
    <div className="message-group">
      {messages.map((msg, index) => (
        <MessageItem
          key={msg.id}
          message={msg}
          showSender={index === 0}
          onRetry={onRetry ? () => onRetry(msg.id) : undefined}
          roomId={roomId}
          localUserId={localUserId}
          isAdmin={isAdmin}
        />
      ))}
    </div>
  )
}
