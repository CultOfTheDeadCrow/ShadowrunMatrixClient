import { useState } from 'react'
import { useForumStore } from '@/stores/forum-store'
import { sendNewThread } from '@/lib/matrix/threading'
import { ThreadList } from './ThreadList'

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
  // Increment to trigger thread list refresh after posting
  const [refreshKey, setRefreshKey] = useState(0)

  const handlePostThread = async () => {
    const body = threadTitle.trim()
      ? `${threadTitle.trim()}\n${threadBody}`
      : threadBody

    if (!body.trim()) return

    try {
      await sendNewThread(roomId, body)
      setThreadTitle('')
      setThreadBody('')
      setShowNewThread(false)
      setRefreshKey((k) => k + 1)
    } catch (err) {
      console.error('[ForumView] Failed to send new thread:', err)
    }
  }

  const handleCancelNewThread = () => {
    setThreadTitle('')
    setThreadBody('')
    setShowNewThread(false)
  }

  if (activeThreadId) {
    return (
      <div className="thread-view">
        <div className="thread-view-header">
          <button className="thread-back-btn" onClick={clearActiveThread}>
            [&lt; THREADS]
          </button>
          <span style={{ fontSize: '0.85rem', color: '#00ff41', opacity: 0.7 }}>
            {activeThreadId}
          </span>
        </div>
        <div style={{ padding: '2rem 1rem', color: '#00ff41', opacity: 0.6, fontSize: '0.85rem' }}>
          ThreadView coming in Plan 03 — threadId: {activeThreadId}
        </div>
      </div>
    )
  }

  return (
    <div style={{ position: 'relative', height: '100%', display: 'flex', flexDirection: 'column' }}>
      <ThreadList
        key={refreshKey}
        roomId={roomId}
        onSelectThread={setActiveThread}
        onNewThread={() => setShowNewThread(true)}
      />

      {showNewThread && (
        <div className="new-thread-form">
          <input
            className="new-thread-title-input"
            type="text"
            placeholder="Thread title (optional)"
            value={threadTitle}
            onChange={(e) => setThreadTitle(e.target.value)}
          />
          <textarea
            className="new-thread-body-input"
            placeholder="Thread content..."
            value={threadBody}
            onChange={(e) => setThreadBody(e.target.value)}
          />
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button className="new-thread-submit" onClick={handlePostThread}>
              [POST THREAD]
            </button>
            <button className="new-thread-btn" onClick={handleCancelNewThread}>
              [CANCEL]
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
