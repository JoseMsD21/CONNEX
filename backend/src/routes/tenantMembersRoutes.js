const auth = require('../middleware/auth');
const resolveTenant = require('../middleware/resolveTenant');
const tenantMembersController = require('../controllers/tenantMembersController');

// MT-06: tenant members management endpoints.
// All routes require auth + resolveTenant. The controller validates that the
// URL :tenantId matches the JWT tenantId to prevent cross-tenant access.
module.exports = async (fastify) => {
  const preHandler = [auth, resolveTenant];

  fastify.get('/:tenantId/members', { preHandler }, tenantMembersController.listMembers);
  fastify.post('/:tenantId/members/invite', { preHandler }, tenantMembersController.inviteMember);
  fastify.delete('/:tenantId/members/:membId', { preHandler }, tenantMembersController.removeMember);
  fastify.patch('/:tenantId/members/:membId/role', { preHandler }, tenantMembersController.updateMemberRole);

  // BILLING-02: tenant usage query. The controller validates URL :id matches
  // the JWT tenantId to prevent cross-tenant data exposure.
  fastify.get('/:id/usage', { preHandler }, tenantMembersController.getTenantUsage);

  // Accepting an invitation is authenticated (user must be logged in) but does
  // not require resolveTenant — the invitation token determines the target tenant.
  fastify.post('/invitations/accept', { preHandler: auth }, tenantMembersController.acceptInvitation);
};
