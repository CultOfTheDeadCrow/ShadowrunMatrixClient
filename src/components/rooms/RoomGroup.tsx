import type { RoomInfo } from '@/stores/room-store'
import { RoomListItem } from './RoomListItem'

interface RoomGroupProps {
  title: string
  rooms: RoomInfo[]
  activeRoomId: string | null
  onRoomClick: (roomId: string) => void
}

export function RoomGroup({
  title,
  rooms,
  activeRoomId,
  onRoomClick,
}: RoomGroupProps) {
  // Don't render if no rooms
  if (rooms.length === 0) {
    return null
  }

  return (
    <div className="room-group">
      <div className="room-group-header">// {title}</div>
      {rooms.map((room) => (
        <RoomListItem
          key={room.roomId}
          room={room}
          isActive={room.roomId === activeRoomId}
          onClick={() => onRoomClick(room.roomId)}
        />
      ))}
    </div>
  )
}
