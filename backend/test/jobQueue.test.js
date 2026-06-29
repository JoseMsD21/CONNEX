/**
 * Integration tests — jobQueue.js + POST /api/reports/generate
 * Run: node --test test/jobQueue.test.js
 *
 * Uses the in-memory fallback (no Redis required) since the test env
 * does not have REDIS_URL defined. All jobs execute via setImmediate.
 *
 * Tests:
 *   1. enqueueJob() returns { jobId } where jobId is a UUID v4 string
 *   2. getJobStatus('id-que-no-existe') returns null
 *   3. After enqueueJob, getJobStatus(jobId) returns object with valid status
 *   4. POST /api/reports/generate (authenticated) → 202 + { jobId }
 */

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');

const { buildApp, extractCookieValue } = require('./helpers/buildApp');
const { enqueueJob, getJobStatus }     = require('../src/queues/jobQueue');

// UUID v4 regex: 8-4-4-4-12 hex characters
const UUID_V4_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const VALID_STATUSES = ['pending', 'running', 'completed', 'failed'];

let app;
let authToken;

before(async () => {
  app = await buildApp();
  const loginRes = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: 'testuser@connex.test', password: 'TestPass123!' },
  });
  authToken = extractCookieValue(loginRes.headers['set-cookie'], 'connex_access');
});

after(async () => { await app.close(); });

describe('jobQueue — unit (in-memory fallback)', () => {
  test('enqueueJob() retorna { jobId } que es un UUID v4 válido', async () => {
    const result = await enqueueJob('report:generate', { tenantId: 'test-tenant' });

    assert.ok(result !== null && typeof result === 'object', 'debe retornar un objeto');
    assert.ok('jobId' in result, 'el objeto debe tener la propiedad jobId');
    assert.equal(typeof result.jobId, 'string', 'jobId debe ser un string');
    assert.match(result.jobId, UUID_V4_REGEX, 'jobId debe tener formato UUID v4');
  });

  test('getJobStatus() con id inexistente retorna null', async () => {
    const result = await getJobStatus('id-que-definitivamente-no-existe-abc123');
    assert.equal(result, null, 'debe retornar null para un jobId desconocido');
  });

  test('después de enqueueJob, getJobStatus() retorna objeto con status válido', async () => {
    const { jobId } = await enqueueJob('report:generate', { tenantId: 'test-tenant' });
    const status = await getJobStatus(jobId);

    assert.ok(status !== null, 'getJobStatus debe encontrar el job recién encolado');
    assert.ok(typeof status === 'object', 'el resultado debe ser un objeto');
    assert.ok('status' in status, 'el objeto debe tener la propiedad status');
    assert.ok(
      VALID_STATUSES.includes(status.status),
      `status debe ser uno de [${VALID_STATUSES.join(', ')}], recibido: "${status.status}"`,
    );
  });
});

describe('POST /api/reports/generate — HTTP (via buildApp)', () => {
  test('con token válido → 202 + { success: true, jobId: UUID v4 }', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/reports/generate',
      headers: { authorization: `Bearer ${authToken}` },
    });

    assert.equal(res.statusCode, 202, `esperado 202, recibido ${res.statusCode}`);

    const body = JSON.parse(res.payload);
    assert.equal(body.success, true, 'success debe ser true');
    assert.ok('jobId' in body, 'respuesta debe contener jobId');
    assert.equal(typeof body.jobId, 'string', 'jobId debe ser un string');
    assert.match(body.jobId, UUID_V4_REGEX, 'jobId debe tener formato UUID v4');
  });

  test('sin token → 401', async () => {
    const res = await app.inject({
      method: 'POST',
      url:    '/api/reports/generate',
    });
    assert.equal(res.statusCode, 401, `esperado 401, recibido ${res.statusCode}`);
  });
});
