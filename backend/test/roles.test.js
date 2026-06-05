/**
 * Unit tests — requireRole middleware
 * Run: node --test test/roles.test.js
 *
 * These are pure unit tests. They mock request and reply directly
 * without spinning up the Fastify app or needing JWT/DB.
 * requireRole reads only request.tenantRole — nothing else is needed.
 */

'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

const requireRole = require('../src/middleware/requireRole');

// ─── Mock helpers ────────────────────────────────────────────────────────────

/**
 * Creates a minimal mock Fastify reply that captures the response
 * sent by sendError/sendSuccess.
 */
const buildMockReply = () => {
  const state = { statusCode: null, body: null };
  const reply = {
    status(code) { state.statusCode = code; return reply; },
    send(body)   { state.body = body; return reply; },
    _state: state,
  };
  return reply;
};

/**
 * Creates a minimal mock Fastify request with the given tenantRole.
 * @param {string|undefined} tenantRole
 */
const buildMockRequest = (tenantRole) => ({ tenantRole });

/**
 * Invokes the middleware and resolves once done() or sendError fires.
 * Returns { passed: true } if done() was called, or the reply state otherwise.
 */
const invokeMiddleware = (handler, tenantRole) => {
  const request = buildMockRequest(tenantRole);
  const reply   = buildMockReply();
  let doneCalled = false;
  const done = () => { doneCalled = true; };

  handler(request, reply, done);

  if (doneCalled) return { passed: true };
  return reply._state;
};

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('requireRole', () => {

  test('owner con requireRole([owner, admin]) → pasa al siguiente handler (done llamado)', () => {
    const handler = requireRole(['owner', 'admin']);
    const result  = invokeMiddleware(handler, 'owner');

    assert.deepEqual(result, { passed: true },
      'owner debe pasar cuando owner está en la lista de roles permitidos');
  });

  test('viewer con requireRole([owner, admin]) → 403 denegado', () => {
    const handler = requireRole(['owner', 'admin']);
    const result  = invokeMiddleware(handler, 'viewer');

    assert.equal(result.statusCode, 403,
      'viewer debe recibir 403 cuando el rol no está en la lista permitida');
    assert.equal(result.body.success, false,
      'el cuerpo de la respuesta debe tener success: false');
    assert.ok(
      result.body.error.includes('owner') && result.body.error.includes('admin'),
      'el mensaje de error debe listar los roles requeridos'
    );
  });

  test('tenantRole undefined → 403 Tenant no seleccionado', () => {
    const handler = requireRole(['owner', 'admin']);
    const result  = invokeMiddleware(handler, undefined);

    assert.equal(result.statusCode, 403,
      'tenantRole undefined debe generar 403');
    assert.equal(result.body.success, false,
      'el cuerpo debe tener success: false');
    assert.ok(
      result.body.error.includes('Tenant no seleccionado'),
      'el mensaje debe indicar que el tenant no está seleccionado'
    );
  });

  test('agent con requireRole([agent, admin, owner]) → pasa al siguiente handler', () => {
    const handler = requireRole(['agent', 'admin', 'owner']);
    const result  = invokeMiddleware(handler, 'agent');

    assert.deepEqual(result, { passed: true },
      'agent debe pasar cuando agent está en la lista de roles permitidos');
  });

  test('admin con requireRole([owner]) → 403 denegado', () => {
    const handler = requireRole(['owner']);
    const result  = invokeMiddleware(handler, 'admin');

    assert.equal(result.statusCode, 403,
      'admin debe recibir 403 cuando solo owner es permitido');
    assert.ok(
      result.body.error.includes('owner'),
      'el mensaje debe listar owner como rol requerido'
    );
  });

  test('tenantRole null → 403 Tenant no seleccionado', () => {
    const handler = requireRole(['owner', 'admin', 'agent']);
    const result  = invokeMiddleware(handler, null);

    assert.equal(result.statusCode, 403,
      'tenantRole null debe generar 403 igual que undefined');
    assert.ok(
      result.body.error.includes('Tenant no seleccionado'),
      'el mensaje debe indicar tenant no seleccionado para null también'
    );
  });

  test('viewer con requireRole([viewer]) → pasa al siguiente handler', () => {
    const handler = requireRole(['viewer']);
    const result  = invokeMiddleware(handler, 'viewer');

    assert.deepEqual(result, { passed: true },
      'viewer debe pasar cuando viewer es el único rol requerido y el usuario es viewer');
  });

  test('requireRole retorna una función (factory pattern verificado)', () => {
    const handler = requireRole(['owner']);
    assert.equal(typeof handler, 'function',
      'requireRole debe retornar una función, no ejecutarla directamente');
  });

});
