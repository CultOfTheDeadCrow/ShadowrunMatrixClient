import { create } from 'zustand'
import type { PresenceState } from '@/types/presence'
import { setUserPresence } from '@/lib/matrix/presence'

interface PresenceState_ {
  isMemberPanelVisible: boolean
  ownPresence: PresenceState
  toggleMemberPanel: () => void
  setMemberPanelVisible: (visible: boolean) => void
  setOwnPresence: (presence: PresenceState) => void
  reset: () => void
}

const initialState = {
  isMemberPanelVisible: false,
  ownPresence: 'online' as PresenceState,
}

export const usePresenceStore = create<PresenceState_>((set) => ({
  ...initialState,

  toggleMemberPanel: () =>
    set((state) => ({ isMemberPanelVisible: !state.isMemberPanelVisible })),

  setMemberPanelVisible: (visible: boolean) =>
    set({ isMemberPanelVisible: visible }),

  setOwnPresence: (presence: PresenceState) => {
    // Optimistic update: set store first, then sync with Matrix server
    set({ ownPresence: presence })
    // 'busy' maps to 'unavailable' in the SDK but we track it locally as 'busy'
    setUserPresence(presence).catch((error) => {
      console.error('[presence-store] Failed to sync presence with server:', error)
    })
  },

  reset: () => set(initialState),
}))
