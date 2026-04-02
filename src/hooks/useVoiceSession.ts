import { useEffect, useRef, useCallback } from 'react'
import { RoomEvent } from 'matrix-js-sdk'
import { getMatrixClient } from '@/lib/matrix/client'
import { useVoiceStore } from '@/stores/voice-store'
import { useRoomStore } from '@/stores/room-store'
import { useAuthStore } from '@/stores/auth-store'
import {
  createPeer,
  closePeer,
  closeAllPeers,
  setLocalStream,
  getLocalStream,
  releaseLocalStream,
  getPeerSignalHandler,
} from '@/lib/voice/webrtc'
import {
  sendVoiceSignal,
  SIGNAL_EVENT_TYPE,
} from '@/lib/voice/signaling'
import type { VoiceSignal } from '@/lib/voice/signaling'
import { createSpeakingDetector } from '@/lib/voice/speaking'

// Cached TURN credentials — valid for turn_user_lifetime (24h) so safe to cache per session
let cachedIceServers: RTCIceServer[] | null = null

async function fetchTurnCredentials(): Promise<RTCIceServer[] | null> {
  const client = getMatrixClient()
  if (!client) return null

  try {
    const response = await client.turnServer()
    if (!response || !response.uris || response.uris.length === 0) {
      console.warn('[voice] TURN credentials returned empty — falling back to STUN-only')
      return null
    }
    const servers: RTCIceServer[] = [
      // Google STUN first — fastest resolution on open NATs
      { urls: 'stun:stun.l.google.com:19302' },
      {
        urls: response.uris,
        username: response.username,
        credential: response.password,
      },
    ]
    cachedIceServers = servers
    return servers
  } catch (err) {
    console.warn('[voice] Failed to fetch TURN credentials — falling back to STUN-only:', err)
    return null
  }
}

