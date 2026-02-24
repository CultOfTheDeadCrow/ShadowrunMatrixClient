import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import type { MatrixSessionData } from '@/types/matrix'

interface AuthState {
  accessToken: string | null
  userId: string | null
  deviceId: string | null
  homeserverUrl: string | null
  isAuthenticated: boolean
  isAdmin: boolean
  setAuth: (session: MatrixSessionData) => void
  clearAuth: () => void
  setIsAdmin: (v: boolean) => void
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      accessToken: null,
      userId: null,
      deviceId: null,
      homeserverUrl: null,
      isAuthenticated: false,
      isAdmin: false,
      setAuth: (session) =>
        set({
          accessToken: session.accessToken,
          userId: session.userId,
          deviceId: session.deviceId,
          homeserverUrl: session.homeserverUrl,
          isAuthenticated: true,
        }),
      clearAuth: () =>
        set({
          accessToken: null,
          userId: null,
          deviceId: null,
          homeserverUrl: null,
          isAuthenticated: false,
          isAdmin: false,
        }),
      setIsAdmin: (v) => set({ isAdmin: v }),
    }),
    {
      name: 'shadowrun-auth-storage',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        accessToken: state.accessToken,
        userId: state.userId,
        deviceId: state.deviceId,
        homeserverUrl: state.homeserverUrl,
        isAuthenticated: state.isAuthenticated,
      }),
    }
  )
)
