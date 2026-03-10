import { getUserColor } from './colors'

describe('getUserColor', () => {
  it('returns a string starting with hsl(', () => {
    const color = getUserColor('@alice:matrix.org')
    expect(color).toMatch(/^hsl\(/)
  })

  it('is deterministic — same userId always returns same color', () => {
    const color1 = getUserColor('@alice:matrix.org')
    const color2 = getUserColor('@alice:matrix.org')
    expect(color1).toBe(color2)
  })

  it('produces different colors for distinct userIds', () => {
    // Use two users with well-separated hash values
    const color1 = getUserColor('@alice:matrix.org')
    const color2 = getUserColor('@zxyzxy:other.server')
    expect(color1).not.toBe(color2)
  })

  it('returns a valid HSL color with expected format', () => {
    const color = getUserColor('@test:example.com')
    // Match hsl(NNN, 70%, 60%)
    expect(color).toMatch(/^hsl\(\d+, 70%, 60%\)$/)
  })
})
