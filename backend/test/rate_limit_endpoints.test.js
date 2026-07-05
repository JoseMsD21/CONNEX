/**
 * rate_limit_endpoints.test.js — Per-route rate limiting on high-cost endpoints (SEC-NEW-02).
 *
 * Covers the 4 endpoints identified in the Auditoría Integral as costly and previously
 * unprotected beyond the general 100 req/min API-wide limit:
 *   - POST /api/reports/generate    (max 10/min)  — background report generation job
 *   - POST /api/campaigns/:id/send  (max 10/min)  — bulk WhatsApp dispatch, direct $ cost
 *   - POST /api/ai/suggest-reply    (max 20/min)  — direct Claude API token cost
 *   - GET  /api/search               (max 60/min) — cheap, but still capped against scraping
 *
 * Builds a dedicated Fastify instance with @fastify/rate-limit registered with
 * global:false so ONLY the per-route config.rateLimit overrides declared in each
 * routes file apply — this isolates the test from the app-wide 100/min limit in index.js.
 *
 * Uses in-memory fallback — no SQL Server, no Redis, no Meilisearch required.
 * Run: node --test test/rate_limit_endpoints.test.js
 */

'use strict';

const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const fastify = require('fastify');
const bcrypt = require('bcryptjs');

const TEST_BCRYPT_ROUNDS = 1;
const TEST_USER_EMAIL    = 'ratelimit-endpoints@connex.test';
const TEST_USER_PASSWORD = 'TestPass123!';

async function buildRateLimitedApp() {
  const db = require('../src/db/sqlServer');
  db.isConfigured = false;

  const authRoutes     = require('../src/routes/authRoutes');
  const reportsRoutes   = require('../src/routes/reportsRoutes');
  const campaignRoutes  = require('../src/routes/campaignRoutes');
  const aiRoutes        = require('../src/routes/aiRoutes');
  const searchRoutes    = require('../src/routes/searchRoutes');
  const errorHandler   = require('../src/middleware/errorHandler');
  const { inMemoryUsers } = require('../src/services/authService');

  const app = fastify({ logger: false });

  await app.register(require('@fastify/cors'), { origin: '*' });
  await app.register(require('@fastify/cookie'));
  // global:false — only routes that declare config.rateLimit themselves are limited.
  // This isolates the test from the app-wide 100/min limit registered in index.js.
  await app.register(require('@fastify/rate-limit'), { global: false });

  app.register(authRoutes,    { prefix: '/api/auth' });
  app.register(reportsRoutes, { prefix: '/api/reports' });
  app.register(campaignRoutes,{ prefix: '/api/campaigns' });
  app.register(aiRoutes,      { prefix: '/api/ai' });
  app.register(searchRoutes,  { prefix: '/api/search' });

  app.setErrorHandler(errorHandler);

  const alreadySeeded = inMemoryUsers.some((u) => u.email === TEST_USER_EMAIL);
  if (!alreadySeeded) {
    const hash = await bcrypt.hash(TEST_USER_PASSWORD, TEST_BCRYPT_ROUNDS);
    inMemoryUsers.push({
      id:       'test-rate-limit-endpoints-user',
      email:    TEST_USER_EMAIL,
      name:     'Rate Limit Endpoints Test User',
      password: hash,
      role:     'admin',
    });
  }

  await app.ready();
  return app;
}

function extractCookieValue(setCookieHeaders, cookieName) {
  const cookies = Array.isArray(setCookieHeaders) ? setCookieHeaders : [setCookieHeaders || ''];
  const match = cookies.find((c) => c.startsWith(`${cookieName}=`));
  if (!match) return null;
  return match.split(';')[0].replace(`${cookieName}=`, '');
}

let app;
let authCookie;

before(async () => {
  app = await buildRateLimitedApp();

  const loginRes = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
  });
  authCookie = extractCookieValue(loginRes.headers['set-cookie'], 'connex_access');
  assert.ok(authCookie, 'before(): login debe setear cookie connex_access');
});

after(async () => {
  await app.close();
});

// ─── POST /api/reports/generate — max 10/min ─────────────────────────────────

