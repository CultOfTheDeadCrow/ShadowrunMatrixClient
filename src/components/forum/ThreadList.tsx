import { useEffect, useState, useCallback, useImperativeHandle, forwardRef } from 'react'
import { RoomEvent } from 'matrix-js-sdk'
import type { MatrixEvent, Room } from 'matrix-js-sdk'
import { getMatrixClient } from '@/lib/matrix/client'
import { loadThreadsForRoom } from '@/lib/matrix/threading'
import type { ThreadSummary } from '@/lib/matrix/threading'
import { useForumStore } from '@/stores/forum-store'
import { ThreadListItem } from './ThreadListItem'

interface ThreadListProps {
  roomId: string
  onSelectThread: (threadId: string) => void
  onNewThread: () => void
}

export interface ThreadListHandle {
  refresh: () => Promise<void>
}

export const ThreadList = forwardRef<ThreadListHandle, ThreadListProps>(
  function ThreadList({ roomId, onSelectThread, onNewThread }, ref) {
    const [threads, setThreads] = useState<ThreadSummary[]>([])
    const [loading, setLoading] = useState(true)

    const unreadThreadIds = useForumStore((s) => s.unreadThreadIds)
    const markThreadUnread = useForumStore((s) => s.markThreadUnread)

    const refreshThreads = useCallback(async () => {
      const summaries = await loadThreadsForRoom(roomId)
      setThreads(summaries)
    }, [roomId])

    // Expose refresh() to parent via ref so ForumView can trigger a reload
    // without remounting the component (which would briefly destroy the real-time listener)
    useImperativeHandle(ref, () => ({ refresh: refreshThreads }), [refreshThreads])

    // Initial load
    useEffect(() => {
      let cancelled = false

      async function load() {
        setLoading(true)
        const summaries = await loadThreadsForRoom(roomId)
        if (!cancelled) {
          setThreads(summaries)
          setLoading(false)
        }
      }

      load()

      return () => {
        cancelled = true
      }
    }, [roomId])

    // Real-time thread updates via RoomEvent.Timeline — fires for every new
    // message including brand-new thread roots with zero replies
    useEffect(() => {
      const client = getMatrixClient()
      if (!client) return

      const handleTimeline = (
        event: MatrixEvent,
        room: Room | undefined,
        _toStartOfTimeline: boolean | undefined,
        _removed: boolean
      ) => {
        // Only react to events in this room
        if (!room || room.roomId !== roomId) return
        // Only react to m.room.message events
        if (event.getType() !== 'm.room.message') return

        // Check if this event is a reply — if so, mark the thread unread
        const rel = event.getContent()['m.relates_to']
        if (rel?.rel_type === 'm.thread' && rel?.event_id) {
          markThreadUnread(roomId, rel.event_id as string)
        }

        refreshThreads()
      }

      client.on(RoomEvent.Timeline, handleTimeline)

      return () => {
        client.off(RoomEvent.Timeline, handleTimeline)
      }
    }, [roomId, refreshThreads, markThreadUnread])

    if (loading) {
      return (
        <div className="forum-view">
          <div className="forum-header">
            <span className="forum-header-title">{roomId}</span>
          </div>
          <div className="terminal-dim" style={{ padding: '2rem 1rem', fontSize: '0.85rem' }}>
            // loading threads...
          </div>
        </div>
      )
    }

    return (
      <div className="forum-view">
        <div className="forum-header">
          <span className="forum-header-title">{roomId}</span>
          <button className="new-thread-btn" data-testid="new-thread-btn" onClick={onNewThread}>
            [NEW THREAD]
          </button>
        </div>
        {threads.length === 0 ? (
          <div className="thread-list-empty">// no threads yet</div>
        ) : (
          <div className="thread-list" data-testid="thread-list">
            {threads.map((summary) => (
              <ThreadListItem
                key={summary.threadId}
                summary={summary}
                isUnread={unreadThreadIds.has(summary.threadId)}
                onClick={() => onSelectThread(summary.threadId)}
              />
            ))}
          </div>
        )}
      </div>
    )
  }
)
