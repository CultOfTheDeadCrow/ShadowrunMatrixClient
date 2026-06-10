import { useState, useRef } from 'react'
import { useForumStore } from '@/stores/forum-store'
import { sendNewThread } from '@/lib/matrix/threading'
import { ThreadList } from './ThreadList'
import type { ThreadListHandle } from './ThreadList'
import { ThreadView } from './ThreadView'

interface ForumViewProps {
  roomId: string
}

export function ForumView({ roomId }: ForumViewProps) {
  const activeThreadId = useForumStore((s) => s.activeThreadId)
  const setActiveThread = useForumStore((s) => s.setActiveThread)
  const clearActiveThread = useForumStore((s) => s.clearActiveThread)

  const [showNewThread, setShowNewThread] = useState(false)
  const [threadTitle, setThreadTitle] = useState('')
  const [threadBody, setThreadBody] = useState('')
  // WR-11: Guard against duplicate submissions while the first send is in flight.
  const [posting, setPosting] = useState(false)

  // Ref to call ThreadList.refresh() after posting without remounting the component
  const threadListRef = useRef<ThreadListHandle>(null)

  const handlePostThread = async () => {
    // WR-11: Bail out early if a post is already in flight.
    if (posting) return

    const body = threadTitle.trim()
      ? `${threadTitle.trim()}\n${threadBody}`
      : threadBody

    if (!body.trim()) return

    setPosting(true)
    try {
      await sendNewThread(roomId, body, threadTitle.trim() || undefined)
      setThreadTitle('')
      setThreadBody('')
      setShowNewThread(false)
      // Refresh the thread list in-place so the real-time listener stays alive
      // and the new thread appears immediately without waiting for ThreadEvent.New
      await threadListRef.current?.refresh()
    } catch (err) {
      console.error('[ForumView] Failed to send new thread:', err)
    } finally {
      setPosting(false)
    }
  }

  const handleCancelNewThread = () => {
    setThreadTitle('')
    setThreadBody('')
    setShowNewThread(false)
  }

  if (activeThreadId) {
    return (
      <ThreadView
        roomId={roomId}
        threadId={activeThreadId}
        onBack={clearActiveThread}
      />
    )
  }

  return (
    <div style={{ position: 'relative', height: '100%', display: 'flex', flexDirection: 'column' }}>
      <ThreadList
        ref={threadListRef}
        roomId={roomId}
        onSelectThread={setActiveThread}
        onNewThread={() => setShowNewThread(true)}
      />

      {showNewThread && (
        <div className="new-thread-form" data-testid="new-thread-form">
          <input
            className="new-thread-title-input"
            data-testid="thread-title-input"
            type="text"
            placeholder="Thread title (optional)"
            value={threadTitle}
            onChange={(e) => setThreadTitle(e.target.value)}
          />
          <textarea
            className="new-thread-body-input"
            data-testid="thread-body-input"
            placeholder="Thread content..."
            value={threadBody}
            onChange={(e) => setThreadBody(e.target.value)}
          />
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              className="new-thread-submit"
              data-testid="thread-post-btn"
              onClick={handlePostThread}
              disabled={posting}
            >
              {posting ? '[POSTING...]' : '[POST THREAD]'}
            </button>
            <button className="new-thread-btn" onClick={handleCancelNewThread} disabled={posting}>
              [CANCEL]
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
