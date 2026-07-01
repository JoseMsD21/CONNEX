/**
 * Unit tests — transactionalEmailService.js (NEG-02)
 * Run: node --test test/transactionalEmail.test.js
 *
 * Covers three paths the service must handle correctly:
 *   1. No SMTP configured → all 4 public functions resolve without error.
 *   2. No SMTP configured → return value is `undefined` (no transport call made).
 *   3. SMTP configured → nodemailer.createTransport().sendMail() is invoked with
 *      the correct `to` address (verified via module-cache monkeypatching).
 *
 * Integration path (Caso 4):
 *   4. POST /api/auth/register succeeds with 201 even when the welcome-email
 *      hook fires fire-and-forget (no SMTP configured).
 *
 * No SQL Server required — all tests run against the in-memory fallback.
 */

'use strict';

const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

// Force in-memory mode before any service module is loaded.
const db = require('../src/db/sqlServer');
db.isConfigured = false;

const { buildApp, extractCookieValue } = require('./helpers/buildApp');

// ---------------------------------------------------------------------------
// Helper: isolate transactionalEmailService between tests that mutate the
// nodemailer module or process.env. The lazy singleton `transporter` inside
// the service must be evicted from require.cache so the next require() picks
// up the patched nodemailer.
// ---------------------------------------------------------------------------

const TRANSACTIONAL_EMAIL_MODULE_KEY = require.resolve('../src/services/transactionalEmailService');
const NODEMAILER_MODULE_KEY          = require.resolve('nodemailer');

function evictEmailServiceFromCache() {
  delete require.cache[TRANSACTIONAL_EMAIL_MODULE_KEY];
}

// Saves and restores process.env.EMAIL_SMTP_HOST around a test block.
function withSmtpHost(hostValue, fn) {
  const original = process.env.EMAIL_SMTP_HOST;
  if (hostValue === undefined) {
    delete process.env.EMAIL_SMTP_HOST;
  } else {
    process.env.EMAIL_SMTP_HOST = hostValue;
  }
  const result = fn();
  if (result && typeof result.then === 'function') {
    return result.finally(() => {
      if (original === undefined) delete process.env.EMAIL_SMTP_HOST;
      else process.env.EMAIL_SMTP_HOST = original;
    });
  }
  if (original === undefined) delete process.env.EMAIL_SMTP_HOST;
  else process.env.EMAIL_SMTP_HOST = original;
  return result;
}

// ---------------------------------------------------------------------------
// Caso 1 & 2 — Sin SMTP configurado
// ---------------------------------------------------------------------------

describe('transactionalEmailService — sin SMTP configurado', () => {
  // Each test in this block must run without EMAIL_SMTP_HOST defined and with
  // a fresh module so the lazy singleton cannot bleed in from other tests.
  beforeEach(() => {
    delete process.env.EMAIL_SMTP_HOST;
    evictEmailServiceFromCache();
  });

  test('sendWelcomeEmail resuelve sin lanzar error y devuelve undefined', async () => {
    const { sendWelcomeEmail } = require('../src/services/transactionalEmailService');
    const result = await sendWelcomeEmail({ email: 'test@connex.test', name: 'Test User' });
    assert.equal(result, undefined, 'debe retornar undefined cuando no hay SMTP');
  });

  test('sendInvitationEmail resuelve sin lanzar error y devuelve undefined', async () => {
    const { sendInvitationEmail } = require('../src/services/transactionalEmailService');
    const result = await sendInvitationEmail(
      'invited@connex.test',
      'Tenant Demo',
      'http://localhost:3000/accept-invite?token=abc123'
    );
    assert.equal(result, undefined, 'debe retornar undefined cuando no hay SMTP');
  });

  test('sendTrialExpiringEmail resuelve sin lanzar error y devuelve undefined', async () => {
    const { sendTrialExpiringEmail } = require('../src/services/transactionalEmailService');
    const result = await sendTrialExpiringEmail('owner@connex.test', 'Tenant Demo', 3);
    assert.equal(result, undefined, 'debe retornar undefined cuando no hay SMTP');
  });

  test('sendSlaBreachedEmail resuelve sin lanzar error y devuelve undefined', async () => {
    const { sendSlaBreachedEmail } = require('../src/services/transactionalEmailService');
    const ticketInfo = {
      conversationId: 'conv-uuid-001',
      subject:        'Cliente bloqueado',
      agentName:      'Agente López',
      hoursOverdue:   2,
    };
    const result = await sendSlaBreachedEmail('supervisor@connex.test', ticketInfo);
    assert.equal(result, undefined, 'debe retornar undefined cuando no hay SMTP');
  });

  test('las 4 funciones resuelven en paralelo sin ningún error', async () => {
    const svc = require('../src/services/transactionalEmailService');
    // Promise.all rejects if any single promise rejects — confirms all four are safe
    const results = await Promise.all([
      svc.sendWelcomeEmail({ email: 'a@connex.test', name: 'A' }),
      svc.sendInvitationEmail('b@connex.test', 'TenantB', 'http://localhost/invite'),
      svc.sendTrialExpiringEmail('c@connex.test', 'TenantC', 1),
      svc.sendSlaBreachedEmail('d@connex.test', {
        conversationId: 'conv-002', subject: 'SLA', agentName: 'Agent', hoursOverdue: 1,
      }),
    ]);
    assert.ok(
      results.every(r => r === undefined),
      'todas las funciones deben retornar undefined cuando no hay SMTP'
    );
  });
});

