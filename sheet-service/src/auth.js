'use strict';

const { LRUCache } = require('lru-cache');

const SYNAPSE_INTERNAL_URL = process.env.SYNAPSE_INTERNAL_URL || 'http://localhost:8008';
// WR-06: TTL reduced from 60s to 15s to limit the window during which a revoked
// token (e.g. admin deactivation) continues to authenticate against the sheet service.
const CACHE_TTL_MS = 15_000;

// CR-02: Bounded LRU cache prevents unbounded memory growth under sustained load.
// max: 10,000 entries (~10,000 concurrent active tokens before eviction kicks in).
// ttl: entries expire after CACHE_TTL_MS regardless of eviction pressure.
const cache = new LRUCache({ max: 10_000, ttl: CACHE_TTL_MS });

async function validateToken(token) {
  // Check cache first
  const cached = cache.get(token);
  if (cached !== undefined) {
    return cached;
  }

  // Cache miss or expired — call Synapse
  try {
    const response = await fetch(`${SYNAPSE_INTERNAL_URL}/_matrix/client/v3/account/whoami`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      // Invalid or expired token — do not cache negative results
      return null;
    }

    const data = await response.json();
    const userId = data.user_id;

    if (!userId) {
      return null;
    }

    cache.set(token, userId);
    return userId;
  } catch {
    // Network error reaching Synapse
    return null;
  }
}

module.exports = { validateToken };
