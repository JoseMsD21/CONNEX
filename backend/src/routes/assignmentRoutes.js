const assignmentController = require('../controllers/assignmentController');
const crmController        = require('../controllers/crmContactsController');
const auth = require('../middleware/auth');

// Routes mounted at /api prefix
module.exports = async function assignmentRoutes(fastify) {
  // Tenant-scoped assignment config and load (admin operations)
  fastify.get(
    '/tenants/:tenantId/assignment-config',
    { preHandler: auth },
    assignmentController.getAssignmentConfig,
  );
  fastify.put(
    '/tenants/:tenantId/assignment-config',
    { preHandler: auth, schema: { body: { type: 'object' } } },
    assignmentController.updateAssignmentConfig,
  );
  fastify.get(
    '/tenants/:tenantId/agent-load',
    { preHandler: auth },
    assignmentController.getTeamLoadSnapshot,
  );

  // Agent self-service status update
  fastify.put(
    '/agent/status',
    { preHandler: auth, schema: { body: { type: 'object' } } },
    assignmentController.setAgentStatus,
  );

  // Custom contact field definitions (tenant-scoped)
  fastify.get(
    '/tenants/:tenantId/contact-fields',
    { preHandler: auth },
    crmController.getCustomFieldDefinitions,
  );
  fastify.post(
    '/tenants/:tenantId/contact-fields',
    { preHandler: auth, schema: { body: { type: 'object' } } },
    crmController.createCustomFieldDefinition,
  );
  fastify.put(
    '/tenants/:tenantId/contact-fields/:fieldId',
    { preHandler: auth, schema: { body: { type: 'object' } } },
    crmController.updateCustomFieldDefinition,
  );
};
