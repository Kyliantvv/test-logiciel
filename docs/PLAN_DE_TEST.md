# Plan de test – EasyBooking

| | |
|---|---|
| **Projet** | EasyBooking – application web de réservation de chambres |
| **Module** | Test logiciel – M1 DEV |
| **Version testée** | 1.0.0 |
| **Date** | Décembre 2026 |
| **Auteurs** | Victor Duwat, Kylian Guillermier |
| **Dépôt Git** | https://github.com/Kyliantvv/test-logiciel |
| **Référentiel** | Sujet « Projet M1 EasyBooking » (fonctions 1 à 5 + interface/API) |

---

## 1. Objectif

Vérifier que l’application EasyBooking répond aux exigences fonctionnelles du sujet (inscription, connexion, consultation des chambres, réservation d’un créneau, consultation et annulation des réservations), qu’elle est sûre face aux attaques web courantes et qu’elle tient des temps de réponse acceptables sous charge.

Le sujet impose au moins **4 types de tests** et **au moins 10 cas par type**. Ce plan en couvre **5** :

| Type | Préfixe | Nombre de cas | Outil |
|---|---|---|---|
| Tests unitaires | TU | 33 (37 exécutions) | Jest |
| Tests d’intégration (API + base) | TI | 16 | Jest + Supertest |
| Tests de sécurité | TS | 15 | Jest + Supertest |
| Tests de performance | TP | 11 | Jest + Autocannon |
| Tests de bout en bout (E2E, interface) | E2E | 12 | Playwright (Chrome) |
| **Total** | | **87 cas / 91 exécutions** | |

## 2. Périmètre

### 2.1 Dans le périmètre

| Réf. | Exigence (sujet) | Fonctionnalité de l’application |
|---|---|---|
| EX-01 | Formulaire d’inscription (nom d’utilisateur, e-mail, mot de passe) | `POST /api/auth/register`, formulaire « Créer un compte » |
| EX-02 | Validation du format d’e-mail et de la sécurité du mot de passe | `validateEmail`, `validatePassword` (8 car. min., majuscule, minuscule, chiffre) |
| EX-03 | Message de succès / message d’erreur (e-mail déjà utilisé) | Réponses 201 / 400 / 409 affichées dans le formulaire |
| EX-04 | Connexion par e-mail + mot de passe, message d’erreur si incorrect | `POST /api/auth/login` |
| EX-05 | Session conservée jusqu’à la déconnexion | Cookie de session `eb.sid`, `POST /api/auth/logout` |
| EX-06 | Base des chambres (nom, capacité, disponibilité) | Table `rooms` (6 chambres) |
| EX-07 | Affichage des chambres sous forme de cartes | Vue « Chambres » |
| EX-08 | Filtres (capacité, équipements) | Paramètres `minCapacity`, `equipment` |
| EX-09 | Choix d’une chambre, d’une date et d’un créneau | Filtres date / début / fin + bouton « Réserver » |
| EX-10 | Vérification de disponibilité sur le créneau | Détection de chevauchement, réponse 409 |
| EX-11 | Demande de confirmation | Boîte de dialogue « Confirmer la réservation » |
| EX-12 | Mise à jour de la disponibilité après confirmation | Chambre affichée « Indisponible sur ce créneau » |
| EX-13 | Historique des réservations passées et à venir (chambre, date, créneau) | Vue « Mes réservations » |
| EX-14 | Annulation d’une réservation | `DELETE /api/bookings/:id`, bouton « Annuler » |
| EX-15 | Documentation de l’API | `docs/API.md` |

### 2.2 Hors périmètre

- Compatibilité multi-navigateurs (seul Google Chrome est testé en E2E).
- Accessibilité (audit RGAA) et tests d’utilisabilité avec de vrais utilisateurs.
- Déploiement en production (HTTPS, reverse proxy, sauvegardes).
- Administration des chambres (pas d’interface d’administration dans le sujet).

