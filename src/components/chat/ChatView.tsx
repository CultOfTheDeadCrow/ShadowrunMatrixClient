import { useRoomTimeline } from '@/hooks/useRoomTimeline'
import { useMessageStore } from '@/stores/message-store'
import { useRoomStore } from '@/stores/room-store'
import { MessageList } from './MessageList'
import { MessageComposer } from './MessageComposer'
import { TypingIndicator } from './TypingIndicator'

interface ChatViewProps {
  roomId: string
}

export function ChatView({ roomId }: ChatViewProps) {
  // Subscribe to real-time timeline events
  useRoomTimeline(roomId)

  // Get messages for this room
  const messages = useMessageStore((s) => s.messagesByRoom[roomId] || [])
  const sendMessage = useMessageStore((s) => s.sendMessage)
  const retryMessage = useMessageStore((s) => s.retryMessage)

  // Get room info
  const rooms = useRoomStore((s) => s.rooms)
  const room = rooms.find((r) => r.roomId === roomId)
  const roomName = room?.name || 'Unknown Room'

  const handleSend = (text: string) => {
    sendMessage(roomId, text)
  }

  const handleRetry = (tempId: string) => {
    retryMessage(roomId, tempId)
  }

  return (
    <div className="chat-view">
      {/* Room header */}
      <div className="chat-header">
        <span className="terminal-dim">//</span> {roomName}
      </div>

      {/* Message list */}
      <MessageList messages={messages} onRetry={handleRetry} />

      {/* Typing indicator */}
      <TypingIndicator roomId={roomId} />

      {/* Message composer */}
      <MessageComposer onSend={handleSend} roomId={roomId} />
    </div>
  )
}
