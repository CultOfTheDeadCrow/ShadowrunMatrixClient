import { useGlitchHover } from '@/hooks/useGlitchHover'

interface MessageActionsProps {
  canEdit: boolean    // true when msg.sender === localUserId && !isRedacted && !isOptimistic
  canDelete: boolean  // true when (own || isAdmin) && !isRedacted && !isOptimistic
  onEdit: () => void
  onDelete: () => void
}

export function MessageActions({ canEdit, canDelete, onEdit, onDelete }: MessageActionsProps) {
  const editGlitch = useGlitchHover(350)
  const deleteGlitch = useGlitchHover(350)

  if (!canEdit && !canDelete) return null

  return (
    <div className="message-actions">
      {canEdit && (
        <span
          className="message-actions-btn"
          onClick={onEdit}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && onEdit()}
          {...editGlitch}
        >
          [EDIT]
        </span>
      )}
      {canDelete && (
        <span
          className="message-actions-btn"
          onClick={onDelete}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && onDelete()}
          {...deleteGlitch}
        >
          [DEL]
        </span>
      )}
    </div>
  )
}
