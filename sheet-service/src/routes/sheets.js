'use strict';

const express = require('express');
const { validateToken } = require('../auth');
const { validateSheet } = require('../validate');
const { getDb } = require('../db');

const SYNAPSE_INTERNAL_URL = process.env.SYNAPSE_INTERNAL_URL || 'http://localhost:8008';
const GM_CACHE_TTL_MS = 30_000;
// GM cache keyed by userId (not token) — power level is a user property, not token property
const gmCache = new Map(); // Map<userId, { isGm: boolean, expiresAt: number }>

async function isRequesterGm(requesterId, token) {
  const now = Date.now();
  const cached = gmCache.get(requesterId);
  if (cached && cached.expiresAt > now) return cached.isGm;

  let result = false;
  try {
    // Step 1: get the requester's joined rooms
    const roomsRes = await fetch(
      `${SYNAPSE_INTERNAL_URL}/_matrix/client/v3/joined_rooms`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!roomsRes.ok) {
      // fail-closed: Synapse error → deny GM access
      gmCache.set(requesterId, { isGm: false, expiresAt: now + GM_CACHE_TTL_MS });
      return false;
    }

    const { joined_rooms: roomIds } = await roomsRes.json();

    // Step 2: check power level in each room — stop at first >=50 match
    for (const roomId of roomIds) {
      const plRes = await fetch(
        `${SYNAPSE_INTERNAL_URL}/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/state/m.room.power_levels/`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!plRes.ok) continue; // skip inaccessible rooms, keep checking
      const plData = await plRes.json();
      const userPl = plData.users?.[requesterId] ?? plData.users_default ?? 0;
      if (userPl >= 50) {
        result = true;
        break;
      }
    }
  } catch {
    // fail-closed: network error → deny GM access
    result = false;
  }

  gmCache.set(requesterId, { isGm: result, expiresAt: now + GM_CACHE_TTL_MS });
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
  const db = getDb();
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
  const db = getDb();
  const { userId } = req.params;

  // Cross-user write: verify requester has GM power level (>=50 in any joined room)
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

// GET /sheets — list all sheets (Phase 13 will add GM/admin gate)
router.get('/', requireAuth, async (req, res) => {
  const db = getDb();
  try {
    const result = await db.list({ include_docs: true });
    const docs = result.rows.map((row) => row.doc).filter(Boolean);
    return res.json(docs);
  } catch (err) {
    console.error('GET /sheets error:', err);
    return res.status(500).json({ error: 'Internal error' });
  }
});

module.exports = router;
