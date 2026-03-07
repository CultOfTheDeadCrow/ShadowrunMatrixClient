'use strict';

const express = require('express');
const { validateToken } = require('../auth');
const { validateSheet } = require('../validate');
const { getDb } = require('../db');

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

  // Only the sheet owner can write their own sheet (GM access in Phase 13)
  if (req.userId !== userId) {
    return res.status(403).json({ error: 'Forbidden' });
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
