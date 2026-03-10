vi.mock('@/lib/matrix/client', () => ({
  getMatrixClient: vi.fn(() => null),
}))

import { render, screen } from '@testing-library/react'
import { TypingIndicator } from './TypingIndicator'

describe('TypingIndicator', () => {
  it('renders nothing when no one is typing (empty typers list)', () => {
    const { container } = render(<TypingIndicator roomId="!room:server" />)
    // getMatrixClient returns null so no typing users will be set
    expect(container.firstChild).toBeNull()
  })
})