export function useVoiceSession() {
  const { activeRoomId, rooms } = useRoomStore()
  const { userId: localUserId } = useAuthStore()

  // Map of userId -> speaking detector cleanup functions
  const speakingCleanups = useRef<Map<string, () => void>>(new Map())

  // Map of userId -> <audio> elements used to play remote streams
  const audioElements = useRef<Map<string, HTMLAudioElement>>(new Map())

  // Single AudioContext created during the user gesture in joinVoice.
  // Shared across all speaking detectors so remote-stream detectors reuse
  // the already-running context rather than creating new suspended ones.
  const audioCtxRef = useRef<AudioContext | null>(null)

  // Store the Matrix signaling listener reference for cleanup
  const signalingListenerRef = useRef<((...args: unknown[]) => void) | null>(null)

  // Track the current voice room ID independently of store (for signaling listener)
  const voiceRoomIdRef = useRef<string | null>(null)

  // Check if a room is a voice room
  const isVoiceRoom = useCallback((roomId: string) => {
    const room = rooms.find((r) => r.roomId === roomId)
    return room?.roomType === 'voice'
  }, [rooms])

  // Get Matrix user display name and avatar for a userId
  const getPeerInfo = useCallback((userId: string) => {
    const client = getMatrixClient()
    if (!client) return { displayName: userId, avatarUrl: null }

    const user = client.getUser(userId)
    const displayName = user?.displayName || userId
    const rawAvatarUrl = user?.avatarUrl || null
    const avatarUrl = rawAvatarUrl
      ? (client.mxcUrlToHttp(rawAvatarUrl, 40, 40, 'crop') ?? null)
      : null

    return { displayName, avatarUrl }
  }, [])

  // Attach a remote stream to an <audio> element so the user can hear the peer.
  // Creates the element on first call for a given userId; reuses it on renegotiation.
  const attachRemoteAudio = useCallback((userId: string, stream: MediaStream) => {
    let el = audioElements.current.get(userId)
    if (!el) {
      el = document.createElement('audio')
      el.autoplay = true
      // Keep element out of the visual layout
      el.style.display = 'none'
      document.body.appendChild(el)
      audioElements.current.set(userId, el)
    }
    el.srcObject = stream
  }, [])

  // Remove and clean up the <audio> element for a peer on disconnect.
  const detachRemoteAudio = useCallback((userId: string) => {
    const el = audioElements.current.get(userId)
    if (el) {
      el.pause()
      el.srcObject = null
      el.remove()
      audioElements.current.delete(userId)
    }
  }, [])

  // Attach speaking detection to a stream (local or remote peer)
  const attachSpeakingDetection = useCallback((userId: string, stream: MediaStream) => {
    // Clean up existing detector for this userId if any
    const existing = speakingCleanups.current.get(userId)
    if (existing) existing()

    const cleanup = createSpeakingDetector(stream, (speaking) => {
      useVoiceStore.getState().updatePeerSpeaking(userId, speaking)
    }, audioCtxRef.current)
    speakingCleanups.current.set(userId, cleanup)
  }, [])

  // Handle incoming signaling message
  const handleSignal = useCallback(async (signal: VoiceSignal) => {
    const client = getMatrixClient()
    if (!client || !localUserId) return

    const store = useVoiceStore.getState()

    if (signal.type === 'join') {
      // A new peer joined — create a connection to them
      if (!store.peers.has(signal.from)) {
        const peerInfo = getPeerInfo(signal.from)
        store.addPeer({
          userId: signal.from,
          displayName: peerInfo.displayName,
          avatarUrl: peerInfo.avatarUrl,
          isMuted: false,
          isSpeaking: false,
        })
      }

      createPeer(
        signal.from,
        localUserId,
        async (outSignal) => {
          if (!voiceRoomIdRef.current) return
          await sendVoiceSignal(client, voiceRoomIdRef.current, {
            ...outSignal,
            from: localUserId,
          })
        },
        (userId, remoteStream) => {
          attachRemoteAudio(userId, remoteStream)
          attachSpeakingDetection(userId, remoteStream)
        },
        (userId) => {
          // Connection failed — remove peer
          useVoiceStore.getState().removePeer(userId)
          closePeer(userId)
          detachRemoteAudio(userId)
          const cleanup = speakingCleanups.current.get(userId)
          if (cleanup) { cleanup(); speakingCleanups.current.delete(userId) }
        },
        cachedIceServers ?? undefined,
      )
    } else if (signal.type === 'disconnect') {
      useVoiceStore.getState().removePeer(signal.from)
      closePeer(signal.from)
      detachRemoteAudio(signal.from)
      const cleanup = speakingCleanups.current.get(signal.from)
      if (cleanup) { cleanup(); speakingCleanups.current.delete(signal.from) }
    } else if (signal.type === 'mute') {
      useVoiceStore.getState().updatePeerMuted(signal.from, signal.muted ?? false)
    } else {
      // WebRTC signaling: offer, answer, ice-candidate — route to the peer's handler
      const handler = getPeerSignalHandler(signal.from)
      if (handler) {
        await handler(signal)
      } else {
        // Peer doesn't exist yet — create connection first
        const peerInfo = getPeerInfo(signal.from)
        const store2 = useVoiceStore.getState()
        if (!store2.peers.has(signal.from)) {
          store2.addPeer({
            userId: signal.from,
            displayName: peerInfo.displayName,
            avatarUrl: peerInfo.avatarUrl,
            isMuted: false,
            isSpeaking: false,
          })
        }
        const pc = createPeer(
          signal.from,
          localUserId,
          async (outSignal) => {
            if (!voiceRoomIdRef.current) return
            await sendVoiceSignal(client, voiceRoomIdRef.current, {
              ...outSignal,
              from: localUserId,
            })
          },
          (userId, remoteStream) => {
            attachRemoteAudio(userId, remoteStream)
            attachSpeakingDetection(userId, remoteStream)
          },
          (userId) => {
            useVoiceStore.getState().removePeer(userId)
            closePeer(userId)
            detachRemoteAudio(userId)
            const cleanup = speakingCleanups.current.get(userId)
            if (cleanup) { cleanup(); speakingCleanups.current.delete(userId) }
          },
          cachedIceServers ?? undefined,
        )
        // Now handle the incoming signal
        const newHandler = (pc as RTCPeerConnection & { handleSignal: (s: VoiceSignal) => Promise<void> }).handleSignal
        if (newHandler) await newHandler(signal)
      }
    }
  }, [localUserId, getPeerInfo, attachRemoteAudio, detachRemoteAudio, attachSpeakingDetection])

  // Join voice session
  const joinVoice = useCallback(async (roomId: string) => {
    const client = getMatrixClient()
    if (!client || !localUserId) return

    try {
      // Capture microphone — inside user gesture context (sidebar click triggered this)
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      })

      setLocalStream(stream)
      voiceRoomIdRef.current = roomId
      useVoiceStore.getState().startSession(roomId)

      // Fetch TURN credentials from Synapse before creating any peer connections
      // Credentials are cached in cachedIceServers for the session duration
      await fetchTurnCredentials()

      // Create shared AudioContext inside the user gesture — it starts in 'running'
      // state here, and all subsequent detectors (including remote streams) reuse it.
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioContext()
      }

      // Attach local speaking detection — use 'local' as userId key
      attachSpeakingDetection('local', stream)

      // Start Matrix signaling listener
      const listener = (event: unknown, room: unknown) => {
        const e = event as { getType: () => string; getSender: () => string; getContent: () => VoiceSignal }
        const r = room as { roomId?: string } | null
        if (r?.roomId !== roomId) return
        if (e.getType() !== SIGNAL_EVENT_TYPE) return
        if (e.getSender() === localUserId) return  // skip own signals

        const signal = e.getContent() as VoiceSignal
        // Handle broadcast signals (to === '*') OR signals addressed directly to us
        if (signal.to !== '*' && signal.to !== localUserId) return

        handleSignal(signal).catch((err) =>
          console.error('[voice] signal handling error:', err)
        )
      }

      signalingListenerRef.current = listener as (...args: unknown[]) => void
      client.on(RoomEvent.Timeline, signalingListenerRef.current as Parameters<typeof client.on>[1])

      // Broadcast join signal to all room members
      await sendVoiceSignal(client, roomId, {
        type: 'join',
        from: localUserId,
        to: '*',  // broadcast — all peers should respond with their own join signal
      })

    } catch (err) {
      console.error('[voice] join failed:', err)
      // Show user-friendly error — microphone permission denied most common case
      if (err instanceof Error) {
        if (err.message.includes('permission') || err.message.includes('denied')) {
          alert('Microphone permission denied. Allow microphone access to join voice.')
        } else {
          alert(`Voice join failed: ${err.message}`)
        }
      }
      // Clean up partial state
      useVoiceStore.getState().endSession()
      voiceRoomIdRef.current = null
    }
  }, [localUserId, attachSpeakingDetection, handleSignal])

  // Disconnect from voice session
  const disconnectVoice = useCallback(async () => {
    const client = getMatrixClient()
    const roomId = voiceRoomIdRef.current

    if (client && roomId && localUserId) {
      // Broadcast disconnect signal
      try {
        await sendVoiceSignal(client, roomId, {
          type: 'disconnect',
          from: localUserId,
          to: '*',
        })
      } catch (err) {
        console.warn('[voice] failed to send disconnect signal:', err)
      }

      // Remove signaling listener
      if (signalingListenerRef.current) {
        client.off(RoomEvent.Timeline, signalingListenerRef.current as Parameters<typeof client.off>[1])
        signalingListenerRef.current = null
      }
    }

    // Clean up all speaking detectors
    for (const cleanup of speakingCleanups.current.values()) {
      cleanup()
    }
    speakingCleanups.current.clear()

    // Tear down all remote audio elements
    for (const [userId] of audioElements.current) {
      detachRemoteAudio(userId)
    }

    // Close all peer connections and release microphone
    closeAllPeers()
    releaseLocalStream()

    // Close shared AudioContext
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {})
      audioCtxRef.current = null
    }

    voiceRoomIdRef.current = null
    useVoiceStore.getState().endSession()
  }, [localUserId, detachRemoteAudio])

  // Toggle mute
  const toggleMute = useCallback(async () => {
    const client = getMatrixClient()
    const roomId = voiceRoomIdRef.current
    const store = useVoiceStore.getState()
    const localStream = getLocalStream()

    if (!localStream) return

    const newMuted = !store.isMuted

    // Apply to local tracks — track.enabled = false sends silence, NOT track.stop()
    for (const track of localStream.getAudioTracks()) {
      track.enabled = !newMuted
    }

    // Update store
    store.setMuted(newMuted)

    // Broadcast mute state to peers via signaling
    if (client && roomId && localUserId) {
      try {
        await sendVoiceSignal(client, roomId, {
          type: 'mute',
          from: localUserId,
          to: '*',
          muted: newMuted,
        })
      } catch (err) {
        console.warn('[voice] failed to send mute signal:', err)
      }
    }
  }, [localUserId])

  // Auto-join when activeRoomId changes to a voice room
  useEffect(() => {
    const store = useVoiceStore.getState()
    if (!activeRoomId) return
    if (!isVoiceRoom(activeRoomId)) return
    if (store.isInSession) return  // already in a session

    joinVoice(activeRoomId)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRoomId])

  return { disconnectVoice, toggleMute }
}
