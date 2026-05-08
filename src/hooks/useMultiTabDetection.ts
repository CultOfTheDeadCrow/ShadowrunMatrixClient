import { useEffect, useRef, useState } from 'react'

interface TabMessage {
  type: 'TAB_ACTIVE' | 'TAB_CLOSED'
  userId: string
  tabId: string
}

export function useMultiTabDetection(userId: string | null) {
  const [isDuplicate, setIsDuplicate] = useState(false)
  // WR-08: Track all known active duplicate tab IDs in a Set so that closing
  // one of three tabs does not unblock the remaining two. A single boolean
  // only tracks the last duplicate signal, not every concurrent duplicate.
  const activeDuplicateIds = useRef<Set<string>>(new Set())

  useEffect(() => {
    // Check if BroadcastChannel is available
    if (!('BroadcastChannel' in window)) {
      // BroadcastChannel not available, allow session
      return
    }

    if (!userId) {
      setIsDuplicate(false)
      return
    }

    const tabId = crypto.randomUUID()
    const channel = new BroadcastChannel('shadowrun-session')

    // Listen for messages from other tabs
    const handleMessage = (event: MessageEvent<TabMessage>) => {
      const message = event.data

      // Track a new active tab for the same user
      if (
        message.type === 'TAB_ACTIVE' &&
        message.userId === userId &&
        message.tabId !== tabId
      ) {
        activeDuplicateIds.current.add(message.tabId)
        setIsDuplicate(true)
      }

      // Remove the closed tab; only clear duplicate state when NO other tabs remain
      if (
        message.type === 'TAB_CLOSED' &&
        message.userId === userId &&
        message.tabId !== tabId
      ) {
        activeDuplicateIds.current.delete(message.tabId)
        setIsDuplicate(activeDuplicateIds.current.size > 0)
      }
    }

    channel.addEventListener('message', handleMessage)

    // Announce this tab is active
    channel.postMessage({
      type: 'TAB_ACTIVE',
      userId,
      tabId,
    } as TabMessage)

    // Cleanup on unmount
    return () => {
      channel.postMessage({
        type: 'TAB_CLOSED',
        userId,
        tabId,
      } as TabMessage)
      channel.removeEventListener('message', handleMessage)
      channel.close()
      // Clear the ref so a re-mount starts fresh
      activeDuplicateIds.current.clear()
    }
  }, [userId])

  return isDuplicate
}
