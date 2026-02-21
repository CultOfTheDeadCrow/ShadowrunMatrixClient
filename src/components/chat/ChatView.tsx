import { useRef, useEffect } from 'react'
import { RoomEvent, type MatrixEvent, type Room } from 'matrix-js-sdk'
import { useRoomTimeline } from '@/hooks/useRoomTimeline'
import { useScrollPagination } from '@/hooks/useScrollPagination'
import { useAutoScroll } from '@/hooks/useAutoScroll'
import { useMessageStore } from '@/stores/message-store'
import { useRoomStore } from '@/stores/room-store'
import { getMatrixClient } from '@/lib/matrix/client'
import { MessageList } from './MessageList'
import { MessageComposer } from './MessageComposer'
import { TypingIndicator } from './TypingIndicator'
import { NewMessagesIndicator } from './NewMessagesIndicator'

interface ChatViewProps {
  roomId: string
}

export function ChatView({ roomId }: ChatViewProps) {
  const scrollRef = useRef<HTMLDivElement>(null)

  // Subscribe to real-time timeline events
  useRoomTimeline(roomId)

  // Scroll pagination hook
  const { isLoading: isLoadingHistory, canPaginate } = useScrollPagination(
    scrollRef,
    roomId
  )

  // Get messages for this room
  const messages = useMessageStore((s) => s.messagesByRoom[roomId] || [])
  const sendMessage = useMessageStore((s) => s.sendMessage)
  const retryMessage = useMessageStore((s) => s.retryMessage)

  // Auto-scroll management
  const { scrollToBottom, hasNewMessages, clearNewMessages } = useAutoScroll(
    scrollRef,
    messages
  )

  // Get room info
  const rooms = useRoomStore((s) => s.rooms)
  const activeRoomId = useRoomStore((s) => s.activeRoomId)
  const markUnread = useRoomStore((s) => s.markUnread)
  const room = rooms.find((r) => r.roomId === roomId)
  const roomName = room?.name || 'Unknown Room'

  // Global unread listener for non-active rooms
  useEffect(() => {
    const client = getMatrixClient()
    if (!client) return

    const handleGlobalTimeline = (
      event: MatrixEvent,
      room: Room | undefined,
      toStartOfTimeline: boolean | undefined
    ) => {
      if (toStartOfTimeline) return
      if (event.getType() !== 'm.room.message') return

      // Mark unread if this is not the active room
      const activeId = useRoomStore.getState().activeRoomId
      if (room?.roomId && room.roomId !== activeId) {
        useRoomStore.getState().markUnread(room.roomId)
      }
    }

    client.on(RoomEvent.Timeline, handleGlobalTimeline)
    return () => client.off(RoomEvent.Timeline, handleGlobalTimeline)
  }, [])

  const handleSend = (text: string) => {
    sendMessage(roomId, text)
  }

  const handleRetry = (tempId: string) => {
    retryMessage(roomId, tempId)
  }

  const handleNewMessagesClick = () => {
    scrollToBottom()
    clearNewMessages()
  }

  return (
    <div className="chat-view">
      {/* Room header */}
      <div className="chat-header">
        <span className="terminal-dim">//</span> {roomName}
      </div>

      {/* Message list */}
      <MessageList
        ref={scrollRef}
        messages={messages}
        onRetry={handleRetry}
        isLoadingHistory={isLoadingHistory}
        canPaginate={canPaginate}
      />

      {/* New messages indicator */}
      <NewMessagesIndicator
        visible={hasNewMessages}
        onClick={handleNewMessagesClick}
      />

      {/* Typing indicator */}
      <TypingIndicator roomId={roomId} />

      {/* Message composer */}
      <MessageComposer onSend={handleSend} roomId={roomId} />
    </div>
  )
}
