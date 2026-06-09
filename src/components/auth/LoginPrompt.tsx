import { useState, useEffect, useRef } from 'react'

interface LoginPromptProps {
  label: string
  type?: 'text' | 'password'
  onSubmit: (value: string) => void
  disabled?: boolean
  defaultValue?: string
  testId?: string
}

export function LoginPrompt({
  label,
  type = 'text',
  onSubmit,
  disabled = false,
  defaultValue = '',
  testId,
}: LoginPromptProps) {
  const [value, setValue] = useState(defaultValue)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    // Auto-focus on mount
    if (!disabled) {
      inputRef.current?.focus()
    }
  }, [disabled])

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && value.trim()) {
      onSubmit(value)
    }
  }

  return (
    <div className="terminal-prompt">
      <span className="terminal-text">{label} &gt; </span>
      <input
        ref={inputRef}
        className="terminal-input"
        data-testid={testId}
        type={type}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={handleKeyDown}
        disabled={disabled}
        autoComplete={type === 'password' ? 'current-password' : 'username'}
      />
    </div>
  )
}
