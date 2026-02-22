import { useState, useEffect } from 'react'
import { useConnectionStore } from '@/stores/connection-store'
import { TypingText } from '@/components/shared/TypingText'
import '@/styles/terminal.css'

interface SyncScreenProps {
  onReady: () => void
}

type BootStep = 1 | 2 | 3 | 4

export function SyncScreen({ onReady }: SyncScreenProps) {
  const syncState = useConnectionStore((state) => state.syncState)
  const [currentStep, setCurrentStep] = useState<BootStep>(1)
  const [completedSteps, setCompletedSteps] = useState<Set<BootStep>>(new Set())

  const bootLines = [
    { step: 1 as BootStep, text: '> AUTHENTICATING RUNNER CREDENTIALS...' },
    { step: 2 as BootStep, text: '> ESTABLISHING ENCRYPTED UPLINK...' },
    { step: 3 as BootStep, text: '> LOADING NET TOPOLOGY...' },
    { step: 4 as BootStep, text: '> SYNC COMPLETE — WELCOME BACK, RUNNER' },
  ]

  // Advance to next step when current line completes typing
  const handleLineComplete = (step: BootStep) => {
    setCompletedSteps((prev) => new Set(prev).add(step))
    if (step < 4) {
      setCurrentStep((step + 1) as BootStep)
    }
  }

  // When sync is PREPARED and all lines typed, trigger onReady
  useEffect(() => {
    if (syncState === 'PREPARED' && completedSteps.has(4)) {
      onReady()
    }
  }, [syncState, completedSteps, onReady])

  // Auto-advance to step 4 when PREPARED is reached, even if earlier steps haven't completed
  useEffect(() => {
    if (syncState === 'PREPARED' && currentStep < 4) {
      setCurrentStep(4)
    }
  }, [syncState, currentStep])

  return (
    <div className="terminal-screen">
      <div>
        {bootLines.map((line) => {
          if (line.step < currentStep || completedSteps.has(line.step)) {
            // Show completed lines as static text
            return (
              <p key={line.step} className="terminal-text">
                {line.text}
              </p>
            )
          } else if (line.step === currentStep) {
            // Show current line with typing animation
            return (
              <p key={line.step}>
                <TypingText
                  text={line.text}
                  speed={30}
                  onComplete={() => handleLineComplete(line.step)}
                />
              </p>
            )
          }
          return null
        })}

        {/* Show error if sync fails */}
        {syncState === 'ERROR' && (
          <p className="terminal-error" style={{ marginTop: '1rem' }}>
            &gt; SYNC ERROR: Connection lost
          </p>
        )}
      </div>
    </div>
  )
}
