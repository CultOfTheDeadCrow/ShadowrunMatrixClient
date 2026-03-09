import { useRef, useEffect, useState } from 'react'
import { RoomEvent, UserEvent, type MatrixEvent, type Room, type User } from 'matrix-js-sdk'
import { useRoomTimeline } from '@/hooks/useRoomTimeline'
import { useScrollPagination } from '@/hooks/useScrollPagination'
import { useAutoScroll } from '@/hooks/useAutoScroll'
import { useMessageStore } from '@/stores/message-store'
import { useRoomStore } from '@/stores/room-store'
import { usePresenceStore } from '@/stores/presence-store'
import { getMatrixClient } from '@/lib/matrix/client'
import { isRoomAdmin } from '@/lib/matrix/messaging'
import { MessageList } from './MessageList'
import { MessageComposer } from './MessageComposer'
import { TypingIndicator } from './TypingIndicator'
import { NewMessagesIndicator } from './NewMessagesIndicator'
import { MemberPanel } from './MemberPanel'
import { SystemMessage } from '@/components/presence/SystemMessage'

interface SystemEvent {
  id: string
  message: string
  timestamp: number
}

interface ChatViewProps {
  roomId: string
}

export function ChatView({ roomId }: ChatViewProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [systemEvents, setSystemEvents] = useState<SystemEvent[]>([])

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
  const room = rooms.find((r) => r.roomId === roomId)
  const roomName = room?.name || 'Unknown Room'

  // Member panel toggle
  const isMemberPanelVisible = usePresenceStore((s) => s.isMemberPanelVisible)
  const toggleMemberPanel = usePresenceStore((s) => s.toggleMemberPanel)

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

  // Presence system messages — listen for client-level presence changes for active room members
  useEffect(() => {
    const client = getMatrixClient()
    if (!client) return

    const matrixRoom = client.getRoom(roomId)
    if (!matrixRoom) return

    // Track previous presence states to detect transitions
    const prevPresence: Map<string, string> = new Map()

    // Initialize with current presence states for room members
    const joinedMembers = matrixRoom.getJoinedMembers()
    joinedMembers.forEach((member) => {
      const user = client.getUser(member.userId)
      if (user?.presence) {
        prevPresence.set(member.userId, user.presence)
      }
    })

    const selfId = client.getUserId()

    // Listen on the client object — it re-emits User presence events for all users,
    // which avoids: (1) per-user listener management, (2) missing new members,
    // and (3) the removeAllListeners bug that would clobber other components' handlers.
    const handlePresenceChange = (event: MatrixEvent | undefined, user: User) => {
      const userId = user.userId

      // Don't show system messages for self
      if (userId === selfId) return

      // Only show messages for members of the active room
      const memberInRoom = matrixRoom.getMember(userId)
      if (!memberInRoom || memberInRoom.membership !== 'join') return

      const newPresence = user.presence || 'offline'
      const prev = prevPresence.get(userId) || 'offline'

      if (newPresence === prev) return
      prevPresence.set(userId, newPresence)

      const displayName = memberInRoom.name || userId

      let msg: string | null = null
      if (newPresence === 'offline' && prev !== 'offline') {
        msg = `${displayName} disconnected`
      } else if (newPresence !== 'offline' && prev === 'offline') {
        msg = `${displayName} connected`
      }

      if (msg) {
        setSystemEvents((prev) => [
          ...prev.slice(-9), // Keep last 10 events to avoid unbounded growth
          { id: `${userId}-${Date.now()}`, message: msg!, timestamp: Date.now() },
        ])
      }
    }

    client.on(UserEvent.Presence, handlePresenceChange)

    return () => {
      client.off(UserEvent.Presence, handlePresenceChange)
    }
  }, [roomId])

  // Derive local user identity and admin status for message action controls
  const client = getMatrixClient()
  const localUserId = client?.getUserId() ?? null
  const isAdmin = isRoomAdmin(roomId)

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
    <div className="chat-view" style={{ position: 'relative' }}>
      {/* Room header */}
      <div className="chat-header">
        <span className="terminal-dim">//</span> {roomName}
        <button
          className={`member-toggle-btn ${isMemberPanelVisible ? 'member-toggle-btn--active' : ''}`}
          onClick={toggleMemberPanel}
          title="Toggle member list"
        >
          [MEMBERS]
        </button>
      </div>

      {/* Message list */}
      <MessageList
        ref={scrollRef}
        messages={messages}
        onRetry={handleRetry}
        isLoadingHistory={isLoadingHistory}
        canPaginate={canPaginate}
        roomId={roomId}
        localUserId={localUserId}
        isAdmin={isAdmin}
      />

      {/* System messages (connect/disconnect events) */}
      {systemEvents.length > 0 && (
        <div className="system-events">
          {systemEvents.map((ev) => (
            <SystemMessage
              key={ev.id}
              message={ev.message}
              onDismiss={() =>
                setSystemEvents((prev) => prev.filter((e) => e.id !== ev.id))
              }
            />
          ))}
        </div>
      )}

      {/* New messages indicator */}
      <NewMessagesIndicator
        visible={hasNewMessages}
        onClick={handleNewMessagesClick}
      />

      {/* Typing indicator */}
      <TypingIndicator roomId={roomId} />

      {/* Message composer */}
      <MessageComposer onSend={handleSend} roomId={roomId} />

      {/* Member panel overlay */}
      <MemberPanel roomId={roomId} />
    </div>
  )
}
