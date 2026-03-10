import { render, screen } from '@testing-library/react'
import { GlitchEffect } from './GlitchEffect'

describe('GlitchEffect', () => {
  it('renders children without crashing', () => {
    render(
      <GlitchEffect active={false}>
        <span>test content</span>
      </GlitchEffect>
    )
    expect(screen.getByText('test content')).toBeInTheDocument()
  })

  it('renders children when active is true', () => {
    render(
      <GlitchEffect active={true}>
        <span>glitch content</span>
      </GlitchEffect>
    )
    expect(screen.getByText('glitch content')).toBeInTheDocument()
  })
})
