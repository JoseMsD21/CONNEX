/**
 * pwnedPasswordChecker.js — checks whether a password appears in the
 * HaveIBeenPwned "Pwned Passwords" database using k-Anonymity.
 *
 * k-Anonymity model: only the first 5 characters of the SHA-1 hash of the
 * password ever leave this process. HIBP returns every suffix that shares
 * that prefix, and the match is resolved locally. Neither the plaintext
 * password nor the full hash is ever sent over the network or logged.
 *
 * Fail-open by design: this endpoint is a free, no-API-key third-party
 * service. Any failure (timeout, network outage, malformed response,
 * non-200 status) must never block registration or password changes, so
 * every error is caught internally and resolves to `false` (not pwned).
 */

'use strict';

const crypto = require('node:crypto');

const HIBP_API_TIMEOUT_MS = 3000;
const HIBP_RANGE_URL = 'https://api.pwnedpasswords.com/range/';
const SHA1_PREFIX_LENGTH = 5;

// Hashes the password with SHA-1 and returns the uppercase hex digest.
// HIBP's Pwned Passwords API indexes breached password hashes by SHA-1.
function hashPasswordSha1(password) {
  return crypto.createHash('sha1').update(password, 'utf8').digest('hex').toUpperCase();
}

// Fetches the newline-separated "SUFFIX:COUNT" list for the given 5-char
// prefix from the HIBP range endpoint. Aborts after HIBP_API_TIMEOUT_MS.
async function fetchPwnedRange(prefix) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HIBP_API_TIMEOUT_MS);
  try {
    const response = await fetch(`${HIBP_RANGE_URL}${prefix}`, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`HIBP API respondió con status ${response.status}`);
    }
    return await response.text();
  } finally {
    clearTimeout(timer);
  }
}

// Parses the "SUFFIX:COUNT" lines returned by HIBP and checks whether the
// given suffix appears with a breach count greater than zero.
function responseContainsSuffix(responseText, suffix) {
  const lines = responseText.split('\n');
  for (const line of lines) {
    const [lineSuffix, countRaw] = line.trim().split(':');
    if (lineSuffix && lineSuffix.toUpperCase() === suffix && Number(countRaw) > 0) {
      return true;
    }
  }
  return false;
}

// Returns true when the password appears in a known data breach.
// See module header for the fail-open contract on error.
async function isPasswordPwned(password) {
  const fullHash = hashPasswordSha1(password);
  const prefix = fullHash.slice(0, SHA1_PREFIX_LENGTH);
  const suffix = fullHash.slice(SHA1_PREFIX_LENGTH);
  try {
    const responseText = await fetchPwnedRange(prefix);
    return responseContainsSuffix(responseText, suffix);
  } catch (err) {
    // Never log the prefix beyond what HIBP itself already receives, and
    // never log the full hash or the password.
    console.warn(`[pwnedPasswordChecker] HIBP lookup failed for prefix ${prefix}: ${err.message}`);
    return false;
  }
}

module.exports = { isPasswordPwned };
