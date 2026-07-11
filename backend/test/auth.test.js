/**
 * Integration tests — Auth endpoints
 * Run: node --test test/auth.test.js
 */
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const fastify = require('fastify');
const bcrypt  = require('bcryptjs');
const { buildApp, TEST_USER_EMAIL, TEST_USER_PASSWORD, extractCookieValue, normalizeCookieHeaders } = require('./helpers/buildApp');

// ─── Rate-limit app factory (QA-02) ─────────────────────────────────────────
//
// buildApp() deliberately skips @fastify/rate-limit so individual tests never
// hit the cap. This helper creates a dedicated Fastify instance WITH rate-limit
// wired directly to the /api/auth/login route, hardcoding max=5 regardless of
// NODE_ENV. This avoids the module-cache problem where authRoutes.js evaluates
// MAX_AUTH_ATTEMPTS once at load time and the value is frozen for the process.
//
const RATE_LIMIT_MAX    = 5;
const RATE_LIMIT_WINDOW = 15 * 60 * 1000; // 15 min in ms

async function buildRateLimitedApp() {
  const db = require('../src/db/sqlServer');
  db.isConfigured = false;

  const { inMemoryUsers }  = require('../src/services/authService');
  const authController     = require('../src/controllers/authController');
  const errorHandler       = require('../src/middleware/errorHandler');
  const TEST_BCRYPT_ROUNDS = 1;

  const rateLimitedApp = fastify({ logger: false });

  await rateLimitedApp.register(require('@fastify/cors'),       { origin: '*' });
  await rateLimitedApp.register(require('@fastify/cookie'));
  await rateLimitedApp.register(require('@fastify/rate-limit'), {
    global:     false,
    keyGenerator: (req) => req.ip,
  });

  // Register only the login endpoint with the production rate-limit cap (5).
  // Avoids module-cache issues with authRoutes.js MAX_AUTH_ATTEMPTS evaluated at load time.
  const loginSchema = {
    body: {
      type: 'object',
      required: ['email', 'password'],
      additionalProperties: false,
      properties: {
        email:      { type: 'string', maxLength: 254 },
        password:   { type: 'string', maxLength: 128 },
        rememberMe: { type: 'boolean' },
      },
    },
  };

  rateLimitedApp.post('/api/auth/login', {
    config: { rateLimit: { max: RATE_LIMIT_MAX, timeWindow: RATE_LIMIT_WINDOW } },
    schema: loginSchema,
  }, authController.login);

  rateLimitedApp.setErrorHandler(errorHandler);

  const alreadySeeded = inMemoryUsers.some(u => u.email === TEST_USER_EMAIL);
  if (!alreadySeeded) {
    const hash = await bcrypt.hash(TEST_USER_PASSWORD, TEST_BCRYPT_ROUNDS);
    inMemoryUsers.push({
      id:       'test-user-001',
      email:    TEST_USER_EMAIL,
      name:     'Test User',
      password: hash,
      role:     'user',
    });
  }

  await rateLimitedApp.ready();
  return rateLimitedApp;
}

let app;
// authToken extracted from Set-Cookie so tests can use Authorization: Bearer fallback
let authToken;

// Unique suffix prevents 409 if the email was previously inserted into a real DB
const RUN_ID    = Date.now();
const NEW_EMAIL = `nuevo${RUN_ID}@connex.test`;

before(async () => {
  app = await buildApp();
  // buildApp() already stubs pwnedPasswordChecker.isPasswordPwned to `false`
  // for the whole suite (see helpers/buildApp.js) — no per-file setup needed.
  // The HIBP-specific describe block below overrides it locally for 3 tests.
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
  });
  // Login no longer returns a token in the body — extract from Set-Cookie header
  const cookies = res.headers['set-cookie'];
  authToken = extractCookieValue(cookies, 'connex_access');
  assert.ok(authToken, 'before(): login debe setear la cookie connex_access');
});

after(async () => { await app.close(); });

// ─── Health ─────────────────────────────────────────────────────────────────

test('GET /api/health → 200 con status OK', async () => {
  const res = await app.inject({ method: 'GET', url: '/api/health' });
  assert.equal(res.statusCode, 200);
  assert.equal(JSON.parse(res.body).status, 'OK');
});

// ─── Register ───────────────────────────────────────────────────────────────

