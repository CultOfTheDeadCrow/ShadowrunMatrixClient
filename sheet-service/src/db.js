'use strict';

const nano = require('nano');

const COUCHDB_URL = process.env.COUCHDB_URL || 'http://admin:password@localhost:5984';
const DB_NAME = 'sheets';

const couch = nano(COUCHDB_URL);
let db = null;

async function ensureDb() {
  try {
    await couch.db.create(DB_NAME);
  } catch (err) {
    // 412 = Precondition Failed = database already exists; treat as success
    if (err.statusCode !== 412) {
      throw err;
    }
  }
  db = couch.db.use(DB_NAME);
}

function getDb() {
  return db;
}

module.exports = { ensureDb, getDb };
