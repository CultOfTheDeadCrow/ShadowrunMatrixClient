import { useRoomStore } from './room-store'

beforeEach(() => {
  useRoomStore.setState({
    rooms: [],
    activeRoomId: null,
    roomsByType: { text: [], forum: [], voice: [], unknown: [] },
    unreadRooms: new Set(),
  })
})

describe('setActiveRoom', () => {
  it('sets activeRoomId', () => {
    useRoomStore.getState().setActiveRoom('!room:server')
    expect(useRoomStore.getState().activeRoomId).toBe('!room:server')
  })

  it('clears unread status when room becomes active', () => {
    useRoomStore.setState({ unreadRooms: new Set(['!room:server']) })
    useRoomStore.getState().setActiveRoom('!room:server')
    expect(useRoomStore.getState().unreadRooms.has('!room:server')).toBe(false)
  })
})

describe('markUnread', () => {
  it('adds roomId to unreadRooms', () => {
    useRoomStore.getState().markUnread('!room:server')
    expect(useRoomStore.getState().unreadRooms.has('!room:server')).toBe(true)
  })
})

describe('markRead', () => {
  it('removes roomId from unreadRooms', () => {
    useRoomStore.setState({ unreadRooms: new Set(['!room:server']) })
    useRoomStore.getState().markRead('!room:server')
    expect(useRoomStore.getState().unreadRooms.has('!room:server')).toBe(false)
  })
})

describe('reset', () => {
  it('returns to initial state', () => {
    useRoomStore.setState({ activeRoomId: '!room:server', unreadRooms: new Set(['!room:server']) })
    useRoomStore.getState().reset()
    expect(useRoomStore.getState().activeRoomId).toBeNull()
    expect(useRoomStore.getState().unreadRooms.size).toBe(0)
    expect(useRoomStore.getState().rooms).toHaveLength(0)
  })
})
