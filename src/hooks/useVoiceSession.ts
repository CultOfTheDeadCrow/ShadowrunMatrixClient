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

  // Render-body diagnostic — fires on every render regardless of DevTools open/close timing.
  // Shows whether voice rooms exist and whether the active room is classified as voice.
  console.log(
    '[voice] render: activeRoomId=', activeRoomId,
    '| total rooms=', rooms.length,
    '| voice rooms=', rooms.filter(r => r.roomType === 'voice').map(r => r.roomId),
    '| activeIsVoice=', rooms.find(r => r.roomId === activeRoomId)?.roomType === 'voice',
    '| localUserId=', localUserId,
  )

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
    if (!client || !localUserId) {
      console.warn('[voice] handleSignal: bailing — client or localUserId missing', { hasClient: !!client, localUserId })
      return
    }

    console.log('[voice] handleSignal:', signal.type, 'from:', signal.from, 'to:', signal.to)

    const store = useVoiceStore.getState()

    if (signal.type === 'join') {
      // A new peer joined — create a connection to them
      console.log('[voice] join: creating peer to', signal.from)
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
          console.log('[voice] sending signal to peer:', outSignal.type, '→', signal.from)
          if (!voiceRoomIdRef.current) {
            console.warn('[voice] onSignal: voiceRoomIdRef.current is null — signal dropped')
            return
          }
          await sendVoiceSignal(client, voiceRoomIdRef.current, {
            ...outSignal,
            from: localUserId,
          })
        },
        (userId, remoteStream) => {
          console.log('[voice] ontrack fired for', userId, '— tracks:', remoteStream.getTracks().length)
          attachRemoteAudio(userId, remoteStream)
          attachSpeakingDetection(userId, remoteStream)
        },
        (userId) => {
          // Connection failed — remove peer
          console.warn('[voice] peer connection failed/disconnected:', userId)
          useVoiceStore.getState().removePeer(userId)
          closePeer(userId)
          detachRemoteAudio(userId)
          const cleanup = speakingCleanups.current.get(userId)
          if (cleanup) { cleanup(); speakingCleanups.current.delete(userId) }
        },
        cachedIceServers ?? undefined,
      )
    } else if (signal.type === 'disconnect') {
      console.log('[voice] peer disconnected:', signal.from)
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
        console.log('[voice] routing', signal.type, 'to existing peer handler for', signal.from)
        await handler(signal)
      } else {
        // Peer doesn't exist yet — create connection first
        console.log('[voice] no peer for', signal.from, '— creating peer on incoming', signal.type)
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
            console.log('[voice] sending signal to peer (fallback path):', outSignal.type, '→', signal.from)
            if (!voiceRoomIdRef.current) {
              console.warn('[voice] onSignal (fallback): voiceRoomIdRef.current is null — signal dropped')
              return
            }
            await sendVoiceSignal(client, voiceRoomIdRef.current, {
              ...outSignal,
              from: localUserId,
            })
          },
          (userId, remoteStream) => {
            console.log('[voice] ontrack fired (fallback path) for', userId, '— tracks:', remoteStream.getTracks().length)
            attachRemoteAudio(userId, remoteStream)
            attachSpeakingDetection(userId, remoteStream)
          },
          (userId) => {
            console.warn('[voice] peer connection failed/disconnected (fallback path):', userId)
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
    if (!client || !localUserId) {
      console.warn('[voice] joinVoice: bailing — client or localUserId missing', { hasClient: !!client, localUserId })
      return
    }

    console.log('[voice] joinVoice: starting for room', roomId, 'as', localUserId)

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

      console.log('[voice] getUserMedia: success, tracks:', stream.getTracks().map(t => t.kind + '/' + t.readyState))

      setLocalStream(stream)
      voiceRoomIdRef.current = roomId
      useVoiceStore.getState().startSession(roomId)

      // Fetch TURN credentials from Synapse before creating any peer connections
      // Credentials are cached in cachedIceServers for the session duration
      await fetchTurnCredentials()
      console.log('[voice] ICE servers:', cachedIceServers ? JSON.stringify(cachedIceServers.map(s => s.urls)) : 'STUN-only fallback')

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
        const sender = e.getSender()
        if (sender === localUserId) return  // skip own signals

        const signal = e.getContent() as VoiceSignal
        console.log('[voice] listener: received', signal.type, 'from', sender, 'to', signal.to, '(room:', r?.roomId, ')')
        // Handle broadcast signals (to === '*') OR signals addressed directly to us
        if (signal.to !== '*' && signal.to !== localUserId) {
          console.log('[voice] listener: ignoring — signal addressed to', signal.to, 'not us (', localUserId, ')')
          return
        }

        handleSignal(signal).catch((err) =>
          console.error('[voice] signal handling error:', err)
        )
      }

      signalingListenerRef.current = listener as (...args: unknown[]) => void
      client.on(RoomEvent.Timeline, signalingListenerRef.current as Parameters<typeof client.on>[1])
      console.log('[voice] signaling listener attached to room', roomId)

      // Broadcast join signal to all room members
      console.log('[voice] sending join broadcast...')
      await sendVoiceSignal(client, roomId, {
        type: 'join',
        from: localUserId,
        to: '*',  // broadcast — all peers should respond with their own join signal
      })
      console.log('[voice] join broadcast sent')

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

  // Auto-join when activeRoomId or rooms changes to a voice room.
  //
  // WHY useEffect + store.subscribe instead of useEffect([activeRoomId]):
  // In testing, useEffect([activeRoomId]) does not re-run after the initial
  // mount even though the render body confirms activeRoomId changes. This may
  // be a React 19 / Zustand v5 batching or scheduling interaction. Using a
  // Zustand subscription bypasses React's effect scheduling entirely — it fires
  // synchronously in the same microtask as the state update.
  //
  // The subscription covers BOTH triggers:
  //   1. User clicks a voice room (activeRoomId changes, rooms already loaded)
  //   2. App loads with rooms not yet populated (rooms populate after activeRoomId set)
  useEffect(() => {
    const tryJoin = (roomId: string | null, roomList: typeof rooms) => {
      if (!roomId) return
      const voiceRoom = roomList.find((r) => r.roomId === roomId && r.roomType === 'voice')
      if (!voiceRoom) return
      const store = useVoiceStore.getState()
      if (store.isInSession) return
      console.log('[voice] subscribe: activeRoomId changed →', roomId, '(voice room confirmed) — joining')
      joinVoice(roomId)
    }

    // Run immediately on mount / re-mount to catch the case where
    // activeRoomId and rooms are already both set (e.g. on hot-reload).
    tryJoin(useRoomStore.getState().activeRoomId, useRoomStore.getState().rooms)

    const unsub = useRoomStore.subscribe((state, prev) => {
      const roomChanged = state.activeRoomId !== prev.activeRoomId
      const roomsChanged = state.rooms !== prev.rooms
      if (!roomChanged && !roomsChanged) return
      console.log('[voice] subscribe: state changed — activeRoomId:', state.activeRoomId, 'roomsChanged:', roomsChanged)
      tryJoin(state.activeRoomId, state.rooms)
    })

    return unsub
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [joinVoice])

  return { disconnectVoice, toggleMute }
}
