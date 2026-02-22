import { useEffect, useState, useCallback, useImperativeHandle, forwardRef } from 'react'
import { ThreadEvent } from 'matrix-js-sdk'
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

    // Real-time thread updates
    useEffect(() => {
      const client = getMatrixClient()
      if (!client) return

      const room = client.getRoom(roomId)
      if (!room) return

      const handleNewThread = async () => {
        await refreshThreads()
      }

      const handleNewReply = async (thread: { id: string }) => {
        markThreadUnread(roomId, thread.id)
        await refreshThreads()
      }

      room.on(ThreadEvent.New, handleNewThread)
      room.on(ThreadEvent.NewReply, handleNewReply)

      return () => {
        room.off(ThreadEvent.New, handleNewThread)
        room.off(ThreadEvent.NewReply, handleNewReply)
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
          <button className="new-thread-btn" onClick={onNewThread}>
            [NEW THREAD]
          </button>
        </div>
        {threads.length === 0 ? (
          <div className="thread-list-empty">// no threads yet</div>
        ) : (
          <div className="thread-list">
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
