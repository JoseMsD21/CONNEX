/**
 * backfillEmailConfigEncryption.test.js — Unit tests for the pure core
 * function of backend/src/scripts/backfillEmailConfigEncryption.js.
 *
 * IMPORTANT: this test ONLY calls encryptRowIfNeeded() against in-memory
 * plain JS objects. It never calls runBackfill() and never touches SQL
 * Server — the script itself is never executed against a real database by
 * this test or by any other automated process.
 *
 * Covers:
 *   1. Encrypts a plaintext smtpPass/imapPass value.
 *   2. Does not re-encrypt a value that is already ciphertext (idempotency —
 *      running the script twice must never double-encrypt the same row).
 *   3. Leaves null/empty secret fields untouched.
 *
 * node:test runs each file in its own process, so setting ENCRYPTION_KEY here
 * does not leak into other test files.
 */
'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

process.env.ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || 'TestEncryptionKey1234567890ABCDE';

const { isEncryptedValue, encryptApiKey } = require('../src/utils/cryptoUtils');
const { encryptRowIfNeeded } = require('../src/scripts/backfillEmailConfigEncryption');

describe('backfillEmailConfigEncryption.encryptRowIfNeeded — sin conexión a DB real', () => {
  test('cifra smtpPass/imapPass en texto plano y marca la fila como changed', () => {
    const row = { id: 'row-1', smtpPass: 'plain-smtp', imapPass: 'plain-imap' };

    const { row: nextRow, changed } = encryptRowIfNeeded(row);

    assert.equal(changed, true, 'una fila con secretos en texto plano debe marcarse como changed');
    assert.notEqual(nextRow.smtpPass, 'plain-smtp');
    assert.notEqual(nextRow.imapPass, 'plain-imap');
    assert.ok(isEncryptedValue(nextRow.smtpPass), 'smtpPass debe quedar en formato iv:ciphertext');
    assert.ok(isEncryptedValue(nextRow.imapPass), 'imapPass debe quedar en formato iv:ciphertext');
  });

  test('no vuelve a cifrar una fila que ya está cifrada (idempotencia)', () => {
    const alreadyEncryptedSmtp = encryptApiKey('plain-smtp');
    const alreadyEncryptedImap = encryptApiKey('plain-imap');
    const row = { id: 'row-2', smtpPass: alreadyEncryptedSmtp, imapPass: alreadyEncryptedImap };

    const { row: nextRow, changed } = encryptRowIfNeeded(row);

    assert.equal(changed, false, 'una fila ya cifrada no debe marcarse como changed');
    assert.equal(nextRow.smtpPass, alreadyEncryptedSmtp, 'el ciphertext existente no debe modificarse');
    assert.equal(nextRow.imapPass, alreadyEncryptedImap, 'el ciphertext existente no debe modificarse');
  });

  test('correr encryptRowIfNeeded dos veces seguidas sobre el mismo resultado nunca cifra dos veces', () => {
    const row = { id: 'row-3', smtpPass: 'plain-smtp-value', imapPass: 'plain-imap-value' };

    const firstPass = encryptRowIfNeeded(row);
    assert.equal(firstPass.changed, true);

    const secondPass = encryptRowIfNeeded(firstPass.row);
    assert.equal(secondPass.changed, false, 'la segunda corrida sobre el resultado ya cifrado no debe cambiar nada');
    assert.equal(secondPass.row.smtpPass, firstPass.row.smtpPass);
    assert.equal(secondPass.row.imapPass, firstPass.row.imapPass);
  });

  test('deja intactos los campos nulos o vacíos', () => {
    const row = { id: 'row-4', smtpPass: null, imapPass: '' };

    const { row: nextRow, changed } = encryptRowIfNeeded(row);

    assert.equal(changed, false, 'una fila sin secretos no debe marcarse como changed');
    assert.equal(nextRow.smtpPass, null);
    assert.equal(nextRow.imapPass, '');
  });

  test('cifra solo el campo que está en texto plano cuando el otro ya está cifrado (fila mixta)', () => {
    const alreadyEncryptedSmtp = encryptApiKey('already-done');
    const row = { id: 'row-5', smtpPass: alreadyEncryptedSmtp, imapPass: 'still-plain' };

    const { row: nextRow, changed } = encryptRowIfNeeded(row);

    assert.equal(changed, true, 'si al menos un campo estaba en texto plano, la fila debe marcarse como changed');
    assert.equal(nextRow.smtpPass, alreadyEncryptedSmtp, 'el campo ya cifrado no debe tocarse');
    assert.ok(isEncryptedValue(nextRow.imapPass), 'el campo en texto plano sí debe cifrarse');
  });
});
