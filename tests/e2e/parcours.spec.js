'use strict';

const { test, expect } = require('@playwright/test');

// Tests de bout en bout (interface web réelle + serveur + base SQLite).
// Chaque test enregistre une capture d'écran dans docs/captures/ pour la fiche de tests.

const SHOTS = 'docs/captures';
const uid = Date.now();
const user = { username: `e2e_${uid}`, email: `e2e_${uid}@example.com`, password: 'Secret123' };

function tomorrow() {
  const d = new Date(Date.now() + 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function login(page, u = user) {
  await page.goto('/');
  await page.getByTestId('login-email').fill(u.email);
  await page.getByTestId('login-password').fill(u.password);
  await page.getByTestId('login-submit').click();
  await expect(page.getByTestId('rooms-list')).toBeVisible();
}

async function searchSlot(page, start, end) {
  await page.getByTestId('filter-date').fill(tomorrow());
  await page.getByTestId('filter-start').selectOption(start);
  await page.getByTestId('filter-end').selectOption(end);
  await page.getByTestId('filter-submit').click();
}

test.describe.configure({ mode: 'serial' });

test('E2E-01 page d’accueil : formulaires de connexion et d’inscription affichés', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Connexion' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Créer un compte' })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/E2E-01-accueil.png`, fullPage: true });
});

test('E2E-02 inscription refusée avec e-mail invalide et mot de passe trop court', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('register-username').fill('jean');
  await page.getByTestId('register-email').fill('jean@ecole');
  await page.getByTestId('register-password').fill('Secret123');
  await page.getByTestId('register-submit').click();
  await expect(page.getByTestId('register-error')).toHaveText(/format de l’adresse e-mail est invalide/);
  await page.getByTestId('register-email').fill('jean@ecole.fr');
  await page.getByTestId('register-password').fill('abc');
  await page.getByTestId('register-submit').click();
  await expect(page.getByTestId('register-error')).toHaveText(/au moins 8 caractères/);
  await page.screenshot({ path: `${SHOTS}/E2E-02-inscription-invalide.png`, fullPage: true });
});

test('E2E-03 inscription réussie avec message de succès', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('register-username').fill(user.username);
  await page.getByTestId('register-email').fill(user.email);
  await page.getByTestId('register-password').fill(user.password);
  await page.getByTestId('register-submit').click();
  await expect(page.getByTestId('register-success')).toHaveText(/Compte créé avec succès/);
  await page.screenshot({ path: `${SHOTS}/E2E-03-inscription-ok.png`, fullPage: true });
});

test('E2E-04 inscription avec un e-mail déjà utilisé → message d’erreur', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('register-username').fill(`${user.username}_bis`);
  await page.getByTestId('register-email').fill(user.email);
  await page.getByTestId('register-password').fill(user.password);
  await page.getByTestId('register-submit').click();
  await expect(page.getByTestId('register-error')).toHaveText(/déjà utilisée/);
  await page.screenshot({ path: `${SHOTS}/E2E-04-email-deja-utilise.png`, fullPage: true });
});

test('E2E-05 connexion avec mauvais mot de passe → message d’erreur', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('login-email').fill(user.email);
  await page.getByTestId('login-password').fill('Mauvais123');
  await page.getByTestId('login-submit').click();
  await expect(page.getByTestId('login-error')).toHaveText('Identifiants incorrects.');
  await page.screenshot({ path: `${SHOTS}/E2E-05-connexion-refusee.png`, fullPage: true });
});

test('E2E-06 connexion réussie → liste des chambres affichée sous forme de cartes', async ({ page }) => {
  await login(page);
  await expect(page.getByTestId('room-card')).toHaveCount(6);
  await expect(page.locator('#whoami')).toHaveText(user.username);
  await page.screenshot({ path: `${SHOTS}/E2E-06-liste-chambres.png`, fullPage: true });
});

test('E2E-07 filtre par capacité et équipement', async ({ page }) => {
  await login(page);
  await page.getByTestId('filter-capacity').fill('8');
  await page.getByTestId('filter-equipment').selectOption('Visioconférence');
  await page.getByTestId('filter-submit').click();
  await expect(page.getByTestId('room-card')).toHaveCount(3);
  await page.screenshot({ path: `${SHOTS}/E2E-07-filtres.png`, fullPage: true });
});

test('E2E-08 réservation avec fenêtre de confirmation puis chambre indisponible', async ({ page }) => {
  await login(page);
  await searchSlot(page, '14:00', '15:30');
  const card = page.getByTestId('room-card').filter({ hasText: 'Salle Azur' });
  await card.getByTestId('book-btn').click();
  await expect(page.getByTestId('confirm-dialog')).toBeVisible();
  await expect(page.locator('#confirm-text')).toContainText('Salle Azur');
  await page.screenshot({ path: `${SHOTS}/E2E-08a-confirmation.png` });
  await page.getByTestId('confirm-yes').click();
  await expect(page.getByTestId('flash-ok')).toHaveText('Réservation confirmée.');
  await expect(card.getByTestId('room-status')).toHaveText(/Indisponible/);
  await expect(card.getByTestId('book-btn')).toBeDisabled();
  await page.screenshot({ path: `${SHOTS}/E2E-08b-reservation-confirmee.png`, fullPage: true });
});

test('E2E-09 refuser la confirmation n’enregistre aucune réservation', async ({ page }) => {
  await login(page);
  await searchSlot(page, '16:00', '17:00');
  const card = page.getByTestId('room-card').filter({ hasText: 'Salle Rubis' });
  await card.getByTestId('book-btn').click();
  await page.getByTestId('confirm-no').click();
  await expect(card.getByTestId('room-status')).toHaveText('Disponible');
  await page.getByTestId('nav-bookings').click();
  await expect(page.getByTestId('bookings-upcoming').getByTestId('booking-row')).toHaveCount(1);
  await page.screenshot({ path: `${SHOTS}/E2E-09-confirmation-refusee.png`, fullPage: true });
});

test('E2E-10 « Mes réservations » affiche chambre, date et créneau', async ({ page }) => {
  await login(page);
  await page.getByTestId('nav-bookings').click();
  const row = page.getByTestId('bookings-upcoming').getByTestId('booking-row').first();
  await expect(row).toContainText('Salle Azur');
  await expect(row).toContainText('14:00 – 15:30');
  await page.screenshot({ path: `${SHOTS}/E2E-10-mes-reservations.png`, fullPage: true });
});

test('E2E-11 annulation d’une réservation → passe dans l’historique', async ({ page }) => {
  await login(page);
  await page.getByTestId('nav-bookings').click();
  page.once('dialog', (d) => d.accept());
  await page.getByTestId('cancel-btn').first().click();
  await expect(page.getByTestId('flash-ok')).toHaveText('Réservation annulée.');
  await expect(page.getByTestId('bookings-past')).toContainText('Annulée');
  await page.screenshot({ path: `${SHOTS}/E2E-11-annulation.png`, fullPage: true });
});

test('E2E-12 la session persiste au rechargement puis la déconnexion protège les pages', async ({ page }) => {
  await login(page);
  await page.reload();
  await expect(page.getByTestId('rooms-list')).toBeVisible();
  await page.getByTestId('logout').click();
  await expect(page.getByRole('heading', { name: 'Connexion' })).toBeVisible();
  await page.goto('/#/bookings');
  await expect(page.getByRole('heading', { name: 'Connexion' })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/E2E-12-deconnexion.png`, fullPage: true });
});
