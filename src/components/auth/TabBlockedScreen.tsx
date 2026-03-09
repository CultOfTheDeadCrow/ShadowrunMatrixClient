import '@/styles/terminal.css'

export function TabBlockedScreen() {
  return (
    <div className="terminal-screen" style={{ justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ textAlign: 'center' }}>
        <p className="terminal-error" style={{ fontSize: '1.5rem', marginBottom: '1rem' }}>
          SESSION ACTIVE IN ANOTHER TAB
        </p>
        <p className="terminal-dim">Close other tab to continue here.</p>
      </div>
    </div>
  )
}
