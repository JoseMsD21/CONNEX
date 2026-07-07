/**
 * email_channel.test.js — Integration tests for AUDIT-ALTO-01 (Fastify schemas +
 * CRLF/header-injection defense on the email channel endpoints).
 *
 * Covers:
 *   POST /api/channels/email/config — schema validation (types, max lengths, no extra props)
 *   POST /api/channels/email/send   — required fields, max lengths, CRLF injection rejection
 *
 * All tests use the in-memory fallback (db.isConfigured = false).
 * No SQL Server, no real SMTP server required — emailService falls back to an
 * in-memory sent-email record when smtpHost/smtpUser/smtpPass are not set.
 *
 * AUDIT-MEDIO (2026-07-04): persistChannelConfig now encrypts smtpPass/imapPass
 * with cryptoUtils.encryptApiKey() before storing them (DB or memory), which
 * requires ENCRYPTION_KEY. node:test runs each file in its own process, so
 * setting it here does not leak into other test files.
 */
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const {
  buildApp,
  TEST_USER_EMAIL,
  TEST_USER_PASSWORD,
  extractCookieValue,
} = require('./helpers/buildApp');

process.env.ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || 'TestEncryptionKey1234567890ABCDE';

let app;
let authToken;

before(async () => {
  app = await buildApp();
  const loginRes = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
  });
  authToken = extractCookieValue(loginRes.headers['set-cookie'], 'connex_access');
  assert.ok(authToken, 'before(): login debe setear la cookie connex_access');
});

after(async () => { await app.close(); });

describe('POST /api/channels/email/send — AUDIT-ALTO-01', () => {
  test('401 sin JWT', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/channels/email/send',
      payload: { to: 'cliente@example.com', subject: 'Hola', text: 'cuerpo' },
    });
    assert.equal(res.statusCode, 401);
  });

  test('400 sin to ni subject (required por schema)', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/channels/email/send',
      headers: { authorization: `Bearer ${authToken}` },
      payload: { text: 'cuerpo' },
    });
    assert.equal(res.statusCode, 400);
  });

  test('400 sin text ni html (validado en el controller)', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/channels/email/send',
      headers: { authorization: `Bearer ${authToken}` },
      payload: { to: 'cliente@example.com', subject: 'Hola' },
    });
    assert.equal(res.statusCode, 400);
  });

  test('400 si subject excede MAX_EMAIL_SUBJECT_LENGTH (schema maxLength)', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/channels/email/send',
      headers: { authorization: `Bearer ${authToken}` },
      payload: { to: 'cliente@example.com', subject: 'x'.repeat(300), text: 'cuerpo' },
    });
    assert.equal(res.statusCode, 400);
  });

  test('400 si subject contiene CRLF (header injection vía schema pattern)', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/channels/email/send',
      headers: { authorization: `Bearer ${authToken}` },
      payload: {
        to:      'cliente@example.com',
        subject: 'Hola\r\nBcc: atacante@evil.com',
        text:    'cuerpo',
      },
    });
    assert.equal(res.statusCode, 400);
  });

  test('400 si to contiene CRLF (header injection vía schema pattern)', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/channels/email/send',
      headers: { authorization: `Bearer ${authToken}` },
      payload: {
        to:      'cliente@example.com\r\nBcc: atacante@evil.com',
        subject: 'Hola',
        text:    'cuerpo',
      },
    });
    assert.equal(res.statusCode, 400);
  });

  test('400 si subject contiene solo \\n (LF sin CR)', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/channels/email/send',
      headers: { authorization: `Bearer ${authToken}` },
      payload: {
        to:      'cliente@example.com',
        subject: 'Hola\nBcc: atacante@evil.com',
        text:    'cuerpo',
      },
    });
    assert.equal(res.statusCode, 400);
  });

  test('400 si to contiene solo \\r (CR sin LF)', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/channels/email/send',
      headers: { authorization: `Bearer ${authToken}` },
      payload: {
        to:      'cliente@example.com\rBcc: atacante@evil.com',
        subject: 'Hola',
        text:    'cuerpo',
      },
    });
    assert.equal(res.statusCode, 400);
  });

  test('200 con multiples saltos de linea legitimos en text/html (no deben bloquearse)', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/channels/email/send',
      headers: { authorization: `Bearer ${authToken}` },
      payload: {
        to:      'cliente@example.com',
        subject: 'Respuesta a tu consulta',
        text:    'Hola,\n\nGracias por escribirnos.\nSaludos.',
        html:    '<p>Hola,</p>\n<p>Gracias por escribirnos.</p>',
      },
    });
    assert.equal(res.statusCode, 200);
  });

  test('200 happy path — envía email y devuelve el registro', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/channels/email/send',
      headers: { authorization: `Bearer ${authToken}` },
      payload: { to: 'cliente@example.com', subject: 'Respuesta a tu consulta', text: 'Hola, te respondemos...' },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.ok(body.message?.id,      'debe retornar un id de registro');
    assert.equal(body.message.to,      'cliente@example.com');
    assert.equal(body.message.subject, 'Respuesta a tu consulta');
  });
});

describe('POST /api/channels/email/config — AUDIT-ALTO-01', () => {
  test('401 sin JWT', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/channels/email/config',
      payload: { smtpHost: 'smtp.gmail.com' },
    });
    assert.equal(res.statusCode, 401);
  });

  test('400 si smtpPort no es un entero valido (fuera de rango de puerto)', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/channels/email/config',
      headers: { authorization: `Bearer ${authToken}` },
      payload: { smtpPort: 99999 },
    });
    assert.equal(res.statusCode, 400);
  });

  test('400 si smtpHost excede MAX_SMTP_HOST_LENGTH', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/channels/email/config',
      headers: { authorization: `Bearer ${authToken}` },
      payload: { smtpHost: 'x'.repeat(300) },
    });
    assert.equal(res.statusCode, 400);
  });

  test('200 happy path — guarda configuracion valida y no expone smtpPass', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/channels/email/config',
      headers: { authorization: `Bearer ${authToken}` },
      payload: {
        smtpHost:  'smtp.gmail.com',
        smtpPort:  587,
        smtpUser:  'user@gmail.com',
        smtpPass:  'app-password',
        fromName:  'CONNEX',
        fromEmail: 'user@gmail.com',
        isActive:  true,
      },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.equal(body.config.smtpHost, 'smtp.gmail.com');
    assert.equal(body.config.smtpPass, undefined, 'smtpPass nunca debe estar en la respuesta');
  });

  test('GET /api/channels/email/config → 200 no expone secretos tras el save', async () => {
    const res = await app.inject({
      method:  'GET',
      url:     '/api/channels/email/config',
      headers: { authorization: `Bearer ${authToken}` },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.equal(body.config.smtpPass, undefined, 'smtpPass nunca debe estar en la respuesta');
    assert.equal(body.config.imapPass, undefined, 'imapPass nunca debe estar en la respuesta');
  });
});
