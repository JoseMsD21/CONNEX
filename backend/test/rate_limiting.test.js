/**
 * Integration tests — Rate limiting on auth endpoints (AUDIT-ALTO-14)
 * Run: node --test test/rate_limiting.test.js
 *
 * Builds a dedicated Fastify instance with @fastify/rate-limit enabled
 * and NODE_ENV=production so MAX_AUTH_ATTEMPTS resolves to 5.
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fastify = require('fastify');

const RATE_LIMIT_MESSAGE = 'Demasiados intentos. Intenta de nuevo en 15 minutos.';
const AUTH_RATE_WINDOW_MS = 15 * 60 * 1000;
const MAX_AUTH_ATTEMPTS_PROD = 5;

const BAD_PAYLOAD = { email: 'nonexistent@connex.test', password: 'WrongPassword!' };

async function buildRateLimitedApp() {
  const db = require('../src/db/sqlServer');
  db.isConfigured = false;

  const prevNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';

  // Force authRoutes to re-evaluate MAX_AUTH_ATTEMPTS with NODE_ENV=production
  delete require.cache[require.resolve('../src/routes/authRoutes')];
  const authRoutes = require('../src/routes/authRoutes');

  process.env.NODE_ENV = prevNodeEnv;

  const errorHandler = require('../src/middleware/errorHandler');
  const app = fastify({ logger: false });

  await app.register(require('@fastify/cors'), { origin: '*' });
  await app.register(require('@fastify/cookie'));
  await app.register(require('@fastify/rate-limit'), {
    global: false,
    errorResponseBuilder: (_req, _ctx) => {
      const err = new Error(RATE_LIMIT_MESSAGE);
      err.statusCode = 429;
      return err;
    },
  });

  app.register(authRoutes, { prefix: '/api/auth' });
  app.setErrorHandler(errorHandler);

  await app.ready();
  return app;
}

let app;

before(async () => {
  app = await buildRateLimitedApp();
});

after(async () => {
  await app.close();
  // Restore authRoutes module cache to avoid contaminating other test suites
  delete require.cache[require.resolve('../src/routes/authRoutes')];
});

test('Rate limit — primeros intentos devuelven 401, no 429', async () => {
  for (let i = 0; i < MAX_AUTH_ATTEMPTS_PROD; i++) {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/auth/login',
      payload: BAD_PAYLOAD,
    });
    assert.equal(
      res.statusCode, 401,
      `Intento ${i + 1} debería ser 401, recibió ${res.statusCode}`,
    );
  }
});

test(`Rate limit — intento ${MAX_AUTH_ATTEMPTS_PROD + 1} devuelve 429`, async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: BAD_PAYLOAD,
  });
  assert.equal(res.statusCode, 429, `El intento ${MAX_AUTH_ATTEMPTS_PROD + 1} debería ser 429`);
  const body = JSON.parse(res.body);
  assert.ok(
    body.message?.includes('Demasiados') || body.error?.includes('Demasiados'),
    'La respuesta 429 debe incluir mensaje de rate limit',
  );
});
