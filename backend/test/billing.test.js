/**
 * Integration tests — Billing middleware (checkUsageLimits) — QA-MEDIO-01
 *
 * Strategy:
 * - Unit-tests the middleware logic by invoking the factory directly and
 *   injecting a mock pool/DB so we can test DB-mode behaviour without SQL Server.
 * - The in-memory skip-path is verified via the buildApp HTTP layer.
 *
 * Run: node --test test/billing.test.js
 */

const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const { buildApp, TEST_USER_EMAIL, TEST_USER_PASSWORD, extractCookieValue } = require('./helpers/buildApp');

// ---------------------------------------------------------------------------
// Helpers: lightweight mock pool that returns configurable data
// ---------------------------------------------------------------------------

function makeMockPool({ usageRow = null, updateRowsAffected = 1 } = {}) {
  const requests = [];

  function makeRequest() {
    const inputs = {};
    return {
      input(name, _type, value) { inputs[name] = value; return this; },
      async query(sql) {
        requests.push({ sql: sql.trim(), inputs: { ...inputs } });
        // Mimic SELECT returning usageRow, UPDATE returning rowsAffected
        if (sql.trim().startsWith('SELECT')) {
          return { recordset: usageRow ? [usageRow] : [] };
        }
        return { rowsAffected: [updateRowsAffected] };
      },
    };
  }

  return { request: makeRequest, _requests: requests };
}

// Builds a minimal fake request/reply pair for preHandler invocation
function makeFakeReqReply({ tenantId = 'default' } = {}) {
  const captured = {};
  const reply = {
    status(code) { captured.statusCode = code; return this; },
    send(body)   { captured.body = body; return this; },
  };
  const request = { tenantId, log: { warn: () => {} } };
  return { request, reply, captured };
}

// ---------------------------------------------------------------------------
// Tests — in-memory skip path (via HTTP layer, db.isConfigured = false)
// ---------------------------------------------------------------------------

let app;
let authToken;

before(async () => {
  app = await buildApp();
  const loginRes = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
  });
  authToken = extractCookieValue(loginRes.headers['set-cookie'], 'connex_access');
  assert.ok(authToken, 'before(): login debe setear la cookie connex_access');
});

after(async () => { await app.close(); });

describe('checkUsageLimits — in-memory skip path', () => {
  test('GET /api/tenants/:id/usage → 200 cuando db.isConfigured = false', async () => {
    // The usage endpoint exists (BILLING-02 — verified QA-MEDIO-02) and works
    // in-memory mode returning a zero-usage object.
    const res = await app.inject({
      method:  'GET',
      url:     '/api/tenants/default/usage',
      headers: { authorization: `Bearer ${authToken}` },
    });
    assert.equal(res.statusCode, 200, 'debe responder 200');
    const body = JSON.parse(res.body);
    assert.equal(body.success, true, 'success debe ser true');
  });

  test('GET /api/tenants/:id/usage → 401 sin JWT', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/tenants/default/usage' });
    assert.equal(res.statusCode, 401);
  });
});

// ---------------------------------------------------------------------------
// Tests — middleware unit tests with mock pool (DB path)
// ---------------------------------------------------------------------------

