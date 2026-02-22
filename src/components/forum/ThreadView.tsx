import { useEffect, useState, KeyboardEvent } from 'react'
import { RoomEvent } from 'matrix-js-sdk'
import type { MatrixEvent, Room } from 'matrix-js-sdk'
import { getThreadRootEvent, getThreadReplies, sendThreadReply } from '@/lib/matrix/threading'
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
  const [rootEvent, setRootEvent] = useState<MatrixEvent | null>(null)
  const [replies, setReplies] = useState<MatrixEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [replyText, setReplyText] = useState('')
  const [sending, setSending] = useState(false)

  // Load root event and replies from room timeline on mount and when threadId changes
  useEffect(() => {
    let cancelled = false

    function load() {
      setLoading(true)

      const root = getThreadRootEvent(roomId, threadId)
      const replyEvents = getThreadReplies(roomId, threadId)

      if (!cancelled) {
        setRootEvent(root)
        setReplies(replyEvents)
        setLoading(false)
      }

      // Mark thread viewed on mount — clears unread indicator
      useForumStore.getState().markThreadViewed(threadId)
    }

    load()

    return () => {
      cancelled = true
    }
  }, [roomId, threadId])

  // Real-time reply updates — listen to RoomEvent.Timeline on the client
  useEffect(() => {
    const client = getMatrixClient()
    if (!client) return

    const handleTimeline = (
      event: MatrixEvent,
      room: Room | undefined,
      _toStartOfTimeline: boolean | undefined,
      _removed: boolean
    ) => {
      if (!room || room.roomId !== roomId) return
      if (event.getType() !== 'm.room.message') return

      const rel = event.getContent()['m.relates_to']
      // Only refresh if this event is a reply to our thread
      if (rel?.rel_type === 'm.thread' && rel?.event_id === threadId) {
        setReplies(getThreadReplies(roomId, threadId))
      }
    }

    client.on(RoomEvent.Timeline, handleTimeline)

    return () => {
      client.off(RoomEvent.Timeline, handleTimeline)
    }
  }, [roomId, threadId])

  const rootBody = rootEvent?.getContent()?.body ?? ''
  const rootAuthor = getRoomMemberDisplayName(roomId, rootEvent?.getSender() ?? '')
  const rootTs = rootEvent?.getTs() ?? 0

  // First line of root body for header title
  const firstLineOfRootBody = rootBody.split('\n')[0] || threadId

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
        {!loading && replies.length === 0 && (
          <div className="terminal-dim">// no replies yet</div>
        )}
        {replies.map((event) => (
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
