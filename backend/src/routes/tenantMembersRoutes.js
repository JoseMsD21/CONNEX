const auth = require('../middleware/auth');
const resolveTenant = require('../middleware/resolveTenant');
const tenantMembersController = require('../controllers/tenantMembersController');
const tenantMembersService = require('../services/tenantMembersService');

// SEC-AUDIT-04: explicit whitelist schema for the role update body. Without
// this, the only guard against privilege escalation was a service-layer check
// reached after auth/resolveTenant — this schema rejects out-of-whitelist
// roles (and unexpected extra body fields) at the Fastify validation layer,
// before any business logic runs.
const updateRoleSchema = {
  body: {
    type: 'object',
    required: ['role'],
    additionalProperties: false,
    properties: {
      role: { type: 'string', enum: tenantMembersService.VALID_ROLES },
    },
  },
};

// MT-06: tenant members management endpoints.
// All routes require auth + resolveTenant. The controller validates that the
// URL :tenantId matches the JWT tenantId to prevent cross-tenant access.
module.exports = async (fastify) => {
  const preHandler = [auth, resolveTenant];

  fastify.get('/:tenantId/members', { preHandler }, tenantMembersController.listMembers);
  fastify.post('/:tenantId/members/invite', { preHandler }, tenantMembersController.inviteMember);
  fastify.delete('/:tenantId/members/:membId', { preHandler }, tenantMembersController.removeMember);
  fastify.patch(
    '/:tenantId/members/:membId/role',
    { preHandler, schema: updateRoleSchema },
    tenantMembersController.updateMemberRole
  );

  // BILLING-02: tenant usage query. The controller validates URL :id matches
  // the JWT tenantId to prevent cross-tenant data exposure.
  fastify.get('/:id/usage', { preHandler }, tenantMembersController.getTenantUsage);

  // Accepting an invitation is authenticated (user must be logged in) but does
  // not require resolveTenant — the invitation token determines the target tenant.
  fastify.post('/invitations/accept', { preHandler: auth }, tenantMembersController.acceptInvitation);
};
