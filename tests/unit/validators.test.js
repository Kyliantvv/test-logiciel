'use strict';

const v = require('../../src/validators');
const { FIXED_NOW, FUTURE_DATE, PAST_DATE } = require('../helpers');

describe('TU – Validation des entrées (validators.js)', () => {
  describe('validateEmail', () => {
    test('TU-01 accepte une adresse e-mail valide', () => {
      expect(v.validateEmail('jean.dupont@ecole.fr')).toBeNull();
    });
    test.each([['jean.dupont'], ['jean@'], ['@ecole.fr'], ['jean@ecole'], ['jean dupont@ecole.fr']])(
      'TU-02 refuse le format invalide « %s »',
      (email) => {
        expect(v.validateEmail(email)).toMatch(/format/);
      }
    );
    test('TU-03 refuse une adresse vide ou absente', () => {
      expect(v.validateEmail('')).toMatch(/obligatoire/);
      expect(v.validateEmail(undefined)).toMatch(/obligatoire/);
    });
  });

  describe('validatePassword', () => {
    test('TU-04 accepte un mot de passe conforme', () => {
      expect(v.validatePassword('Secret123')).toBeNull();
    });
    test('TU-05 refuse un mot de passe de moins de 8 caractères (valeur limite 7)', () => {
      expect(v.validatePassword('Abc1234')).toMatch(/8 caractères/);
    });
    test('TU-06 accepte exactement 8 caractères (valeur limite)', () => {
      expect(v.validatePassword('Abcde123')).toBeNull();
    });
    test('TU-07 exige une majuscule, une minuscule et un chiffre', () => {
      expect(v.validatePassword('secret123')).toMatch(/majuscule/);
      expect(v.validatePassword('SECRET123')).toMatch(/minuscule/);
      expect(v.validatePassword('SecretSecret')).toMatch(/chiffre/);
    });
    test('TU-08 refuse un mot de passe de plus de 72 caractères', () => {
      expect(v.validatePassword('Aa1' + 'x'.repeat(70))).toMatch(/72/);
    });
  });

  describe('validateUsername', () => {
    test('TU-09 accepte un nom d’utilisateur valide', () => {
      expect(v.validateUsername('jean_dupont.42')).toBeNull();
    });
    test('TU-10 refuse les noms trop courts ou contenant des caractères spéciaux', () => {
      expect(v.validateUsername('ab')).not.toBeNull();
      expect(v.validateUsername('<script>')).not.toBeNull();
      expect(v.validateUsername('jean dupont')).not.toBeNull();
    });
  });

  describe('validateSlot', () => {
    const ok = { date: FUTURE_DATE, startTime: '10:00', endTime: '11:30' };
    test('TU-11 accepte un créneau futur valide', () => {
      expect(v.validateSlot(ok, FIXED_NOW)).toBeNull();
    });
    test('TU-12 refuse une date inexistante (31 février)', () => {
      expect(v.validateSlot({ ...ok, date: '2026-02-31' }, FIXED_NOW)).toMatch(/date/);
    });
    test('TU-13 refuse une heure de fin antérieure ou égale au début', () => {
      expect(v.validateSlot({ ...ok, endTime: '10:00' }, FIXED_NOW)).toMatch(/après/);
      expect(v.validateSlot({ ...ok, endTime: '09:00' }, FIXED_NOW)).toMatch(/après/);
    });
    test('TU-14 refuse un créneau hors des heures d’ouverture (08:00-20:00)', () => {
      expect(v.validateSlot({ ...ok, startTime: '07:30', endTime: '09:00' }, FIXED_NOW)).toMatch(/08:00/);
      expect(v.validateSlot({ ...ok, startTime: '19:00', endTime: '20:30' }, FIXED_NOW)).toMatch(/08:00/);
    });
    test('TU-15 accepte les bornes 08:00 et 20:00 (valeurs limites)', () => {
      expect(v.validateSlot({ ...ok, startTime: '08:00', endTime: '09:00' }, FIXED_NOW)).toBeNull();
      expect(v.validateSlot({ ...ok, startTime: '19:00', endTime: '20:00' }, FIXED_NOW)).toBeNull();
    });
    test('TU-16 refuse une durée supérieure à 4 heures', () => {
      expect(v.validateSlot({ ...ok, startTime: '09:00', endTime: '13:30' }, FIXED_NOW)).toMatch(/4 heures/);
      expect(v.validateSlot({ ...ok, startTime: '09:00', endTime: '13:00' }, FIXED_NOW)).toBeNull();
    });
    test('TU-17 refuse un créneau qui ne tombe pas sur une demi-heure', () => {
      expect(v.validateSlot({ ...ok, startTime: '10:15' }, FIXED_NOW)).toMatch(/30 minutes/);
    });
    test('TU-18 refuse un créneau dans le passé', () => {
      expect(v.validateSlot({ ...ok, date: PAST_DATE }, FIXED_NOW)).toMatch(/passé/);
    });
    test('TU-19 refuse un format d’heure invalide', () => {
      expect(v.validateSlot({ ...ok, startTime: '25:00' }, FIXED_NOW)).toMatch(/début/);
      expect(v.validateSlot({ ...ok, endTime: '10h' }, FIXED_NOW)).toMatch(/fin/);
    });
  });

  describe('overlaps / timeToMinutes', () => {
    test('TU-20 convertit HH:MM en minutes', () => {
      expect(v.timeToMinutes('00:00')).toBe(0);
      expect(v.timeToMinutes('13:30')).toBe(810);
    });
    test('TU-21 détecte un chevauchement partiel ou total', () => {
      expect(v.overlaps(600, 660, 630, 690)).toBe(true); // 10:00-11:00 vs 10:30-11:30
      expect(v.overlaps(600, 720, 630, 660)).toBe(true); // inclusion
    });
    test('TU-22 des créneaux bout à bout ne se chevauchent pas', () => {
      expect(v.overlaps(600, 660, 660, 720)).toBe(false); // 10:00-11:00 puis 11:00-12:00
    });
  });
});
