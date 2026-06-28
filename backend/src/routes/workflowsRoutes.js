const auth                = require('../middleware/auth');
const resolveTenant       = require('../middleware/resolveTenant');
const requireRole         = require('../middleware/requireRole');
const workflowsController = require('../controllers/workflowsController');

// MT-04: workflows routes use [auth, resolveTenant] to inject request.tenantId.
// Static segments (/validate, /:id/toggle, /:id/execute) registered before /:id
// to avoid Fastify treating "validate" or "execute" as dynamic :id values.
// requireRole(['owner','admin']) returns a preHandler function — spread into the array.
const preHandler     = [auth, resolveTenant];
const adminHandler   = [auth, resolveTenant, requireRole(['owner', 'admin'])];

module.exports = async (fastify) => {
  fastify.get('/',                 { preHandler },    workflowsController.listWorkflows);
  fastify.get('/:id',              { preHandler },    workflowsController.getWorkflow);
  fastify.post('/',                { preHandler },    workflowsController.createWorkflow);
  fastify.post('/validate',        { preHandler },    workflowsController.validateSteps);
  fastify.put('/:id',              { preHandler },    workflowsController.updateWorkflow);
  fastify.delete('/:id',           { preHandler },    workflowsController.deleteWorkflow);
  fastify.patch('/:id/toggle',     { preHandler },    workflowsController.toggleWorkflow);
  fastify.post('/:id/execute',     { preHandler: adminHandler }, workflowsController.executeWorkflow);
};
