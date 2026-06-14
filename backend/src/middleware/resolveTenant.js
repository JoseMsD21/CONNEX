// resolveTenant.js — Multi-tenant middleware for CONNEX.
// Execute AFTER auth.js. Validates that the JWT tenant is still active.
//
// MULTI_TENANT_STRICT=false (default):
//   Accepts tenantId='default' without a DB lookup. Supports existing tests
//   and single-tenant operation before MT-04 activates this middleware on routes.
//
// MULTI_TENANT_STRICT=true (activate in MT-08):
//   Enforces tenant_members verification for ALL tenants, including 'default'.

const tenantMembersService = require('../services/tenantMembersService');
const { sendError } = require('../utils/response');

const IS_STRICT = process.env.MULTI_TENANT_STRICT === 'true';

const resolveTenant = async (request, reply) => {
  const tenantId = request.user?.tenantId;

  // JWT was issued without tenantId — user never completed login with tenant context.
  if (!tenantId) {
    return sendError(reply, 'Tenant no seleccionado. Usa POST /api/auth/switch-tenant.', 400);
  }

  // Compatibility mode: accept 'default' tenant without a DB round-trip.
  // This keeps all existing tests green during the MT-01..MT-04 transition window.
  if (!IS_STRICT && tenantId === 'default') {
    request.tenantId = 'default';
    request.tenantRole = request.user.tenantRole || 'owner';
    return;
  }

  // Strict or non-default tenant: verify that the membership is still active.
  // Covers: tenant deleted, membership removed, membership deactivated.
  let membership = null;
  try {
    membership = await tenantMembersService.getMemberByUserId(tenantId, request.user.sub);
  } catch (err) {
    request.log.error({ message: err.message }, 'resolveTenant: membership lookup failed');
    return sendError(reply, 'Error al verificar acceso al tenant', 500);
  }

  // Token claims a tenantId this user does not actively belong to.
  // Could indicate stale token or token tampering — deny access.
  if (!membership || !membership.isActive) {
    return sendError(reply, 'Acceso denegado al tenant', 403);
  }

  // Inject normalized tenant context into request for use in controllers.
  request.tenantId = tenantId;
  request.tenantRole = membership.role;
  request.tenantMembership = membership;
};

module.exports = resolveTenant;
