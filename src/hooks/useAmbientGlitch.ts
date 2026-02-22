import { useEffect, useRef } from 'react'

const AMBIENT_SELECTORS = [
  '.room-list-item',
  '.room-group-header',
  '.disconnect-btn',
]

/**
 * Schedules rare, unprompted glitch effects on random interactive elements.
 * Fires every 30-60 seconds (random interval). Stopped when enabled=false or on unmount.
 * Simulates "the matrix showing through" ambient unease.
 */
export function useAmbientGlitch(enabled = true) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (!enabled) return

    let cancelled = false

    const triggerGlitch = () => {
      const selector = AMBIENT_SELECTORS[Math.floor(Math.random() * AMBIENT_SELECTORS.length)]
      const elements = document.querySelectorAll<HTMLElement>(selector)
      if (elements.length === 0) return
      const el = elements[Math.floor(Math.random() * elements.length)]
      // Skip focused or actively typed-in elements
      if (el === document.activeElement) return
      el.setAttribute('data-text', el.textContent ?? '')
      el.classList.add('glitch-active')
      setTimeout(() => el.classList.remove('glitch-active'), 350)
    }

    const scheduleNext = () => {
      if (cancelled) return
      const delay = 15000 + Math.random() * 15000  // 15-30 seconds
      timerRef.current = setTimeout(() => {
        if (!cancelled) {
          triggerGlitch()
          scheduleNext()
        }
      }, delay)
    }

    scheduleNext()

    return () => {
      cancelled = true
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [enabled])
}
