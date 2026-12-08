# Documentation de l’API EasyBooking

L’interface web (`public/app.js`) est une page unique qui ne fait **aucun rendu côté serveur** : toutes les données passent par l’API REST JSON ci-dessous, appelée avec `fetch`.

- Base : `http://localhost:3000/api`
- Format : JSON (`Content-Type: application/json` obligatoire pour les `POST`, sinon **415**)
- Authentification : cookie de session `eb.sid` (HttpOnly, SameSite=Strict) posé par `/auth/login`. Le navigateur le renvoie automatiquement (`credentials: 'same-origin'`).
- Erreurs : toujours `{ "error": "message lisible" }` avec un code HTTP adapté.

## Flux entre l’interface et le serveur

```
Navigateur (public/app.js)                 Serveur (Express)                 SQLite
──────────────────────────                 ─────────────────                 ──────
Chargement de la page ── GET /auth/me ───▶ session ? ──────────────────────▶ users
   ◀── 200 {user} ou 401 → formulaire de connexion
Formulaire inscription ─ POST /auth/register ▶ validation + bcrypt ────────▶ INSERT users
Formulaire connexion ─── POST /auth/login ──▶ vérifie le hash, crée la session
Vue Chambres ─────────── GET /rooms?date&startTime&endTime&minCapacity&equipment
                                            ▶ filtre + calcule "available" ─▶ rooms, bookings
Bouton Réserver → boîte de confirmation → POST /bookings
                                            ▶ valide, vérifie le chevauchement (transaction) ▶ INSERT bookings
Vue Mes réservations ─── GET /bookings ─────▶ réservations de l’utilisateur
Bouton Annuler ───────── DELETE /bookings/:id ▶ vérifie propriétaire ──────▶ UPDATE status
Se déconnecter ───────── POST /auth/logout ─▶ détruit la session
```

## Points d’accès

### Authentification

| Méthode | Route | Auth | Corps | Réponses |
|---|---|---|---|---|
| POST | `/auth/register` | non | `{ username, email, password }` | **201** `{ message, user }` · **400** validation · **409** e-mail ou nom déjà pris |
| POST | `/auth/login` | non | `{ email, password }` | **200** `{ message, user }` + cookie · **400** champs manquants · **401** identifiants incorrects · **429** trop de tentatives (10 / 15 min / IP) |
| POST | `/auth/logout` | non | `{}` | **200** `{ message }` |
| GET | `/auth/me` | oui | | **200** `{ user }` · **401** |

### Chambres

| Méthode | Route | Paramètres | Réponses |
|---|---|---|---|
| GET | `/rooms` | `minCapacity` (entier), `equipment` (liste séparée par des virgules), `date` + `startTime` + `endTime` (optionnels, pour calculer `available`) | **200** `{ rooms: [...] }` · **400** filtre invalide · **401** |
| GET | `/rooms/:id` | | **200** `{ room }` · **404** |
| GET | `/rooms/:id/schedule` | `date` (AAAA-MM-JJ) | **200** `{ bookings: [{ startTime, endTime }] }` · **400** · **404** |

Exemple de chambre :

```json
{ "id": 2, "name": "Salle Émeraude", "capacity": 8, "floor": 1,
  "equipment": ["Vidéoprojecteur", "Tableau blanc", "Visioconférence"],
  "isActive": true, "available": true }
```

### Réservations

| Méthode | Route | Corps | Réponses |
|---|---|---|---|
| GET | `/bookings` | | **200** `{ bookings: [...] }` (les plus récentes d’abord, champ `isPast`) |
| POST | `/bookings` | `{ roomId, date, startTime, endTime }` | **201** `{ message, booking }` · **400** créneau invalide · **404** chambre inconnue · **409** créneau déjà pris |
| DELETE | `/bookings/:id` | | **200** `{ message, booking }` (statut `cancelled`) · **400** id invalide · **404** inexistante ou appartenant à un autre utilisateur · **409** déjà annulée ou déjà commencée |

Exemple :

```http
POST /api/bookings
Content-Type: application/json
Cookie: eb.sid=...

{ "roomId": 1, "date": "2026-12-20", "startTime": "10:00", "endTime": "11:30" }
```

```json
HTTP/1.1 201 Created
{ "message": "Réservation confirmée.",
  "booking": { "id": 7, "roomId": 1, "roomName": "Salle Azur", "date": "2026-12-20",
               "startTime": "10:00", "endTime": "11:30", "status": "confirmed" } }
```

### Divers

| Méthode | Route | Réponse |
|---|---|---|
| GET | `/health` | **200** `{ "status": "ok" }` |
| * | route inconnue sous `/api` | **404** `{ error }` |
