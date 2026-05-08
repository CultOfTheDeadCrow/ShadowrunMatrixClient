'use strict';

const express = require('express');
const { LRUCache } = require('lru-cache');
const { validateToken } = require('../auth');
const { validateSheet } = require('../validate');
const { getDb } = require('../db');

const SYNAPSE_INTERNAL_URL = process.env.SYNAPSE_INTERNAL_URL || 'http://localhost:8008';
// CR-03: GM check is scoped to a single designated room, not any joined room.
// If GM_ROOM_ID is not configured, isRequesterGm always returns false (fail-closed).
const GM_ROOM_ID = process.env.GM_ROOM_ID || '';
const GM_CACHE_TTL_MS = 30_000;
// CR-02 / GM cache: bounded LRU to prevent unbounded growth.
// GM cache keyed by userId (not token) — power level is a user property, not token property.
const gmCache = new LRUCache({ max: 1_000, ttl: GM_CACHE_TTL_MS });

async function isRequesterGm(requesterId, token) {
  // CR-03: Fail-closed if GM_ROOM_ID is not configured.
  if (!GM_ROOM_ID) return false;

  const cached = gmCache.get(requesterId);
  if (cached !== undefined) return cached;

  let result = false;
  try {
    // Check power level only in the designated GM room.
    const plRes = await fetch(
      `${SYNAPSE_INTERNAL_URL}/_matrix/client/v3/rooms/${encodeURIComponent(GM_ROOM_ID)}/state/m.room.power_levels/`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (plRes.ok) {
      const plData = await plRes.json();
      const userPl = plData.users?.[requesterId] ?? plData.users_default ?? 0;
      result = userPl >= 50;
    }
    // If plRes is not ok (403 = not a member, 404 = room doesn't exist), fail-closed.
  } catch {
    // fail-closed: network error → deny GM access
    result = false;
  }

  gmCache.set(requesterId, result);
  return result;
}

const router = express.Router();

const requireAuth = async (req, res, next) => {
  const auth = req.headers.authorization;
  if (!auth?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'M_UNKNOWN_TOKEN' });
  }
  const userId = await validateToken(auth.slice(7));
  if (!userId) {
    return res.status(401).json({ error: 'M_UNKNOWN_TOKEN' });
  }
  req.userId = userId;
  next();
};

// GET /sheets/:userId — fetch a single sheet by Matrix userId
router.get('/:userId', requireAuth, async (req, res) => {
  // CR-08: Guard against getDb() returning null before startup/init completes.
  const db = getDb();
  if (!db) {
    return res.status(503).json({ error: 'Database not available' });
  }
  try {
    const doc = await db.get(req.params.userId);
    return res.json(doc);
  } catch (err) {
    if (err.statusCode === 404) {
      return res.status(404).json({ error: 'Sheet not found' });
    }
    console.error('GET /sheets/:userId error:', err);
    return res.status(500).json({ error: 'Internal error' });
  }
});

// PUT /sheets/:userId — create or replace a sheet
router.put('/:userId', requireAuth, async (req, res) => {
  // CR-08: Guard against getDb() returning null before startup/init completes.
  const db = getDb();
  if (!db) {
    return res.status(503).json({ error: 'Database not available' });
  }
  const { userId } = req.params;

  // Cross-user write: verify requester has GM power level (>=50 in GM_ROOM_ID).
  // Own-sheet write (req.userId === userId) bypasses this check entirely.
  if (req.userId !== userId) {
    const token = req.headers.authorization.slice(7);
    const gmAllowed = await isRequesterGm(req.userId, token);
    if (!gmAllowed) {
      return res.status(403).json({ error: 'Forbidden' });
    }
  }

  const validationError = validateSheet(req.body);
  if (validationError) {
    return res.status(400).json({ error: validationError });
  }

  try {
    // Upsert: try to fetch existing _rev so CouchDB allows overwrite
    let rev;
    try {
      const existing = await db.get(userId);
      rev = existing._rev;
    } catch (err) {
      if (err.statusCode !== 404) {
        throw err;
      }
      // No existing document — first save
    }

    const doc = {
      _id: userId,
      ...req.body,
    };
    if (rev) {
      doc._rev = rev;
    }

    await db.insert(doc);
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('PUT /sheets/:userId error:', err);
    return res.status(500).json({ error: 'Internal error' });
  }
});

module.exports = router;
