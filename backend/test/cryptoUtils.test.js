/**
 * cryptoUtils.test.js — Unit tests for AES-256-CBC encryption utilities.
 *
 * QA-01: CRÍTICO — cryptoUtils.js handles BYOK API key storage and must
 * never fail silently. These tests verify:
 *   1. Round-trip: encrypt → decrypt returns the original plaintext.
 *   2. Corrupted ciphertext raises a descriptive error.
 *   3. Missing ENCRYPTION_KEY raises an error before any crypto operation.
 *
 * Run: node --test test/cryptoUtils.test.js
 *
 * No SQL Server required — cryptoUtils.js is a pure utility module.
 */

'use strict';

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');

// A valid 32-char ASCII key — accepted by deriveEncryptionKey()
const VALID_ASCII_KEY = 'TestEncryptionKey1234567890ABCDE';
// A valid 64-char hex key
const VALID_HEX_KEY   = Buffer.alloc(32, 0x42).toString('hex'); // 64 hex chars
// A valid 44-char base64 key
const VALID_BASE64_KEY = Buffer.alloc(32, 0x11).toString('base64'); // 44 base64 chars

// ---------------------------------------------------------------------------
// Helper: temporarily set ENCRYPTION_KEY and restore it after the test.
// ---------------------------------------------------------------------------

function withEncryptionKey(key, fn) {
  const original = process.env.ENCRYPTION_KEY;
  process.env.ENCRYPTION_KEY = key;
  // cryptoUtils reads ENCRYPTION_KEY lazily on each call — no module cache reset needed.
  const result = fn();
  if (result && typeof result.then === 'function') {
    return result.finally(() => {
      if (original === undefined) delete process.env.ENCRYPTION_KEY;
      else process.env.ENCRYPTION_KEY = original;
    });
  }
  if (original === undefined) delete process.env.ENCRYPTION_KEY;
  else process.env.ENCRYPTION_KEY = original;
  return result;
}

function withoutEncryptionKey(fn) {
  const original = process.env.ENCRYPTION_KEY;
  delete process.env.ENCRYPTION_KEY;
  const result = fn();
  if (result && typeof result.then === 'function') {
    return result.finally(() => {
      if (original !== undefined) process.env.ENCRYPTION_KEY = original;
    });
  }
  if (original !== undefined) process.env.ENCRYPTION_KEY = original;
  return result;
}

// ---------------------------------------------------------------------------
// Tests — Round-trip encrypt / decrypt
// ---------------------------------------------------------------------------

describe('cryptoUtils — round-trip encrypt/decrypt', () => {
  test('ASCII key (32 chars): encryptApiKey → decryptApiKey devuelve el plaintext original', () => {
    const { encryptApiKey, decryptApiKey } = require('../src/utils/cryptoUtils');
    const plaintext = 'sk-ant-super-secret-api-key-12345';

    const ciphertext = withEncryptionKey(VALID_ASCII_KEY, () => encryptApiKey(plaintext));
    assert.ok(typeof ciphertext === 'string', 'ciphertext debe ser string');
    assert.ok(ciphertext.includes(':'), 'ciphertext debe contener separador ":"');

    const recovered = withEncryptionKey(VALID_ASCII_KEY, () => decryptApiKey(ciphertext));
    assert.equal(recovered, plaintext, 'plaintext recuperado debe ser idéntico al original');
  });

  test('Hex key (64 chars): round-trip correcto', () => {
    const { encryptApiKey, decryptApiKey } = require('../src/utils/cryptoUtils');
    const plaintext = 'another-api-key-value';

    const ciphertext = withEncryptionKey(VALID_HEX_KEY, () => encryptApiKey(plaintext));
    const recovered  = withEncryptionKey(VALID_HEX_KEY, () => decryptApiKey(ciphertext));
    assert.equal(recovered, plaintext, 'round-trip con hex key debe recuperar el plaintext');
  });

  test('Base64 key (44 chars): round-trip correcto', () => {
    const { encryptApiKey, decryptApiKey } = require('../src/utils/cryptoUtils');
    const plaintext = 'base64-key-test-value';

    const ciphertext = withEncryptionKey(VALID_BASE64_KEY, () => encryptApiKey(plaintext));
    const recovered  = withEncryptionKey(VALID_BASE64_KEY, () => decryptApiKey(ciphertext));
    assert.equal(recovered, plaintext, 'round-trip con base64 key debe recuperar el plaintext');
  });

  test('Cada llamada genera un ciphertext distinto (IV aleatorio)', () => {
    const { encryptApiKey } = require('../src/utils/cryptoUtils');
    const plaintext = 'same-plaintext';

    const cipher1 = withEncryptionKey(VALID_ASCII_KEY, () => encryptApiKey(plaintext));
    const cipher2 = withEncryptionKey(VALID_ASCII_KEY, () => encryptApiKey(plaintext));
    assert.notEqual(cipher1, cipher2, 'dos cifrados del mismo texto deben producir ciphertexts distintos (IV diferente)');
  });

  test('encryptApiKey rechaza string vacío', () => {
    const { encryptApiKey } = require('../src/utils/cryptoUtils');
    withEncryptionKey(VALID_ASCII_KEY, () => {
      assert.throws(
        () => encryptApiKey(''),
        (err) => {
          assert.ok(err instanceof Error, 'debe lanzar Error');
          assert.ok(err.message.length > 0, 'error debe tener mensaje');
          return true;
        }
      );
    });
  });
});

