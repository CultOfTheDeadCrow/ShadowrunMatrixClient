import { create } from 'zustand'

interface ForumState {
  activeThreadId: string | null
  // Map of threadId -> last-viewed timestamp (for unread detection)
  threadLastViewed: Map<string, number>
  // Track which threads have unread replies (populated by real-time listeners)
  unreadThreadIds: Set<string>

  setActiveThread: (threadId: string) => void
  clearActiveThread: () => void
  markThreadViewed: (threadId: string) => void
  markThreadUnread: (roomId: string, threadId: string) => void
  reset: () => void
}

const initialState = {
  activeThreadId: null as string | null,
  threadLastViewed: new Map<string, number>(),
  unreadThreadIds: new Set<string>(),
}

export const useForumStore = create<ForumState>((set, get) => ({
  ...initialState,

  setActiveThread: (threadId: string) => {
    set((state) => {
      const newUnreadThreadIds = new Set(state.unreadThreadIds)
      newUnreadThreadIds.delete(threadId)

      const newThreadLastViewed = new Map(state.threadLastViewed)
      newThreadLastViewed.set(threadId, Date.now())

      return {
        activeThreadId: threadId,
        unreadThreadIds: newUnreadThreadIds,
        threadLastViewed: newThreadLastViewed,
      }
    })
  },

  clearActiveThread: () => {
    set({ activeThreadId: null })
  },

  markThreadViewed: (threadId: string) => {
    set((state) => {
      const newUnreadThreadIds = new Set(state.unreadThreadIds)
      newUnreadThreadIds.delete(threadId)

      const newThreadLastViewed = new Map(state.threadLastViewed)
      newThreadLastViewed.set(threadId, Date.now())

      return {
        unreadThreadIds: newUnreadThreadIds,
        threadLastViewed: newThreadLastViewed,
      }
    })
  },

  markThreadUnread: (_roomId: string, threadId: string) => {
    set((state) => {
      const newUnreadThreadIds = new Set(state.unreadThreadIds)
      newUnreadThreadIds.add(threadId)

      return {
        unreadThreadIds: newUnreadThreadIds,
      }
    })
  },

  reset: () =>
    set({
      activeThreadId: null,
      threadLastViewed: new Map<string, number>(),
      unreadThreadIds: new Set<string>(),
    }),
}))
