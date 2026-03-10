import { render, screen } from '@testing-library/react'
import { MessageActions } from './MessageActions'

describe('MessageActions', () => {
  it('renders edit and delete buttons when canEdit and canDelete are true', () => {
    render(
      <MessageActions
        canEdit={true}
        canDelete={true}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    )
    expect(screen.getByText('[EDIT]')).toBeInTheDocument()
    expect(screen.getByText('[DEL]')).toBeInTheDocument()
  })

  it('hides both buttons when canEdit=false and canDelete=false (returns null)', () => {
    const { container } = render(
      <MessageActions
        canEdit={false}
        canDelete={false}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    )
    expect(container.firstChild).toBeNull()
  })

  it('shows only delete button when canEdit=false and canDelete=true', () => {
    render(
      <MessageActions
        canEdit={false}
        canDelete={true}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    )
    expect(screen.queryByText('[EDIT]')).not.toBeInTheDocument()
    expect(screen.getByText('[DEL]')).toBeInTheDocument()
  })

  it('calls onEdit when edit button is clicked', async () => {
    const onEdit = vi.fn()
    const { user } = { user: (await import('@testing-library/user-event')).default.setup() }
    render(
      <MessageActions
        canEdit={true}
        canDelete={true}
        onEdit={onEdit}
        onDelete={vi.fn()}
      />
    )
    await user.click(screen.getByText('[EDIT]'))
    expect(onEdit).toHaveBeenCalledOnce()
  })
})
