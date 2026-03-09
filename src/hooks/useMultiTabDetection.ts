import { useEffect, useState } from 'react'

interface TabMessage {
  type: 'TAB_ACTIVE' | 'TAB_CLOSED'
  userId: string
  tabId: string
}

export function useMultiTabDetection(userId: string | null) {
  const [isDuplicate, setIsDuplicate] = useState(false)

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

      // Check if another tab is active with same userId but different tabId
      if (
        message.type === 'TAB_ACTIVE' &&
        message.userId === userId &&
        message.tabId !== tabId
      ) {
        setIsDuplicate(true)
      }

      // If the other tab closed, we're no longer duplicate
      if (
        message.type === 'TAB_CLOSED' &&
        message.userId === userId &&
        message.tabId !== tabId
      ) {
        setIsDuplicate(false)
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
    }
  }, [userId])

  return isDuplicate
}
