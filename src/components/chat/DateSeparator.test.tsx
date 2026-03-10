import { render, screen } from '@testing-library/react'
import { DateSeparator } from './DateSeparator'

describe('DateSeparator', () => {
  it('renders "Today" for today\'s date', () => {
    render(<DateSeparator date={new Date()} />)
    expect(screen.getByText('Today')).toBeInTheDocument()
  })

  it('renders a formatted date for older dates', () => {
    const oldDate = new Date('2023-06-15')
    render(<DateSeparator date={oldDate} />)
    expect(screen.getByText('Jun 15, 2023')).toBeInTheDocument()
  })
})
