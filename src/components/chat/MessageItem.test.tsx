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
import { MessageItem } from './MessageItem'
import type { DisplayMessage } from '@/types/matrix'

const makeMessage = (overrides: Partial<DisplayMessage> = {}): DisplayMessage => ({
  id: 'evt-1',
  body: 'Hello',
  sender: '@alice:server',
  senderName: 'Alice',
  timestamp: Date.now(),
  status: 'sent',
  isOptimistic: false,
  ...overrides,
})

const defaultProps = {
  showSender: true,
  onRetry: vi.fn(),
  localUserId: '@alice:server',
  isAdmin: false,
  roomId: '!room:server',
}

describe('MessageItem — sent state', () => {
  it('renders body text', () => {
    render(<MessageItem message={makeMessage()} {...defaultProps} />)
    expect(screen.getByText('Hello')).toBeInTheDocument()
  })

  it('renders sender name when showSender=true', () => {
    render(<MessageItem message={makeMessage()} {...defaultProps} showSender={true} />)
    expect(screen.getByText('Alice')).toBeInTheDocument()
  })

  it('renders timestamp string', () => {
    const msg = makeMessage({ timestamp: new Date('2024-01-15T14:30:00').getTime() })
    render(<MessageItem message={msg} {...defaultProps} />)
    expect(screen.getByText('14:30')).toBeInTheDocument()
  })
})

describe('MessageItem — optimistic state', () => {
  it('renders with message-sending class when status is sending', () => {
    const msg = makeMessage({ status: 'sending', isOptimistic: true })
    const { container } = render(<MessageItem message={msg} {...defaultProps} />)
    expect(container.querySelector('.message-sending')).toBeInTheDocument()
  })
})

describe('MessageItem — failed state', () => {
  it('renders error indicator when status is failed', () => {
    const msg = makeMessage({ status: 'failed' })
    render(<MessageItem message={msg} {...defaultProps} />)
    expect(screen.getByText(/SEND FAILED/)).toBeInTheDocument()
  })

  it('renders retry hint when onRetry is provided', () => {
    const msg = makeMessage({ status: 'failed' })
    render(<MessageItem message={msg} {...defaultProps} onRetry={vi.fn()} />)
    expect(screen.getByText(/Click to retry/)).toBeInTheDocument()
  })
})

describe('MessageItem — redacted state', () => {
  it('renders [message deleted] for redacted messages', () => {
    const msg = makeMessage({ isRedacted: true, body: '[message deleted]' })
    render(<MessageItem message={msg} {...defaultProps} />)
    expect(screen.getByText('[message deleted]')).toBeInTheDocument()
  })
})

describe('MessageItem — edited state', () => {
  it('renders "· edited" marker for edited messages', () => {
    const msg = makeMessage({ isEdited: true, status: 'sent' })
    render(<MessageItem message={msg} {...defaultProps} />)
    expect(screen.getByText('· edited')).toBeInTheDocument()
  })
})
