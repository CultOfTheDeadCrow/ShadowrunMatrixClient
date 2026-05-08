import { create } from 'zustand'
import type { DisplayMessage } from '@/types/matrix'
import { sendTextMessage, loadInitialTimeline } from '@/lib/matrix/messaging'
import { getMatrixClient } from '@/lib/matrix/client'

interface MessageState {
  messagesByRoom: Record<string, DisplayMessage[]>
  // Track event IDs of messages we sent, so timeline echo can be suppressed
  sentEventIds: Set<string>

  // Actions
  loadRoomMessages: (roomId: string) => void
  addMessage: (roomId: string, msg: DisplayMessage) => void
  prependMessages: (roomId: string, msgs: DisplayMessage[]) => void
  sendMessage: (roomId: string, body: string) => Promise<void>
  retryMessage: (roomId: string, tempId: string) => Promise<void>
  reset: () => void

  applyEdit: (roomId: string, eventId: string, newBody: string) => void
  applyRedaction: (roomId: string, eventId: string) => void

  // Selector helper
  getMessagesForRoom: (roomId: string) => DisplayMessage[]
}

const initialState = {
  messagesByRoom: {} as Record<string, DisplayMessage[]>,
  sentEventIds: new Set<string>(),
}

export const useMessageStore = create<MessageState>((set, get) => ({
  ...initialState,

  loadRoomMessages: (roomId: string) => {
    const messages = loadInitialTimeline(roomId)
    set((state) => ({
      messagesByRoom: {
        ...state.messagesByRoom,
        [roomId]: messages,
      },
    }))
  },

  addMessage: (roomId: string, msg: DisplayMessage) => {
    set((state) => {
      // Skip if this is the echo of a message we sent optimistically
      if (state.sentEventIds.has(msg.id)) {
        return state
      }

      // Skip duplicates already in the timeline
      const currentMessages = state.messagesByRoom[roomId] || []
      if (currentMessages.some((m) => m.id === msg.id)) {
        return state
      }

      return {
        messagesByRoom: {
          ...state.messagesByRoom,
          [roomId]: [...currentMessages, msg],
        },
      }
    })
  },

  prependMessages: (roomId: string, msgs: DisplayMessage[]) => {
    set((state) => {
      const currentMessages = state.messagesByRoom[roomId] || []
      const existingIds = new Set(currentMessages.map((m) => m.id))

      // Filter out duplicates
      const newMessages = msgs.filter((m) => !existingIds.has(m.id))

      return {
        messagesByRoom: {
          ...state.messagesByRoom,
          [roomId]: [...newMessages, ...currentMessages],
        },
      }
    })
  },

  sendMessage: async (roomId: string, body: string) => {
    const client = getMatrixClient()
    if (!client) {
      throw new Error('Matrix client not initialized')
    }

    const userId = client.getUserId()
    if (!userId) {
      throw new Error('User ID not available')
    }

    const user = client.getUser(userId)
    const displayName = user?.displayName || userId

    // Generate temp ID for optimistic message
    const tempId = `optimistic_${Date.now()}_${Math.random().toString(36).slice(2)}`

    // Create optimistic message
    const optimisticMsg: DisplayMessage = {
      id: tempId,
      body,
      sender: userId,
      senderName: displayName,
      timestamp: Date.now(),
      status: 'sending',
      isOptimistic: true,
    }

    // Add optimistic message to state
    set((state) => {
      const currentMessages = state.messagesByRoom[roomId] || []

      return {
        messagesByRoom: {
          ...state.messagesByRoom,
          [roomId]: [...currentMessages, optimisticMsg],
        },
      }
    })

    try {
      // Send message to server
      const result = await sendTextMessage(roomId, body)

      // Register the event ID so the timeline echo gets suppressed
      set((state) => {
        const newSentIds = new Set(state.sentEventIds)
        newSentIds.add(result.event_id)

        const currentMessages = state.messagesByRoom[roomId] || []
        const updatedMessages = currentMessages.map((msg) =>
          msg.id === tempId
            ? {
                ...msg,
                id: result.event_id,
                status: 'sent' as const,
                isOptimistic: false,
              }
            : msg
        )

        return {
          sentEventIds: newSentIds,
          messagesByRoom: {
            ...state.messagesByRoom,
            [roomId]: updatedMessages,
          },
        }
      })
    } catch (error) {
      // Update optimistic message to failed state
      set((state) => {
        const currentMessages = state.messagesByRoom[roomId] || []
        const updatedMessages = currentMessages.map((msg) =>
          msg.id === tempId
            ? {
                ...msg,
                status: 'failed' as const,
                error: error instanceof Error ? error.message : 'Failed to send message',
              }
            : msg
        )

        return {
          messagesByRoom: {
            ...state.messagesByRoom,
            [roomId]: updatedMessages,
          },
        }
      })
    }
  },

  retryMessage: async (roomId: string, tempId: string) => {
    // WR-07: Read failedMessage body once via get() (needed before the async send),
    // but all state mutations use the functional updater form set((state) => ...)
    // so they always read the latest state rather than a stale closure snapshot.
    const failedMessage = get().messagesByRoom[roomId]?.find((m) => m.id === tempId)

    if (!failedMessage) {
      throw new Error('Message not found')
    }

    // Reset to sending state — functional updater reads live state
    set((state) => {
      const currentMessages = state.messagesByRoom[roomId] || []
      const updatedMessages = currentMessages.map((msg) =>
        msg.id === tempId
          ? {
              ...msg,
              status: 'sending' as const,
              error: undefined,
            }
          : msg
      )

      return {
        messagesByRoom: {
          ...state.messagesByRoom,
          [roomId]: updatedMessages,
        },
      }
    })

    try {
      // Retry send
      const result = await sendTextMessage(roomId, failedMessage.body)

      // Register the event ID so the timeline echo gets suppressed
      set((state) => {
        const newSentIds = new Set(state.sentEventIds)
        newSentIds.add(result.event_id)

        const currentMessages = state.messagesByRoom[roomId] || []
        const updatedMessages = currentMessages.map((msg) =>
          msg.id === tempId
            ? {
                ...msg,
                id: result.event_id,
                status: 'sent' as const,
                isOptimistic: false,
              }
            : msg
        )

        return {
          sentEventIds: newSentIds,
          messagesByRoom: {
            ...state.messagesByRoom,
            [roomId]: updatedMessages,
          },
        }
      })
    } catch (error) {
      // Update to failed state again
      set((state) => {
        const currentMessages = state.messagesByRoom[roomId] || []
        const updatedMessages = currentMessages.map((msg) =>
          msg.id === tempId
            ? {
                ...msg,
                status: 'failed' as const,
                error: error instanceof Error ? error.message : 'Failed to send message',
              }
            : msg
        )

        return {
          messagesByRoom: {
            ...state.messagesByRoom,
            [roomId]: updatedMessages,
          },
        }
      })
    }
  },

  applyEdit: (roomId, eventId, newBody) => {
    set((state) => {
      const msgs = state.messagesByRoom[roomId] || []
      return {
        messagesByRoom: {
          ...state.messagesByRoom,
          [roomId]: msgs.map((m) =>
            m.id === eventId ? { ...m, body: newBody, isEdited: true } : m
          ),
        },
      }
    })
  },

  applyRedaction: (roomId, eventId) => {
    set((state) => {
      const msgs = state.messagesByRoom[roomId] || []
      return {
        messagesByRoom: {
          ...state.messagesByRoom,
          [roomId]: msgs.map((m) =>
            m.id === eventId
              ? { ...m, isRedacted: true, body: '[message deleted]', isEdited: false }
              : m
          ),
        },
      }
    })
  },

  reset: () => set({ messagesByRoom: {}, sentEventIds: new Set() }),

  getMessagesForRoom: (roomId: string) => {
    const state = get()
    return state.messagesByRoom[roomId] || []
  },
}))
