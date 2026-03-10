vi.mock('@/lib/matrix/client', () => ({
  getMatrixClient: vi.fn(() => null),
}))
vi.mock('@/lib/matrix/media', () => ({
  uploadMedia: vi.fn(),
  sendImageMessage: vi.fn(),
  sendFileMessage: vi.fn(),
  MAX_UPLOAD_SIZE_BYTES: 50 * 1024 * 1024,
}))

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MessageComposer } from './MessageComposer'

describe('MessageComposer', () => {
  it('renders the textarea with placeholder', () => {
    render(<MessageComposer onSend={vi.fn()} roomId="!room:server" />)
    expect(screen.getByPlaceholderText('Enter message...')).toBeInTheDocument()
  })

  it('calls onSend with trimmed text when user types and presses Enter', async () => {
    const onSend = vi.fn()
    const user = userEvent.setup()
    render(<MessageComposer onSend={onSend} roomId="!room:server" />)

    const textarea = screen.getByPlaceholderText('Enter message...')
    await user.click(textarea)
    await user.type(textarea, 'Hello world')
    await user.keyboard('{Enter}')

    expect(onSend).toHaveBeenCalledOnce()
    expect(onSend).toHaveBeenCalledWith('Hello world')
  })

  it('does not call onSend when text is only whitespace', async () => {
    const onSend = vi.fn()
    const user = userEvent.setup()
    render(<MessageComposer onSend={onSend} roomId="!room:server" />)

    const textarea = screen.getByPlaceholderText('Enter message...')
    await user.click(textarea)
    await user.type(textarea, '   ')
    await user.keyboard('{Enter}')

    expect(onSend).not.toHaveBeenCalled()
  })

  it('clears the textarea after sending', async () => {
    const user = userEvent.setup()
    render(<MessageComposer onSend={vi.fn()} roomId="!room:server" />)

    const textarea = screen.getByPlaceholderText('Enter message...')
    await user.click(textarea)
    await user.type(textarea, 'Hello')
    await user.keyboard('{Enter}')

    expect(textarea).toHaveValue('')
  })

  it('inserts a newline on Shift+Enter instead of sending', async () => {
    const onSend = vi.fn()
    const user = userEvent.setup()
    render(<MessageComposer onSend={onSend} roomId="!room:server" />)

    const textarea = screen.getByPlaceholderText('Enter message...')
    await user.click(textarea)
    await user.type(textarea, 'line1')
    await user.keyboard('{Shift>}{Enter}{/Shift}')

    expect(onSend).not.toHaveBeenCalled()
  })
})
