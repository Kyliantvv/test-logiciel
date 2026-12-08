'use strict';

const request = require('supertest');
const { createApp } = require('../src/app');
const { createDatabase } = require('../src/db');

// Horloge figée : tous les tests se déroulent le 1er juin 2026 à 08:00 (heure locale).
const FIXED_NOW = new Date('2026-06-01T08:00:00');
const FUTURE_DATE = '2026-06-02';
const PAST_DATE = '2026-05-20';

const VALID_USER = { username: 'alice', email: 'alice@example.com', password: 'Secret123' };

function buildApp(overrides = {}) {
  const db = createDatabase(':memory:');
  const app = createApp({
    db,
    bcryptRounds: 4, // coût réduit pour accélérer les tests (10 en production)
    sessionSecret: 'test-secret',
    loginRateLimit: 1000,
    now: () => FIXED_NOW,
    ...overrides,
  });
  return { app, db };
}

/** Crée un compte, se connecte et renvoie un agent supertest qui conserve le cookie de session. */
async function loggedAgent(app, user = VALID_USER) {
  const agent = request.agent(app);
  await agent.post('/api/auth/register').send(user).expect(201);
  await agent.post('/api/auth/login').send({ email: user.email, password: user.password }).expect(200);
  return agent;
}

function slot(overrides = {}) {
  return { roomId: 1, date: FUTURE_DATE, startTime: '10:00', endTime: '11:00', ...overrides };
}

module.exports = { buildApp, loggedAgent, slot, request, FIXED_NOW, FUTURE_DATE, PAST_DATE, VALID_USER };
