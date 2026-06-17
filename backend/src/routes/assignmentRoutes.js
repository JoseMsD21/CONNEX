const assignmentController = require('../controllers/assignmentController');
const crmController        = require('../controllers/crmContactsController');
const auth                 = require('../middleware/auth');
const resolveTenant        = require('../middleware/resolveTenant');

// MT-04: all assignment and custom-field routes use [auth, resolveTenant].
// Routes using :tenantId path param still need resolveTenant so controllers
// can use request.tenantId consistently instead of request.params.tenantId.
const preHandler = [auth, resolveTenant];

module.exports = async function assignmentRoutes(fastify) {
  fastify.get(
    '/tenants/:tenantId/assignment-config',
    { preHandler },
    assignmentController.getAssignmentConfig,
  );
  fastify.put(
    '/tenants/:tenantId/assignment-config',
    { preHandler, schema: { body: { type: 'object' } } },
    assignmentController.updateAssignmentConfig,
  );
  fastify.get(
    '/tenants/:tenantId/agent-load',
    { preHandler },
    assignmentController.getTeamLoadSnapshot,
  );

  // Agent self-service: read own current status
  fastify.get(
    '/agent/status',
    { preHandler },
    assignmentController.getAgentStatus,
  );

  // Agent self-service status update
  fastify.put(
    '/agent/status',
    { preHandler, schema: { body: { type: 'object' } } },
    assignmentController.setAgentStatus,
  );

  // Custom contact field definitions (tenant-scoped)
  fastify.get(
    '/tenants/:tenantId/contact-fields',
    { preHandler },
    crmController.getCustomFieldDefinitions,
  );
  fastify.post(
    '/tenants/:tenantId/contact-fields',
    { preHandler, schema: { body: { type: 'object' } } },
    crmController.createCustomFieldDefinition,
  );
  fastify.put(
    '/tenants/:tenantId/contact-fields/:fieldId',
    { preHandler, schema: { body: { type: 'object' } } },
    crmController.updateCustomFieldDefinition,
  );
};
