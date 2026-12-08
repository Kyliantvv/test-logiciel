'use strict';

const { DatabaseSync } = require('node:sqlite');

const SEED_ROOMS = [
  { name: 'Salle Azur', capacity: 4, equipment: 'Écran,Tableau blanc', floor: 1 },
  { name: 'Salle Émeraude', capacity: 8, equipment: 'Vidéoprojecteur,Tableau blanc,Visioconférence', floor: 1 },
  { name: 'Salle Rubis', capacity: 2, equipment: 'Écran', floor: 2 },
  { name: 'Salle Saphir', capacity: 12, equipment: 'Vidéoprojecteur,Visioconférence,Climatisation', floor: 2 },
  { name: 'Salle Topaze', capacity: 6, equipment: 'Tableau blanc,Climatisation', floor: 3 },
  { name: 'Salle Onyx', capacity: 20, equipment: 'Vidéoprojecteur,Sonorisation,Visioconférence,Climatisation', floor: 3 },
];

/**
 * Crée (ou ouvre) la base SQLite. `:memory:` par défaut, ce qui donne
 * une base isolée et vierge à chaque test.
 */
function createDatabase(filename = ':memory:') {
  const db = new DatabaseSync(filename);
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS rooms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      capacity INTEGER NOT NULL CHECK (capacity > 0),
      equipment TEXT NOT NULL DEFAULT '',
      floor INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      room_id INTEGER NOT NULL REFERENCES rooms(id),
      date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed','cancelled')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_bookings_room_date ON bookings(room_id, date, status);
    CREATE INDEX IF NOT EXISTS idx_bookings_user ON bookings(user_id);
  `);

  const count = db.prepare('SELECT COUNT(*) AS n FROM rooms').get().n;
  if (count === 0) {
    const insert = db.prepare('INSERT INTO rooms (name, capacity, equipment, floor) VALUES (?, ?, ?, ?)');
    for (const r of SEED_ROOMS) insert.run(r.name, r.capacity, r.equipment, r.floor);
  }
  return db;
}

module.exports = { createDatabase, SEED_ROOMS };
