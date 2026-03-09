import { useCallback, useRef } from 'react'

/**
 * Hover glitch effect hook.
 * Adds .glitch-active class to the hovered element for `duration` ms.
 * REQUIRES: glitch.css .glitch-active uses content: attr(data-text) on ::before/::after
 * Sets data-text attribute automatically from element's textContent.
 */
export function useGlitchHover(duration = 350) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const onMouseEnter = useCallback((e: React.MouseEvent<HTMLElement>) => {
    const el = e.currentTarget
    el.setAttribute('data-text', el.textContent ?? '')
    el.classList.add('glitch-active')
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      el.classList.remove('glitch-active')
    }, duration)
  }, [duration])

  const onMouseLeave = useCallback((e: React.MouseEvent<HTMLElement>) => {
    const el = e.currentTarget
    if (timerRef.current) clearTimeout(timerRef.current)
    el.classList.remove('glitch-active')
  }, [])

  return { onMouseEnter, onMouseLeave }
}
