/**
 * security_headers.test.js — Integration tests for global security response headers.
 *
 * Covers:
 *   SEC-RLS-HELMET — Permissions-Policy header injected via onSend hook
 *   SEC-AUDIT-04   — Strict-Transport-Security (hsts) declared explicitly on
 *                     @fastify/helmet instead of relying on its implicit default
 *
 * These headers are registered by src/middleware/securityHeaders.js and wired
 * into both src/index.js (production) and test/helpers/buildApp.js (tests), so
 * asserting on them here exercises the real production config, not a copy of it.
 *
 * All tests use the in-memory fallback (db.isConfigured = false).
 * No SQL Server required.
 *
 * Run: node --test test/security_headers.test.js
 */
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const { buildApp } = require('./helpers/buildApp');
const { HSTS_MAX_AGE_SECONDS } = require('../src/middleware/securityHeaders');

let app;

before(async () => { app = await buildApp(); });
after(async () => { await app.close(); });

describe('Security headers — SEC-RLS-HELMET / SEC-AUDIT-04', () => {
  test('GET /api/health incluye Permissions-Policy restrictivo', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    assert.equal(res.statusCode, 200);
    assert.equal(
      res.headers['permissions-policy'],
      'camera=(), microphone=(), geolocation=()'
    );
  });

  test('GET /api/health incluye Strict-Transport-Security con maxAge e includeSubDomains', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    assert.equal(res.statusCode, 200);

    const hsts = res.headers['strict-transport-security'];
    assert.ok(hsts, 'debe incluir el header strict-transport-security');
    assert.ok(
      hsts.includes(`max-age=${HSTS_MAX_AGE_SECONDS}`),
      `max-age debe ser ${HSTS_MAX_AGE_SECONDS}, recibió: ${hsts}`
    );
    assert.ok(
      hsts.includes('includeSubDomains'),
      `debe incluir includeSubDomains, recibió: ${hsts}`
    );
  });

  test('Strict-Transport-Security no declara preload (dominio de producción aún no definido)', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    const hsts = res.headers['strict-transport-security'];
    assert.ok(!hsts.includes('preload'), `no debe incluir preload, recibió: ${hsts}`);
  });

  test('X-Frame-Options DENY (frameguard) sigue presente', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    assert.equal(res.headers['x-frame-options'], 'DENY');
  });
});
