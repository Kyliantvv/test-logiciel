'use strict';

const { buildApp, loggedAgent, slot, request, VALID_USER } = require('../helpers');

const BOB = { username: 'bob', email: 'bob@example.com', password: 'Secret123' };

describe('TS – Tests de sécurité', () => {
  let app;
  let db;
  beforeEach(() => {
    ({ app, db } = buildApp());
  });

  test('TS-01 contrôle d’accès : toutes les routes protégées renvoient 401 sans session', async () => {
    const calls = [
      request(app).get('/api/auth/me'),
      request(app).get('/api/rooms'),
      request(app).get('/api/rooms/1'),
      request(app).get('/api/rooms/1/schedule?date=2026-06-02'),
      request(app).get('/api/bookings'),
      request(app).post('/api/bookings').send(slot()),
      request(app).delete('/api/bookings/1'),
    ];
    const results = await Promise.all(calls);
    results.forEach((r) => expect(r.status).toBe(401));
  });

  test('TS-02 injection SQL dans le formulaire de connexion → refusée (401), pas de contournement', async () => {
    await request(app).post('/api/auth/register').send(VALID_USER);
    const payloads = ["' OR '1'='1", "alice@example.com' --", "' OR 1=1; --"];
    for (const p of payloads) {
      const res = await request(app).post('/api/auth/login').send({ email: p, password: p });
      expect(res.status).toBe(401);
    }
  });

  test('TS-03 injection SQL dans les filtres → aucune altération de la base', async () => {
    const agent = await loggedAgent(app);
    await agent.get('/api/rooms').query({ equipment: "x'; DROP TABLE rooms; --" }).expect(200);
    await agent.get('/api/rooms/1/schedule').query({ date: "2026-06-02' OR '1'='1" }).expect(400);
    expect(db.prepare('SELECT COUNT(*) AS n FROM rooms').get().n).toBe(6);
  });

  test('TS-04 XSS : un nom d’utilisateur contenant du HTML/JS est refusé', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...VALID_USER, username: '<img src=x onerror=alert(1)>' });
    expect(res.status).toBe(400);
  });

  test('TS-05 les mots de passe sont hachés (bcrypt) et jamais renvoyés par l’API', async () => {
    const agent = await loggedAgent(app);
    const me = await agent.get('/api/auth/me');
    expect(JSON.stringify(me.body)).not.toMatch(/password|Secret123|\$2[aby]\$/);
    const { password_hash: hash } = db.prepare('SELECT password_hash FROM users').get();
    expect(hash).toMatch(/^\$2[aby]\$\d{2}\$/);
  });

  test('TS-06 message d’erreur identique pour e-mail inconnu et mauvais mot de passe (pas d’énumération)', async () => {
    await request(app).post('/api/auth/register').send(VALID_USER);
    const unknown = await request(app).post('/api/auth/login').send({ email: 'inconnu@example.com', password: 'Secret123' });
    const wrong = await request(app).post('/api/auth/login').send({ email: VALID_USER.email, password: 'Mauvais123' });
    expect(unknown.status).toBe(wrong.status);
    expect(unknown.body).toEqual(wrong.body);
  });

  test('TS-07 IDOR : un utilisateur ne peut ni voir ni annuler la réservation d’un autre', async () => {
    const alice = await loggedAgent(app);
    const bob = await loggedAgent(app, BOB);
    const { body } = await alice.post('/api/bookings').send(slot()).expect(201);
    await bob.delete(`/api/bookings/${body.booking.id}`).expect(404);
    const bobList = await bob.get('/api/bookings').expect(200);
    expect(bobList.body.bookings).toHaveLength(0);
    const aliceList = await alice.get('/api/bookings');
    expect(aliceList.body.bookings[0].status).toBe('confirmed');
  });

  test('TS-08 le cookie de session est HttpOnly et SameSite=Strict', async () => {
    await request(app).post('/api/auth/register').send(VALID_USER);
    const res = await request(app).post('/api/auth/login').send({ email: VALID_USER.email, password: VALID_USER.password });
    const cookie = res.headers['set-cookie'].join(';');
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
  });

  test('TS-09 fixation de session : l’identifiant de session change à la connexion', async () => {
    await request(app).post('/api/auth/register').send(VALID_USER);
    const agent = request.agent(app);
    // Première connexion : obtention d'un premier cookie
    const r1 = await agent.post('/api/auth/login').send({ email: VALID_USER.email, password: VALID_USER.password });
    const r2 = await agent.post('/api/auth/login').send({ email: VALID_USER.email, password: VALID_USER.password });
    const sid = (r) => r.headers['set-cookie'][0].split(';')[0];
    expect(sid(r1)).not.toBe(sid(r2));
  });

  test('TS-10 limitation du nombre de tentatives de connexion (anti brute-force) → 429', async () => {
    const { app: limited } = buildApp({ loginRateLimit: 5 });
    await request(limited).post('/api/auth/register').send(VALID_USER);
    const statuses = [];
    for (let i = 0; i < 7; i++) {
      const r = await request(limited).post('/api/auth/login').send({ email: VALID_USER.email, password: `Faux${i}xxxX1` });
      statuses.push(r.status);
    }
    expect(statuses.slice(0, 5)).toEqual([401, 401, 401, 401, 401]);
    expect(statuses.slice(5)).toEqual([429, 429]);
  });

  test('TS-11 en-têtes de sécurité HTTP présents (CSP, X-Frame, nosniff) et X-Powered-By masqué', async () => {
    const res = await request(app).get('/');
    expect(res.headers['content-security-policy']).toMatch(/default-src 'self'/);
    expect(res.headers['content-security-policy']).toMatch(/frame-ancestors 'none'/);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  test('TS-12 CSRF : une requête POST envoyée comme formulaire HTML est rejetée (415)', async () => {
    const agent = await loggedAgent(app);
    const res = await agent
      .post('/api/bookings')
      .type('form')
      .send('roomId=1&date=2026-06-02&startTime=10:00&endTime=11:00');
    expect(res.status).toBe(415);
    expect(db.prepare('SELECT COUNT(*) AS n FROM bookings').get().n).toBe(0);
  });

  test('TS-13 robustesse : JSON malformé ou trop volumineux → 400/413 sans fuite de pile d’appels', async () => {
    const bad = await request(app).post('/api/auth/register').set('Content-Type', 'application/json').send('{"email":');
    expect(bad.status).toBe(400);
    expect(bad.text).not.toMatch(/at .*\.js/);
    const big = await request(app)
      .post('/api/auth/register')
      .send({ username: 'x'.repeat(20000), email: 'a@b.fr', password: 'Secret123' });
    expect(big.status).toBe(413);
  });

  test('TS-14 types inattendus (tableau/objet au lieu de chaîne) → 400 et non 500', async () => {
    const r1 = await request(app).post('/api/auth/register').send({ username: ['alice'], email: { $ne: '' }, password: 1 });
    const r2 = await request(app).post('/api/auth/login').send({ email: { $gt: '' }, password: { $gt: '' } });
    expect(r1.status).toBe(400);
    expect(r2.status).toBe(400);
  });

  test('TS-15 manipulation de paramètres : identifiant de réservation non numérique → 400', async () => {
    const agent = await loggedAgent(app);
    await agent.delete('/api/bookings/1%20OR%201=1').expect(400);
    await agent.post('/api/bookings').send(slot({ roomId: '1; DROP TABLE bookings' })).expect(400);
  });
});
