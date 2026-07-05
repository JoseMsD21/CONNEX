/**
 * emailConfigEncryption.test.js — Regression tests for AUDIT-MEDIO
 * (email_configs.smtpPass/imapPass were stored in plaintext).
 *
 * emailService.js now encrypts both fields at rest with cryptoUtils
 * (AES-256-CBC, the same helper used for BILLING-IA-08 BYOK keys) — both the
 * SQL Server path and the in-memory fallback store ciphertext, and both are
 * decrypted right before opening the real SMTP/IMAP connection.
 *
 * Covers:
 *   1. persistChannelConfig never stores the plaintext secret in memory.
 *   2. Saving the same config twice does not re-encrypt an unchanged secret
 *      (idempotency of the encrypt-on-write path).
 *   3. sendEmail decrypts smtpPass before handing it to nodemailer.
 *   4. pollInbox decrypts imapPass before handing it to imapflow.
 *
 * Uses the in-memory fallback (db.isConfigured = false) — no SQL Server
 * required. nodemailer/imapflow are replaced via require.cache substitution
 * so no real network connection is ever attempted.
 *
 * node:test runs each file in its own process, so setting ENCRYPTION_KEY here
 * does not leak into other test files.
 */
'use strict';

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');

process.env.ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || 'TestEncryptionKey1234567890ABCDE';

const db = require('../src/db/sqlServer');
db.isConfigured = false;

const { isEncryptedValue } = require('../src/utils/cryptoUtils');
const emailService = require('../src/services/emailService');

describe('emailService — encripta smtpPass/imapPass en reposo (AUDIT-MEDIO)', () => {
  const tenantId = 'email-encryption-test-tenant';

  test('persistChannelConfig nunca guarda el texto plano en memoria', async () => {
    const plainSmtpPass = 'plain-smtp-secret-123';
    const plainImapPass = 'plain-imap-secret-456';

    await emailService.persistChannelConfig(tenantId, {
      smtpHost: 'smtp.example.com',
      smtpUser: 'user@example.com',
      smtpPass: plainSmtpPass,
      imapHost: 'imap.example.com',
      imapUser: 'user@example.com',
      imapPass: plainImapPass,
    });

    const stored = emailService.configMemory.get(tenantId);
    assert.notEqual(stored.smtpPass, plainSmtpPass, 'smtpPass no debe quedar en texto plano en memoria');
    assert.notEqual(stored.imapPass, plainImapPass, 'imapPass no debe quedar en texto plano en memoria');
    assert.ok(isEncryptedValue(stored.smtpPass), 'smtpPass debe tener el formato iv:ciphertext');
    assert.ok(isEncryptedValue(stored.imapPass), 'imapPass debe tener el formato iv:ciphertext');
  });

  test('un segundo guardado que no toca smtpPass no lo vuelve a cifrar (idempotencia)', async () => {
    const firstCipher = emailService.configMemory.get(tenantId).smtpPass;

    await emailService.persistChannelConfig(tenantId, { fromName: 'CONNEX Test' });
    const secondCipher = emailService.configMemory.get(tenantId).smtpPass;

    assert.equal(firstCipher, secondCipher, 'un update que no toca smtpPass no debe volver a cifrarlo');
  });
});

describe('emailService.sendEmail — descifra smtpPass antes de abrir la conexión SMTP', () => {
  let capturedAuth;

  before(() => {
    const nodemailerPath = require.resolve('nodemailer');
    require.cache[nodemailerPath] = {
      id: nodemailerPath,
      filename: nodemailerPath,
      loaded: true,
      exports: {
        createTransport: (config) => {
          capturedAuth = config.auth;
          return { sendMail: async () => ({ messageId: 'fake-message-id' }) };
        },
      },
    };
  });

  after(() => {
    delete require.cache[require.resolve('nodemailer')];
  });

  test('sendEmail entrega a nodemailer el password real (descifrado), no el ciphertext', async () => {
    const tenantId = 'email-encryption-send-test';
    const realPassword = 'real-smtp-password-789';

    await emailService.persistChannelConfig(tenantId, {
      smtpHost:  'smtp.example.com',
      smtpPort:  587,
      smtpUser:  'user@example.com',
      smtpPass:  realPassword,
      fromEmail: 'user@example.com',
    });

    // Confirm the stored value really is ciphertext before exercising sendEmail.
    assert.ok(isEncryptedValue(emailService.configMemory.get(tenantId).smtpPass));

    await emailService.sendEmail(tenantId, { to: 'cliente@example.com', subject: 'Hola', text: 'cuerpo' });

    assert.ok(capturedAuth, 'nodemailer.createTransport debe haber sido llamado con auth');
    assert.equal(capturedAuth.pass, realPassword, 'nodemailer debe recibir el password descifrado, no el ciphertext');
  });
});

describe('emailService.pollInbox — descifra imapPass antes de abrir la conexión IMAP', () => {
  let capturedAuth;

  before(() => {
    const imapflowPath = require.resolve('imapflow');
    class FakeImapFlow {
      constructor(config) { capturedAuth = config.auth; }
      async connect() {}
      async mailboxOpen() {}
      async logout() {}
      fetch() {
        return { [Symbol.asyncIterator]: async function* () {} };
      }
    }
    require.cache[imapflowPath] = {
      id: imapflowPath,
      filename: imapflowPath,
      loaded: true,
      exports: { ImapFlow: FakeImapFlow },
    };
  });

  after(() => {
    delete require.cache[require.resolve('imapflow')];
  });

  test('pollInbox entrega a imapflow el password real (descifrado), no el ciphertext', async () => {
    const tenantId = 'email-encryption-poll-test';
    const realPassword = 'real-imap-password-321';

    await emailService.persistChannelConfig(tenantId, {
      imapHost: 'imap.example.com',
      imapPort: 993,
      imapUser: 'user@example.com',
      imapPass: realPassword,
    });

    assert.ok(isEncryptedValue(emailService.configMemory.get(tenantId).imapPass));

    await emailService.pollInbox(tenantId);

    assert.ok(capturedAuth, 'ImapFlow debe haber sido construido con auth');
    assert.equal(capturedAuth.pass, realPassword, 'imapflow debe recibir el password descifrado, no el ciphertext');
  });
});
