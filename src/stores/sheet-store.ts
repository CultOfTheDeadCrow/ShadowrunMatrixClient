import { create } from 'zustand'
import { fetchSheet, saveSheet as apiSaveSheet, CharacterSheet } from '@/lib/sheets/api'

interface SheetState {
  // Panel state (mirrors dossier-store)
  isOpen: boolean
  targetUserId: string | null
  open: (userId: string) => void
  close: () => void

  // Data cache keyed by userId
  // undefined = not yet fetched, null = fetched + 404, CharacterSheet = loaded
  sheetsByUserId: Record<string, CharacterSheet | null | undefined>
  loadingByUserId: Record<string, boolean>
  errorByUserId: Record<string, string | null>

  // Async actions
  loadSheet: (userId: string) => Promise<void>
  saveSheet: (userId: string, data: CharacterSheet) => Promise<void>
}

export const useSheetStore = create<SheetState>((set, get) => ({
  isOpen: false,
  targetUserId: null,

  sheetsByUserId: {},
  loadingByUserId: {},
  errorByUserId: {},

  open: (userId) => {
    set({ isOpen: true, targetUserId: userId })
    // Auto-load if not yet fetched (undefined = not fetched)
    if (get().sheetsByUserId[userId] === undefined) {
      get().loadSheet(userId)
    }
  },

  close: () => {
    // Preserve cache — do not clear sheetsByUserId
    set({ isOpen: false, targetUserId: null })
  },

  loadSheet: async (userId) => {
    set((s) => ({ loadingByUserId: { ...s.loadingByUserId, [userId]: true } }))
    try {
      const result = await fetchSheet(userId)
      set((s) => ({
        sheetsByUserId: { ...s.sheetsByUserId, [userId]: result },
        errorByUserId: { ...s.errorByUserId, [userId]: null },
        loadingByUserId: { ...s.loadingByUserId, [userId]: false },
      }))
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      set((s) => ({
        errorByUserId: { ...s.errorByUserId, [userId]: message },
        loadingByUserId: { ...s.loadingByUserId, [userId]: false },
      }))
    }
  },

  saveSheet: async (userId, data) => {
    set((s) => ({ loadingByUserId: { ...s.loadingByUserId, [userId]: true } }))
    try {
      await apiSaveSheet(userId, data)
      set((s) => ({
        sheetsByUserId: { ...s.sheetsByUserId, [userId]: data },
        errorByUserId: { ...s.errorByUserId, [userId]: null },
        loadingByUserId: { ...s.loadingByUserId, [userId]: false },
      }))
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      set((s) => ({
        errorByUserId: { ...s.errorByUserId, [userId]: message },
        loadingByUserId: { ...s.loadingByUserId, [userId]: false },
      }))
      throw err
    }
  },
}))
