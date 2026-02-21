import { create } from 'zustand'
import type { DisplayMessage } from '@/types/matrix'
import { sendTextMessage, loadInitialTimeline } from '@/lib/matrix/messaging'
import { getMatrixClient } from '@/lib/matrix/client'

interface MessageState {
  messagesByRoom: Record<string, DisplayMessage[]>
  optimisticMessages: Map<string, DisplayMessage>

  // Actions
  loadRoomMessages: (roomId: string) => void
  addMessage: (roomId: string, msg: DisplayMessage) => void
  prependMessages: (roomId: string, msgs: DisplayMessage[]) => void
  sendMessage: (roomId: string, body: string) => Promise<void>
  retryMessage: (roomId: string, tempId: string) => Promise<void>
  removeOptimistic: (tempId: string) => void
  reset: () => void

  // Selector helper
  getMessagesForRoom: (roomId: string) => DisplayMessage[]
}

const initialState = {
  messagesByRoom: {},
  optimisticMessages: new Map<string, DisplayMessage>(),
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
      // Check if this message matches any optimistic message
      // If so, remove the optimistic and DON'T add the server event
      // (the optimistic message was already updated with the real event_id)
      let shouldAdd = true
      const optimisticToRemove: string[] = []

      state.optimisticMessages.forEach((optimistic, tempId) => {
        if (optimistic.id === msg.id) {
          optimisticToRemove.push(tempId)
          shouldAdd = false
        }
      })

      // Remove matched optimistic messages
      optimisticToRemove.forEach((tempId) => {
        state.optimisticMessages.delete(tempId)
      })

      if (!shouldAdd) {
        return state
      }

      // Add message to room timeline
      const currentMessages = state.messagesByRoom[roomId] || []

      // Check for duplicates by ID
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
      const newOptimisticMessages = new Map(state.optimisticMessages)
      newOptimisticMessages.set(tempId, optimisticMsg)

      const currentMessages = state.messagesByRoom[roomId] || []

      return {
        optimisticMessages: newOptimisticMessages,
        messagesByRoom: {
          ...state.messagesByRoom,
          [roomId]: [...currentMessages, optimisticMsg],
        },
      }
    })

    try {
      // Send message to server
      const result = await sendTextMessage(roomId, body)

      // Update optimistic message with real event_id and 'sent' status
      set((state) => {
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

        // Keep in optimistic map temporarily
        // The RoomEvent.Timeline listener will fire and addMessage will remove it
        const newOptimisticMessages = new Map(state.optimisticMessages)
        const optimistic = newOptimisticMessages.get(tempId)
        if (optimistic) {
          newOptimisticMessages.set(tempId, {
            ...optimistic,
            id: result.event_id,
            status: 'sent',
            isOptimistic: false,
          })
        }

        return {
          optimisticMessages: newOptimisticMessages,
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
    const state = get()
    const currentMessages = state.messagesByRoom[roomId] || []
    const failedMessage = currentMessages.find((m) => m.id === tempId)

    if (!failedMessage) {
      throw new Error('Message not found')
    }

    // Reset to sending state
    set((state) => {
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

      // Update with real event_id
      set((state) => {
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

  removeOptimistic: (tempId: string) => {
    set((state) => {
      const newOptimisticMessages = new Map(state.optimisticMessages)
      newOptimisticMessages.delete(tempId)

      return {
        optimisticMessages: newOptimisticMessages,
      }
    })
  },

  reset: () => set(initialState),

  getMessagesForRoom: (roomId: string) => {
    const state = get()
    return state.messagesByRoom[roomId] || []
  },
}))
