'use strict';

const autocannon = require('autocannon');
const { buildApp, loggedAgent, slot, request, FUTURE_DATE } = require('../helpers');
const { createApp } = require('../../src/app');
const { createDatabase } = require('../../src/db');

jest.setTimeout(60000);

/** Mesure la durée d'une fonction asynchrone en millisecondes. */
async function timeIt(fn) {
  const t0 = process.hrtime.bigint();
  const result = await fn();
  return { ms: Number(process.hrtime.bigint() - t0) / 1e6, result };
}

function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];
}

/** Remplit la base avec N réservations réparties sur plusieurs jours et chambres. */
function seedBookings(db, n) {
  db.prepare("INSERT INTO users (username, email, password_hash) VALUES ('seed', 'seed@example.com', 'x')").run();
  const ins = db.prepare('INSERT INTO bookings (user_id, room_id, date, start_time, end_time) VALUES (1, ?, ?, ?, ?)');
  db.exec('BEGIN');
  for (let i = 0; i < n; i++) {
    const day = String(1 + (i % 28)).padStart(2, '0');
    const month = String(7 + Math.floor(i / (28 * 24)) % 5).padStart(2, '0');
    const hour = 8 + (i % 12);
    ins.run(1 + (i % 6), `2026-${month}-${day}`, `${String(hour).padStart(2, '0')}:00`, `${String(hour).padStart(2, '0')}:30`);
  }
  db.exec('COMMIT');
}

