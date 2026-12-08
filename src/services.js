'use strict';

const bcrypt = require('bcryptjs');
const v = require('./validators');

class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function publicUser(row) {
  return { id: row.id, username: row.username, email: row.email };
}

function mapRoom(row) {
  return {
    id: row.id,
    name: row.name,
    capacity: row.capacity,
    floor: row.floor,
    equipment: row.equipment ? row.equipment.split(',') : [],
    isActive: row.is_active === 1,
  };
}

function mapBooking(row) {
  return {
    id: row.id,
    roomId: row.room_id,
    roomName: row.room_name,
    date: row.date,
    startTime: row.start_time,
    endTime: row.end_time,
    status: row.status,
  };
}

function createServices(db, { bcryptRounds = 10, now = () => new Date() } = {}) {
  // ---------- Comptes ----------
  function register({ username, email, password } = {}) {
    const err = v.validateUsername(username) || v.validateEmail(email) || v.validatePassword(password);
    if (err) throw new AppError(400, err);
    const normEmail = email.trim().toLowerCase();

    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(normEmail)) {
      throw new AppError(409, 'Cette adresse e-mail est déjà utilisée.');
    }
    if (db.prepare('SELECT 1 FROM users WHERE username = ?').get(username)) {
      throw new AppError(409, 'Ce nom d’utilisateur est déjà pris.');
    }
    const hash = bcrypt.hashSync(password, bcryptRounds);
    const res = db
      .prepare('INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)')
      .run(username, normEmail, hash);
    return { id: Number(res.lastInsertRowid), username, email: normEmail };
  }

  function login({ email, password } = {}) {
    if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
      throw new AppError(400, 'E-mail et mot de passe obligatoires.');
    }
    const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email.trim().toLowerCase());
    // Message identique dans les deux cas pour ne pas révéler si le compte existe.
    if (!row || !bcrypt.compareSync(password, row.password_hash)) {
      throw new AppError(401, 'Identifiants incorrects.');
    }
    return publicUser(row);
  }

  function getUser(id) {
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    return row ? publicUser(row) : null;
  }

  // ---------- Chambres ----------
  function listRooms({ minCapacity, equipment, date, startTime, endTime } = {}) {
    let rows = db.prepare('SELECT * FROM rooms ORDER BY capacity, name').all().map(mapRoom);

    if (minCapacity !== undefined && minCapacity !== '') {
      const n = Number(minCapacity);
      if (!Number.isInteger(n) || n < 1) throw new AppError(400, 'La capacité minimale doit être un entier positif.');
      rows = rows.filter((r) => r.capacity >= n);
    }
    if (equipment) {
      const wanted = String(equipment).split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
      rows = rows.filter((r) => wanted.every((w) => r.equipment.some((e) => e.toLowerCase() === w)));
    }

    // Disponibilité sur un créneau donné (optionnel)
    const slotGiven = date || startTime || endTime;
    if (slotGiven) {
      const err = v.validateSlot({ date, startTime, endTime }, new Date(0));
      if (err) throw new AppError(400, err);
    }
    return rows.map((r) => ({
      ...r,
      available: r.isActive && (!slotGiven || isRoomFree(r.id, date, startTime, endTime)),
    }));
  }

  function getRoom(id) {
    const row = db.prepare('SELECT * FROM rooms WHERE id = ?').get(id);
    return row ? mapRoom(row) : null;
  }

  function isRoomFree(roomId, date, startTime, endTime, excludeBookingId = null) {
    const rows = db
      .prepare("SELECT id, start_time, end_time FROM bookings WHERE room_id = ? AND date = ? AND status = 'confirmed'")
      .all(roomId, date);
    const s = v.timeToMinutes(startTime);
    const e = v.timeToMinutes(endTime);
    return !rows.some(
      (b) => b.id !== excludeBookingId && v.overlaps(s, e, v.timeToMinutes(b.start_time), v.timeToMinutes(b.end_time))
    );
  }

  /** Planning d'une chambre pour une date : créneaux occupés. */
  function roomSchedule(roomId, date) {
    if (!getRoom(roomId)) throw new AppError(404, 'Chambre introuvable.');
    if (!v.isValidCalendarDate(date)) throw new AppError(400, 'La date est invalide (format attendu AAAA-MM-JJ).');
    return db
      .prepare(
        "SELECT start_time AS startTime, end_time AS endTime FROM bookings WHERE room_id = ? AND date = ? AND status = 'confirmed' ORDER BY start_time"
      )
      .all(roomId, date)
      .map((r) => ({ startTime: r.startTime, endTime: r.endTime }));
  }

  // ---------- Réservations ----------
  function createBooking(userId, { roomId, date, startTime, endTime } = {}) {
    const id = Number(roomId);
    if (!Number.isInteger(id) || id < 1) throw new AppError(400, 'Chambre invalide.');
    const room = getRoom(id);
    if (!room) throw new AppError(404, 'Chambre introuvable.');
    if (!room.isActive) throw new AppError(409, 'Cette chambre n’est pas disponible à la réservation.');

    const err = v.validateSlot({ date, startTime, endTime }, now());
    if (err) throw new AppError(400, err);

    // Vérification + insertion dans une transaction pour éviter la double réservation.
    db.exec('BEGIN IMMEDIATE');
    try {
      if (!isRoomFree(id, date, startTime, endTime)) {
        throw new AppError(409, 'Cette chambre est déjà réservée sur ce créneau.');
      }
      const res = db
        .prepare('INSERT INTO bookings (user_id, room_id, date, start_time, end_time) VALUES (?, ?, ?, ?, ?)')
        .run(userId, id, date, startTime, endTime);
      db.exec('COMMIT');
      return getBooking(Number(res.lastInsertRowid));
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }

  function getBooking(id) {
    const row = db
      .prepare('SELECT b.*, r.name AS room_name FROM bookings b JOIN rooms r ON r.id = b.room_id WHERE b.id = ?')
      .get(id);
    return row ? { ...mapBooking(row), userId: row.user_id } : null;
  }

  function listUserBookings(userId) {
    const ref = now();
    return db
      .prepare(
        'SELECT b.*, r.name AS room_name FROM bookings b JOIN rooms r ON r.id = b.room_id WHERE b.user_id = ? ORDER BY b.date DESC, b.start_time DESC'
      )
      .all(userId)
      .map((row) => {
        const b = mapBooking(row);
        b.isPast = new Date(`${b.date}T${b.endTime}:00`).getTime() <= ref.getTime();
        return b;
      });
  }

  function cancelBooking(userId, bookingId) {
    const id = Number(bookingId);
    if (!Number.isInteger(id) || id < 1) throw new AppError(400, 'Identifiant de réservation invalide.');
    const b = getBooking(id);
    // 404 aussi quand la réservation appartient à un autre utilisateur : on ne révèle pas son existence.
    if (!b || b.userId !== userId) throw new AppError(404, 'Réservation introuvable.');
    if (b.status === 'cancelled') throw new AppError(409, 'Cette réservation est déjà annulée.');
    if (new Date(`${b.date}T${b.startTime}:00`).getTime() <= now().getTime()) {
      throw new AppError(409, 'Impossible d’annuler une réservation déjà commencée ou passée.');
    }
    db.prepare("UPDATE bookings SET status = 'cancelled' WHERE id = ?").run(id);
    const { userId: _u, ...rest } = getBooking(id);
    return rest;
  }

  return {
    register,
    login,
    getUser,
    listRooms,
    getRoom,
    roomSchedule,
    isRoomFree,
    createBooking,
    listUserBookings,
    cancelBooking,
  };
}

module.exports = { createServices, AppError };
