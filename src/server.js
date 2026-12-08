'use strict';

const path = require('node:path');
const { createApp } = require('./app');
const { createDatabase } = require('./db');

const PORT = Number(process.env.PORT) || 3000;
const DB_FILE = process.env.DB_FILE || path.join(__dirname, '..', 'easybooking.db');

const app = createApp({
  db: createDatabase(DB_FILE),
  loginRateLimit: Number(process.env.LOGIN_RATE_LIMIT) || 10,
});

app.listen(PORT, () => {
  console.log(`EasyBooking démarré sur http://localhost:${PORT}`);
});