describe('POST /api/reports/generate — rate limit 10/min', () => {
  const REPORT_GENERATE_MAX = 10;

  test(`primeros ${REPORT_GENERATE_MAX} intentos no devuelven 429`, async () => {
    for (let i = 0; i < REPORT_GENERATE_MAX; i++) {
      const res = await app.inject({
        method:  'POST',
        url:     '/api/reports/generate',
        headers: { cookie: `connex_access=${authCookie}` },
      });
      assert.notEqual(res.statusCode, 429, `Intento ${i + 1} no debería ser 429, recibió ${res.statusCode}`);
    }
  });

  test(`intento ${REPORT_GENERATE_MAX + 1} devuelve 429`, async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/reports/generate',
      headers: { cookie: `connex_access=${authCookie}` },
    });
    assert.equal(res.statusCode, 429, `debería ser 429, recibió ${res.statusCode}: ${res.body}`);
  });
});

// ─── POST /api/campaigns/:id/send — max 10/min ───────────────────────────────

describe('POST /api/campaigns/:id/send — rate limit 10/min', () => {
  const SEND_CAMPAIGN_MAX = 10;

  test(`primeros ${SEND_CAMPAIGN_MAX} intentos no devuelven 429`, async () => {
    for (let i = 0; i < SEND_CAMPAIGN_MAX; i++) {
      const res = await app.inject({
        method:  'POST',
        url:     '/api/campaigns/nonexistent-campaign-id/send',
        headers: { cookie: `connex_access=${authCookie}` },
      });
      assert.notEqual(res.statusCode, 429, `Intento ${i + 1} no debería ser 429, recibió ${res.statusCode}`);
    }
  });

  test(`intento ${SEND_CAMPAIGN_MAX + 1} devuelve 429`, async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/campaigns/nonexistent-campaign-id/send',
      headers: { cookie: `connex_access=${authCookie}` },
    });
    assert.equal(res.statusCode, 429, `debería ser 429, recibió ${res.statusCode}: ${res.body}`);
  });
});

// ─── POST /api/ai/suggest-reply — max 20/min ─────────────────────────────────

describe('POST /api/ai/suggest-reply — rate limit 20/min', () => {
  const SUGGEST_REPLY_MAX = 20;

  test(`primeros ${SUGGEST_REPLY_MAX} intentos no devuelven 429`, async () => {
    for (let i = 0; i < SUGGEST_REPLY_MAX; i++) {
      const res = await app.inject({
        method:  'POST',
        url:     '/api/ai/suggest-reply',
        headers: {
          cookie:         `connex_access=${authCookie}`,
          'content-type': 'application/json',
        },
        payload: { conversationId: `nonexistent-conv-${i}` },
      });
      assert.notEqual(res.statusCode, 429, `Intento ${i + 1} no debería ser 429, recibió ${res.statusCode}`);
    }
  });

  test(`intento ${SUGGEST_REPLY_MAX + 1} devuelve 429`, async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/ai/suggest-reply',
      headers: {
        cookie:         `connex_access=${authCookie}`,
        'content-type': 'application/json',
      },
      payload: { conversationId: 'nonexistent-conv-final' },
    });
    assert.equal(res.statusCode, 429, `debería ser 429, recibió ${res.statusCode}: ${res.body}`);
  });
});

// ─── GET /api/search — max 60/min ────────────────────────────────────────────

describe('GET /api/search — rate limit 60/min', () => {
  const SEARCH_MAX = 60;

  test(`primeros ${SEARCH_MAX} intentos no devuelven 429`, async () => {
    for (let i = 0; i < SEARCH_MAX; i++) {
      const res = await app.inject({
        method:  'GET',
        url:     '/api/search?q=test',
        headers: { cookie: `connex_access=${authCookie}` },
      });
      assert.notEqual(res.statusCode, 429, `Intento ${i + 1} no debería ser 429, recibió ${res.statusCode}`);
    }
  });

  test(`intento ${SEARCH_MAX + 1} devuelve 429`, async () => {
    const res = await app.inject({
      method:  'GET',
      url:     '/api/search?q=test',
      headers: { cookie: `connex_access=${authCookie}` },
    });
    assert.equal(res.statusCode, 429, `debería ser 429, recibió ${res.statusCode}: ${res.body}`);
  });
});