describe('TP – Tests de performance', () => {
  // Les seuils sont volontairement larges pour rester stables sur une machine d'étudiant / en CI.
  const results = {};
  afterAll(() => {
    // Résumé affiché dans l'export d'exécution
    console.log('Mesures de performance :\n' + JSON.stringify(results, null, 2));
  });

  test('TP-01 temps de réponse de GET /api/health < 50 ms (moyenne sur 50 appels)', async () => {
    const { app } = buildApp();
    const times = [];
    for (let i = 0; i < 50; i++) times.push((await timeIt(() => request(app).get('/api/health'))).ms);
    const avg = times.reduce((a, b) => a + b, 0) / times.length;
    results['TP-01 moyenne health (ms)'] = +avg.toFixed(2);
    expect(avg).toBeLessThan(50);
  });

  test('TP-02 GET /api/rooms : p95 < 100 ms sur 100 requêtes', async () => {
    const { app } = buildApp();
    const agent = await loggedAgent(app);
    const times = [];
    for (let i = 0; i < 100; i++) times.push((await timeIt(() => agent.get('/api/rooms'))).ms);
    results['TP-02 p95 rooms (ms)'] = +percentile(times, 95).toFixed(2);
    expect(percentile(times, 95)).toBeLessThan(100);
  });

  test('TP-03 création de réservation < 100 ms en moyenne (50 réservations successives)', async () => {
    const { app } = buildApp();
    const agent = await loggedAgent(app);
    const times = [];
    for (let i = 0; i < 50; i++) {
      const day = String(2 + Math.floor(i / 12)).padStart(2, '0');
      const h = String(8 + (i % 12)).padStart(2, '0');
      const { ms, result } = await timeIt(() =>
        agent.post('/api/bookings').send(slot({ date: `2026-06-${day}`, startTime: `${h}:00`, endTime: `${h}:30` }))
      );
      expect(result.status).toBe(201);
      times.push(ms);
    }
    const avg = times.reduce((a, b) => a + b, 0) / times.length;
    results['TP-03 moyenne création réservation (ms)'] = +avg.toFixed(2);
    expect(avg).toBeLessThan(100);
  });

  test('TP-04 vérification de disponibilité avec 10 000 réservations en base < 150 ms', async () => {
    const { app, db } = buildApp();
    seedBookings(db, 10000);
    const agent = await loggedAgent(app);
    const { ms, result } = await timeIt(() =>
      agent.get('/api/rooms').query({ date: '2026-07-15', startTime: '10:00', endTime: '11:00' })
    );
    expect(result.status).toBe(200);
    results['TP-04 dispo avec 10k réservations (ms)'] = +ms.toFixed(2);
    expect(ms).toBeLessThan(150);
  });

  test('TP-05 historique d’un utilisateur ayant 500 réservations < 200 ms', async () => {
    const { app, db } = buildApp();
    const agent = await loggedAgent(app);
    const ins = db.prepare("INSERT INTO bookings (user_id, room_id, date, start_time, end_time) VALUES (1, ?, ?, '10:00', '11:00')");
    for (let i = 0; i < 500; i++) ins.run(1 + (i % 6), `2027-01-${String(1 + (i % 28)).padStart(2, '0')}`);
    const { ms, result } = await timeIt(() => agent.get('/api/bookings'));
    expect(result.body.bookings).toHaveLength(500);
    results['TP-05 historique 500 réservations (ms)'] = +ms.toFixed(2);
    expect(ms).toBeLessThan(200);
  });

  test('TP-06 charge : 50 requêtes GET /api/rooms simultanées, toutes en 200, en < 2 s', async () => {
    const { app } = buildApp();
    const agent = await loggedAgent(app);
    const { ms, result } = await timeIt(() => Promise.all(Array.from({ length: 50 }, () => agent.get('/api/rooms'))));
    result.forEach((r) => expect(r.status).toBe(200));
    results['TP-06 50 requêtes simultanées (ms)'] = +ms.toFixed(2);
    expect(ms).toBeLessThan(2000);
  });

  test('TP-07 concurrence : 20 réservations simultanées du même créneau → exactement 1 succès', async () => {
    const { app, db } = buildApp();
    const agents = [];
    for (let i = 0; i < 20; i++) {
      agents.push(await loggedAgent(app, { username: `user${i}`, email: `user${i}@example.com`, password: 'Secret123' }));
    }
    const res = await Promise.all(agents.map((a) => a.post('/api/bookings').send(slot())));
    const codes = res.map((r) => r.status);
    expect(codes.filter((c) => c === 201)).toHaveLength(1);
    expect(codes.filter((c) => c === 409)).toHaveLength(19);
    expect(db.prepare("SELECT COUNT(*) AS n FROM bookings WHERE status='confirmed'").get().n).toBe(1);
  });

  test('TP-08 coût du hachage bcrypt en production (10 rounds) entre 10 ms et 1 s', async () => {
    const { app } = buildApp({ bcryptRounds: 10 });
    const { ms, result } = await timeIt(() =>
      request(app).post('/api/auth/register').send({ username: 'perf', email: 'perf@example.com', password: 'Secret123' })
    );
    expect(result.status).toBe(201);
    results['TP-08 inscription bcrypt 10 rounds (ms)'] = +ms.toFixed(2);
    // assez lent pour freiner une attaque par force brute, assez rapide pour l'utilisateur
    expect(ms).toBeGreaterThan(10);
    expect(ms).toBeLessThan(1000);
  });

  test('TP-09 débit (autocannon, 10 connexions, 3 s) sur /api/health > 500 req/s sans erreur', async () => {
    const app = createApp({ db: createDatabase(':memory:'), sessionSecret: 't' });
    const server = app.listen(0);
    const url = `http://127.0.0.1:${server.address().port}/api/health`;
    const out = await autocannon({ url, connections: 10, duration: 3 });
    server.close();
    results['TP-09 débit health (req/s)'] = out.requests.average;
    results['TP-09 latence p99 (ms)'] = out.latency.p99;
    expect(out.errors).toBe(0);
    expect(out.non2xx).toBe(0);
    expect(out.requests.average).toBeGreaterThan(500);
  });

  test('TP-10 débit authentifié (autocannon) sur /api/rooms : p99 < 200 ms', async () => {
    const { app } = buildApp();
    const server = app.listen(0);
    const base = `http://127.0.0.1:${server.address().port}`;
    await request(base).post('/api/auth/register').send({ username: 'load', email: 'load@example.com', password: 'Secret123' });
    const login = await request(base).post('/api/auth/login').send({ email: 'load@example.com', password: 'Secret123' });
    const cookie = login.headers['set-cookie'][0].split(';')[0];
    const out = await autocannon({ url: `${base}/api/rooms`, connections: 10, duration: 3, headers: { cookie } });
    server.close();
    results['TP-10 débit rooms (req/s)'] = out.requests.average;
    results['TP-10 latence p99 rooms (ms)'] = out.latency.p99;
    expect(out.non2xx).toBe(0);
    expect(out.latency.p99).toBeLessThan(200);
  });

  test('TP-11 pas de fuite mémoire notable après 1 000 requêtes (< 50 Mo de croissance du tas)', async () => {
    const { app } = buildApp();
    const agent = await loggedAgent(app);
    const before = process.memoryUsage().heapUsed;
    for (let i = 0; i < 1000; i++) await agent.get('/api/rooms').query({ date: FUTURE_DATE, startTime: '10:00', endTime: '11:00' });
    if (global.gc) global.gc();
    const growthMb = (process.memoryUsage().heapUsed - before) / 1024 / 1024;
    results['TP-11 croissance du tas (Mo)'] = +growthMb.toFixed(2);
    expect(growthMb).toBeLessThan(50);
  });
});
