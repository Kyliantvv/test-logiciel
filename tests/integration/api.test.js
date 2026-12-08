'use strict';

const { buildApp, loggedAgent, slot, request, FUTURE_DATE, VALID_USER } = require('../helpers');

describe('TI – Intégration API REST + base SQLite', () => {
  let app;
  beforeEach(() => {
    ({ app } = buildApp());
  });

  // ---------- Inscription / connexion ----------
  test('TI-01 POST /api/auth/register crée un compte (201 + message de succès)', async () => {
    const res = await request(app).post('/api/auth/register').send(VALID_USER);
    expect(res.status).toBe(201);
    expect(res.body.message).toMatch(/créé avec succès/);
    expect(res.body.user).toMatchObject({ username: 'alice', email: 'alice@example.com' });
  });

  test('TI-02 inscription avec un e-mail déjà utilisé → 409 et message explicite', async () => {
    await request(app).post('/api/auth/register').send(VALID_USER);
    const res = await request(app).post('/api/auth/register').send({ ...VALID_USER, username: 'alice2' });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/déjà utilisée/);
  });

  test('TI-03 inscription avec e-mail mal formé ou mot de passe faible → 400', async () => {
    const r1 = await request(app).post('/api/auth/register').send({ ...VALID_USER, email: 'pas-un-email' });
    const r2 = await request(app).post('/api/auth/register').send({ ...VALID_USER, password: 'court' });
    expect(r1.status).toBe(400);
    expect(r2.status).toBe(400);
    expect(r2.body.error).toMatch(/8 caractères/);
  });

  test('TI-04 connexion valide → session ouverte, /api/auth/me renvoie l’utilisateur', async () => {
    const agent = await loggedAgent(app);
    const me = await agent.get('/api/auth/me').expect(200);
    expect(me.body.user.email).toBe(VALID_USER.email);
  });

  test('TI-05 connexion avec mauvais mot de passe → 401', async () => {
    await request(app).post('/api/auth/register').send(VALID_USER);
    const res = await request(app).post('/api/auth/login').send({ email: VALID_USER.email, password: 'Faux12345' });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Identifiants incorrects.');
  });

  test('TI-06 la session persiste entre requêtes puis est détruite à la déconnexion', async () => {
    const agent = await loggedAgent(app);
    await agent.get('/api/rooms').expect(200);
    await agent.get('/api/bookings').expect(200);
    await agent.post('/api/auth/logout').send({}).expect(200);
    await agent.get('/api/rooms').expect(401);
  });

  // ---------- Chambres ----------
  test('TI-07 GET /api/rooms renvoie la liste avec nom, capacité, équipements et disponibilité', async () => {
    const agent = await loggedAgent(app);
    const res = await agent.get('/api/rooms').expect(200);
    expect(res.body.rooms).toHaveLength(6);
    expect(res.body.rooms[0]).toEqual(
      expect.objectContaining({ name: expect.any(String), capacity: expect.any(Number), equipment: expect.any(Array), available: true })
    );
  });

  test('TI-08 filtres combinés capacité + équipement', async () => {
    const agent = await loggedAgent(app);
    const res = await agent.get('/api/rooms').query({ minCapacity: 8, equipment: 'Climatisation' }).expect(200);
    expect(res.body.rooms.map((r) => r.name).sort()).toEqual(['Salle Onyx', 'Salle Saphir']);
  });

  test('TI-09 la disponibilité sur un créneau reflète les réservations existantes', async () => {
    const agent = await loggedAgent(app);
    await agent.post('/api/bookings').send(slot({ roomId: 3 })).expect(201);
    const res = await agent
      .get('/api/rooms')
      .query({ date: FUTURE_DATE, startTime: '10:30', endTime: '11:30' })
      .expect(200);
    expect(res.body.rooms.find((r) => r.id === 3).available).toBe(false);
    expect(res.body.rooms.find((r) => r.id === 1).available).toBe(true);
  });

  test('TI-10 GET /api/rooms/:id/schedule renvoie les créneaux occupés de la journée', async () => {
    const agent = await loggedAgent(app);
    await agent.post('/api/bookings').send(slot({ startTime: '14:00', endTime: '15:00' })).expect(201);
    await agent.post('/api/bookings').send(slot()).expect(201);
    const res = await agent.get('/api/rooms/1/schedule').query({ date: FUTURE_DATE }).expect(200);
    expect(res.body.bookings).toEqual([
      { startTime: '10:00', endTime: '11:00' },
      { startTime: '14:00', endTime: '15:00' },
    ]);
  });

  test('TI-11 chambre inexistante → 404', async () => {
    const agent = await loggedAgent(app);
    await agent.get('/api/rooms/999').expect(404);
    await agent.post('/api/bookings').send(slot({ roomId: 999 })).expect(404);
  });

  // ---------- Réservations ----------
  test('TI-12 réservation d’un créneau libre → 201 puis visible dans /api/bookings', async () => {
    const agent = await loggedAgent(app);
    const res = await agent.post('/api/bookings').send(slot()).expect(201);
    expect(res.body.booking).toMatchObject({ roomName: 'Salle Azur', date: FUTURE_DATE, startTime: '10:00', status: 'confirmed' });
    const list = await agent.get('/api/bookings').expect(200);
    expect(list.body.bookings).toHaveLength(1);
    expect(list.body.bookings[0].isPast).toBe(false);
  });

  test('TI-13 double réservation d’un même créneau par deux utilisateurs → 409', async () => {
    const alice = await loggedAgent(app);
    const bob = await loggedAgent(app, { username: 'bob', email: 'bob@example.com', password: 'Secret123' });
    await alice.post('/api/bookings').send(slot()).expect(201);
    const res = await bob.post('/api/bookings').send(slot({ startTime: '10:30', endTime: '12:00' }));
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/déjà réservée/);
  });

  test('TI-14 annulation d’une réservation → statut cancelled, créneau de nouveau réservable', async () => {
    const agent = await loggedAgent(app);
    const { body } = await agent.post('/api/bookings').send(slot()).expect(201);
    const del = await agent.delete(`/api/bookings/${body.booking.id}`).expect(200);
    expect(del.body.booking.status).toBe('cancelled');
    await agent.post('/api/bookings').send(slot()).expect(201);
    await agent.delete(`/api/bookings/${body.booking.id}`).expect(409); // déjà annulée
  });

  test('TI-15 l’historique sépare les réservations passées (isPast) et à venir', async () => {
    const { app: app2, db } = buildApp();
    const agent = await loggedAgent(app2);
    await agent.post('/api/bookings').send(slot()).expect(201);
    // Insertion directe d'une réservation passée (impossible via l'API).
    db.prepare("INSERT INTO bookings (user_id, room_id, date, start_time, end_time) VALUES (1, 2, '2026-05-10', '09:00', '10:00')").run();
    const res = await agent.get('/api/bookings').expect(200);
    expect(res.body.bookings.map((b) => b.isPast)).toEqual([false, true]);
    // Une réservation passée ne peut pas être annulée
    const pastId = res.body.bookings.find((b) => b.isPast).id;
    await agent.delete(`/api/bookings/${pastId}`).expect(409);
  });

  test('TI-16 l’interface web est servie sur / et route inconnue de l’API → 404 JSON', async () => {
    const page = await request(app).get('/').expect(200);
    expect(page.text).toContain('EasyBooking');
    const res = await request(app).get('/api/inexistant').expect(404);
    expect(res.body.error).toBeDefined();
  });
});
