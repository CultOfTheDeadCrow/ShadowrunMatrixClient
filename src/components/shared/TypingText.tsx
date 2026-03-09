import { useEffect, useState } from 'react'

interface TypingTextProps {
  text: string
  speed?: number
  onComplete?: () => void
  className?: string
  showCursor?: boolean
}

export function TypingText({
  text,
  speed = 30,
  onComplete,
  className = 'terminal-text',
  showCursor = false,
}: TypingTextProps) {
  const [displayedText, setDisplayedText] = useState('')
  const [isComplete, setIsComplete] = useState(false)

  useEffect(() => {
    setDisplayedText('')
    setIsComplete(false)
    let currentIndex = 0

    const interval = setInterval(() => {
      if (currentIndex < text.length) {
        setDisplayedText(text.slice(0, currentIndex + 1))
        currentIndex++
      } else {
        clearInterval(interval)
        setIsComplete(true)
        onComplete?.()
      }
    }, speed)

    return () => clearInterval(interval)
  }, [text, speed, onComplete])

  return (
    <span className={className}>
      {displayedText}
      {!isComplete && <span className="terminal-cursor">_</span>}
      {isComplete && showCursor && <span className="terminal-cursor">_</span>}
    </span>
  )
}