// ---------------------------------------------------------------------------
// Caso 3 — Con SMTP configurado, nodemailer.sendMail se invoca correctamente
// ---------------------------------------------------------------------------

describe('transactionalEmailService — con SMTP configurado (nodemailer mock)', () => {
  // Captured sendMail calls for assertion
  let capturedSendMailCalls;
  let originalNodemailer;

  before(() => {
    capturedSendMailCalls = [];

    // Save the real nodemailer module
    originalNodemailer = require.cache[NODEMAILER_MODULE_KEY]?.exports;

    // Replace nodemailer in the module cache with a stub that captures calls
    const stubTransporter = {
      sendMail: async (options) => {
        capturedSendMailCalls.push(options);
        return { messageId: 'stub-message-id' };
      },
    };

    require.cache[NODEMAILER_MODULE_KEY] = {
      id:       NODEMAILER_MODULE_KEY,
      filename: NODEMAILER_MODULE_KEY,
      loaded:   true,
      exports:  { createTransport: () => stubTransporter },
    };
  });

  after(() => {
    // Restore the real nodemailer and evict the patched email service
    if (originalNodemailer !== undefined) {
      require.cache[NODEMAILER_MODULE_KEY].exports = originalNodemailer;
    } else {
      delete require.cache[NODEMAILER_MODULE_KEY];
    }
    evictEmailServiceFromCache();
  });

  beforeEach(() => {
    capturedSendMailCalls = [];
    // Fresh service instance so getTransporter() calls the stub createTransport
    evictEmailServiceFromCache();
    process.env.EMAIL_SMTP_HOST = 'smtp.connex.test';
  });

  after(() => {
    delete process.env.EMAIL_SMTP_HOST;
  });

  test('sendWelcomeEmail invoca sendMail con el to correcto', async () => {
    const { sendWelcomeEmail } = require('../src/services/transactionalEmailService');
    const targetEmail = 'welcome@connex.test';

    await sendWelcomeEmail({ email: targetEmail, name: 'Nuevo Usuario' });

    assert.equal(
      capturedSendMailCalls.length, 1,
      'sendMail debe ser llamado exactamente una vez'
    );
    assert.equal(
      capturedSendMailCalls[0].to, targetEmail,
      'el campo `to` debe ser el email del usuario'
    );
    assert.ok(
      capturedSendMailCalls[0].subject?.length > 0,
      'el campo `subject` no debe estar vacío'
    );
  });

  test('sendInvitationEmail invoca sendMail con el to correcto', async () => {
    const { sendInvitationEmail } = require('../src/services/transactionalEmailService');
    const targetEmail = 'invitado@connex.test';
    const inviteUrl   = 'http://localhost:3000/accept-invite?token=xyz789';

    await sendInvitationEmail(targetEmail, 'Tenant Prueba', inviteUrl);

    assert.equal(capturedSendMailCalls.length, 1, 'sendMail debe ser llamado una vez');
    assert.equal(capturedSendMailCalls[0].to, targetEmail, '`to` debe ser el email invitado');
    // Verify the invite URL is embedded in the HTML body
    assert.ok(
      capturedSendMailCalls[0].html?.includes(inviteUrl),
      'el HTML del email debe contener la inviteUrl'
    );
  });

  test('sendTrialExpiringEmail invoca sendMail con el to correcto', async () => {
    const { sendTrialExpiringEmail } = require('../src/services/transactionalEmailService');
    const targetEmail = 'owner@connex.test';

    await sendTrialExpiringEmail(targetEmail, 'Tenant Pro', 3);

    assert.equal(capturedSendMailCalls.length, 1, 'sendMail debe ser llamado una vez');
    assert.equal(capturedSendMailCalls[0].to, targetEmail, '`to` debe ser el email del dueño');
    assert.ok(
      capturedSendMailCalls[0].subject?.includes('3'),
      'el subject debe mencionar los días restantes'
    );
  });

  test('sendSlaBreachedEmail invoca sendMail con el to correcto', async () => {
    const { sendSlaBreachedEmail } = require('../src/services/transactionalEmailService');
    const targetEmail = 'supervisor@connex.test';
    const ticketInfo  = {
      conversationId: 'conv-sla-001',
      subject:        'Caso urgente',
      agentName:      'Agente García',
      hoursOverdue:   4,
    };

    await sendSlaBreachedEmail(targetEmail, ticketInfo);

    assert.equal(capturedSendMailCalls.length, 1, 'sendMail debe ser llamado una vez');
    assert.equal(capturedSendMailCalls[0].to, targetEmail, '`to` debe ser el email del supervisor');
    assert.ok(
      capturedSendMailCalls[0].html?.includes(ticketInfo.conversationId),
      'el HTML debe contener el conversationId'
    );
  });
});

