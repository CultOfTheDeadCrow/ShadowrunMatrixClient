'use strict';

const fs = require('fs');
const nano = require('nano');

function readSecret(filePath) {
  return fs.readFileSync(filePath, 'utf8').trim();
}

function buildCouchUrl() {
  const base = process.env.COUCHDB_URL || 'http://localhost:5984';
  const userFile = process.env.COUCHDB_USER_FILE;
  const pwFile = process.env.COUCHDB_PASSWORD_FILE;
  if (userFile && pwFile) {
    const user = encodeURIComponent(readSecret(userFile));
    const pw = encodeURIComponent(readSecret(pwFile));
    const url = new URL(base);
    url.username = user;
    url.password = pw;
    return url.toString();
  }
  return base;
}

const COUCHDB_URL = buildCouchUrl();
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
