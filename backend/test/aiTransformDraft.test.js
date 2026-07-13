/**
 * Integration tests — POST /api/ai/transform-draft (COMP-04)
 * Run: node --test test/aiTransformDraft.test.js
 *
 * All tests use in-memory fallback (db.isConfigured = false). No SQL Server
 * required. buildApp() does not register @fastify/rate-limit, so the route's
 * `config: { rateLimit }` option is inert here — only the app-level
 * transformThrottleMap (1500ms per tenant+user) applies, exactly like the
 * existing suggest-reply tests in ai.test.js.
 *
 * Source of truth read before writing these assertions:
 *   - backend/src/controllers/aiController.js
 *       (transformDraft, TRANSFORM_TYPES, transformThrottleMap, SUGGESTION_THROTTLE_MS=1500)
 *   - backend/src/routes/aiRoutes.js (transformDraftSchema — required text+transformType,
 *       transformType enum, additionalProperties:false)
 *   - backend/src/utils/response.js (sendSuccess spreads `data` at the TOP LEVEL of the
 *       response body — transformedText is NOT nested under `data`)
 *   - backend/src/services/aiService.js (transformDraftText never throws; with no
 *       ANTHROPIC_API_KEY configured in the test env, generateResponse resolves to
 *       null — "demo mode" — so the happy-path assertions check `success:true` and
 *       the presence of the `transformedText` key, not a specific non-null value)
 */
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');

// Force in-memory fallback before requiring any service (BACKEND_GUIDE.md pattern)
const db = require('../src/db/sqlServer');
db.isConfigured = false;

// /api/ai/transform-draft is registered by buildAppPhase3 (Phase 3 route set),
// NOT by the generic buildApp() helper — confirmed by reading
// test/helpers/buildApp.js's registerRoutes(), which never requires
// src/routes/aiRoutes.js. ai.test.js (the existing reference suite for
// /api/ai/*) already uses buildAppPhase3 for this exact reason.
const { extractCookieValue } = require('./helpers/buildApp');
const { buildAppPhase3, TEST_USER_EMAIL, TEST_USER_PASSWORD } = require('./helpers/buildAppPhase3');

// Same 1500ms window as SUGGESTION_THROTTLE_MS in aiController.js — waiting
// slightly longer (1600ms) guarantees the throttle window has fully elapsed,
// matching the existing pattern in ai.test.js's suggest-reply tests.
const THROTTLE_WAIT_MS = 1600;
const waitForThrottleWindow = () => new Promise((resolve) => setTimeout(resolve, THROTTLE_WAIT_MS));

const VALID_TRANSFORM_TYPES = ['change_tone', 'translate', 'fix_grammar', 'simplify'];

let app;
let authToken;

before(async () => {
  app = await buildAppPhase3();
  const loginRes = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
  });
  authToken = extractCookieValue(loginRes.headers['set-cookie'], 'connex_access');
  assert.ok(authToken, 'before(): login debe setear la cookie connex_access');
});

after(async () => { await app.close(); });

// ─── Auth / validation ──────────────────────────────────────────────────────

describe('POST /api/ai/transform-draft — validación y auth', () => {
  test('→ 401 sin JWT', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/ai/transform-draft',
      payload: { text: 'hola como estas', transformType: 'change_tone' },
    });
    assert.equal(res.statusCode, 401);
  });

  test('→ 400 falta text', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/ai/transform-draft',
      headers: { authorization: `Bearer ${authToken}` },
      payload: { transformType: 'change_tone' },
    });
    assert.equal(res.statusCode, 400);
  });

  test('→ 400 falta transformType', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/ai/transform-draft',
      headers: { authorization: `Bearer ${authToken}` },
      payload: { text: 'hola como estas' },
    });
    assert.equal(res.statusCode, 400);
  });

  test('→ 400 transformType fuera del enum permitido', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/ai/transform-draft',
      headers: { authorization: `Bearer ${authToken}` },
      payload: { text: 'hola como estas', transformType: 'make_it_shakespearean' },
    });
    assert.equal(res.statusCode, 400);
  });
});

// ─── Happy path — transformedText en el nivel superior del body ────────────

describe('POST /api/ai/transform-draft — happy path (COMP-04)', () => {
  test('→ 200 body válido, transformedText a nivel superior (no anidado bajo data)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/ai/transform-draft',
      headers: { authorization: `Bearer ${authToken}` },
      payload: { text: 'hola como estas', transformType: 'change_tone' },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.equal(body.success, true);
    // sendSuccess() spreads `data` at the top level — never under a "data" key.
    assert.ok('transformedText' in body, 'transformedText debe estar en el nivel superior del body');
    assert.equal(body.data, undefined, 'el body no debe tener una key "data" anidada');
    assert.equal(body.throttled, undefined, 'una llamada exitosa (no throttled) no debe incluir el campo throttled');
  });

  test('→ 200 con { transformedText: null, throttled: true } en una llamada inmediata siguiente (< 1500ms)', async () => {
    // No wait here on purpose — this call lands inside the 1500ms throttle
    // window opened by the previous test (same tenant+user throttle key).
    const res = await app.inject({
      method: 'POST',
      url: '/api/ai/transform-draft',
      headers: { authorization: `Bearer ${authToken}` },
      payload: { text: 'otro texto cualquiera', transformType: 'translate' },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.equal(body.transformedText, null);
    assert.equal(body.throttled, true);
  });
});

// ─── Los 4 transformType válidos responden 200 sin error ───────────────────

describe('POST /api/ai/transform-draft — los 4 transformType válidos (COMP-04)', () => {
  for (const transformType of VALID_TRANSFORM_TYPES) {
    test(`transformType=${transformType} → 200 sin error`, async () => {
      await waitForThrottleWindow();
      const res = await app.inject({
        method: 'POST',
        url: '/api/ai/transform-draft',
        headers: { authorization: `Bearer ${authToken}` },
        payload: { text: 'texto de prueba para transformar', transformType },
      });
      assert.equal(res.statusCode, 200);
      const body = JSON.parse(res.body);
      assert.equal(body.success, true);
      assert.equal(body.error, undefined);
    });
  }
});
