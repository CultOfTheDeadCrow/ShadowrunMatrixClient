import type { RoomInfo } from '@/stores/room-store'
import { useRoomStore } from '@/stores/room-store'

interface RoomListItemProps {
  room: RoomInfo
  isActive: boolean
  onClick: () => void
}

export function RoomListItem({ room, isActive, onClick }: RoomListItemProps) {
  const unreadRooms = useRoomStore((s) => s.unreadRooms)

  // Choose glyph based on room type
  const glyph = room.roomType === 'forum' ? '::' : '#'

  // Check if room has unread messages (and is not active)
  const hasUnread = !isActive && unreadRooms.has(room.roomId)

  return (
    <div
      className={`room-list-item ${isActive ? 'room-list-item--active' : ''} ${hasUnread ? 'has-unread' : ''}`}
      onClick={onClick}
    >
      {hasUnread && <span className="room-unread-dot" />}
      <span className="room-glyph">{glyph}</span>
      <span>{room.name}</span>
    </div>
  )
}
