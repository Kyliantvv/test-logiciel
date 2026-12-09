# Fiche de tests – EasyBooking

| | |
|---|---|
| **Campagne** | Campagne n°1 + non-régression après correction de ANO-01 |
| **Date d’exécution** | Décembre 2026 |
| **Auteurs** | Victor Duwat, Kylian Guillermier |
| **Dépôt Git** | https://github.com/Kyliantvv/test-logiciel |
| **Environnement** | macOS, Node.js 26.8.1, Google Chrome (voir Plan de test § 5) ; campagne rejouée sous Windows 11, Node.js 24.19.0, Chromium de Playwright après correction des scripts npm : 79/79 Jest et 12/12 E2E réussis |
| **Preuves d’exécution** | [`exports/jest-execution.txt`](exports/jest-execution.txt) (Jest, sortie détaillée + couverture) · [`exports/e2e-execution.txt`](exports/e2e-execution.txt) (Playwright) · captures dans [`captures/`](captures/) |
| **Rapports HTML** (générés par `npm run test:coverage` / `npm run test:e2e`) | `reports/jest/rapport-tests.html` · `reports/coverage/index.html` · `reports/e2e/index.html` |

## Synthèse

| Type | Cas | Exécutions | Réussis | Échoués |
|---|---|---|---|---|
| Unitaires (TU) | 33 | 37 | 37 | 0 |
| Intégration (TI) | 16 | 16 | 16 | 0 |
| Sécurité (TS) | 15 | 15 | 15 | 0 |
| Performance (TP) | 11 | 11 | 11 | 0 |
| E2E (interface) | 12 | 12 | 12 | 0 |
| **Total** | **87** | **91** | **91** | **0** |

> TU-02 est un test paramétré (`test.each`) exécuté sur 5 adresses invalides, d’où 37 exécutions pour 33 cas unitaires.

Légende du statut : ✅ réussi · ❌ échoué · 🔁 échoué puis réussi après correction (voir § Anomalies).

---

## 1. Tests unitaires – `tests/unit/`

Fichiers : `validators.test.js` (TU-01 à TU-22), `services.test.js` (TU-23 à TU-33).

