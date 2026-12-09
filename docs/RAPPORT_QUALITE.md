# Rapport de synthèse qualité – EasyBooking

| | |
|---|---|
| **Version évaluée** | 1.0.0 |
| **Date** | Décembre 2026 |
| **Auteurs** | Victor Duwat, Kylian Guillermier |
| **Dépôt Git** | https://github.com/Kyliantvv/test-logiciel |
| **Documents liés** | [Plan de test](PLAN_DE_TEST.md) · [Fiche de tests](FICHE_DE_TESTS.md) · [Documentation API](API.md) |

## 1. Résumé

L’application EasyBooking couvre les 5 fonctions demandées dans le sujet : inscription, connexion, liste des chambres avec filtres, réservation avec confirmation, et historique avec annulation. La campagne de test compte **87 cas répartis sur 5 types** (le sujet en demande 4, avec au moins 10 cas chacun). Les **91 exécutions réussissent toutes**.

La campagne a trouvé **1 anomalie réelle de l’application (ANO-01, majeure)**. Elle a été corrigée puis vérifiée. Deux erreurs dans les tests eux-mêmes ont aussi été corrigées. **Tous les critères de sortie du plan de test sont atteints** : l’application est jugée **apte à la livraison** pour le périmètre défini.

## 2. Indicateurs

### 2.1 Résultats par type de test

| Type | Exigence du sujet | Cas | Exécutions | Réussite |
|---|---|---|---|---|
| Unitaires | ≥ 10 | 33 | 37 | 100 % |
| Intégration | ≥ 10 | 16 | 16 | 100 % |
| Sécurité | ≥ 10 | 15 | 15 | 100 % |
| Performance | ≥ 10 | 11 | 11 | 100 % |
| E2E (interface, bonus) | – | 12 | 12 | 100 % |
| **Total** | | **87** | **91** | **100 %** |

Durée d’exécution : 8,1 s pour les 79 tests Jest (dont 6 s de tests de charge Autocannon) et 11,1 s pour les 12 tests E2E dans Chrome.

La campagne est aussi rejouée automatiquement par GitHub Actions ([`.github/workflows/tests.yml`](../.github/workflows/tests.yml)) à chaque push sur `main` : les 79 tests Jest avec couverture sous Ubuntu et sous Windows, et les 12 tests E2E dans Google Chrome. Les trois exécutions réussissent ; les rapports HTML et les captures sont joints à chaque exécution (onglet *Actions* du dépôt).

### 2.2 Couverture de code (`src/`, Jest)

| Fichier | Instructions | Branches | Fonctions | Lignes |
|---|---|---|---|---|
| `app.js` (routes HTTP) | 92,59 % | 60,71 % | 100 % | 95,77 % |
| `db.js` (schéma + données) | 100 % | 33,33 % | 100 % | 100 % |
| `services.js` (métier) | 94,17 % | 84,70 % | 96,15 % | 97,64 % |
| `validators.js` (règles) | 96,82 % | 93,75 % | 100 % | 100 % |
| **Total** | **94,57 %** | **83,33 %** | **98,07 %** | **97,64 %** |

- La logique métier (`services.js`, `validators.js`) est la mieux couverte, et c’est là que se trouvent les règles de réservation.
- Les branches de `db.js` ne sont pas toutes couvertes parce que les valeurs par défaut (nom de fichier de base, données de démonstration) ne servent qu’au vrai serveur. Le serveur, lui, est exercé par les tests E2E.
- Dans `app.js`, les branches non couvertes correspondent à l’erreur 500 générique et à l’option de cookie `secure` (production HTTPS).
- Le code de l’interface (`public/app.js`) n’entre pas dans la couverture Jest ; il est vérifié par les 12 tests E2E.

### 2.3 Couverture des exigences

