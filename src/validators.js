'use strict';

/**
 * Fonctions de validation pures (sans effet de bord) : elles sont la cible
 * principale des tests unitaires.
 */

const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[a-zA-Z]{2,}$/;
const USERNAME_RE = /^[a-zA-Z0-9_.-]{3,30}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

const OPENING_HOUR = 8; // 08:00
const CLOSING_HOUR = 20; // 20:00
const MAX_DURATION_MIN = 4 * 60; // 4 heures
const SLOT_STEP_MIN = 30; // créneaux de 30 minutes

function validateEmail(email) {
  if (typeof email !== 'string' || email.trim() === '') return 'L’adresse e-mail est obligatoire.';
  if (email.length > 254) return 'L’adresse e-mail est trop longue.';
  if (!EMAIL_RE.test(email.trim())) return 'Le format de l’adresse e-mail est invalide.';
  return null;
}

function validatePassword(password) {
  if (typeof password !== 'string' || password === '') return 'Le mot de passe est obligatoire.';
  if (password.length < 8) return 'Le mot de passe doit contenir au moins 8 caractères.';
  if (password.length > 72) return 'Le mot de passe ne doit pas dépasser 72 caractères.';
  if (!/[a-z]/.test(password)) return 'Le mot de passe doit contenir au moins une minuscule.';
  if (!/[A-Z]/.test(password)) return 'Le mot de passe doit contenir au moins une majuscule.';
  if (!/\d/.test(password)) return 'Le mot de passe doit contenir au moins un chiffre.';
  return null;
}

function validateUsername(username) {
  if (typeof username !== 'string' || username.trim() === '') return 'Le nom d’utilisateur est obligatoire.';
  if (!USERNAME_RE.test(username)) {
    return 'Le nom d’utilisateur doit faire 3 à 30 caractères (lettres, chiffres, « _ », « . », « - »).';
  }
  return null;
}

function timeToMinutes(time) {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

function isValidCalendarDate(date) {
  if (typeof date !== 'string' || !DATE_RE.test(date)) return false;
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/**
 * Valide un créneau de réservation.
 * @param {{date:string,startTime:string,endTime:string}} slot
 * @param {Date} now date courante (injectée pour rendre la fonction testable)
 * @returns {string|null} message d'erreur ou null si valide
 */
function validateSlot(slot, now = new Date()) {
  const { date, startTime, endTime } = slot || {};
  if (!isValidCalendarDate(date)) return 'La date est invalide (format attendu AAAA-MM-JJ).';
  if (typeof startTime !== 'string' || !TIME_RE.test(startTime)) return 'L’heure de début est invalide (HH:MM).';
  if (typeof endTime !== 'string' || !TIME_RE.test(endTime)) return 'L’heure de fin est invalide (HH:MM).';

  const start = timeToMinutes(startTime);
  const end = timeToMinutes(endTime);
  if (start % SLOT_STEP_MIN !== 0 || end % SLOT_STEP_MIN !== 0) {
    return 'Les créneaux se réservent par tranches de 30 minutes.';
  }
  if (end <= start) return 'L’heure de fin doit être après l’heure de début.';
  if (start < OPENING_HOUR * 60 || end > CLOSING_HOUR * 60) {
    return 'Les réservations sont possibles entre 08:00 et 20:00.';
  }
  if (end - start > MAX_DURATION_MIN) return 'Une réservation ne peut pas dépasser 4 heures.';

  const startDate = new Date(`${date}T${startTime}:00`);
  if (startDate.getTime() <= now.getTime()) return 'Impossible de réserver un créneau passé.';
  return null;
}

/** Deux intervalles [aStart, aEnd[ et [bStart, bEnd[ se chevauchent-ils ? */
function overlaps(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && bStart < aEnd;
}

module.exports = {
  validateEmail,
  validatePassword,
  validateUsername,
  validateSlot,
  isValidCalendarDate,
  timeToMinutes,
  overlaps,
  OPENING_HOUR,
  CLOSING_HOUR,
};
