import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import type { MatrixClient } from 'matrix-js-sdk'
import type { MatrixSessionData } from '@/types/matrix'

interface AuthState {
  accessToken: string | null
  userId: string | null
  deviceId: string | null
  homeserverUrl: string | null
  isAuthenticated: boolean
  isAdmin: boolean
  isGm: boolean
  isGmChecked: boolean
  setAuth: (session: MatrixSessionData) => void
  clearAuth: () => void
  setIsAdmin: (v: boolean) => void
  setIsGm: (v: boolean) => void
  checkGm: (client: MatrixClient) => void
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
      isGm: false,
      isGmChecked: false,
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
          isGm: false,
          isGmChecked: false,
        }),
      setIsAdmin: (v) => set({ isAdmin: v }),
      setIsGm: (v) => set({ isGm: v }),
      checkGm: (client) => {
        const selfId = client.getUserId()
        if (!selfId) { set({ isGm: false }); return }
        const gm = client.getRooms().some((room) => {
          if (room.getMyMembership() !== 'join') return false
          const member = room.getMember(selfId)
          return (member?.powerLevel ?? 0) >= 50
        })
        set({ isGm: gm, isGmChecked: true })
      },
    }),
    {
      name: 'shadowrun-auth-storage',
      // CR-04: Use sessionStorage so the access token is cleared when the browser
      // tab/window is closed, rather than persisting indefinitely in localStorage.
      storage: createJSONStorage(() => sessionStorage),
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
