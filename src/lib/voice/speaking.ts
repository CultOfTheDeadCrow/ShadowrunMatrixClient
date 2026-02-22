/**
 * Attach speaking detection to a MediaStream.
 * Returns a cleanup function — call it on disconnect to release AudioContext.
 *
 * @param stream - Local mic or remote peer MediaStream
 * @param onSpeakingChange - Called with true (speaking) or false (silent)
 * @param sharedCtx - Pre-created AudioContext from a user gesture (avoids autoplay suspension)
 * @param threshold - RMS level 0–1 above which audio is considered speech (default 0.02)
 * @param onDelay - Ms of speech before marking as speaking (default 200)
 * @param offDelay - Ms of silence before marking as not-speaking (default 500)
 * @returns cleanup function
 */
export function createSpeakingDetector(
  stream: MediaStream,
  onSpeakingChange: (speaking: boolean) => void,
  sharedCtx: AudioContext | null = null,
  threshold = 0.02,
  onDelay = 200,
  offDelay = 500,
): () => void {
  // Use shared context if provided (already running from user gesture).
  // Creating a new AudioContext outside a user gesture starts it suspended
  // and ctx.resume() silently fails, so remote-stream detectors would never run.
  const ownsCtx = sharedCtx === null
  let ctx: AudioContext
  try {
    ctx = sharedCtx ?? new AudioContext()
  } catch (err) {
    console.error('[speaking] AudioContext creation failed:', err)
    return () => {}
  }

  // Resume if suspended (browser autoplay policy)
  if (ctx.state === 'suspended') {
    ctx.resume().catch((err) => console.warn('[speaking] AudioContext resume failed:', err))
  }

  const source = ctx.createMediaStreamSource(stream)
  const analyser = ctx.createAnalyser()
  analyser.fftSize = 512

  // Route through a silent gain node to the destination.
  // Without an output, Chrome may suspend the audio graph and stop processing,
  // causing getByteTimeDomainData to return silence regardless of input.
  const silentGain = ctx.createGain()
  silentGain.gain.value = 0
  source.connect(analyser)
  analyser.connect(silentGain)
  silentGain.connect(ctx.destination)

  const buffer = new Uint8Array(analyser.frequencyBinCount)
  let isSpeaking = false
  let onTimer: ReturnType<typeof setTimeout> | null = null
  let offTimer: ReturnType<typeof setTimeout> | null = null
  let rafId: number
  let stopped = false

  function calculateRMS(): number {
    analyser.getByteTimeDomainData(buffer)
    let sum = 0
    for (let i = 0; i < buffer.length; i++) {
      const normalized = (buffer[i] - 128) / 128
      sum += normalized * normalized
    }
    return Math.sqrt(sum / buffer.length)
  }

  function tick() {
    if (stopped) return
    rafId = requestAnimationFrame(tick)
    const rms = calculateRMS()
    const loud = rms > threshold

    if (loud && !isSpeaking) {
      if (!onTimer) {
        onTimer = setTimeout(() => {
          isSpeaking = true
          onSpeakingChange(true)
          if (offTimer) { clearTimeout(offTimer); offTimer = null }
          onTimer = null
        }, onDelay)
      }
    } else if (!loud && isSpeaking) {
      if (!offTimer) {
        offTimer = setTimeout(() => {
          isSpeaking = false
          onSpeakingChange(false)
          if (onTimer) { clearTimeout(onTimer); onTimer = null }
          offTimer = null
        }, offDelay)
      }
    } else if (loud && isSpeaking) {
      // Still speaking — cancel pending off-timer
      if (offTimer) { clearTimeout(offTimer); offTimer = null }
    }
  }

  tick()

  return () => {
    stopped = true
    cancelAnimationFrame(rafId)
    if (onTimer) clearTimeout(onTimer)
    if (offTimer) clearTimeout(offTimer)
    try {
      source.disconnect()
      silentGain.disconnect()
      // Only close the AudioContext if we created it — shared contexts are
      // closed by the caller (useVoiceSession) on disconnect.
      if (ownsCtx) ctx.close()
    } catch (err) {
      console.warn('[speaking] cleanup error:', err)
    }
  }
}
