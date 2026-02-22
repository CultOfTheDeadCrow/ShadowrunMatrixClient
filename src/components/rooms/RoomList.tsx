import { useRoomStore } from '@/stores/room-store'
import { useAuthStore } from '@/stores/auth-store'
import { RoomGroup } from './RoomGroup'

export function RoomList() {
  const { roomsByType, activeRoomId, setActiveRoom } = useRoomStore()
  const { userId } = useAuthStore()

  // Combine text and unknown rooms (unknown defaults to text group)
  const textRooms = [...roomsByType.text, ...roomsByType.unknown]

  return (
    <div className="room-list">
      {/* Optional user info at top */}
      {userId && (
        <div className="room-list-header">
          <span className="terminal-dim">{userId}</span>
        </div>
      )}

      {/* Text channels group */}
      <RoomGroup
        title="TEXT CHANNELS"
        rooms={textRooms}
        activeRoomId={activeRoomId}
        onRoomClick={setActiveRoom}
      />

      {/* Forums group */}
      <RoomGroup
        title="FORUMS"
        rooms={roomsByType.forum}
        activeRoomId={activeRoomId}
        onRoomClick={setActiveRoom}
      />

      {/* Voice channels group */}
      {roomsByType.voice && roomsByType.voice.length > 0 && (
        <RoomGroup
          title="VOICE"
          rooms={roomsByType.voice}
          activeRoomId={activeRoomId}
          onRoomClick={setActiveRoom}
        />
      )}
    </div>
  )
}