describe('checkUsageLimits — DB path (mock pool)', () => {
  // We must patch db.isConfigured and db.connect *before* requiring the middleware
  // to force it down the DB code path.

  const db = require('../src/db/sqlServer');

  test('permite request cuando current < max (límite no alcanzado)', async () => {
    const usageRow = {
      maxMessagesPerMonth:  100,
      currentMonthMessages: 50,
      billingCycleResetAt:  null,
    };
    const pool = makeMockPool({ usageRow });
    const originalIsConfigured = db.isConfigured;
    const originalConnect = db.connect;
    db.isConfigured = true;
    db.connect = async () => pool;

    try {
      const checkUsageLimits = require('../src/middleware/checkUsageLimits');
      const handler = checkUsageLimits('message');
      const { request, reply, captured } = makeFakeReqReply({ tenantId: 'tenant-test' });

      await handler(request, reply);

      // Should NOT have called reply.status/send — request should pass through
      assert.equal(captured.statusCode, undefined, 'no debe bloquear el request');
    } finally {
      db.isConfigured = originalIsConfigured;
      db.connect = originalConnect;
    }
  });

  test('bloquea con 429 cuando current >= max (límite alcanzado)', async () => {
    const usageRow = {
      maxMessagesPerMonth:  100,
      currentMonthMessages: 100,
      billingCycleResetAt:  null,
    };
    const pool = makeMockPool({ usageRow });
    const originalIsConfigured = db.isConfigured;
    const originalConnect = db.connect;
    db.isConfigured = true;
    db.connect = async () => pool;

    try {
      // Clear require cache so the new db.isConfigured is seen
      delete require.cache[require.resolve('../src/middleware/checkUsageLimits')];
      const checkUsageLimits = require('../src/middleware/checkUsageLimits');
      const handler = checkUsageLimits('message');
      const { request, reply, captured } = makeFakeReqReply({ tenantId: 'tenant-test' });

      await handler(request, reply);

      assert.equal(captured.statusCode, 429, 'debe devolver 429');
      assert.equal(captured.body?.success, false, 'success debe ser false');
      assert.equal(captured.body?.error, 'Plan limit reached');
      assert.equal(captured.body?.usage?.current, 100);
      assert.equal(captured.body?.usage?.max,     100);
    } finally {
      db.isConfigured = originalIsConfigured;
      db.connect = originalConnect;
      delete require.cache[require.resolve('../src/middleware/checkUsageLimits')];
    }
  });

  test('permite request (fail-open) cuando tenant no existe en DB', async () => {
    // usageRow = null → recordset empty → middleware allows through
    const pool = makeMockPool({ usageRow: null });
    const originalIsConfigured = db.isConfigured;
    const originalConnect = db.connect;
    db.isConfigured = true;
    db.connect = async () => pool;

    try {
      delete require.cache[require.resolve('../src/middleware/checkUsageLimits')];
      const checkUsageLimits = require('../src/middleware/checkUsageLimits');
      const handler = checkUsageLimits('message');
      const { request, reply, captured } = makeFakeReqReply({ tenantId: 'nonexistent' });

      await handler(request, reply);

      assert.equal(captured.statusCode, undefined, 'fail-open: no debe bloquear');
    } finally {
      db.isConfigured = originalIsConfigured;
      db.connect = originalConnect;
      delete require.cache[require.resolve('../src/middleware/checkUsageLimits')];
    }
  });

  test('resetea ciclo y permite request cuando billingCycleResetAt está vencido', async () => {
    // Simulate expired billing cycle: reset date is in the past
    const expiredDate = new Date(Date.now() - 1000 * 60 * 60 * 24); // yesterday
    const usageRow = {
      maxMessagesPerMonth:  100,
      currentMonthMessages: 80,
      billingCycleResetAt:  expiredDate,
    };
    const pool = makeMockPool({ usageRow });
    const originalIsConfigured = db.isConfigured;
    const originalConnect = db.connect;
    db.isConfigured = true;
    db.connect = async () => pool;

    try {
      delete require.cache[require.resolve('../src/middleware/checkUsageLimits')];
      const checkUsageLimits = require('../src/middleware/checkUsageLimits');
      const handler = checkUsageLimits('message');
      const { request, reply, captured } = makeFakeReqReply({ tenantId: 'tenant-reset' });

      await handler(request, reply);

      // After reset, currentMonthMessages = 0 which is < 100 → allow through
      assert.equal(captured.statusCode, undefined, 'debe permitir tras reset de ciclo');
      // Verify that an UPDATE was issued for the reset
      const updateQuery = pool._requests.find(
        (r) => r.sql.startsWith('UPDATE') && r.sql.includes('currentMonthMessages = 0'),
      );
      assert.ok(updateQuery, 'debe emitir UPDATE para resetear el contador de ciclo');
    } finally {
      db.isConfigured = originalIsConfigured;
      db.connect = originalConnect;
      delete require.cache[require.resolve('../src/middleware/checkUsageLimits')];
    }
  });

  test('permite request (fail-open) cuando la conexión a DB falla', async () => {
    const originalIsConfigured = db.isConfigured;
    const originalConnect = db.connect;
    db.isConfigured = true;
    db.connect = async () => { throw new Error('Connection refused'); };

    try {
      delete require.cache[require.resolve('../src/middleware/checkUsageLimits')];
      const checkUsageLimits = require('../src/middleware/checkUsageLimits');
      const handler = checkUsageLimits('message');
      const { request, reply, captured } = makeFakeReqReply({ tenantId: 'tenant-fail' });

      await handler(request, reply);

      assert.equal(captured.statusCode, undefined, 'fail-open ante error de conexión');
    } finally {
      db.isConfigured = originalIsConfigured;
      db.connect = originalConnect;
      delete require.cache[require.resolve('../src/middleware/checkUsageLimits')];
    }
  });

  test('devuelve 400 cuando tenantId no está en el request', async () => {
    // This test verifies the guard at the top of the middleware handler.
    // We do NOT manipulate require.cache here — we invoke the already-loaded
    // module and rely on the db mock set before this describe block runs.
    const pool = makeMockPool();
    const originalIsConfigured = db.isConfigured;
    const originalConnect = db.connect;
    db.isConfigured = true;
    db.connect = async () => pool;

    try {
      // Use the already-required module (not cleared from cache) so the db
      // singleton the middleware imported is the same one we just patched.
      const checkUsageLimits = require('../src/middleware/checkUsageLimits');
      const handler = checkUsageLimits('message');

      const captured = {};
      const reply = {
        status(code) { captured.statusCode = code; return this; },
        send(body)   { captured.body = body; return this; },
      };
      // tenantId is explicitly set to null to trigger the guard
      const request = { tenantId: null, log: { warn: () => {} } };

      await handler(request, reply);

      assert.equal(captured.statusCode, 400, 'debe devolver 400 sin tenantId');
      assert.equal(captured.body?.success, false);
    } finally {
      db.isConfigured = originalIsConfigured;
      db.connect = originalConnect;
    }
  });
});