test('POST /api/auth/register → 201 setea cookie y devuelve usuario', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/register',
    payload: { email: NEW_EMAIL, password: 'NuevoPass123!', name: 'Nuevo Usuario' },
  });
  assert.equal(res.statusCode, 201);
  const body = JSON.parse(res.body);
  // sendSuccess spreads the payload — user is at top level, not nested under data
  assert.ok(body.user?.email, 'debe retornar datos del usuario');
  const cookies = res.headers['set-cookie'];
  assert.ok(extractCookieValue(cookies, 'connex_access'), 'debe setear connex_access cookie');
  assert.ok(extractCookieValue(cookies, 'connex_refresh'), 'debe setear connex_refresh cookie');
});

test('POST /api/auth/register → 409 si el email ya existe', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/register',
    payload: { email: TEST_USER_EMAIL, password: 'OtraPass123!' },
  });
  assert.equal(res.statusCode, 409);
});

test('POST /api/auth/register → 400 si faltan campos', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/register',
    payload: { email: 'solo@email.com' },
  });
  assert.equal(res.statusCode, 400);
});

// ─── AUDIT-SEC-06: register() debe aplicar la misma política de contraseña
// que changePassword (8+ caracteres, mayúscula, dígito, carácter especial) ───

test('POST /api/auth/register → 400 con contraseña débil (1 solo carácter)', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/register',
    payload: { email: `debil${RUN_ID}@connex.test`, password: 'a' },
  });
  assert.equal(res.statusCode, 400);
  assert.match(JSON.parse(res.body).error, /contraseña/i);
});

test('POST /api/auth/register → 400 con contraseña sin mayúscula, número o carácter especial', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/register',
    payload: { email: `debil2${RUN_ID}@connex.test`, password: 'todaminuscula' },
  });
  assert.equal(res.statusCode, 400);
});

test('POST /api/auth/register → 201 con contraseña que cumple la política completa', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/register',
    payload: { email: `fuerte${RUN_ID}@connex.test`, password: 'FuertePass123!', name: 'Password Fuerte' },
  });
  assert.equal(res.statusCode, 201);
  const body = JSON.parse(res.body);
  assert.ok(body.user?.email, 'debe retornar datos del usuario con contraseña válida');
});

// ─── HIBP: chequeo de contraseñas comprometidas (Pwned Passwords, k-Anonymity) ─
//
// pwnedPasswordChecker.isPasswordPwned se monkey-patchea directamente sobre el
// objeto del módulo (mismo patrón que telegramService.getBotInfo en
// channels.test.js) para que estos tests sean deterministas y nunca dependan
// de conectividad real a api.pwnedpasswords.com.

describe('HIBP — chequeo de contraseñas comprometidas', () => {
  const pwnedPasswordChecker = require('../src/utils/pwnedPasswordChecker');

  // Restore to the suite-wide deterministic stub (always false, set in the
  // top-level before() above) rather than the real network implementation —
  // no test in this file should ever call the real HIBP API.
  after(() => {
    pwnedPasswordChecker.isPasswordPwned = async () => false;
  });

  test('POST /api/auth/register → 400 si la contraseña está comprometida (HIBP mockeado true)', async () => {
    pwnedPasswordChecker.isPasswordPwned = async () => true;
    const res = await app.inject({
      method:  'POST',
      url:     '/api/auth/register',
      payload: { email: `pwned${RUN_ID}@connex.test`, password: 'ComprometidaPass123!' },
    });
    assert.equal(res.statusCode, 400);
    assert.match(JSON.parse(res.body).error, /(expuesta|brecha)/i);
  });

  test('POST /api/auth/register → 201 si la contraseña no está comprometida (HIBP mockeado false)', async () => {
    pwnedPasswordChecker.isPasswordPwned = async () => false;
    const res = await app.inject({
      method:  'POST',
      url:     '/api/auth/register',
      payload: { email: `nopwned${RUN_ID}@connex.test`, password: 'NoComprometida123!' },
    });
    assert.equal(res.statusCode, 201);
    const body = JSON.parse(res.body);
    assert.ok(body.user?.email, 'debe retornar datos del usuario');
  });

  test('POST /api/auth/register → 201 si la API de HIBP falla (fail-open, resuelve false)', async () => {
    // Simulates the real fail-open contract of isPasswordPwned: any internal
    // error (timeout, network down, malformed response) resolves to false
    // rather than propagating — see pwnedPasswordChecker.js.
    pwnedPasswordChecker.isPasswordPwned = async () => false;
    const res = await app.inject({
      method:  'POST',
      url:     '/api/auth/register',
      payload: { email: `hibpfail${RUN_ID}@connex.test`, password: 'ApiCaida123!' },
    });
    assert.equal(res.statusCode, 201, 'una falla de HIBP no debe bloquear el registro');
  });
});