Les 15 exigences EX-01 à EX-15 du sujet sont couvertes à **100 %**, chacune par au moins deux types de tests (matrice de traçabilité : [Plan de test § 6](PLAN_DE_TEST.md#6-matrice-de-traçabilité-exigences--tests)).

## 3. Performance

| Indicateur | Seuil | Mesuré | Marge |
|---|---|---|---|
| Temps moyen `GET /api/health` | 50 ms | 1,12 ms | ×45 |
| p95 `GET /api/rooms` | 100 ms | 0,72 ms | ×139 |
| Création d’une réservation (moyenne) | 100 ms | 0,79 ms | ×127 |
| Disponibilité avec 10 000 réservations | 150 ms | 1,38 ms | ×109 |
| Historique de 500 réservations | 200 ms | 2,45 ms | ×82 |
| 50 requêtes simultanées | 2 s | 17,18 ms | ×116 |
| Débit `/api/health` | > 500 req/s | 13 614 req/s (p99 1 ms) | ×27 |
| Débit `/api/rooms` authentifié | p99 < 200 ms | 8 465 req/s (p99 2 ms) | ×100 |
| Croissance mémoire sur 1 000 requêtes | < 50 Mo | 12,8 Mo | ×3,9 |
| Coût bcrypt (10 tours) | 10 ms – 1 s | 68,79 ms | dans la fourchette |

**Analyse**
- Les temps de réponse restent très bas même avec 10 000 réservations, grâce aux index SQLite sur `(room_id, date, status)` et `user_id`.
- **Concurrence (TP-07)** : sur 20 réservations simultanées du même créneau, **exactement une** aboutit et les 19 autres reçoivent 409. La transaction `BEGIN IMMEDIATE` empêche donc toute double réservation.
- Le coût bcrypt (~70 ms par connexion) est volontaire, pour freiner le cassage des mots de passe. C’est l’opération la plus lente de l’application et elle reste acceptable.
- **Limite** : ces mesures sont prises sur un poste de développement, en local, sans latence réseau. Elles servent de référence pour comparer les versions, pas de garantie en production.

## 4. Sécurité

| Contrôle (OWASP Top 10) | Tests | Résultat |
|---|---|---|
| A01 Contrôle d’accès : 401 sans session, IDOR, CSRF, manipulation de paramètres | TS-01, TS-07, TS-12, TS-15 | Conforme |
| A02 Données sensibles : hachage bcrypt, aucun hash renvoyé | TS-05 | Conforme |
| A03 Injection : SQL (requêtes paramétrées), XSS (validation + `textContent`), confusion de types | TS-02 à TS-04, TS-14 | Conforme |
| A05 Configuration : en-têtes Helmet/CSP, `X-Powered-By` masqué, erreurs sans pile d’appels | TS-11, TS-13 | Conforme |
| A07 Authentification : pas d’énumération, cookie HttpOnly/SameSite, régénération de session, limitation à 10 tentatives / 15 min | TS-06, TS-08 à TS-10 | Conforme |
| A06 Composants vulnérables (`npm audit`) | – | Dépendances de production : **0 vulnérabilité**. Outils de test : 18 vulnérabilités **modérées** (bibliothèque `glob` utilisée par Jest), 0 élevée ou critique |

Les vulnérabilités `npm audit` restantes concernent uniquement les outils de développement : elles ne sont pas livrées avec l’application. Le seul correctif proposé (`npm audit fix --force`) installe une version de Jest incompatible. Il a donc été écarté pour l’instant.

## 5. Anomalies

| ID | Description | Gravité | Détectée par | Statut |
|---|---|---|---|---|
| ANO-01 | Après connexion, chaque chambre s’affichait 2 fois (12 cartes au lieu de 6), à cause d’un double chargement : appel de `route()` en plus de l’événement `hashchange` | Majeure | E2E-06 | Corrigée et vérifiée |

**Bilan** : 1 anomalie trouvée, 1 corrigée, **0 ouverte**.

Pourquoi aucun test unitaire ni d’intégration ne l’a vue : le défaut n’existe que dans le navigateur, quand deux requêtes asynchrones se croisent. L’API renvoyait bien 6 chambres. C’est ce qui justifie d’ajouter des tests E2E aux 4 types demandés.

Deux erreurs se trouvaient dans les **tests** et non dans l’application (oracles TI-12 et TU-15). Elles ont été corrigées ; le détail est dans la [Fiche de tests § 6](FICHE_DE_TESTS.md#6-anomalies).

## 6. Vérification des critères de sortie

| Critère (Plan de test § 4.4) | Seuil | Obtenu | Atteint |
|---|---|---|---|
| Taux de réussite | 100 % | 100 % (91/91) | ✅ |
| Anomalie bloquante ou majeure ouverte | 0 | 0 | ✅ |
| Couverture de lignes | ≥ 80 % | 97,64 % | ✅ |
| Couverture des exigences | 100 % | 100 % (15/15) | ✅ |
| p95 de l’API | < 100 ms | 0,72 ms | ✅ |
| Vulnérabilités élevées ou critiques | 0 | 0 | ✅ |

## 7. Limites et recommandations

| # | Recommandation | Priorité |
|---|---|---|
| R1 | Avant une mise en production : HTTPS et cookie `secure` (option déjà prévue, `secureCookies`), secret de session fixé via `SESSION_SECRET` (déjà lu par l’application, sinon un secret aléatoire est généré à chaque démarrage), stockage des sessions hors mémoire (Redis ou SQLite) | Haute |
| R2 | ~~Lancer les tests automatiquement à chaque `push` dans une intégration continue~~ **Réalisé** : workflow GitHub Actions (Jest sous Ubuntu et Windows, E2E dans Chrome) | Haute |
| R3 | Étendre les tests E2E à Firefox et Safari (WebKit), qui ne sont pas testés actuellement | Moyenne |
| R4 | Ajouter un audit d’accessibilité (axe-core avec Playwright) | Moyenne |
| R5 | Mettre Jest à jour dès qu’une version corrige la dépendance `glob` | Basse |
| R6 | Tests de charge dans un environnement proche de la production (réseau, base sur disque, plusieurs processus) | Basse |

## 8. Conclusion

Toutes les fonctions du sujet sont en place. Elles sont vérifiées par 87 cas de test automatisés sur 5 niveaux, rejouables avec `npm test` et `npm run test:e2e`. Le code de l’application est couvert à près de 98 % des lignes. L’anomalie trouvée a été corrigée, et aucune faille de sécurité ni problème de performance n’a été relevé sur le périmètre testé. **EasyBooking 1.0.0 est jugée conforme et apte à la livraison**, sous réserve de la recommandation R1 avant toute mise en production réelle. Les tests sont rejoués automatiquement à chaque push grâce à GitHub Actions (R2, réalisée).