## 3. Règles métier retenues

Le sujet laisse certaines règles ouvertes. Elles ont été fixées ainsi et servent d’oracle aux tests :

| Règle | Valeur |
|---|---|
| Nom d’utilisateur | 3 à 30 caractères, lettres, chiffres, `_ . -` |
| Mot de passe | 8 à 72 caractères, au moins 1 majuscule, 1 minuscule, 1 chiffre |
| Heures d’ouverture | 08:00 – 20:00 |
| Granularité des créneaux | 30 minutes |
| Durée maximale d’une réservation | 4 heures |
| Réservation dans le passé | interdite |
| Annulation | uniquement par le propriétaire, avant le début du créneau |
| Deux créneaux bout à bout (10:00-11:00 puis 11:00-12:00) | autorisés (pas de chevauchement) |

## 4. Stratégie de test

### 4.1 Niveaux et techniques

| Niveau | Ce qui est testé | Techniques de conception |
|---|---|---|
| **Unitaire** | Fonctions pures de `validators.js` et services de `services.js` sur une base SQLite en mémoire | Classes d’équivalence, valeurs limites (7/8 caractères, 08:00/20:00, 4 h), tables de décision (chevauchement) |
| **Intégration** | Chaîne complète HTTP → Express → services → SQLite, sans navigateur | Scénarios par exigence, codes HTTP attendus, état de la base après appel |
| **Sécurité** | Contrôle d’accès, injections, XSS, sessions, brute-force, en-têtes, CSRF, robustesse des entrées | Référentiel OWASP Top 10 (A01 contrôle d’accès, A03 injection, A05 configuration, A07 authentification) |
| **Performance** | Temps de réponse, volumétrie, charge, concurrence, mémoire | Mesure de latence (moyenne, p95, p99), tests de charge avec Autocannon, jeu de 10 000 réservations |
| **E2E** | Parcours utilisateur réels dans Chrome | Scénarios d’usage du sujet, capture d’écran à chaque étape |

### 4.2 Isolation et reproductibilité

- Chaque test Jest crée sa propre application avec une **base SQLite en mémoire** neuve : aucun test ne dépend d’un autre.
- L’horloge est **figée au 01/06/2026 08:00** par injection de dépendance (`now`), ce qui rend les tests de dates déterministes.
- Le coût bcrypt est réduit à 4 en test (10 en production, vérifié par TP-08).
- Les tests E2E démarrent le vrai serveur sur une base fichier supprimée avant chaque exécution.

### 4.3 Critères d’entrée

- Le code compile et le serveur démarre (`npm start`).
- Les dépendances sont installées (`npm install`).
- Node.js ≥ 22.5 (module `node:sqlite`) et Google Chrome installé pour l’E2E.

### 4.4 Critères de sortie (critères d’acceptation)

| Critère | Seuil |
|---|---|
| Taux de réussite des tests | 100 % |
| Anomalie bloquante ou majeure ouverte | 0 |
| Couverture de code (lignes) | ≥ 80 % |
| Couverture des exigences EX-01 à EX-15 | 100 % |
| Temps de réponse API (p95) | < 100 ms |
| Vulnérabilités connues dans les dépendances (`npm audit`) | 0 élevée/critique |

### 4.5 Classification des anomalies

| Gravité | Définition |
|---|---|
| Bloquante | Empêche un parcours principal (inscription, connexion, réservation) |
| Majeure | Résultat faux ou faille de sécurité exploitable |
| Mineure | Défaut d’affichage ou de confort sans perte de données |

## 5. Environnement de test

| Élément | Valeur |
|---|---|
| Système | macOS (Darwin 27) ; campagne rejouée sous Windows 11 |
| Runtime | Node.js 26.8.1 (macOS), Node.js 24.19.0 (Windows) |
| Framework web | Express 5 |
| Base de données | SQLite (`node:sqlite`) |
| Navigateur E2E | Google Chrome (canal `chrome` de Playwright) ; Chromium de Playwright sous Windows |
| Outils | Jest 30, Supertest, Playwright, Autocannon, jest-html-reporters |

