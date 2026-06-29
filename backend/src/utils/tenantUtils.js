// tenantUtils.js — Row-Level Security helpers for multi-tenant data access.
//
// assertTenantScope: verifies that a fetched resource belongs to the requesting tenant.
// Use after loading a resource by ID, before returning it to the caller.
//
// validateTenantId: verifies that a tenantId is present and non-empty before
// using it in a DB query. Prevents accidental queries without a tenant filter.

const MULTI_TENANT_STRICT = process.env.MULTI_TENANT_STRICT !== 'false';

function assertTenantScope(tenantId, resourceTenantId) {
  if (!MULTI_TENANT_STRICT) {
    if (tenantId !== resourceTenantId) {
      console.warn(`[RLS] Cross-tenant access attempt: ${tenantId} → ${resourceTenantId}`);
    }
    return;
  }
  if (tenantId !== resourceTenantId) {
    const err = new Error('Acceso denegado: recurso fuera del scope del tenant');
    err.statusCode = 403;
    throw err;
  }
}

function validateTenantId(tenantId) {
  if (!tenantId || tenantId === 'undefined' || tenantId === '') {
    const err = new Error('tenantId requerido');
    err.statusCode = 400;
    throw err;
  }
}

module.exports = { assertTenantScope, validateTenantId };
