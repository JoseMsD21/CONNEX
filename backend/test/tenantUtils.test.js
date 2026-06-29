/**
 * Unit tests — tenantUtils.js (assertTenantScope, validateTenantId)
 * Run: node --test test/tenantUtils.test.js
 *
 * These are pure-function tests — no HTTP server, no DB, no app instance needed.
 *
 * Tests:
 *   1. assertTenantScope with matching IDs → does not throw
 *   2. assertTenantScope with different IDs in strict mode → throws 403
 *   3. validateTenantId with empty string → throws 400
 */

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');

// Force strict mode so assertTenantScope enforces the 403 path in all test cases
const ORIGINAL_STRICT = process.env.MULTI_TENANT_STRICT;
before(() => { process.env.MULTI_TENANT_STRICT = 'true'; });
after(() => {
  if (ORIGINAL_STRICT === undefined) {
    delete process.env.MULTI_TENANT_STRICT;
  } else {
    process.env.MULTI_TENANT_STRICT = ORIGINAL_STRICT;
  }
});

// Load AFTER setting env var so the module-level constant picks up 'true'
const { assertTenantScope, validateTenantId } = require('../src/utils/tenantUtils');

describe('assertTenantScope', () => {
  test('IDs iguales → no lanza', () => {
    const tenantId = 'tenant-abc';
    assert.doesNotThrow(
      () => assertTenantScope(tenantId, tenantId),
      'IDs iguales no deben lanzar ningún error',
    );
  });

  test('IDs distintos en modo strict → lanza error con statusCode 403', () => {
    const requestTenantId  = 'tenant-abc';
    const resourceTenantId = 'tenant-xyz';

    let thrownError = null;
    try {
      assertTenantScope(requestTenantId, resourceTenantId);
    } catch (err) {
      thrownError = err;
    }

    assert.ok(thrownError !== null, 'debe haber lanzado un error');
    assert.equal(thrownError.statusCode, 403, 'statusCode debe ser 403');
    assert.ok(
      thrownError.message.includes('Acceso denegado'),
      'mensaje debe indicar acceso denegado',
    );
  });
});

describe('validateTenantId', () => {
  test('valor vacío → lanza error con statusCode 400', () => {
    let thrownError = null;
    try {
      validateTenantId('');
    } catch (err) {
      thrownError = err;
    }

    assert.ok(thrownError !== null, 'debe haber lanzado un error');
    assert.equal(thrownError.statusCode, 400, 'statusCode debe ser 400');
    assert.ok(
      thrownError.message.includes('tenantId requerido'),
      'mensaje debe indicar que tenantId es requerido',
    );
  });
});
