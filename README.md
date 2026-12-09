# EasyBooking

[![Tests](https://github.com/Kyliantvv/test-logiciel/actions/workflows/tests.yml/badge.svg)](https://github.com/Kyliantvv/test-logiciel/actions/workflows/tests.yml)

Mini application web de réservation de chambres (projet M1 – Test logiciel), avec sa campagne de tests automatisés : unitaires, intégration, sécurité, performance et bout en bout.

**Auteurs :** Victor Duwat, Kylian Guillermier

**Dépôt Git :** https://github.com/Kyliantvv/test-logiciel

## Livrables

| Livrable | Emplacement |
|---|---|
| Plan de test complet | [docs/PLAN_DE_TEST.md](docs/PLAN_DE_TEST.md) |
| Fiche de tests (captures + exports d’exécution) | [docs/FICHE_DE_TESTS.md](docs/FICHE_DE_TESTS.md), [docs/captures/](docs/captures/), [docs/exports/](docs/exports/) |
| Code des tests automatisés | [tests/](tests/) |
| Rapport de synthèse qualité | [docs/RAPPORT_QUALITE.md](docs/RAPPORT_QUALITE.md) |
| Documentation de l’API | [docs/API.md](docs/API.md) |
| Lien Git du projet | https://github.com/Kyliantvv/test-logiciel |

## Prérequis

- Node.js **22.5 ou plus récent** (l’application utilise le module intégré `node:sqlite`)
- Google Chrome, pour les tests E2E (ou Chromium de Playwright : voir plus bas)

## Installation et lancement

```bash
git clone https://github.com/Kyliantvv/test-logiciel.git
cd test-logiciel
npm install
npm start
```

Ouvrir ensuite http://localhost:3000, créer un compte, se connecter et réserver une chambre.

| Variable d’environnement | Défaut | Rôle |
|---|---|---|
| `PORT` | `3000` | Port HTTP |
| `DB_FILE` | `easybooking.db` | Fichier SQLite |
| `SESSION_SECRET` | aléatoire à chaque démarrage | Secret de signature des cookies de session |
| `LOGIN_RATE_LIMIT` | `10` | Tentatives de connexion par 15 min et par IP |

## Tests

Les tests sont relancés automatiquement par GitHub Actions ([`.github/workflows/tests.yml`](.github/workflows/tests.yml)) à chaque push sur `main` et à chaque pull request : les 79 tests Jest avec couverture sous Ubuntu et sous Windows, puis les 12 tests E2E dans Google Chrome. Les rapports HTML et les captures sont joints à chaque exécution (onglet **Actions**, section *Artifacts*).

| Commande | Contenu |
|---|---|
| `npm test` | Unitaires, intégration, sécurité et performance (79 tests Jest) |
| `npm run test:unit` | Tests unitaires (TU-01 à TU-33) |
| `npm run test:integration` | Tests d’intégration API + base (TI-01 à TI-16) |
| `npm run test:security` | Tests de sécurité (TS-01 à TS-15) |
| `npm run test:performance` | Tests de performance et de charge (TP-01 à TP-11) |
| `npm run test:coverage` | Tous les tests Jest + couverture (`reports/coverage/index.html`) et rapport HTML (`reports/jest/rapport-tests.html`) |
| `npm run test:e2e` | Parcours dans Google Chrome (E2E-01 à E2E-12), captures dans `docs/captures/`, rapport dans `reports/e2e/` |
| `npm run test:all` | Tout ce qui précède |

Sans Google Chrome installé, utiliser le Chromium de Playwright :

```bash
npx playwright install chromium
```

```bash
PW_CHANNEL= npm run test:e2e
```

## Structure

```
src/
  app.js          Application Express (routes /api, sécurité, sessions)
  services.js     Logique métier (comptes, chambres, réservations)
  validators.js   Règles de validation (e-mail, mot de passe, créneaux)
  db.js           Schéma SQLite et chambres de démonstration
  server.js       Point d’entrée
public/           Interface web (HTML/CSS/JS sans framework)
tests/
  unit/           Tests unitaires
  integration/    Tests d’intégration (Supertest)
  security/       Tests de sécurité
  performance/    Tests de performance (Autocannon)
  e2e/            Tests de bout en bout (Playwright)
  helpers.js      Fabrique d’application de test (base en mémoire, horloge figée)
docs/             Plan de test, fiche de tests, rapport qualité, API, captures, exports
```
