'use strict';

// Client EasyBooking : appelle l'API REST /api/* en JSON (voir docs/API.md).
// Le contenu provenant du serveur est toujours inséré via textContent (pas d'innerHTML) : pas d'XSS.

const $ = (sel) => document.querySelector(sel);
let currentUser = null;

async function api(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Erreur inattendue.'), { status: res.status });
  return data;
}

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  }
  for (const c of children) node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return node;
}

function flash(message, type = 'ok') {
  const box = el('div', { class: `flash ${type}`, 'data-testid': `flash-${type}` }, message);
  $('#flash').append(box);
  setTimeout(() => box.remove(), 4000);
}

function formatDate(iso) {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

// ---------- Navigation ----------
function show(view) {
  document.querySelectorAll('.view').forEach((v) => (v.hidden = v.id !== `view-${view}`));
  document.querySelectorAll('nav a').forEach((a) => a.classList.toggle('active', a.getAttribute('href') === `#/${view}`));
  $('#nav').hidden = !currentUser;
  $('#whoami').textContent = currentUser ? currentUser.username : '';
}

async function route() {
  const hash = location.hash.replace('#/', '') || 'rooms';
  if (!currentUser) return show('auth');
  if (hash === 'bookings') { show('bookings'); return loadBookings(); }
  show('rooms');
  return loadRooms();
}

// ---------- Authentification ----------
$('#register-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  const err = f.querySelector('.form-error');
  const ok = f.querySelector('.form-success');
  err.textContent = ''; ok.textContent = '';
  try {
    const data = await api('POST', '/api/auth/register', {
      username: f.username.value.trim(), email: f.email.value.trim(), password: f.password.value,
    });
    ok.textContent = `${data.message} Vous pouvez maintenant vous connecter.`;
    $('#login-form').email.value = data.user.email;
    f.reset();
  } catch (ex) { err.textContent = ex.message; }
});

$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  const err = f.querySelector('.form-error');
  err.textContent = '';
  try {
    const data = await api('POST', '/api/auth/login', { email: f.email.value.trim(), password: f.password.value });
    currentUser = data.user;
    f.reset();
    // Correctif ANO-01 : ne pas appeler route() en plus de l'événement hashchange (double chargement).
    if (location.hash === '#/rooms') route();
    else location.hash = '#/rooms';
  } catch (ex) { err.textContent = ex.message; }
});

$('#logout-btn').addEventListener('click', async () => {
  await api('POST', '/api/auth/logout', {});
  currentUser = null;
  location.hash = '';
  show('auth');
});

// ---------- Chambres ----------
function fillTimeSelects() {
  const opts = [];
  for (let m = 8 * 60; m <= 20 * 60; m += 30) {
    opts.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  }
  const start = $('#filters').startTime;
  const end = $('#filters').endTime;
  opts.slice(0, -1).forEach((t) => start.append(el('option', { value: t }, t)));
  opts.slice(1).forEach((t) => end.append(el('option', { value: t }, t)));
  start.value = '09:00';
  end.value = '10:00';
  const tomorrow = new Date(Date.now() + 86400000);
  const pad = (n) => String(n).padStart(2, '0');
  $('#filters').date.value = `${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(tomorrow.getDate())}`;
}

function currentFilters() {
  const f = $('#filters');
  return {
    date: f.date.value, startTime: f.startTime.value, endTime: f.endTime.value,
    minCapacity: f.minCapacity.value, equipment: f.equipment.value,
  };
}

let roomsRequestId = 0;
async function loadRooms() {
  const requestId = ++roomsRequestId; // seule la dernière requête affiche son résultat
  const filters = currentFilters();
  const qs = new URLSearchParams(Object.entries(filters).filter(([, v]) => v !== ''));
  $('#rooms-error').textContent = '';
  const list = $('#rooms');
  list.replaceChildren();
  try {
    const { rooms } = await api('GET', `/api/rooms?${qs}`);
    if (requestId !== roomsRequestId) return;
    list.replaceChildren();
    if (!rooms.length) list.append(el('p', { class: 'muted' }, 'Aucune chambre ne correspond à ces critères.'));
    for (const r of rooms) {
      const card = el('article', { class: 'card room', 'data-testid': 'room-card', 'data-room-id': r.id },
        el('h3', {}, r.name),
        el('p', { class: 'muted' }, `${r.capacity} personnes · étage ${r.floor}`),
        el('div', {}, ...r.equipment.map((e) => el('span', { class: 'badge' }, e))),
        el('p', {}, el('span', { class: `badge ${r.available ? 'ok' : 'ko'}`, 'data-testid': 'room-status' },
          r.available ? 'Disponible' : 'Indisponible sur ce créneau')),
      );
      const btn = el('button', { class: 'btn', 'data-testid': 'book-btn', onclick: () => askBooking(r, filters) }, 'Réserver');
      btn.disabled = !r.available;
      card.append(btn);
      list.append(card);
    }
  } catch (ex) { $('#rooms-error').textContent = ex.message; }
}

$('#filters').addEventListener('submit', (e) => { e.preventDefault(); loadRooms(); });

function askBooking(room, f) {
  const dialog = $('#confirm-dialog');
  $('#confirm-text').textContent =
    `Réserver « ${room.name} » le ${formatDate(f.date)} de ${f.startTime} à ${f.endTime} ?`;
  dialog.returnValue = '';
  dialog.showModal();
  dialog.addEventListener('close', async function onClose() {
    dialog.removeEventListener('close', onClose);
    if (dialog.returnValue !== 'ok') return;
    try {
      await api('POST', '/api/bookings', { roomId: room.id, date: f.date, startTime: f.startTime, endTime: f.endTime });
      flash('Réservation confirmée.');
    } catch (ex) { flash(ex.message, 'err'); }
    loadRooms();
  });
}

// ---------- Réservations ----------
async function loadBookings() {
  const up = $('#bookings-upcoming');
  const past = $('#bookings-past');
  up.replaceChildren(); past.replaceChildren();
  const { bookings } = await api('GET', '/api/bookings');
  const statusLabel = (b) => (b.status === 'cancelled' ? 'Annulée' : b.isPast ? 'Terminée' : 'Confirmée');
  for (const b of bookings) {
    const cells = [el('td', {}, b.roomName), el('td', {}, formatDate(b.date)),
      el('td', {}, `${b.startTime} – ${b.endTime}`), el('td', {}, statusLabel(b))];
    if (b.isPast || b.status === 'cancelled') {
      past.append(el('tr', { 'data-testid': 'booking-row' }, ...cells));
    } else {
      const cancel = el('button', { class: 'btn btn-danger', 'data-testid': 'cancel-btn', onclick: async () => {
        if (!confirm(`Annuler la réservation de ${b.roomName} le ${formatDate(b.date)} ?`)) return;
        try { await api('DELETE', `/api/bookings/${b.id}`); flash('Réservation annulée.'); }
        catch (ex) { flash(ex.message, 'err'); }
        loadBookings();
      } }, 'Annuler');
      up.append(el('tr', { 'data-testid': 'booking-row' }, ...cells, el('td', {}, cancel)));
    }
  }
  if (!up.children.length) up.append(el('tr', {}, el('td', { colspan: 5, class: 'muted' }, 'Aucune réservation à venir.')));
  if (!past.children.length) past.append(el('tr', {}, el('td', { colspan: 4, class: 'muted' }, 'Aucune réservation passée.')));
}

// ---------- Démarrage ----------
window.addEventListener('hashchange', route);
fillTimeSelects();
(async () => {
  try { currentUser = (await api('GET', '/api/auth/me')).user; } catch { currentUser = null; }
  route();
})();