| ID | Cas testé | Donnée d’entrée | Résultat attendu | Résultat obtenu | Statut |
|---|---|---|---|---|---|
| TU-01 | E-mail valide | `jean.dupont@ecole.fr` | Aucune erreur | Aucune erreur | ✅ |
| TU-02 | E-mail au format invalide (×5) | `jean.dupont`, `jean@`, `@ecole.fr`, `jean@ecole`, `jean dupont@ecole.fr` | Erreur « format invalide » | Erreur renvoyée pour les 5 | ✅ |
| TU-03 | E-mail vide ou absent | `''`, `undefined` | Erreur « obligatoire » | Erreur renvoyée | ✅ |
| TU-04 | Mot de passe conforme | `Secret123` | Aucune erreur | Aucune erreur | ✅ |
| TU-05 | Mot de passe trop court (valeur limite 7) | `Abc1234` | Erreur « au moins 8 caractères » | Erreur renvoyée | ✅ |
| TU-06 | Mot de passe de exactement 8 caractères (limite) | `Abcde123` | Accepté | Accepté | ✅ |
| TU-07 | Mot de passe sans majuscule / minuscule / chiffre | `secret123`, `SECRET123`, `SecretSecret` | Erreur explicite | Erreur renvoyée | ✅ |
| TU-08 | Mot de passe > 72 caractères (limite bcrypt) | `Aa1` + 70 × `x` (73 car.) | Erreur | Erreur renvoyée | ✅ |
| TU-09 | Nom d’utilisateur valide | `jean_dupont.42` | Aucune erreur | Aucune erreur | ✅ |
| TU-10 | Nom d’utilisateur trop court ou caractères spéciaux | `ab`, `<script>`, `jean dupont` | Erreur | Erreur renvoyée | ✅ |
| TU-11 | Créneau futur valide | 02/06/2026 10:00-11:30 | Valide | Valide | ✅ |
| TU-12 | Date inexistante | 31/02/2026 | Erreur « date invalide » | Erreur renvoyée | ✅ |
| TU-13 | Fin ≤ début | 10:00-10:00, 10:00-09:00 | Erreur | Erreur renvoyée | ✅ |
| TU-14 | Hors heures d’ouverture | 07:30-09:00, 19:00-20:30 | Erreur « 08:00-20:00 » | Erreur renvoyée | ✅ |
| TU-15 | Bornes d’ouverture exactes | 08:00-09:00, 19:00-20:00 | Valide | Valide | ✅ |
| TU-16 | Durée > 4 h (limite 4 h) | 09:00-13:30 ; 09:00-13:00 | Erreur « 4 heures » ; 4 h pile acceptée | Conforme | ✅ |
| TU-17 | Heure hors pas de 30 min | 10:15-11:00 | Erreur | Erreur renvoyée | ✅ |
| TU-18 | Créneau dans le passé | 20/05/2026 | Erreur « passé » | Erreur renvoyée | ✅ |
| TU-19 | Format d’heure invalide | `25:00`, `10h` | Erreur | Erreur renvoyée | ✅ |
| TU-20 | Conversion `timeToMinutes` | `00:00`, `13:30` | 0, 810 | 0, 810 | ✅ |
| TU-21 | Détection de chevauchement | [10:00-11:00[ vs [10:30-11:30[ ; inclusion | `true` | `true` | ✅ |
| TU-22 | Créneaux bout à bout | [10:00-11:00[ vs [11:00-12:00[ | `false` | `false` | ✅ |
| TU-23 | Jeu de données initial des chambres | base neuve | 6 chambres | 6 chambres | ✅ |
| TU-24 | Inscription : e-mail normalisé, hash non exposé | `Alice@Example.COM` | `alice@example.com`, pas de champ hash | Conforme | ✅ |
| TU-25 | Mot de passe stocké haché bcrypt | `Secret123` | Hash `$2…`, ≠ mot de passe | Conforme | ✅ |
| TU-26 | E-mail déjà utilisé | 2ᵉ inscription même e-mail | `AppError` 409 | 409 | ✅ |
| TU-27 | Connexion valide | identifiants corrects | Utilisateur renvoyé | Conforme | ✅ |
| TU-28 | Connexion invalide | mauvais mot de passe | `AppError` 401 | 401 | ✅ |
| TU-29 | Filtre capacité minimale | `minCapacity=10` | Chambres ≥ 10 places | Conforme | ✅ |
| TU-30 | Filtre équipement insensible à la casse | `visioconférence` | Émeraude, Saphir, Onyx | Conforme | ✅ |
| TU-31 | Chambre occupée après réservation | réservation 10:00-11:00 | 10:30-11:30 occupé, 11:00-12:00 libre | Conforme | ✅ |
| TU-32 | Annulation libère le créneau | annulation | `isRoomFree` = `true` | `true` | ✅ |
| TU-33 | Chambre désactivée non réservable | `is_active = 0` (chambre 2) | 409, `available=false` | Conforme | ✅ |

## 2. Tests d’intégration – `tests/integration/api.test.js`

Chaîne complète HTTP → Express → services → SQLite (Supertest, base en mémoire).

| ID | Cas testé | Résultat attendu | Résultat obtenu | Statut |
|---|---|---|---|---|
| TI-01 | `POST /api/auth/register` crée un compte | 201 + message de succès | 201, « Compte créé avec succès. » | ✅ |
| TI-02 | Inscription avec un e-mail déjà utilisé | 409 + message explicite | 409, « Cette adresse e-mail est déjà utilisée. » | ✅ |
| TI-03 | Inscription avec e-mail mal formé ou mot de passe faible | 400 | 400 | ✅ |
| TI-04 | Connexion valide puis `/api/auth/me` | 200, session ouverte, utilisateur renvoyé | Conforme | ✅ |
| TI-05 | Connexion avec mauvais mot de passe | 401 | 401 | ✅ |
| TI-06 | Session persistante puis détruite à la déconnexion | `/me` 200 puis 401 après logout | Conforme | ✅ |
| TI-07 | `GET /api/rooms` | Liste avec nom, capacité, équipements, disponibilité | Conforme (6 chambres) | ✅ |
| TI-08 | Filtres combinés capacité + équipement | Seules les chambres conformes | Conforme | ✅ |
| TI-09 | Disponibilité sur un créneau | `available=false` pour la chambre réservée | Conforme | ✅ |
| TI-10 | `GET /api/rooms/:id/schedule` | Créneaux occupés de la journée | Conforme | ✅ |
| TI-11 | Chambre inexistante | 404 | 404 | ✅ |
| TI-12 | Réservation d’un créneau libre | 201 puis visible dans `/api/bookings` | Conforme (Salle Azur) | 🔁 (erreur dans le test, corrigée) |
| TI-13 | Double réservation du même créneau par 2 utilisateurs | 2ᵉ requête : 409 | 409 | ✅ |
| TI-14 | Annulation | statut `cancelled`, créneau de nouveau réservable | Conforme | ✅ |
| TI-15 | Historique passé / à venir | Champ `isPast` correct | Conforme | ✅ |
| TI-16 | Interface servie sur `/`, route API inconnue | HTML 200 ; 404 JSON | Conforme | ✅ |

## 3. Tests de sécurité – `tests/security/security.test.js`

| ID | Menace (OWASP) | Scénario | Résultat attendu | Résultat obtenu | Statut |
|---|---|---|---|---|---|
| TS-01 | A01 Contrôle d’accès | Les 7 routes protégées appelées sans session | 401 | 401 sur les 7 routes | ✅ |
| TS-02 | A03 Injection | 3 charges utiles (`' OR '1'='1`, `alice@example.com' --`, `' OR 1=1; --`) dans le login | 401, pas de contournement | 401 pour les 3 | ✅ |
| TS-03 | A03 Injection | `x'; DROP TABLE rooms; --` dans `equipment`, `' OR '1'='1` dans `date` | 200 sans effet ; 400 ; base intacte | 200 / 400, 6 chambres toujours présentes | ✅ |
| TS-04 | A03 XSS | Nom d’utilisateur `<img src=x onerror=alert(1)>` | Refusé (400) | 400 | ✅ |
| TS-05 | A02 Données sensibles | Lecture de la base + réponse de `/api/auth/me` | Hash bcrypt en base, ni hash ni mot de passe dans l’API | Conforme | ✅ |
| TS-06 | A07 Authentification | E-mail inconnu vs mauvais mot de passe | Même code, même corps de réponse | Réponses identiques (401) | ✅ |
| TS-07 | A01 IDOR | Bob liste / annule la réservation d’Alice | Liste de Bob vide ; 404 à l’annulation ; réservation d’Alice intacte | Conforme | ✅ |
| TS-08 | A07 Session | Attributs du cookie | `HttpOnly`, `SameSite=Strict` | Conforme | ✅ |
| TS-09 | A07 Fixation de session | Cookie de session de deux connexions successives du même navigateur | Identifiant régénéré | Différent | ✅ |
| TS-10 | A07 Brute-force | 7 tentatives échouées, limite configurée à 5 | 5 × 401 puis 2 × 429 | Conforme | ✅ |
| TS-11 | A05 Configuration | En-têtes HTTP de `/` | CSP (`default-src 'self'`, `frame-ancestors 'none'`), `X-Frame-Options`, `nosniff`, pas de `X-Powered-By` | Conforme | ✅ |
| TS-12 | A01 CSRF | `POST /api/bookings` envoyé en `application/x-www-form-urlencoded` (connecté) | 415, aucune réservation créée | 415, 0 réservation | ✅ |
| TS-13 | A05 Robustesse | JSON malformé ; nom d’utilisateur de 20 000 caractères | 400 ; 413 ; pas de pile d’appels | Conforme | ✅ |
| TS-14 | A03 Type confusion | Tableau / objet (`{ "$ne": "" }`) à la place d’une chaîne, à l’inscription et au login | 400 (pas 500) | 400 | ✅ |
| TS-15 | A01 Manipulation de paramètres | `DELETE /api/bookings/1 OR 1=1` ; `roomId: "1; DROP TABLE bookings"` | 400 | 400 | ✅ |

## 4. Tests de performance – `tests/performance/performance.test.js`

Mesures réelles de la campagne (extraites de [`exports/jest-execution.txt`](exports/jest-execution.txt)).

| ID | Scénario | Seuil | Mesure | Statut |
|---|---|---|---|---|
| TP-01 | `GET /api/health`, moyenne sur 50 requêtes | < 50 ms | 1,12 ms | ✅ |
| TP-02 | `GET /api/rooms`, p95 sur 100 requêtes | < 100 ms | 0,72 ms | ✅ |
| TP-03 | Création de 50 réservations, moyenne | < 100 ms | 0,79 ms | ✅ |
| TP-04 | Calcul de disponibilité avec 10 000 réservations en base | < 150 ms | 1,38 ms | ✅ |
| TP-05 | Historique d’un utilisateur ayant 500 réservations | < 200 ms | 2,45 ms | ✅ |
| TP-06 | 50 requêtes simultanées sur `/api/rooms` | < 2 s | 17,18 ms | ✅ |
| TP-07 | 20 réservations simultanées du même créneau | Exactement 1 × 201 et 19 × 409 | 1 × 201, 19 × 409 | ✅ |
| TP-08 | Coût bcrypt (10 tours, production) | entre 10 ms et 1 s | 68,79 ms | ✅ |
| TP-09 | Charge Autocannon sur `/api/health` (10 connexions, 3 s) | > 500 req/s, 0 erreur | 13 614 req/s, p99 1 ms, 0 erreur | ✅ |
| TP-10 | Charge Autocannon sur `/api/rooms` authentifié (10 connexions, 3 s) | p99 < 200 ms | 8 465 req/s, p99 2 ms | ✅ |
| TP-11 | Fuite mémoire : croissance du tas après 1 000 requêtes | < 50 Mo | 12,8 Mo | ✅ |

## 5. Tests de bout en bout (E2E) – `tests/e2e/parcours.spec.js`

Exécutés dans Google Chrome contre le vrai serveur. Chaque cas produit une capture d’écran.

| ID | Parcours | Résultat attendu | Résultat obtenu | Capture | Statut |
|---|---|---|---|---|---|
| E2E-01 | Page d’accueil | Formulaires de connexion et d’inscription visibles | Conforme | ![](captures/E2E-01-accueil.png) | ✅ |
| E2E-02 | Inscription avec e-mail invalide puis mot de passe trop court | Messages d’erreur correspondants | Conforme | ![](captures/E2E-02-inscription-invalide.png) | ✅ |
| E2E-03 | Inscription réussie | « Compte créé avec succès » | Conforme | ![](captures/E2E-03-inscription-ok.png) | ✅ |
| E2E-04 | Inscription avec e-mail déjà utilisé | « … déjà utilisée » | Conforme | ![](captures/E2E-04-email-deja-utilise.png) | ✅ |
| E2E-05 | Connexion avec mauvais mot de passe | « Identifiants incorrects. » | Conforme | ![](captures/E2E-05-connexion-refusee.png) | ✅ |
| E2E-06 | Connexion réussie | 6 cartes de chambres, nom de l’utilisateur affiché | 12 cartes à la 1ʳᵉ exécution, 6 après correction | ![](captures/E2E-06-liste-chambres.png) | 🔁 ANO-01 |
| E2E-07 | Filtres capacité ≥ 8 + Visioconférence | 3 cartes | 3 cartes | ![](captures/E2E-07-filtres.png) | ✅ |
| E2E-08 | Réservation avec fenêtre de confirmation | Dialogue, « Réservation confirmée. », chambre « Indisponible » | Conforme | ![](captures/E2E-08a-confirmation.png) ![](captures/E2E-08b-reservation-confirmee.png) | ✅ |
| E2E-09 | Refus de la confirmation | Aucune réservation créée | Conforme | ![](captures/E2E-09-confirmation-refusee.png) | ✅ |
| E2E-10 | « Mes réservations » | Chambre, date, créneau affichés | Salle Azur, 14:00 – 15:30 | ![](captures/E2E-10-mes-reservations.png) | ✅ |
| E2E-11 | Annulation | « Réservation annulée. », ligne « Annulée » dans l’historique | Conforme | ![](captures/E2E-11-annulation.png) | ✅ |
| E2E-12 | Session au rechargement puis déconnexion | Session conservée ; après logout, pages protégées inaccessibles | Conforme | ![](captures/E2E-12-deconnexion.png) | ✅ |

---

## 6. Anomalies

### ANO-01 – Chambres affichées en double après la connexion

| | |
|---|---|
| **Détectée par** | E2E-06 (campagne n°1) |
| **Gravité** | Majeure (résultat faux affiché à l’utilisateur) |
| **Composant** | `public/app.js` – gestionnaire du formulaire de connexion |
| **Constat** | Après la connexion, la liste affichait **12 cartes au lieu de 6** : chaque chambre apparaissait deux fois. |
| **Cause** | Le gestionnaire de connexion modifiait `location.hash` (ce qui déclenche l’événement `hashchange` → `route()` → `loadRooms()`) **et** appelait `route()` directement. Deux appels concurrents à `/api/rooms` vidaient la liste puis y ajoutaient chacun leurs 6 cartes. |
| **Correction** | 1) `route()` n’est appelé directement que si le hash vaut déjà `#/rooms` ; sinon on laisse `hashchange` faire le travail. 2) `loadRooms()` porte un compteur de requête : seule la réponse la plus récente est affichée, et la liste est vidée juste avant l’affichage. |
| **Vérification** | E2E-06 réussi (6 cartes) ; campagne complète E2E rejouée : 12/12. |
| **Statut** | Corrigée, vérifiée |

### Erreurs dans les tests (pas des défauts de l’application)

| Réf. | Test | Constat | Action |
|---|---|---|---|
| ERR-T1 | TI-12 | Le test attendait « Salle Rubis » pour `roomId: 1`, alors que la chambre n°1 est « Salle Azur ». | Oracle du test corrigé. |
| ERR-T2 | TU-15 | Le test considérait un créneau à 08:00 le lendemain comme « passé ». L’application avait raison (créneau futur valide). | Oracle du test corrigé : la borne 08:00 doit être acceptée. |

## 7. Couverture de code (Jest)

| Fichier | Instructions | Branches | Fonctions | Lignes |
|---|---|---|---|---|
| **Total `src/`** | **94,57 %** | **83,33 %** | **98,07 %** | **97,64 %** |

Détail par fichier : voir la fin de [`exports/jest-execution.txt`](exports/jest-execution.txt) ou `reports/coverage/index.html`.
