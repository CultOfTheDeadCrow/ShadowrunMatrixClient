'use strict';

const SYNAPSE_INTERNAL_URL = process.env.SYNAPSE_INTERNAL_URL || 'http://localhost:8008';
const CACHE_TTL_MS = 60_000;

// Map<token, { userId: string, expiresAt: number }>
const cache = new Map();

async function validateToken(token) {
  const now = Date.now();

  // Check cache first
  const cached = cache.get(token);
  if (cached && cached.expiresAt > now) {
    return cached.userId;
  }

  // Cache miss or expired — call Synapse
  try {
    const response = await fetch(`${SYNAPSE_INTERNAL_URL}/_matrix/client/v3/account/whoami`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      // Invalid or expired token
      cache.delete(token);
      return null;
    }

    const data = await response.json();
    const userId = data.user_id;

    if (!userId) {
      return null;
    }

    cache.set(token, { userId, expiresAt: now + CACHE_TTL_MS });
    return userId;
  } catch {
    // Network error reaching Synapse
    return null;
  }
}

module.exports = { validateToken };
