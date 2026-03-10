vi.mock('@/lib/matrix/client', () => ({ getMatrixClient: vi.fn() }))
vi.mock('@/lib/matrix/messaging', () => ({
  sendTextMessage: vi.fn(),
  loadInitialTimeline: vi.fn(() => []),
}))

import { useMessageStore } from './message-store'
import type { DisplayMessage } from '@/types/matrix'

const makeMsg = (overrides: Partial<DisplayMessage> = {}): DisplayMessage => ({
  id: 'evt-1',
  body: 'Hello',
  sender: '@alice:server',
  senderName: 'Alice',
  timestamp: Date.now(),
  status: 'sent',
  isOptimistic: false,
  ...overrides,
})

beforeEach(() => {
  useMessageStore.setState({ messagesByRoom: {}, sentEventIds: new Set() })
})

describe('addMessage', () => {
  it('adds a message to an empty room', () => {
    const msg = makeMsg({ id: 'evt-1' })
    useMessageStore.getState().addMessage('!room:server', msg)
    const msgs = useMessageStore.getState().messagesByRoom['!room:server']
    expect(msgs).toHaveLength(1)
    expect(msgs[0].id).toBe('evt-1')
  })

  it('skips echo if sentEventIds contains the message id', () => {
    useMessageStore.setState({ sentEventIds: new Set(['evt-echo']) })
    const msg = makeMsg({ id: 'evt-echo' })
    useMessageStore.getState().addMessage('!room:server', msg)
    const msgs = useMessageStore.getState().messagesByRoom['!room:server']
    expect(msgs).toBeUndefined()
  })

  it('skips duplicate id already in room', () => {
    const msg = makeMsg({ id: 'evt-dup' })
    useMessageStore.getState().addMessage('!room:server', msg)
    useMessageStore.getState().addMessage('!room:server', msg)
    const msgs = useMessageStore.getState().messagesByRoom['!room:server']
    expect(msgs).toHaveLength(1)
  })
})

describe('prependMessages', () => {
  it('prepends messages to the room', () => {
    const msg1 = makeMsg({ id: 'evt-1', body: 'First' })
    const msg2 = makeMsg({ id: 'evt-2', body: 'Second' })
    useMessageStore.getState().addMessage('!room:server', msg2)
    useMessageStore.getState().prependMessages('!room:server', [msg1])
    const msgs = useMessageStore.getState().messagesByRoom['!room:server']
    expect(msgs[0].id).toBe('evt-1')
    expect(msgs[1].id).toBe('evt-2')
  })

  it('filters out duplicates already in room', () => {
    const msg1 = makeMsg({ id: 'evt-1' })
    useMessageStore.getState().addMessage('!room:server', msg1)
    useMessageStore.getState().prependMessages('!room:server', [msg1])
    const msgs = useMessageStore.getState().messagesByRoom['!room:server']
    expect(msgs).toHaveLength(1)
  })
})

describe('applyEdit', () => {
  it('updates body and sets isEdited=true for matching eventId', () => {
    const msg = makeMsg({ id: 'evt-edit' })
    useMessageStore.getState().addMessage('!room:server', msg)
    useMessageStore.getState().applyEdit('!room:server', 'evt-edit', 'Updated body')
    const msgs = useMessageStore.getState().messagesByRoom['!room:server']
    expect(msgs[0].body).toBe('Updated body')
    expect(msgs[0].isEdited).toBe(true)
  })
})

describe('applyRedaction', () => {
  it('sets isRedacted=true, body=[message deleted], isEdited=false', () => {
    const msg = makeMsg({ id: 'evt-redact', isEdited: true })
    useMessageStore.getState().addMessage('!room:server', msg)
    useMessageStore.getState().applyRedaction('!room:server', 'evt-redact')
    const msgs = useMessageStore.getState().messagesByRoom['!room:server']
    expect(msgs[0].isRedacted).toBe(true)
    expect(msgs[0].body).toBe('[message deleted]')
    expect(msgs[0].isEdited).toBe(false)
  })
})

describe('reset', () => {
  it('clears messagesByRoom and sentEventIds', () => {
    const msg = makeMsg({ id: 'evt-1' })
    useMessageStore.getState().addMessage('!room:server', msg)
    useMessageStore.setState({ sentEventIds: new Set(['evt-1']) })
    useMessageStore.getState().reset()
    expect(useMessageStore.getState().messagesByRoom).toEqual({})
    expect(useMessageStore.getState().sentEventIds.size).toBe(0)
  })
})