// ─── Login ──────────────────────────────────────────────────────────────────

test('POST /api/auth/login → 200 setea cookies y devuelve usuario (sin token en body)', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  // sendSuccess spreads the payload — user is at top level, not nested under data
  assert.ok(body.user?.email, 'debe retornar datos del usuario');
  assert.equal(body.token, undefined, 'no debe exponer el token en el body');
  const cookies = res.headers['set-cookie'];
  assert.ok(extractCookieValue(cookies, 'connex_access'), 'debe setear connex_access cookie');
  assert.ok(extractCookieValue(cookies, 'connex_refresh'), 'debe setear connex_refresh cookie');
});

test('POST /api/auth/login → 401 con contraseña incorrecta', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: TEST_USER_EMAIL, password: 'ContraseñaIncorrecta' },
  });
  assert.equal(res.statusCode, 401);
  assert.equal(JSON.parse(res.body).error, 'Credenciales inválidas');
});

test('POST /api/auth/login → 401 con email inexistente', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: 'noexiste@connex.test', password: 'cualquierPass' },
  });
  assert.equal(res.statusCode, 401);
  assert.equal(JSON.parse(res.body).error, 'Credenciales inválidas');
});

test('POST /api/auth/login → 400 si faltan campos', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: TEST_USER_EMAIL },
  });
  assert.equal(res.statusCode, 400);
});

// ─── Turnstile: chequeo anti-bot (Cloudflare) ──────────────────────────────
//
// turnstileVerifier.verifyTurnstileToken se monkey-patchea directamente sobre
// el objeto del módulo (mismo patrón que pwnedPasswordChecker.isPasswordPwned
// en el describe de HIBP arriba) para que estos tests sean deterministas y
// nunca dependan de conectividad real a challenges.cloudflare.com.
//
// isTurnstileEnabled() lee TURNSTILE_SECRET_KEY directamente de process.env
// en cada llamada (nunca la cachea) — por eso alcanza con setear/borrar la
// variable de entorno entre casos, sin necesidad de volver a requerir el
// módulo.

