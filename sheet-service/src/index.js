'use strict';

const express = require('express');
const cors = require('cors');
const { ensureDb } = require('./db');

const app = express();

app.use(express.json());
app.use(cors({
  origin: process.env.ALLOWED_ORIGIN || 'http://localhost:5173',
  methods: ['GET', 'PUT'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

app.use('/sheets', require('./routes/sheets'));

ensureDb().then(() => {
  app.listen(8080, () => console.log('Sheet service running on :8080'));
}).catch((err) => {
  console.error('Failed to initialize DB:', err);
  process.exit(1);
});
