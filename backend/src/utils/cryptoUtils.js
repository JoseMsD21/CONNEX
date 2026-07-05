// AES-256-CBC encryption utilities for BYOK (Bring Your Own Key) API key storage.
// All encryption keys must come from process.env.ENCRYPTION_KEY — never hardcoded.
'use strict';

const crypto = require('crypto');

const ALGORITHM = 'aes-256-cbc';
const IV_BYTE_LENGTH = 16;
const REQUIRED_KEY_BYTE_LENGTH = 32;
const HEX_KEY_LENGTH = 64;
const BASE64_KEY_LENGTH = 44;
const ASCII_KEY_LENGTH = 32;
const CIPHERTEXT_SEPARATOR = ':';

/**
 * Derives a 32-byte Buffer from ENCRYPTION_KEY env var.
 * Accepts: 64-char hex, 44-char base64, or 32-char ASCII.
 * Throws a descriptive Error if the variable is missing or the format is invalid.
 */
function deriveEncryptionKey() {
  const rawKey = process.env.ENCRYPTION_KEY;
  if (!rawKey) {
    throw new Error(
      'ENCRYPTION_KEY no está definida. No se puede guardar una API key personalizada.'
    );
  }
  if (rawKey.length === HEX_KEY_LENGTH) {
    return Buffer.from(rawKey, 'hex');
  }
  if (rawKey.length === BASE64_KEY_LENGTH) {
    return Buffer.from(rawKey, 'base64');
  }
  if (rawKey.length === ASCII_KEY_LENGTH) {
    return Buffer.from(rawKey, 'ascii');
  }
  throw new Error(
    `ENCRYPTION_KEY inválida: debe tener ${HEX_KEY_LENGTH} chars hex, ` +
    `${BASE64_KEY_LENGTH} chars base64, o ${ASCII_KEY_LENGTH} chars ASCII. ` +
    `Longitud recibida: ${rawKey.length}.`
  );
}

/**
 * Encrypts a plaintext API key.
 * Returns a string in the format `iv_hex:ciphertext_hex`.
 * Throws if ENCRYPTION_KEY is not defined or is invalid.
 */
function encryptApiKey(plaintext) {
  if (typeof plaintext !== 'string' || plaintext.length === 0) {
    throw new Error('El valor a encriptar debe ser un string no vacío.');
  }
  const keyBuffer = deriveEncryptionKey();
  const iv = crypto.randomBytes(IV_BYTE_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, keyBuffer, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return `${iv.toString('hex')}${CIPHERTEXT_SEPARATOR}${encrypted.toString('hex')}`;
}

/**
 * Decrypts a ciphertext produced by encryptApiKey.
 * Expects the format `iv_hex:ciphertext_hex`.
 * Throws if ENCRYPTION_KEY is not defined, invalid, or the ciphertext is malformed.
 */
function decryptApiKey(ciphertext) {
  if (typeof ciphertext !== 'string' || !ciphertext.includes(CIPHERTEXT_SEPARATOR)) {
    throw new Error('Formato de ciphertext inválido. Se esperaba "iv_hex:ciphertext_hex".');
  }
  const keyBuffer = deriveEncryptionKey();
  const separatorIndex = ciphertext.indexOf(CIPHERTEXT_SEPARATOR);
  const ivHex = ciphertext.slice(0, separatorIndex);
  const encryptedHex = ciphertext.slice(separatorIndex + 1);
  if (ivHex.length !== IV_BYTE_LENGTH * 2 || encryptedHex.length === 0) {
    throw new Error('Ciphertext corrupto: IV o datos cifrados con longitud inválida.');
  }
  try {
    const iv = Buffer.from(ivHex, 'hex');
    const encryptedBuffer = Buffer.from(encryptedHex, 'hex');
    const decipher = crypto.createDecipheriv(ALGORITHM, keyBuffer, iv);
    const decrypted = Buffer.concat([decipher.update(encryptedBuffer), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    throw new Error('Error al desencriptar: ciphertext corrupto o key incorrecta.');
  }
}

// Matches the exact `iv_hex:ciphertext_hex` shape produced by encryptApiKey —
// iv is always IV_BYTE_LENGTH * 2 hex chars, followed by a non-empty hex ciphertext.
const ENCRYPTED_VALUE_PATTERN = new RegExp(
  `^[0-9a-f]{${IV_BYTE_LENGTH * 2}}${CIPHERTEXT_SEPARATOR}[0-9a-f]+$`,
  'i'
);

/**
 * Returns true when `value` already matches the ciphertext format produced by
 * encryptApiKey(). Lets callers make encryption/backfill idempotent — a value
 * that already looks encrypted must never be re-encrypted.
 *
 * @param {unknown} value
 * @returns {boolean}
 */
function isEncryptedValue(value) {
  return typeof value === 'string' && ENCRYPTED_VALUE_PATTERN.test(value);
}

module.exports = { encryptApiKey, decryptApiKey, isEncryptedValue };
