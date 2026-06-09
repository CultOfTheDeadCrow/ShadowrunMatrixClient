import { useState, useEffect } from 'react'
import { UserEvent } from 'matrix-js-sdk'
import type { RoomInfo } from '@/stores/room-store'
import { useRoomStore } from '@/stores/room-store'
import { useForumStore } from '@/stores/forum-store'
import { getMatrixClient } from '@/lib/matrix/client'
import { getOnlineMemberCount } from '@/lib/matrix/presence'
import { useGlitchHover } from '@/hooks/useGlitchHover'

interface RoomListItemProps {
  room: RoomInfo
  isActive: boolean
  onClick: () => void
}

export function RoomListItem({ room, isActive, onClick }: RoomListItemProps) {
  const unreadRooms = useRoomStore((s) => s.unreadRooms)
  const [onlineCount, setOnlineCount] = useState(0)
  const glitch = useGlitchHover(350)

  // Choose glyph based on room type
  const glyph = room.roomType === 'forum' ? '::' : '#'

  // Check if room has unread messages (and is not active)
  const hasUnread = !isActive && unreadRooms.has(room.roomId)

  // Compute online count on mount and wire up presence listeners
  useEffect(() => {
    const client = getMatrixClient()
    if (!client) return

    const updateCount = () => {
      setOnlineCount(getOnlineMemberCount(room.roomId))
    }

    // Initial count
    updateCount()

    // Listen for presence changes on room members
    const matrixRoom = client.getRoom(room.roomId)
    if (!matrixRoom) return

    const listeningUsers: Set<string> = new Set()

    const joinedMembers = matrixRoom.getJoinedMembers()
    joinedMembers.forEach((member) => {
      if (listeningUsers.has(member.userId)) return
      const user = client.getUser(member.userId)
      if (user) {
        user.on(UserEvent.Presence, updateCount)
        listeningUsers.add(member.userId)
      }
    })

    return () => {
      listeningUsers.forEach((userId) => {
        const user = client.getUser(userId)
        if (user) {
          user.off(UserEvent.Presence, updateCount)
        }
      })
    }
  }, [room.roomId])

  return (
    <div
      className={`room-list-item ${isActive ? 'room-list-item--active' : ''} ${hasUnread ? 'has-unread' : ''}`}
      data-testid="room-list-item"
      data-room-name={room.name}
      onClick={() => {
        useForumStore.getState().clearActiveThread()
        onClick()
      }}
      {...glitch}
    >
      {hasUnread && <span className="room-unread-dot" />}
      <span className="room-glyph">{glyph}</span>
      <span>{room.name}</span>
      {onlineCount > 0 && (
        <span className="room-online-count">{onlineCount} online</span>
      )}
    </div>
  )
}
