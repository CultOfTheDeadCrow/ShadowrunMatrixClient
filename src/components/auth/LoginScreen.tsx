import { useState, useEffect } from 'react'
import { loginWithPassword } from '@/lib/matrix/auth'
import { useAuthStore } from '@/stores/auth-store'
import { env } from '@/lib/utils/env'
import { GlitchEffect } from '@/components/shared/GlitchEffect'
import { LoginPrompt } from '@/components/auth/LoginPrompt'
import { TypingText } from '@/components/shared/TypingText'
import '@/styles/terminal.css'

type Step = 'banner' | 'username' | 'password' | 'connecting' | 'error' | 'retry'

const BOOT_LINES = [
  '> SHADOWNET OS v7.3.1',
  '> INITIALIZING SECURE CHANNEL...',
  '> ENCRYPTION STACK: ACTIVE',
  '> RUNNER IDENT MODULE LOADED',
  '> AWAITING RUNNER IDENT...',
]

export function LoginScreen() {
  const [step, setStep] = useState<Step>('banner')
  const [bootLineIndex, setBootLineIndex] = useState(0)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [homeserverUrl, setHomeserverUrl] = useState(env.homeserverUrl)
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [error, setError] = useState('')
  const [glitchActive, setGlitchActive] = useState(false)
  const [retryCountdown, setRetryCountdown] = useState(5)
  const [retryAttempts, setRetryAttempts] = useState(0)

  const setAuth = useAuthStore((state) => state.setAuth)

  // Skip handler — registered only during banner step, auto-removes on first fire
  useEffect(() => {
    if (step !== 'banner') return
    const skip = () => setStep('username')
    document.addEventListener('keydown', skip, { once: true })
    document.addEventListener('click', skip, { once: true })
    return () => {
      document.removeEventListener('keydown', skip)
      document.removeEventListener('click', skip)
    }
  }, [step])

  // Auto-retry logic for unreachable homeserver
  useEffect(() => {
    if (step === 'retry' && retryCountdown > 0) {
      const timer = setTimeout(() => {
        setRetryCountdown(retryCountdown - 1)
      }, 1000)
      return () => clearTimeout(timer)
    } else if (step === 'retry' && retryCountdown === 0) {
      // Retry the login
      if (retryAttempts < 12) {
        attemptLogin(username, password, homeserverUrl)
      }
    }
  }, [step, retryCountdown, retryAttempts, username, password, homeserverUrl])

  const attemptLogin = async (user: string, pass: string, hsUrl: string) => {
    try {
      setStep('connecting')
      setError('')

      const sessionData = await loginWithPassword(hsUrl, user, pass)

      // Success - persist auth
      setAuth(sessionData)
      // Parent component will detect auth state change and render SyncScreen
    } catch (err: any) {
      // Check if it's a network error (homeserver unreachable)
      if (
        err.message?.includes('NetworkError') ||
        err.message?.includes('fetch') ||
        err.message?.includes('timeout') ||
        err.name === 'ConnectionError' ||
        err.errcode === 'M_UNKNOWN' ||
        !err.errcode
      ) {
        // Homeserver unreachable - start retry loop
        setRetryAttempts((prev) => prev + 1)
        if (retryAttempts < 11) {
          setStep('retry')
          setRetryCountdown(5)
          setError('UPLINK FAILED')
        } else {
          // After 12 retries (60 seconds), give up
          setStep('error')
          setError('CONNECTION FAILED // Manual retry required')
        }
      } else {
        // Invalid credentials or other auth error
        setGlitchActive(true)
        setTimeout(() => setGlitchActive(false), 300)
        setError('ACCESS DENIED: Invalid credentials')
        setStep('error')
        // Reset to username prompt after showing error
        setTimeout(() => {
          setStep('username')
          setUsername('')
          setPassword('')
          setError('')
          setBootLineIndex(0)
        }, 2000)
      }
    }
  }

  const handleUsernameSubmit = (value: string) => {
    setUsername(value)
    setStep('password')
  }

  const handlePasswordSubmit = (value: string) => {
    setPassword(value)
    setRetryAttempts(0)
    attemptLogin(username, value, homeserverUrl)
  }

  const handleHomeserverSubmit = (value: string) => {
    setHomeserverUrl(value)
    setShowAdvanced(false)
  }

  const handleManualRetry = () => {
    setRetryAttempts(0)
    setRetryCountdown(5)
    attemptLogin(username, password, homeserverUrl)
  }

  return (
    <GlitchEffect active={glitchActive}>
      <div className="terminal-screen">
        {/* Banner step — ASCII art shown instantly, boot lines typed sequentially */}
        {step === 'banner' && (
          <div>
            <pre className="terminal-text" style={{ fontSize: '0.7rem', lineHeight: '1.2' }}>
{`
███████╗██╗  ██╗ █████╗ ██████╗  ██████╗ ██╗    ██╗███╗   ██╗███████╗████████╗
██╔════╝██║  ██║██╔══██╗██╔══██╗██╔═══██╗██║    ██║████╗  ██║██╔════╝╚══██╔══╝
███████╗███████║███████║██║  ██║██║   ██║██║ █╗ ██║██╔██╗ ██║█████╗     ██║
╚════██║██╔══██║██╔══██║██║  ██║██║   ██║██║███╗██║██║╚██╗██║██╔══╝     ██║
███████║██║  ██║██║  ██║██████╔╝╚██████╔╝╚███╔███╔╝██║ ╚████║███████╗   ██║
╚══════╝╚═╝  ╚═╝╚═╝  ╚═╝╚═════╝  ╚═════╝  ╚══╝╚══╝ ╚═╝  ╚═══╝╚══════╝   ╚═╝
`}
            </pre>

            {/* Completed boot lines shown as static text */}
            {BOOT_LINES.slice(0, bootLineIndex).map((line, i) => (
              <div key={i} className="terminal-text">{line}</div>
            ))}

            {/* Current boot line being typed */}
            {bootLineIndex < BOOT_LINES.length && (
              <TypingText
                text={BOOT_LINES[bootLineIndex]}
                speed={25}
                showCursor={true}
                onComplete={() => {
                  if (bootLineIndex < BOOT_LINES.length - 1) {
                    setBootLineIndex((i) => i + 1)
                  } else {
                    setStep('username')
                  }
                }}
              />
            )}
          </div>
        )}

        {/* Show banner as static after boot completes */}
        {step !== 'banner' && (
          <pre className="terminal-text" style={{ fontSize: '0.7rem', lineHeight: '1.2' }}>
{`
███████╗██╗  ██╗ █████╗ ██████╗  ██████╗ ██╗    ██╗███╗   ██╗███████╗████████╗
██╔════╝██║  ██║██╔══██╗██╔══██╗██╔═══██╗██║    ██║████╗  ██║██╔════╝╚══██╔══╝
███████╗███████║███████║██║  ██║██║   ██║██║ █╗ ██║██╔██╗ ██║█████╗     ██║
╚════██║██╔══██║██╔══██║██║  ██║██║   ██║██║███╗██║██║╚██╗██║██╔══╝     ██║
███████║██║  ██║██║  ██║██████╔╝╚██████╔╝╚███╔███╔╝██║ ╚████║███████╗   ██║
╚══════╝╚═╝  ╚═╝╚═╝  ╚═╝╚═════╝  ╚═════╝  ╚══╝╚══╝ ╚═╝  ╚═══╝╚══════╝   ╚═╝
`}
          </pre>
        )}

        {/* Username prompt */}
        {step === 'username' && (
          <div>
            <LoginPrompt label="USERNAME" onSubmit={handleUsernameSubmit} testId="login-username" />
            <div style={{ marginTop: '1rem' }}>
              <button
                onClick={() => setShowAdvanced(!showAdvanced)}
                className="terminal-text"
                style={{
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '0.9rem',
                  textDecoration: 'underline',
                  padding: 0,
                }}
              >
                [ADVANCED]
              </button>
            </div>
            {showAdvanced && (
              <div style={{ marginTop: '0.5rem' }}>
                <LoginPrompt
                  label="HOMESERVER"
                  onSubmit={handleHomeserverSubmit}
                  defaultValue={homeserverUrl}
                />
              </div>
            )}
          </div>
        )}

        {/* Show completed username when on password step */}
        {(step === 'password' || step === 'connecting' || step === 'retry' || step === 'error') && (
          <div className="terminal-prompt">
            <span className="terminal-text">USERNAME &gt; {username}</span>
          </div>
        )}

        {/* Password prompt */}
        {step === 'password' && (
          <div>
            <LoginPrompt label="PASSWORD" type="password" onSubmit={handlePasswordSubmit} testId="login-password" />
            <div style={{ marginTop: '1rem' }}>
              <button
                onClick={() => setShowAdvanced(!showAdvanced)}
                className="terminal-text"
                style={{
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '0.9rem',
                  textDecoration: 'underline',
                  padding: 0,
                }}
              >
                [ADVANCED]
              </button>
            </div>
            {showAdvanced && (
              <div style={{ marginTop: '0.5rem' }}>
                <LoginPrompt
                  label="HOMESERVER"
                  onSubmit={handleHomeserverSubmit}
                  defaultValue={homeserverUrl}
                />
              </div>
            )}
          </div>
        )}

        {/* Connecting state */}
        {step === 'connecting' && (
          <div style={{ marginTop: '1rem' }}>
            <TypingText text="> Authenticating..." />
          </div>
        )}

        {/* Retry state - unreachable homeserver */}
        {step === 'retry' && (
          <div style={{ marginTop: '1rem' }}>
            <p className="terminal-error">{error}</p>
            <p className="terminal-text">Retrying in {retryCountdown}s...</p>
            <p className="terminal-dim" style={{ marginTop: '0.5rem' }}>
              Attempt {retryAttempts} of 12
            </p>
          </div>
        )}

        {/* Error state */}
        {step === 'error' && error && (
          <div style={{ marginTop: '1rem' }}>
            <p className="terminal-error" data-testid="login-error">{error}</p>
            {error.includes('Manual retry') && (
              <button
                onClick={handleManualRetry}
                className="terminal-text"
                style={{
                  background: 'transparent',
                  border: '1px solid #00ff41',
                  cursor: 'pointer',
                  padding: '0.5rem 1rem',
                  marginTop: '1rem',
                }}
              >
                [RETRY]
              </button>
            )}
          </div>
        )}
      </div>
    </GlitchEffect>
  )
}
