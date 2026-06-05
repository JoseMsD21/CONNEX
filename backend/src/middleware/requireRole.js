/**
 * requireRole — Fastify preHandler factory for role-based access control.
 *
 * Usage:
 *   preHandler: [auth, resolveTenant, requireRole(['admin', 'owner'])]
 *
 * Reads request.tenantRole injected by resolveTenant middleware (MT-01).
 * Returns 403 if the caller's role is not in the allowedRoles list.
 * Returns 403 with a clear message if request.tenantRole is undefined
 * (meaning resolveTenant did not run or the user has no active tenant).
 */

'use strict';

const { sendError } = require('../utils/response');

/**
 * Builds the 403 error message listing the required roles.
 * @param {string[]} allowedRoles
 * @returns {string}
 */
const buildDeniedMessage = (allowedRoles) =>
  `Acceso denegado. Rol requerido: ${allowedRoles.join(', ')}`;

/**
 * Factory function that returns a Fastify preHandler.
 * @param {string[]} allowedRoles - Roles that are allowed through.
 * @returns {Function} Fastify preHandler (request, reply, done)
 */
const requireRole = (allowedRoles) => {
  return function checkTenantRole(request, reply, done) {
    const { tenantRole } = request;

    if (tenantRole === undefined || tenantRole === null) {
      return sendError(reply, 'Tenant no seleccionado', 403);
    }

    if (!allowedRoles.includes(tenantRole)) {
      return sendError(reply, buildDeniedMessage(allowedRoles), 403);
    }

    done();
  };
};

module.exports = requireRole;