## 6. Matrice de traçabilité exigences ↔ tests

| Exigence | Unitaires | Intégration | Sécurité | Perf. | E2E |
|---|---|---|---|---|---|
| EX-01 Inscription | TU-24, TU-25 | TI-01 | TS-04, TS-14 | TP-08 | E2E-03 |
| EX-02 Validation e-mail / mot de passe | TU-01 à TU-10 | TI-03 | TS-13 | | E2E-02 |
| EX-03 Messages succès / erreur | TU-26 | TI-01, TI-02 | | | E2E-03, E2E-04 |
| EX-04 Connexion | TU-27, TU-28 | TI-04, TI-05 | TS-02, TS-06, TS-10 | | E2E-05, E2E-06 |
| EX-05 Session | | TI-06 | TS-01, TS-08, TS-09 | TP-10 | E2E-12 |
| EX-06 Base des chambres | TU-23 | TI-07, TI-11 | TS-03 | TP-02 | |
| EX-07 Affichage en cartes | | TI-07, TI-16 | TS-11 | TP-06 | E2E-06 |
| EX-08 Filtres | TU-29, TU-30 | TI-08 | TS-03 | | E2E-07 |
| EX-09 Choix date / créneau | TU-11 à TU-19 | TI-12 | TS-15 | TP-03 | E2E-08 |
| EX-10 Vérification de disponibilité | TU-20 à TU-22, TU-31, TU-33 | TI-09, TI-10, TI-13 | | TP-04, TP-07 | E2E-08 |
| EX-11 Confirmation | | | TS-12 | | E2E-08, E2E-09 |
| EX-12 Mise à jour de la disponibilité | TU-31 | TI-09 | | | E2E-08 |
| EX-13 Historique | | TI-12, TI-15 | TS-07 | TP-05 | E2E-10 |
| EX-14 Annulation | TU-32 | TI-14, TI-15 | TS-07, TS-15 | | E2E-11 |
| EX-15 API documentée | | TI-16 | | TP-01, TP-09 | |

Toutes les exigences sont couvertes par au moins deux types de tests.

## 7. Planning

| Étape | Livrable |
|---|---|
| 1. Analyse du sujet, règles métier | Ce plan (§ 2 et 3) |
| 2. Développement de l’application | `src/`, `public/` |
| 3. Écriture des tests unitaires et d’intégration | `tests/unit`, `tests/integration` |
| 4. Écriture des tests de sécurité et de performance | `tests/security`, `tests/performance` |
| 5. Écriture des tests E2E | `tests/e2e` |
| 6. Campagne d’exécution, correction des anomalies, non-régression | `docs/FICHE_DE_TESTS.md`, `docs/exports/`, `docs/captures/` |
| 7. Bilan | `docs/RAPPORT_QUALITE.md` |

## 8. Risques

| Risque | Impact | Mesure |
|---|---|---|
| Double réservation d’un même créneau (accès concurrents) | Majeur | Vérification + insertion en transaction `BEGIN IMMEDIATE` ; TI-13, TP-07 |
| Vol de session ou de compte | Majeur | Cookie HttpOnly/SameSite, régénération de session, rate limiting ; TS-08 à TS-10 |
| Tests de dates instables selon le jour d’exécution | Moyen | Horloge injectée et figée |
| Seuils de performance dépendants de la machine | Faible | Seuils larges, mesures réelles consignées dans le rapport |

## 9. Commandes d’exécution

```bash
npm install
npm test                 # unitaires + intégration + sécurité + performance
npm run test:unit
npm run test:integration
npm run test:security
npm run test:performance
npm run test:coverage    # avec couverture de code (reports/coverage)
npm run test:e2e         # Playwright, captures dans docs/captures
```
