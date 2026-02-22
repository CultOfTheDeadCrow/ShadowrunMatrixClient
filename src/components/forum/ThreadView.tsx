import { useEffect, useState, KeyboardEvent } from 'react'
import { ThreadEvent } from 'matrix-js-sdk'
import type { MatrixEvent } from 'matrix-js-sdk'
import { getThread, ensureThreadEventsLoaded, sendThreadReply } from '@/lib/matrix/threading'
import { getMatrixClient } from '@/lib/matrix/client'
import { useForumStore } from '@/stores/forum-store'
import { ThreadPost } from './ThreadPost'
import { ThreadReply } from './ThreadReply'

interface ThreadViewProps {
  roomId: string
  threadId: string
  onBack: () => void
}

function getRoomMemberDisplayName(roomId: string, userId: string): string {
  return getMatrixClient()?.getRoom(roomId)?.getMember(userId)?.name ?? userId
}

export function ThreadView({ roomId, threadId, onBack }: ThreadViewProps) {
  const [replies, setReplies] = useState<MatrixEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [replyText, setReplyText] = useState('')
  const [sending, setSending] = useState(false)

  useEffect(() => {
    let cancelled = false

    async function load() {
      setLoading(true)

      await ensureThreadEventsLoaded(roomId, threadId)

      const thread = getThread(roomId, threadId)
      if (!thread) {
        if (!cancelled) setLoading(false)
        return
      }

      if (!cancelled) {
        setReplies([...thread.events])
        setLoading(false)
      }

      // Mark thread viewed on mount — clears unread indicator
      useForumStore.getState().markThreadViewed(threadId)
    }

    load()

    // Real-time reply updates
    const client = getMatrixClient()
    const room = client?.getRoom(roomId)

    const handleNewReply = () => {
      const thread = getThread(roomId, threadId)
      if (thread) {
        setReplies([...thread.events])
      }
    }

    if (room) {
      room.on(ThreadEvent.NewReply, handleNewReply)
    }

    return () => {
      cancelled = true
      if (room) {
        room.off(ThreadEvent.NewReply, handleNewReply)
      }
    }
  }, [roomId, threadId])

  const thread = getThread(roomId, threadId)
  const rootEvent = thread?.rootEvent
  const rootBody = rootEvent?.getContent()?.body ?? ''
  const rootAuthor = getRoomMemberDisplayName(roomId, rootEvent?.getSender() ?? '')
  const rootTs = rootEvent?.getTs() ?? 0

  // First line of root body for header title
  const firstLineOfRootBody = rootBody.split('\n')[0] || threadId

  // Filter out the root event from the reply list
  const rootEventId = rootEvent?.getId()
  const replyEvents = replies.filter(
    (event) => event.getId() !== rootEventId && (event.getContent()?.body ?? '') !== ''
  )

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      const trimmed = replyText.trim()
      if (trimmed && !sending) {
        handleSendReply(trimmed)
      }
    }
    // Shift+Enter = newline (default)
  }

  const handleSendReply = async (body: string) => {
    setSending(true)
    try {
      await sendThreadReply(roomId, threadId, body)
      setReplyText('')
    } catch (err) {
      console.error('[ThreadView] Failed to send reply:', err)
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="thread-view">
      <div className="thread-view-header">
        <button className="thread-back-btn" onClick={onBack}>
          [&lt; THREADS]
        </button>
        <span className="forum-header-title">{firstLineOfRootBody}</span>
      </div>

      {/* OP block */}
      <ThreadPost author={rootAuthor} timestamp={rootTs} body={rootBody} />

      {/* Replies scrollable area */}
      <div className="thread-replies">
        {loading && <div className="terminal-dim">// loading replies...</div>}
        {!loading && replyEvents.length === 0 && (
          <div className="terminal-dim">// no replies yet</div>
        )}
        {replyEvents.map((event) => (
          <ThreadReply
            key={event.getId()}
            author={
              getMatrixClient()?.getRoom(roomId)?.getMember(event.getSender() ?? '')?.name ??
              event.getSender() ??
              'Unknown'
            }
            timestamp={event.getTs()}
            body={event.getContent()?.body ?? ''}
          />
        ))}
      </div>

      {/* Reply composer */}
      <div className="thread-composer">
        <span className="prompt-prefix">&gt;</span>
        <textarea
          className="composer-input"
          placeholder="Reply to thread..."
          value={replyText}
          onChange={(e) => setReplyText(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={sending}
          rows={1}
        />
        {sending && <span className="terminal-dim">[SENDING...]</span>}
      </div>
    </div>
  )
}
