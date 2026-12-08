'use strict';

const { createDatabase, SEED_ROOMS } = require('../../src/db');
const { createServices, AppError } = require('../../src/services');
const { FIXED_NOW, FUTURE_DATE, VALID_USER } = require('../helpers');

describe('TU – Logique métier (services.js) sur base en mémoire', () => {
  let db;
  let s;
  beforeEach(() => {
    db = createDatabase(':memory:');
    s = createServices(db, { bcryptRounds: 4, now: () => FIXED_NOW });
  });

  test('TU-23 la base est initialisée avec les chambres de démonstration', () => {
    expect(s.listRooms()).toHaveLength(SEED_ROOMS.length);
  });

  test('TU-24 register normalise l’e-mail en minuscules et ne renvoie pas le hash', () => {
    const u = s.register({ ...VALID_USER, email: 'Alice@Example.COM' });
    expect(u.email).toBe('alice@example.com');
    expect(u).not.toHaveProperty('password_hash');
  });

  test('TU-25 register stocke un hash bcrypt et non le mot de passe en clair', () => {
    s.register(VALID_USER);
    const row = db.prepare('SELECT password_hash FROM users').get();
    expect(row.password_hash).not.toBe(VALID_USER.password);
    expect(row.password_hash).toMatch(/^\$2[aby]\$/);
  });

  test('TU-26 register lève une erreur 409 si l’e-mail existe déjà', () => {
    s.register(VALID_USER);
    expect(() => s.register({ ...VALID_USER, username: 'bob' })).toThrow(
      expect.objectContaining({ status: 409, message: expect.stringMatching(/déjà utilisée/) })
    );
  });

  test('TU-27 login renvoie l’utilisateur pour des identifiants corrects', () => {
    s.register(VALID_USER);
    expect(s.login({ email: VALID_USER.email, password: VALID_USER.password }).username).toBe('alice');
  });

  test('TU-28 login lève une erreur 401 pour un mauvais mot de passe', () => {
    s.register(VALID_USER);
    expect(() => s.login({ email: VALID_USER.email, password: 'Mauvais123' })).toThrow(AppError);
  });

  test('TU-29 listRooms filtre par capacité minimale', () => {
    const rooms = s.listRooms({ minCapacity: '10' });
    expect(rooms.length).toBeGreaterThan(0);
    rooms.forEach((r) => expect(r.capacity).toBeGreaterThanOrEqual(10));
  });

  test('TU-30 listRooms filtre par équipement (insensible à la casse)', () => {
    const rooms = s.listRooms({ equipment: 'visioconférence' });
    expect(rooms.map((r) => r.name)).toEqual(expect.arrayContaining(['Salle Émeraude', 'Salle Saphir', 'Salle Onyx']));
    rooms.forEach((r) => expect(r.equipment).toContain('Visioconférence'));
  });

  test('TU-31 createBooking puis isRoomFree renvoie false sur le créneau réservé', () => {
    const u = s.register(VALID_USER);
    s.createBooking(u.id, { roomId: 1, date: FUTURE_DATE, startTime: '10:00', endTime: '11:00' });
    expect(s.isRoomFree(1, FUTURE_DATE, '10:30', '11:30')).toBe(false);
    expect(s.isRoomFree(1, FUTURE_DATE, '11:00', '12:00')).toBe(true);
  });

  test('TU-32 cancelBooking libère le créneau', () => {
    const u = s.register(VALID_USER);
    const b = s.createBooking(u.id, { roomId: 1, date: FUTURE_DATE, startTime: '10:00', endTime: '11:00' });
    s.cancelBooking(u.id, b.id);
    expect(s.isRoomFree(1, FUTURE_DATE, '10:00', '11:00')).toBe(true);
  });

  test('TU-33 une chambre désactivée ne peut pas être réservée', () => {
    const u = s.register(VALID_USER);
    db.prepare('UPDATE rooms SET is_active = 0 WHERE id = 2').run();
    expect(() => s.createBooking(u.id, { roomId: 2, date: FUTURE_DATE, startTime: '10:00', endTime: '11:00' })).toThrow(
      expect.objectContaining({ status: 409 })
    );
    expect(s.listRooms().find((r) => r.id === 2).available).toBe(false);
  });
});
