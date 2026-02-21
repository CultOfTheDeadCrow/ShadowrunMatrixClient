import { create } from 'zustand'
import type { SyncStatus } from '@/types/matrix'

interface ConnectionState {
  syncState: SyncStatus | null
  isInitialSync: boolean
  isConnected: boolean
  retryCountdown: number | null
  setSyncState: (state: SyncStatus) => void
  setRetryCountdown: (seconds: number | null) => void
  reset: () => void
}

export const useConnectionStore = create<ConnectionState>((set) => ({
  syncState: null,
  isInitialSync: true,
  isConnected: false,
  retryCountdown: null,
  setSyncState: (state) =>
    set((current) => {
      const isConnected = state === 'SYNCING' || state === 'PREPARED'
      const isInitialSync =
        current.isInitialSync && !(state === 'PREPARED' || state === 'SYNCING')
      return {
        syncState: state,
        isConnected,
        isInitialSync,
      }
    }),
  setRetryCountdown: (seconds) => set({ retryCountdown: seconds }),
  reset: () =>
    set({
      syncState: null,
      isInitialSync: true,
      isConnected: false,
      retryCountdown: null,
    }),
}))
