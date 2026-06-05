const auth                = require('../middleware/auth');
const resolveTenant       = require('../middleware/resolveTenant');
const workflowsController = require('../controllers/workflowsController');

// MT-04: workflows routes use [auth, resolveTenant] to inject request.tenantId.
// /:id/toggle registered before /:id to avoid Fastify treating "toggle" as dynamic :id.
const preHandler = [auth, resolveTenant];

module.exports = async (fastify) => {
  fastify.get('/',             { preHandler }, workflowsController.listWorkflows);
  fastify.get('/:id',          { preHandler }, workflowsController.getWorkflow);
  fastify.post('/',            { preHandler }, workflowsController.createWorkflow);
  fastify.put('/:id',          { preHandler }, workflowsController.updateWorkflow);
  fastify.delete('/:id',       { preHandler }, workflowsController.deleteWorkflow);
  fastify.patch('/:id/toggle', { preHandler }, workflowsController.toggleWorkflow);
};