describe('Turnstile — chequeo anti-bot (Cloudflare)', () => {
  const turnstileVerifier = require('../src/utils/turnstileVerifier');
  const ORIGINAL_TURNSTILE_SECRET_KEY = process.env.TURNSTILE_SECRET_KEY;

  // Restores both the env var and the mocked function to a safe, no-network
  // state after this block, so no test outside it is affected.
  after(() => {
    if (ORIGINAL_TURNSTILE_SECRET_KEY === undefined) {
      delete process.env.TURNSTILE_SECRET_KEY;
    } else {
      process.env.TURNSTILE_SECRET_KEY = ORIGINAL_TURNSTILE_SECRET_KEY;
    }
    turnstileVerifier.verifyTurnstileToken = async () => ({ ok: true });
  });

  test('POST /api/auth/register y /login → funcionan sin turnstileToken cuando TURNSTILE_SECRET_KEY no está definida', async () => {
    delete process.env.TURNSTILE_SECRET_KEY;

    const registerRes = await app.inject({
      method:  'POST',
      url:     '/api/auth/register',
      payload: { email: `noturnstile${RUN_ID}@connex.test`, password: 'SinTurnstile123!' },
    });
    assert.equal(registerRes.statusCode, 201, 'register debe funcionar igual que antes, sin enviar turnstileToken');

    const loginRes = await app.inject({
      method:  'POST',
      url:     '/api/auth/login',
      payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
    });
    assert.equal(loginRes.statusCode, 200, 'login debe funcionar igual que antes, sin enviar turnstileToken');
  });

  test('POST /api/auth/register → 400 si Cloudflare rechaza el token (TURNSTILE_SECRET_KEY definida)', async () => {
    process.env.TURNSTILE_SECRET_KEY = 'test-turnstile-secret';
    turnstileVerifier.verifyTurnstileToken = async () => ({ ok: false, reason: 'invalid_token' });
    try {
      const res = await app.inject({
        method:  'POST',
        url:     '/api/auth/register',
        payload: {
          email: `turnstilebad${RUN_ID}@connex.test`, password: 'TurnstileBad123!', turnstileToken: 'fake-token',
        },
      });
      assert.equal(res.statusCode, 400);
      assert.match(JSON.parse(res.body).error, /verificaci[oó]n de seguridad/i);
    } finally {
      delete process.env.TURNSTILE_SECRET_KEY;
    }
  });

  test('POST /api/auth/login → 400 si Cloudflare rechaza el token (TURNSTILE_SECRET_KEY definida)', async () => {
    process.env.TURNSTILE_SECRET_KEY = 'test-turnstile-secret';
    turnstileVerifier.verifyTurnstileToken = async () => ({ ok: false, reason: 'invalid_token' });
    try {
      const res = await app.inject({
        method:  'POST',
        url:     '/api/auth/login',
        payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD, turnstileToken: 'fake-token' },
      });
      assert.equal(res.statusCode, 400);
      assert.match(JSON.parse(res.body).error, /verificaci[oó]n de seguridad/i);
    } finally {
      delete process.env.TURNSTILE_SECRET_KEY;
    }
  });

  test('POST /api/auth/register → 201 si el servicio de Cloudflare falla (fail-open, no bloquea)', async () => {
    process.env.TURNSTILE_SECRET_KEY = 'test-turnstile-secret';
    // Simulates the real fail-open contract of verifyTurnstileToken: a
    // timeout/network error resolves to { ok: true, failedOpen: true }
    // rather than throwing — see turnstileVerifier.js.
    turnstileVerifier.verifyTurnstileToken = async () => ({ ok: true, failedOpen: true });
    try {
      const res = await app.inject({
        method:  'POST',
        url:     '/api/auth/register',
        payload: {
          email: `turnstilefail${RUN_ID}@connex.test`, password: 'TurnstileFail123!', turnstileToken: 'any-token',
        },
      });
      assert.equal(res.statusCode, 201, 'una falla del servicio de Cloudflare no debe bloquear el registro');
    } finally {
      delete process.env.TURNSTILE_SECRET_KEY;
    }
  });

  test('POST /api/auth/login → 200 si el servicio de Cloudflare falla (fail-open, no bloquea)', async () => {
    process.env.TURNSTILE_SECRET_KEY = 'test-turnstile-secret';
    turnstileVerifier.verifyTurnstileToken = async () => ({ ok: true, failedOpen: true });
    try {
      const res = await app.inject({
        method:  'POST',
        url:     '/api/auth/login',
        payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD, turnstileToken: 'any-token' },
      });
      assert.equal(res.statusCode, 200, 'una falla del servicio de Cloudflare no debe bloquear el login');
    } finally {
      delete process.env.TURNSTILE_SECRET_KEY;
    }
  });
});

// ─── Refresh ─────────────────────────────────────────────────────────────────

test('POST /api/auth/refresh → 401 sin cookie', async () => {
  const res = await app.inject({
    method: 'POST',
    url:    '/api/auth/refresh',
  });
  assert.equal(res.statusCode, 401);
});

test('POST /api/auth/refresh → 200 con refresh cookie válida', async () => {
  // Login fresh to get a valid refresh token
  const loginRes = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
  });
  const loginCookies = loginRes.headers['set-cookie'];
  const refreshToken = extractCookieValue(loginCookies, 'connex_refresh');
  assert.ok(refreshToken, 'login debe proveer connex_refresh');

  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/refresh',
    headers: { cookie: `connex_refresh=${refreshToken}` },
  });
  assert.equal(res.statusCode, 200);
  // Fastify may return a string (not array) when only one cookie is set
  assert.ok(
    extractCookieValue(res.headers['set-cookie'], 'connex_access'),
    'refresh debe setear nueva connex_access cookie'
  );
});

// ─── Logout ──────────────────────────────────────────────────────────────────

