'use strict';

const path = require('node:path');
const crypto = require('node:crypto');
const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const { createDatabase } = require('./db');
const { createServices, AppError } = require('./services');

/**
 * Fabrique l'application Express. Toutes les dépendances sont injectables
 * pour que les tests puissent utiliser une base en mémoire, une horloge figée, etc.
 */
function createApp(options = {}) {
  const {
    db = createDatabase(':memory:'),
    sessionSecret = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
    bcryptRounds = 10,
    loginRateLimit = 10, // tentatives de connexion par fenêtre de 15 min et par IP
    now,
    secureCookies = process.env.NODE_ENV === 'production',
  } = options;

  const services = createServices(db, { bcryptRounds, now });
  const app = express();
  app.disable('x-powered-by');
  app.locals.services = services;
  app.locals.db = db;

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'"],
          imgSrc: ["'self'", 'data:'],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
    })
  );
  app.use(express.json({ limit: '10kb' }));
  app.use(
    session({
      name: 'eb.sid',
      secret: sessionSecret,
      resave: false,
      saveUninitialized: false,
      cookie: { httpOnly: true, sameSite: 'strict', secure: secureCookies, maxAge: 1000 * 60 * 60 * 8 },
    })
  );

  // Protection CSRF simple : les requêtes qui modifient l'état doivent être en JSON
  // (un formulaire HTML d'un autre site ne peut pas envoyer application/json sans pré-vol CORS).
  app.use('/api', (req, res, next) => {
    if (['POST', 'PUT', 'PATCH'].includes(req.method) && !req.is('application/json')) {
      return res.status(415).json({ error: 'Content-Type application/json requis.' });
    }
    next();
  });

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: loginRateLimit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Trop de tentatives de connexion. Réessayez plus tard.' },
  });

  function requireAuth(req, res, next) {
    if (!req.session.userId) return res.status(401).json({ error: 'Authentification requise.' });
    next();
  }

  const api = express.Router();

  // ----- Authentification -----
  api.post('/auth/register', (req, res) => {
    const user = services.register(req.body);
    res.status(201).json({ message: 'Compte créé avec succès.', user });
  });

  api.post('/auth/login', loginLimiter, (req, res, next) => {
    const user = services.login(req.body);
    // Régénération de l'identifiant de session : protection contre la fixation de session.
    req.session.regenerate((err) => {
      if (err) return next(err);
      req.session.userId = user.id;
      res.json({ message: 'Connexion réussie.', user });
    });
  });

  api.post('/auth/logout', (req, res) => {
    req.session.destroy(() => {
      res.clearCookie('eb.sid');
      res.json({ message: 'Déconnexion réussie.' });
    });
  });

  api.get('/auth/me', requireAuth, (req, res) => {
    const user = services.getUser(req.session.userId);
    if (!user) return res.status(401).json({ error: 'Authentification requise.' });
    res.json({ user });
  });

  // ----- Chambres -----
  api.get('/rooms', requireAuth, (req, res) => {
    res.json({ rooms: services.listRooms(req.query) });
  });

  api.get('/rooms/:id', requireAuth, (req, res) => {
    const room = services.getRoom(Number(req.params.id));
    if (!room) throw new AppError(404, 'Chambre introuvable.');
    res.json({ room });
  });

  api.get('/rooms/:id/schedule', requireAuth, (req, res) => {
    res.json({ bookings: services.roomSchedule(Number(req.params.id), req.query.date) });
  });

  // ----- Réservations -----
  api.get('/bookings', requireAuth, (req, res) => {
    res.json({ bookings: services.listUserBookings(req.session.userId) });
  });

  api.post('/bookings', requireAuth, (req, res) => {
    const b = services.createBooking(req.session.userId, req.body);
    const { userId, ...booking } = b;
    res.status(201).json({ message: 'Réservation confirmée.', booking });
  });

  api.delete('/bookings/:id', requireAuth, (req, res) => {
    const booking = services.cancelBooking(req.session.userId, req.params.id);
    res.json({ message: 'Réservation annulée.', booking });
  });

  api.get('/health', (req, res) => res.json({ status: 'ok' }));

  app.use('/api', api);
  app.use('/api', (req, res) => res.status(404).json({ error: 'Ressource introuvable.' }));

  app.use(express.static(path.join(__dirname, '..', 'public')));

  // Gestion centralisée des erreurs : jamais de pile d'appels renvoyée au client.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof AppError) return res.status(err.status).json({ error: err.message });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON invalide.' });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Requête trop volumineuse.' });
    if (process.env.NODE_ENV !== 'test') console.error(err);
    res.status(500).json({ error: 'Erreur interne du serveur.' });
  });

  return app;
}

module.exports = { createApp };
