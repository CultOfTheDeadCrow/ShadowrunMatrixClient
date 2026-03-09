/**
 * Deterministic user color generation from Matrix user ID
 *
 * Generates consistent HSL colors for user avatars and names.
 * Same userId always produces the same color.
 */

// Cache to avoid recomputation
const colorCache = new Map<string, string>()

/**
 * Simple hash function for strings
 * Uses charCodeAt and bitwise operations for deterministic hashing
 */
function hashString(str: string): number {
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i)
    hash = ((hash << 5) - hash) + char
    hash = hash & hash // Convert to 32-bit integer
  }
  return Math.abs(hash)
}

/**
 * Get deterministic color for a Matrix user ID
 *
 * @param userId - Matrix user ID (e.g., "@user:server.com")
 * @returns HSL color string optimized for dark background (#0a0a0a)
 *
 * @example
 * getUserColor("@alice:matrix.org") // "hsl(234, 70%, 60%)"
 * getUserColor("@alice:matrix.org") // Same color every time
 */
export function getUserColor(userId: string): string {
  // Check cache first
  const cached = colorCache.get(userId)
  if (cached) {
    return cached
  }

  // Hash userId to get deterministic number
  const hash = hashString(userId)

  // Map to hue (0-360 degrees)
  const hue = hash % 360

  // Fixed saturation and lightness for good visibility on dark background
  // 70% saturation = vibrant but not overwhelming
  // 60% lightness = bright enough on #0a0a0a background
  const color = `hsl(${hue}, 70%, 60%)`

  // Cache result
  colorCache.set(userId, color)

  return color
}