test('POST /api/auth/logout → 200 y cookies con Max-Age=0', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/logout',
    headers: { cookie: `connex_access=${authToken}` },
  });
  assert.equal(res.statusCode, 200);
  const cookies = normalizeCookieHeaders(res.headers['set-cookie']);
  assert.ok(cookies.length > 0, 'debe devolver Set-Cookie headers');
  const accessCleared = cookies.some(c => c.startsWith('connex_access=') && c.includes('Max-Age=0'));
  const refreshCleared = cookies.some(c => c.startsWith('connex_refresh=') && c.includes('Max-Age=0'));
  assert.ok(accessCleared, 'connex_access debe tener Max-Age=0');
  assert.ok(refreshCleared, 'connex_refresh debe tener Max-Age=0');
});

// ─── Change Password ──────────────────────────────────────────────────────────

test('POST /api/auth/change-password → 200 con JWT válido (Bearer fallback)', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/change-password',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { currentPassword: TEST_USER_PASSWORD, newPassword: 'NuevaPass456!' },
  });
  assert.equal(res.statusCode, 200);
  // sendSuccess spreads the payload — message is at top level, not nested under data
  assert.ok(JSON.parse(res.body).message);
});

test('POST /api/auth/change-password → 401 sin JWT', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/change-password',
    payload: { currentPassword: TEST_USER_PASSWORD, newPassword: 'NuevaPass456!' },
  });
  assert.equal(res.statusCode, 401);
});

test('POST /api/auth/change-password → 400 si faltan campos', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/change-password',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { currentPassword: TEST_USER_PASSWORD },
  });
  assert.equal(res.statusCode, 400);
});

// ─── Get Tenants (MT-07) ──────────────────────────────────────────────────────

test('GET /api/auth/tenants → 200 con JWT válido, devuelve array de membresías', async () => {
  // Seed a membership in tenantMembersService for the test user so getUserMemberships
  // returns at least one entry. In production the login flow populates this via SQL JOIN.
  // In-memory mode the two stores (authController and tenantMembersService) are independent.
  const tenantMembersService = require('../src/services/tenantMembersService');
  await tenantMembersService.addMember('default', 'test-user-001', 'owner');

  const res = await app.inject({
    method:  'GET',
    url:     '/api/auth/tenants',
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.ok(Array.isArray(body.tenants), 'tenants debe ser un array');
  assert.ok(body.tenants.length >= 1, 'debe devolver al menos 1 membresía');
  const first = body.tenants[0];
  assert.ok(first.tenantId, 'cada membresía debe tener tenantId');
  assert.ok(first.role, 'cada membresía debe tener role');
});

test('GET /api/auth/tenants → 401 sin JWT', async () => {
  const res = await app.inject({
    method: 'GET',
    url:    '/api/auth/tenants',
  });
  assert.equal(res.statusCode, 401);
});

// ─── QA-02: Rate limiting en POST /api/auth/login ────────────────────────────
//
// Security rule (docs/SECURITY.md): máximo 5 intentos por IP cada 15 minutos.
// The 6th request within the same window must be rejected with HTTP 429.
// A separate Fastify instance with @fastify/rate-limit active is used so the
// main test suite never hits the rate cap and individual tests remain independent.

describe('QA-02: Rate limiting en /api/auth/login', () => {
  let rateLimitApp;

  before(async () => {
    rateLimitApp = await buildRateLimitedApp();
  });

  after(async () => {
    if (rateLimitApp) await rateLimitApp.close();
  });

  test('el 6to request en 15min devuelve 429 Too Many Requests', async () => {
    const REQUESTS_BEFORE_LIMIT = RATE_LIMIT_MAX; // 5 allowed
    const loginPayload = {
      email:    TEST_USER_EMAIL,
      password: 'IntentoCorrecto1!',
    };

    // Send RATE_LIMIT_MAX requests — these consume all allowed attempts
    for (let i = 0; i < REQUESTS_BEFORE_LIMIT; i++) {
      await rateLimitApp.inject({
        method:  'POST',
        url:     '/api/auth/login',
        payload: loginPayload,
      });
    }

    // The 6th request must be blocked by rate-limit middleware
    const blockedRes = await rateLimitApp.inject({
      method:  'POST',
      url:     '/api/auth/login',
      payload: loginPayload,
    });

    assert.equal(
      blockedRes.statusCode,
      429,
      'el 6to intento de login debe ser rechazado con 429 (rate limit)'
    );
  });
});
