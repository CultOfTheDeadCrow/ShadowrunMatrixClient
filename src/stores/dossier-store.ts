import { create } from 'zustand'

interface DossierState {
  isOpen: boolean
  targetUserId: string | null
  open: (userId: string) => void
  close: () => void
}

export const useDossierStore = create<DossierState>((set) => ({
  isOpen: false,
  targetUserId: null,
  open: (userId) => set({ isOpen: true, targetUserId: userId }),
  close: () => set({ isOpen: false, targetUserId: null }),
}))
