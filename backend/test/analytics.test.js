// Integration tests for GET /api/analytics/* endpoints.
// Runs entirely in-memory — no SQL Server required.
// Uses the shared buildApp helper which forces db.isConfigured = false.
//
// sendSuccess spreads data at the top level: { success: true, ...data, timestamp }
// Fields are accessed directly on body (body.byDay, body.byChannel, etc.),
// NOT via body.data — this is the CONNEX standard response pattern.

const { test } = require('node:test');
const assert   = require('node:assert/strict');
const { buildApp, TEST_USER_EMAIL, TEST_USER_PASSWORD } = require('./helpers/buildApp');

// ---------------------------------------------------------------------------
// Helper: login and obtain Set-Cookie header for authenticated requests
// ---------------------------------------------------------------------------

async function loginAndGetCookie(app) {
  const res = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
  });
  const setCookie = res.headers['set-cookie'];
  // Extract connex_access cookie value from the Set-Cookie array
  const cookieHeader = Array.isArray(setCookie) ? setCookie.join('; ') : setCookie || '';
  return cookieHeader;
}

// ---------------------------------------------------------------------------
// Suite
// ---------------------------------------------------------------------------

test('Analytics endpoints', async (t) => {
  // analyticsRoutes is registered inside buildApp (added to helpers/buildApp.js)
  const app = await buildApp();
  const cookie = await loginAndGetCookie(app);

  // -------------------------------------------------------------------------
  // Auth guard — all analytics endpoints return 401 without cookie
  // -------------------------------------------------------------------------

  await t.test('GET /api/analytics/volume → 401 sin JWT', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/analytics/volume' });
    assert.equal(res.statusCode, 401);
  });

  await t.test('GET /api/analytics/response-time → 401 sin JWT', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/analytics/response-time' });
    assert.equal(res.statusCode, 401);
  });

  await t.test('GET /api/analytics/agent-perf → 401 sin JWT', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/analytics/agent-perf' });
    assert.equal(res.statusCode, 401);
  });

  await t.test('GET /api/analytics/messages → 401 sin JWT', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/analytics/messages' });
    assert.equal(res.statusCode, 401);
  });

  // -------------------------------------------------------------------------
  // Happy path — fallback in-memory data returned when DB is not configured
  // -------------------------------------------------------------------------

  // NOTE: sendSuccess() spreads the data object directly into the response body.
  // Shape: { success: true, byDay: [...], byChannel: [...], timestamp: "..." }
  // There is no nested `data` field — fields are at the root of the body.

  await t.test('GET /api/analytics/volume?range=week → 200 con estructura correcta', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/analytics/volume?range=week',
      headers: { cookie },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.payload);
    assert.equal(body.success, true);
    assert.ok(Array.isArray(body.byDay), 'byDay es un array');
    assert.ok(Array.isArray(body.byChannel), 'byChannel es un array');
    // Week range → 7 data points
    assert.equal(body.byDay.length, 7, 'byDay tiene 7 entradas para range=week');
    // Each day entry has required fields
    const firstDay = body.byDay[0];
    assert.ok('day' in firstDay, 'cada entrada de byDay tiene campo day');
    assert.ok('total' in firstDay, 'cada entrada de byDay tiene campo total');
  });

  await t.test('GET /api/analytics/volume?range=day → 200 con 1 punto', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/analytics/volume?range=day',
      headers: { cookie },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.payload);
    assert.equal(body.byDay.length, 1);
  });

  await t.test('GET /api/analytics/volume?range=month → 200 con 30 puntos', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/analytics/volume?range=month',
      headers: { cookie },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.payload);
    assert.equal(body.byDay.length, 30);
  });

  await t.test('GET /api/analytics/response-time?range=week → 200 con estructura correcta', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/analytics/response-time?range=week',
      headers: { cookie },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.payload);
    assert.equal(body.success, true);
    assert.ok(typeof body.overallAvgMinutes === 'number', 'overallAvgMinutes es número');
    assert.ok(Array.isArray(body.byAgent), 'byAgent es array');
    // Fallback returns 3 demo agents
    assert.equal(body.byAgent.length, 3);
    const agent = body.byAgent[0];
    assert.ok('agentName' in agent, 'agente tiene agentName');
    assert.ok('avgMinutes' in agent, 'agente tiene avgMinutes');
    assert.ok('conversationsHandled' in agent, 'agente tiene conversationsHandled');
  });

  await t.test('GET /api/analytics/agent-perf?range=week → 200 con tabla de agentes', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/analytics/agent-perf?range=week',
      headers: { cookie },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.payload);
    assert.equal(body.success, true);
    assert.ok(Array.isArray(body.agents), 'agents es array');
    assert.equal(body.agents.length, 3);
    const agent = body.agents[0];
    assert.ok('assigned' in agent, 'agente tiene assigned');
    assert.ok('resolved' in agent, 'agente tiene resolved');
    assert.ok('pending' in agent, 'agente tiene pending');
    assert.ok('resolutionRate' in agent, 'agente tiene resolutionRate');
    assert.ok(agent.resolutionRate >= 0 && agent.resolutionRate <= 100, 'resolutionRate es %');
  });

  await t.test('GET /api/analytics/messages?range=week → 200 con métricas de mensajes', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/analytics/messages?range=week',
      headers: { cookie },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.payload);
    assert.equal(body.success, true);
    assert.ok(typeof body.totalSent === 'number', 'totalSent es número');
    assert.ok(typeof body.totalReceived === 'number', 'totalReceived es número');
    assert.ok(Array.isArray(body.byChannel), 'byChannel es array');
    // Fallback has 3 channels
    assert.equal(body.byChannel.length, 3);
    const ch = body.byChannel[0];
    assert.ok('channel' in ch && 'sent' in ch && 'received' in ch, 'canal tiene channel, sent, received');
  });

  // -------------------------------------------------------------------------
  // Invalid range fallback — unknown range defaults to 'week' (7 days)
  // -------------------------------------------------------------------------

  await t.test('GET /api/analytics/volume?range=invalid → 200 usa default week', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/analytics/volume?range=invalid',
      headers: { cookie },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.payload);
    assert.equal(body.byDay.length, 7);
  });

  await app.close();
});
