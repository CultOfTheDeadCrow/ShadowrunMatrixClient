vi.mock('@/lib/matrix/presence', () => ({
  getUserPresence: vi.fn(() => 'offline'),
}))
vi.mock('@/lib/matrix/messaging', () => ({
  sendEditMessage: vi.fn(),
  sendRedaction: vi.fn(),
  sendTextMessage: vi.fn(),
}))
vi.mock('@/lib/matrix/client', () => ({
  getMatrixClient: vi.fn(() => null),
}))

import { render, screen } from '@testing-library/react'
import { MessageList } from './MessageList'
import type { DisplayMessage } from '@/types/matrix'

const makeMsg = (overrides: Partial<DisplayMessage> = {}): DisplayMessage => ({
  id: `evt-${Math.random()}`,
  body: 'Test message',
  sender: '@alice:server',
  senderName: 'Alice',
  timestamp: Date.now(),
  status: 'sent',
  isOptimistic: false,
  ...overrides,
})

const defaultProps = {
  onRetry: vi.fn(),
  roomId: '!room:server',
  localUserId: '@alice:server',
  isAdmin: false,
}

describe('MessageList', () => {
  it('shows empty state when messages array is empty', () => {
    render(<MessageList messages={[]} {...defaultProps} />)
    expect(screen.getByText('Channel initialized. Begin transmission.')).toBeInTheDocument()
  })

  it('renders all messages passed to it', () => {
    const msgs = [
      makeMsg({ id: 'evt-1', body: 'First message' }),
      makeMsg({ id: 'evt-2', body: 'Second message' }),
    ]
    render(<MessageList messages={msgs} {...defaultProps} />)
    expect(screen.getByText('First message')).toBeInTheDocument()
    expect(screen.getByText('Second message')).toBeInTheDocument()
  })

  it('shows loading history indicator when isLoadingHistory=true', () => {
    const msgs = [makeMsg({ id: 'evt-1' })]
    render(<MessageList messages={msgs} {...defaultProps} isLoadingHistory={true} />)
    expect(screen.getByText('Loading history...')).toBeInTheDocument()
  })

  it('shows beginning of timeline when canPaginate=false', () => {
    const msgs = [makeMsg({ id: 'evt-1' })]
    render(<MessageList messages={msgs} {...defaultProps} canPaginate={false} />)
    expect(screen.getByText('// Beginning of timeline')).toBeInTheDocument()
  })
})