// ---------------------------------------------------------------------------
// Caso 4 — Integración: POST /api/auth/register no falla cuando no hay SMTP
// ---------------------------------------------------------------------------

describe('POST /api/auth/register — hook de email fire-and-forget (sin SMTP)', () => {
  let app;
  const RUN_ID        = Date.now();
  const REGISTER_EMAIL = `emailtest${RUN_ID}@connex.test`;

  before(async () => {
    // Ensure EMAIL_SMTP_HOST is absent so the email hook is a no-op
    delete process.env.EMAIL_SMTP_HOST;
    evictEmailServiceFromCache();
    app = await buildApp();
  });

  after(async () => {
    if (app) await app.close();
  });

  test('registro devuelve 201 y setea cookies aunque no haya SMTP configurado', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/auth/register',
      payload: {
        email:    REGISTER_EMAIL,
        password: 'Register123!',
        name:     'Email Test User',
      },
    });

    assert.equal(
      res.statusCode, 201,
      `registro debe devolver 201, recibido ${res.statusCode}: ${res.payload}`
    );

    const body = JSON.parse(res.payload);
    assert.ok(body.user?.email, 'la respuesta debe incluir el email del usuario registrado');

    const accessCookie = extractCookieValue(res.headers['set-cookie'], 'connex_access');
    assert.ok(accessCookie, 'debe setear la cookie connex_access después del registro');
  });

  test('registro con email duplicado devuelve 409 (no afecta al hook de email)', async () => {
    // Second registration with the same email → must fail with 409, not 500
    const res = await app.inject({
      method:  'POST',
      url:     '/api/auth/register',
      payload: {
        email:    REGISTER_EMAIL,
        password: 'OtroPass456!',
        name:     'Duplicado',
      },
    });
    assert.equal(res.statusCode, 409, 'email duplicado debe devolver 409');
  });

  test('registro con body vacío devuelve 400 (validación antes del hook de email)', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/auth/register',
      payload: {},
    });
    assert.equal(res.statusCode, 400, 'body vacío debe devolver 400, no 500');
  });
});
