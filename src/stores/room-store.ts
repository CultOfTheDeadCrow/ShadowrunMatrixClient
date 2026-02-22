import { create } from 'zustand'
import type { MatrixClient, Room } from 'matrix-js-sdk'
import type { RoomType } from '@/types/matrix'

export interface RoomInfo {
  roomId: string
  name: string
  roomType: RoomType
}

interface RoomState {
  rooms: RoomInfo[]
  activeRoomId: string | null
  roomsByType: Record<RoomType, RoomInfo[]>
  unreadRooms: Set<string>
  loadRooms: (client: MatrixClient) => void
  setActiveRoom: (roomId: string) => void
  markUnread: (roomId: string) => void
  markRead: (roomId: string) => void
  reset: () => void
}

const initialState = {
  rooms: [],
  activeRoomId: null,
  roomsByType: {
    text: [],
    forum: [],
    voice: [],
    unknown: [],
  } as Record<RoomType, RoomInfo[]>,
  unreadRooms: new Set<string>(),
}

export const useRoomStore = create<RoomState>((set) => ({
  ...initialState,

  loadRooms: (client: MatrixClient) => {
    const allRooms = client.getRooms()

    // Filter to joined rooms only
    const joinedRooms = allRooms.filter(
      (room: Room) => room.getMyMembership() === 'join'
    )

    // Map to RoomInfo with type detection
    const rooms: RoomInfo[] = joinedRooms.map((room: Room) => {
      const roomId = room.roomId
      const name = room.name || 'Unnamed Room'

      // Try to read custom room type state event
      const typeEvent = room.currentState.getStateEvents(
        'net.shadowrun.room_type',
        ''
      )

      let roomType: RoomType = 'text' // Default to text

      if (typeEvent) {
        const content = typeEvent.getContent()
        if (content.type === 'text' || content.type === 'forum' || content.type === 'voice') {
          roomType = content.type
        }
      }

      return { roomId, name, roomType }
    })

    // Group by type
    const roomsByType: Record<RoomType, RoomInfo[]> = {
      text: [],
      forum: [],
      voice: [],
      unknown: [],
    }

    rooms.forEach((room) => {
      roomsByType[room.roomType].push(room)
    })

    set({ rooms, roomsByType })
  },

  setActiveRoom: (roomId: string) => {
    set((state) => {
      // Clear unread status when room becomes active
      const newUnreadRooms = new Set(state.unreadRooms)
      newUnreadRooms.delete(roomId)

      return {
        activeRoomId: roomId,
        unreadRooms: newUnreadRooms,
      }
    })
  },

  markUnread: (roomId: string) => {
    set((state) => {
      const newUnreadRooms = new Set(state.unreadRooms)
      newUnreadRooms.add(roomId)

      return {
        unreadRooms: newUnreadRooms,
      }
    })
  },

  markRead: (roomId: string) => {
    set((state) => {
      const newUnreadRooms = new Set(state.unreadRooms)
      newUnreadRooms.delete(roomId)

      return {
        unreadRooms: newUnreadRooms,
      }
    })
  },

  reset: () => set(initialState),
}))
