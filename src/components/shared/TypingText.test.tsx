import { render, screen } from '@testing-library/react'
import { TypingText } from './TypingText'

describe('TypingText', () => {
  it('eventually renders the provided text (animation completes in jsdom)', async () => {
    render(<TypingText text="Hello" speed={0} />)
    // With speed=0 the text animates immediately; use findByText for async
    await screen.findByText(/Hello/, { exact: false })
  })

  it('renders with custom className', () => {
    const { container } = render(<TypingText text="test" speed={0} className="my-class" />)
    expect(container.querySelector('.my-class')).toBeInTheDocument()
  })
})
