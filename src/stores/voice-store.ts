import { create } from 'zustand'

export interface VoicePeer {
  userId: string
  displayName: string
  avatarUrl: string | null  // HTTP URL from mxcUrlToHttp, or null (show styled initials)
  isMuted: boolean
  isSpeaking: boolean
}

interface VoiceState {
  isInSession: boolean
  voiceRoomId: string | null
  isMuted: boolean
  peers: Map<string, VoicePeer>
  // Actions
  startSession: (roomId: string) => void
  endSession: () => void
  setMuted: (muted: boolean) => void
  addPeer: (peer: VoicePeer) => void
  removePeer: (userId: string) => void
  updatePeerSpeaking: (userId: string, speaking: boolean) => void
  updatePeerMuted: (userId: string, muted: boolean) => void
  reset: () => void
}

const initialState = {
  isInSession: false,
  voiceRoomId: null,
  isMuted: false,
  peers: new Map<string, VoicePeer>(),
}

export const useVoiceStore = create<VoiceState>((set) => ({
  ...initialState,

  startSession: (roomId: string) =>
    set({ isInSession: true, voiceRoomId: roomId, isMuted: false, peers: new Map() }),

  endSession: () =>
    set({ isInSession: false, voiceRoomId: null, isMuted: false, peers: new Map() }),

  setMuted: (muted: boolean) => set({ isMuted: muted }),

  addPeer: (peer: VoicePeer) =>
    set((state) => {
      const peers = new Map(state.peers)
      peers.set(peer.userId, peer)
      return { peers }
    }),

  removePeer: (userId: string) =>
    set((state) => {
      const peers = new Map(state.peers)
      peers.delete(userId)
      return { peers }
    }),

  updatePeerSpeaking: (userId: string, speaking: boolean) =>
    set((state) => {
      const peer = state.peers.get(userId)
      if (!peer) return state
      const peers = new Map(state.peers)
      peers.set(userId, { ...peer, isSpeaking: speaking })
      return { peers }
    }),

  updatePeerMuted: (userId: string, muted: boolean) =>
    set((state) => {
      const peer = state.peers.get(userId)
      if (!peer) return state
      const peers = new Map(state.peers)
      peers.set(userId, { ...peer, isMuted: muted })
      return { peers }
    }),

  reset: () => set({ ...initialState, peers: new Map() }),
}))
