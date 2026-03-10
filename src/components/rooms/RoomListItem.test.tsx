vi.mock('@/lib/matrix/client', () => ({
  getMatrixClient: vi.fn(() => null),
}))
vi.mock('@/lib/matrix/presence', () => ({
  getOnlineMemberCount: vi.fn(() => 0),
}))
vi.mock('@/stores/forum-store', () => ({
  useForumStore: Object.assign(
    vi.fn(() => vi.fn()),
    { getState: vi.fn(() => ({ clearActiveThread: vi.fn() })) }
  ),
}))

import { render, screen } from '@testing-library/react'
import { RoomListItem } from './RoomListItem'
import { useRoomStore } from '@/stores/room-store'
import type { RoomInfo } from '@/stores/room-store'

const room: RoomInfo = {
  roomId: '!room:server',
  name: 'general',
  roomType: 'text',
}

beforeEach(() => {
  useRoomStore.setState({ unreadRooms: new Set() })
})

describe('RoomListItem', () => {
  it('renders the room name', () => {
    render(<RoomListItem room={room} isActive={false} onClick={vi.fn()} />)
    expect(screen.getByText('general')).toBeInTheDocument()
  })

  it('applies has-unread class when room has unread messages', () => {
    useRoomStore.setState({ unreadRooms: new Set(['!room:server']) })
    const { container } = render(
      <RoomListItem room={room} isActive={false} onClick={vi.fn()} />
    )
    expect(container.querySelector('.has-unread')).toBeInTheDocument()
  })

  it('does not apply has-unread class when room is active (even if in unreadRooms)', () => {
    useRoomStore.setState({ unreadRooms: new Set(['!room:server']) })
    const { container } = render(
      <RoomListItem room={room} isActive={true} onClick={vi.fn()} />
    )
    expect(container.querySelector('.has-unread')).not.toBeInTheDocument()
  })

  it('renders room-list-item--active class when isActive=true', () => {
    const { container } = render(
      <RoomListItem room={room} isActive={true} onClick={vi.fn()} />
    )
    expect(container.querySelector('.room-list-item--active')).toBeInTheDocument()
  })
})
