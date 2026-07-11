/**
 * turnstileVerifier.js — verifies Cloudflare Turnstile (anti-bot) tokens
 * against Cloudflare's siteverify endpoint.
 *
 * No-op by design: when TURNSTILE_SECRET_KEY is not configured, callers must
 * check isTurnstileEnabled() first and skip verification entirely — no
 * network call is ever attempted (see authController.js's
 * rejectIfTurnstileInvalid for the wire-up).
 *
 * Fail-open on service errors, same contract as pwnedPasswordChecker.js:
 * this depends on a third-party service, so any failure to reach Cloudflare
 * (timeout, network outage, 5xx, malformed response) must never block a
 * legitimate user from logging in or registering. Only an explicit
 * `success: false` from a completed Cloudflare response is a real rejection —
 * verifyTurnstileToken() distinguishes the two cases in its return value.
 */

'use strict';

const TURNSTILE_API_TIMEOUT_MS = 3000;
const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

// Reads process.env on every call (never cached in a module-level const) so
// tests can toggle TURNSTILE_SECRET_KEY between cases without re-requiring
// this module.
function isTurnstileEnabled() {
  const secretKey = process.env.TURNSTILE_SECRET_KEY;
  return Boolean(secretKey && secretKey.trim());
}

// Builds the form-urlencoded body Cloudflare's siteverify endpoint expects.
function buildVerifyBody(token, remoteIp) {
  const params = new URLSearchParams();
  params.set('secret', process.env.TURNSTILE_SECRET_KEY);
  params.set('response', token || '');
  if (remoteIp) params.set('remoteip', remoteIp);
  return params;
}

// Calls the Cloudflare siteverify endpoint. Aborts after TURNSTILE_API_TIMEOUT_MS.
async function fetchSiteverify(token, remoteIp) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TURNSTILE_API_TIMEOUT_MS);
  try {
    const response = await fetch(TURNSTILE_VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: buildVerifyBody(token, remoteIp),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Turnstile API respondió con status ${response.status}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

// Verifies a Turnstile token against Cloudflare.
//
// Returns `{ ok: true }` when Cloudflare confirms the token is valid, and
// also when the call to Cloudflare itself fails (fail-open — see module
// header; `failedOpen: true` is set in that case so callers/logs can tell
// the two "ok" paths apart if needed).
//
// Returns `{ ok: false, reason: 'invalid_token' }` ONLY when Cloudflare
// successfully responded with `success: false` — a real, completed
// rejection of the token (expired, already used, or forged).
async function verifyTurnstileToken(token, remoteIp) {
  try {
    const result = await fetchSiteverify(token, remoteIp);
    if (result && result.success === true) return { ok: true };
    return { ok: false, reason: 'invalid_token' };
  } catch (err) {
    // Never log the secret key or the full token — only the failure reason.
    console.warn(`[turnstileVerifier] Cloudflare siteverify call failed, failing open: ${err.message}`);
    return { ok: true, failedOpen: true };
  }
}

module.exports = { isTurnstileEnabled, verifyTurnstileToken };
