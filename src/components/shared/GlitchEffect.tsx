import { useEffect, useState } from 'react'
import '@/styles/glitch.css'

interface GlitchEffectProps {
  active: boolean
  duration?: number
  children: React.ReactNode
}

export function GlitchEffect({ active, duration = 300, children }: GlitchEffectProps) {
  const [showFlash, setShowFlash] = useState(false)

  useEffect(() => {
    if (active) {
      setShowFlash(true)
      const timer = setTimeout(() => {
        setShowFlash(false)
      }, duration)
      return () => clearTimeout(timer)
    }
  }, [active, duration])

  return (
    <>
      {showFlash && <div className="glitch-flash" />}
      {children}
    </>
  )
}
