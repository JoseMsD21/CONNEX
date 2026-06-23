/**
 * business_hours.test.js — Unit tests for businessHoursHelper.js
 * Tests deterministic helper functions directly to avoid clock-dependent fragility.
 * Uses Node's built-in test runner (no Jest, no Mocha).
 */

'use strict';

const { test } = require('node:test');
const assert   = require('node:assert/strict');

const {
  isDayEnabled,
  isTimeInRange,
  isWithinBusinessHours,
} = require('../src/utils/businessHoursHelper');

// ─── isDayEnabled ─────────────────────────────────────────────────────────────

test('isDayEnabled retorna false cuando enabled es false', () => {
  const dayConfig = { open: '08:00', close: '18:00', enabled: false };
  assert.equal(isDayEnabled(dayConfig), false);
});

test('isDayEnabled retorna true cuando enabled es true', () => {
  const dayConfig = { open: '08:00', close: '18:00', enabled: true };
  assert.equal(isDayEnabled(dayConfig), true);
});

test('isDayEnabled retorna false cuando dayConfig es null', () => {
  assert.equal(isDayEnabled(null), false);
});

test('isDayEnabled retorna false cuando dayConfig es undefined', () => {
  assert.equal(isDayEnabled(undefined), false);
});

// ─── isTimeInRange ────────────────────────────────────────────────────────────

test('isTimeInRange retorna true cuando la hora cae dentro del rango', () => {
  // 10:00 inside [08:00, 18:00)
  assert.equal(isTimeInRange(10, 0, '08:00', '18:00'), true);
});

test('isTimeInRange retorna true en la hora exacta de apertura', () => {
  // 08:00 == open boundary → should be inside [08:00, 18:00)
  assert.equal(isTimeInRange(8, 0, '08:00', '18:00'), true);
});

test('isTimeInRange retorna false antes de la apertura', () => {
  // 07:59 before [08:00, 18:00)
  assert.equal(isTimeInRange(7, 59, '08:00', '18:00'), false);
});

test('isTimeInRange retorna false en la hora exacta de cierre (rango abierto por la derecha)', () => {
  // 18:00 == close boundary → half-open interval, must be outside
  assert.equal(isTimeInRange(18, 0, '08:00', '18:00'), false);
});

test('isTimeInRange retorna false despues del cierre', () => {
  // 20:30 after [08:00, 18:00)
  assert.equal(isTimeInRange(20, 30, '08:00', '18:00'), false);
});

test('isTimeInRange retorna false cuando open es null', () => {
  assert.equal(isTimeInRange(10, 0, null, '18:00'), false);
});

test('isTimeInRange retorna false cuando close es null', () => {
  assert.equal(isTimeInRange(10, 0, '08:00', null), false);
});

test('isTimeInRange retorna false cuando ambos son null', () => {
  assert.equal(isTimeInRange(10, 0, null, null), false);
});

// ─── isWithinBusinessHours ────────────────────────────────────────────────────

test('isWithinBusinessHours retorna true cuando businessHours es null (modo 24/7)', () => {
  assert.equal(isWithinBusinessHours(null, 'America/Bogota'), true);
});

test('isWithinBusinessHours retorna true cuando businessHours es undefined (modo 24/7)', () => {
  assert.equal(isWithinBusinessHours(undefined, 'UTC'), true);
});

test('isWithinBusinessHours retorna un booleano con timezone diferente a UTC', () => {
  // Config with only one day enabled — result depends on current time but must be boolean
  const businessHours = {
    monday:    { open: '09:00', close: '17:00', enabled: true },
    tuesday:   { open: '09:00', close: '17:00', enabled: true },
    wednesday: { open: '09:00', close: '17:00', enabled: true },
    thursday:  { open: '09:00', close: '17:00', enabled: true },
    friday:    { open: '09:00', close: '17:00', enabled: true },
    saturday:  { open: '10:00', close: '14:00', enabled: true },
    sunday:    { open: '10:00', close: '14:00', enabled: true },
  };
  const result = isWithinBusinessHours(businessHours, 'America/Bogota');
  assert.equal(typeof result, 'boolean');
});

test('isWithinBusinessHours retorna false cuando todos los dias estan desactivados', () => {
  // All days disabled — deterministic regardless of current weekday or time
  const allDisabledSchedule = {
    monday:    { open: '08:00', close: '18:00', enabled: false },
    tuesday:   { open: '08:00', close: '18:00', enabled: false },
    wednesday: { open: '08:00', close: '18:00', enabled: false },
    thursday:  { open: '08:00', close: '18:00', enabled: false },
    friday:    { open: '08:00', close: '18:00', enabled: false },
    saturday:  { open: '08:00', close: '18:00', enabled: false },
    sunday:    { open: '08:00', close: '18:00', enabled: false },
  };
  assert.equal(isWithinBusinessHours(allDisabledSchedule, 'UTC'), false);
});

test('isWithinBusinessHours retorna false cuando el dia actual no esta en la config', () => {
  // Empty schedule object — no day key will match current weekday
  assert.equal(isWithinBusinessHours({}, 'UTC'), false);
});

test('isWithinBusinessHours retorna un booleano con timezone invalido (fallback a UTC)', () => {
  const businessHours = {
    monday:    { open: '09:00', close: '17:00', enabled: true },
    tuesday:   { open: '09:00', close: '17:00', enabled: true },
    wednesday: { open: '09:00', close: '17:00', enabled: true },
    thursday:  { open: '09:00', close: '17:00', enabled: true },
    friday:    { open: '09:00', close: '17:00', enabled: true },
    saturday:  { open: '09:00', close: '17:00', enabled: true },
    sunday:    { open: '09:00', close: '17:00', enabled: true },
  };
  // Invalid timezone must not throw — helper falls back to UTC internally
  const result = isWithinBusinessHours(businessHours, 'Not/AReal_Timezone');
  assert.equal(typeof result, 'boolean');
});