// ---------------------------------------------------------------------------
// Tests — Key corrupta / ciphertext malformado
// ---------------------------------------------------------------------------

describe('cryptoUtils — ciphertext corrupto o key incorrecta', () => {
  test('decryptApiKey con ciphertext sin separador ":" lanza error descriptivo', () => {
    const { decryptApiKey } = require('../src/utils/cryptoUtils');
    withEncryptionKey(VALID_ASCII_KEY, () => {
      assert.throws(
        () => decryptApiKey('nociphertext_separator_here'),
        (err) => {
          assert.ok(err instanceof Error, 'debe lanzar Error');
          assert.ok(
            err.message.toLowerCase().includes('formato') ||
            err.message.toLowerCase().includes('format') ||
            err.message.toLowerCase().includes('iv'),
            `mensaje debe describir el problema de formato, recibido: "${err.message}"`
          );
          return true;
        }
      );
    });
  });

  test('decryptApiKey con ciphertext vacío lanza error descriptivo', () => {
    const { decryptApiKey } = require('../src/utils/cryptoUtils');
    withEncryptionKey(VALID_ASCII_KEY, () => {
      assert.throws(
        () => decryptApiKey(''),
        (err) => {
          assert.ok(err instanceof Error, 'debe lanzar Error');
          return true;
        }
      );
    });
  });

  test('decryptApiKey con key diferente a la usada para cifrar lanza error', () => {
    const { encryptApiKey, decryptApiKey } = require('../src/utils/cryptoUtils');
    const plaintext     = 'sensitive-api-key';
    const WRONG_KEY     = 'WrongKey_DIFFERENT_FROM_ENCRYPT1'; // 32 chars ASCII

    const ciphertext = withEncryptionKey(VALID_ASCII_KEY, () => encryptApiKey(plaintext));

    withEncryptionKey(WRONG_KEY, () => {
      assert.throws(
        () => decryptApiKey(ciphertext),
        (err) => {
          assert.ok(err instanceof Error, 'debe lanzar Error cuando la key es incorrecta');
          return true;
        }
      );
    });
  });

  test('decryptApiKey con IV truncado lanza error', () => {
    const { decryptApiKey } = require('../src/utils/cryptoUtils');
    // IV must be 32 hex chars (16 bytes). Use only 10 — malformed.
    const malformed = '0a1b2c3d4e5f:aabbccddeeff00112233';
    withEncryptionKey(VALID_ASCII_KEY, () => {
      assert.throws(
        () => decryptApiKey(malformed),
        (err) => {
          assert.ok(err instanceof Error, 'debe lanzar Error con IV truncado');
          return true;
        }
      );
    });
  });
});

// ---------------------------------------------------------------------------
// Tests — ENCRYPTION_KEY ausente
// ---------------------------------------------------------------------------

describe('cryptoUtils — ENCRYPTION_KEY ausente', () => {
  test('encryptApiKey sin ENCRYPTION_KEY lanza error con mensaje descriptivo', () => {
    const { encryptApiKey } = require('../src/utils/cryptoUtils');
    withoutEncryptionKey(() => {
      assert.throws(
        () => encryptApiKey('any-key-value'),
        (err) => {
          assert.ok(err instanceof Error, 'debe lanzar Error');
          assert.ok(
            err.message.includes('ENCRYPTION_KEY') ||
            err.message.toLowerCase().includes('encryption'),
            `mensaje debe mencionar ENCRYPTION_KEY, recibido: "${err.message}"`
          );
          return true;
        }
      );
    });
  });

  test('decryptApiKey sin ENCRYPTION_KEY lanza error con mensaje descriptivo', () => {
    const { encryptApiKey, decryptApiKey } = require('../src/utils/cryptoUtils');

    // First produce a valid ciphertext while the key IS set
    const ciphertext = withEncryptionKey(VALID_ASCII_KEY, () => encryptApiKey('my-secret'));

    // Then attempt decryption without the key
    withoutEncryptionKey(() => {
      assert.throws(
        () => decryptApiKey(ciphertext),
        (err) => {
          assert.ok(err instanceof Error, 'debe lanzar Error');
          assert.ok(
            err.message.includes('ENCRYPTION_KEY') ||
            err.message.toLowerCase().includes('encryption'),
            `mensaje debe mencionar ENCRYPTION_KEY, recibido: "${err.message}"`
          );
          return true;
        }
      );
    });
  });

  test('ENCRYPTION_KEY con longitud inválida lanza error descriptivo', () => {
    const { encryptApiKey } = require('../src/utils/cryptoUtils');
    // 20 chars — not 32 (ASCII), not 64 (hex), not 44 (base64)
    const badKey = 'TooShortKey12345678';
    withEncryptionKey(badKey, () => {
      assert.throws(
        () => encryptApiKey('some-value'),
        (err) => {
          assert.ok(err instanceof Error, 'debe lanzar Error');
          assert.ok(
            err.message.includes('ENCRYPTION_KEY') ||
            err.message.toLowerCase().includes('inválida') ||
            err.message.toLowerCase().includes('invalid'),
            `mensaje debe describir el problema de longitud, recibido: "${err.message}"`
          );
          return true;
        }
      );
    });
  });
});
