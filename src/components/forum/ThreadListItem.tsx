import { formatDistanceToNow } from 'date-fns'
import type { ThreadSummary } from '@/lib/matrix/threading'
import { useGlitchHover } from '@/hooks/useGlitchHover'

interface ThreadListItemProps {
  summary: ThreadSummary
  isUnread: boolean
  onClick: () => void
}

export function ThreadListItem({ summary, isUnread, onClick }: ThreadListItemProps) {
  const relativeTime = formatDistanceToNow(new Date(summary.lastActivityTs), { addSuffix: true })
  const glitch = useGlitchHover(350)

  const replyLabel =
    summary.replyCount === 0
      ? 'no replies'
      : summary.replyCount === 1
        ? '1 reply'
        : `${summary.replyCount} replies`

  return (
    <div
      className={`thread-list-item${isUnread ? ' thread-list-item--unread' : ''}`}
      data-testid="thread-list-item"
      data-thread-title={summary.title}
      onClick={onClick}
      {...glitch}
    >
      {isUnread && <div className="thread-unread-dot" />}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="thread-title">{summary.title}</div>
        <div className="thread-meta">
          {summary.author} &middot; {replyLabel} &middot; {relativeTime}
        </div>
      </div>
    </div>
  )
}
