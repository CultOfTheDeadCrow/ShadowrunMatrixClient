import type { RoomInfo } from '@/stores/room-store'

interface RoomListItemProps {
  room: RoomInfo
  isActive: boolean
  onClick: () => void
}

export function RoomListItem({ room, isActive, onClick }: RoomListItemProps) {
  // Choose glyph based on room type
  const glyph = room.roomType === 'forum' ? '::' : '#'

  return (
    <div
      className={`room-list-item ${isActive ? 'room-list-item--active' : ''}`}
      onClick={onClick}
    >
      <span className="room-glyph">{glyph}</span>
      <span>{room.name}</span>
    </div>
  )
}
