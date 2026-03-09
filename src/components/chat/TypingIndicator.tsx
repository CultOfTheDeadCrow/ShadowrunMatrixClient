import { useEffect, useState } from 'react'
import { RoomMemberEvent, type MatrixEvent, type RoomMember } from 'matrix-js-sdk'
import { getMatrixClient } from '@/lib/matrix/client'

interface TypingIndicatorProps {
  roomId: string
}

export function TypingIndicator({ roomId }: TypingIndicatorProps) {
  const [typingUsers, setTypingUsers] = useState<string[]>([])

  useEffect(() => {
    const client = getMatrixClient()
    if (!client) return

    const userId = client.getUserId()

    const handleTyping = (event: MatrixEvent, member: RoomMember) => {
      // Only process typing events for the active room
      if (member.roomId !== roomId) return

      // Exclude self
      if (member.userId === userId) return

      const room = client.getRoom(roomId)
      if (!room) return

      // Get all currently typing members (excluding self)
      const typingMembers = room
        .getMembersWithMembership('join')
        .filter((m) => m.typing && m.userId !== userId)
        .map((m) => m.name || m.userId)

      setTypingUsers(typingMembers)
    }

    // Subscribe to typing events
    client.on(RoomMemberEvent.Typing, handleTyping)

    // Cleanup on unmount
    return () => {
      client.off(RoomMemberEvent.Typing, handleTyping)
    }
  }, [roomId])

  // Don't render anything if no one is typing
  if (typingUsers.length === 0) return null

  // Format message based on number of users
  let message: string
  if (typingUsers.length === 1) {
    message = `${typingUsers[0]} is composing...`
  } else {
    message = `${typingUsers.join(', ')} are composing...`
  }

  return <div className="typing-indicator">{message}</div>
}

/**
 * Send typing notification to the room
 * Called from MessageComposer when user is typing
 */
export function sendTypingNotification(roomId: string, isTyping: boolean): void {
  const client = getMatrixClient()
  if (!client) return

  // timeout: 5000ms if typing, 0 if stopped
  const timeout = isTyping ? 5000 : 0
  client.sendTyping(roomId, isTyping, timeout).catch((error) => {
    console.error('Failed to send typing notification:', error)
  })
}
