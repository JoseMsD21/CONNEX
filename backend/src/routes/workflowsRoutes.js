/**
 * workflowsRoutes.js — Routes for workflow CRUD + toggle.
 * All routes require JWT authentication via the auth preHandler.
 *
 * Note: /api/workflows/:id/toggle is registered before /:id
 * to avoid Fastify treating "toggle" as a dynamic :id value.
 */

const auth = require('../middleware/auth');
const workflowsController = require('../controllers/workflowsController');

module.exports = async (fastify) => {
  fastify.get('/',              { preHandler: auth }, workflowsController.listWorkflows);
  fastify.get('/:id',           { preHandler: auth }, workflowsController.getWorkflow);
  fastify.post('/',             { preHandler: auth }, workflowsController.createWorkflow);
  fastify.put('/:id',           { preHandler: auth }, workflowsController.updateWorkflow);
  fastify.delete('/:id',        { preHandler: auth }, workflowsController.deleteWorkflow);
  fastify.patch('/:id/toggle',  { preHandler: auth }, workflowsController.toggleWorkflow);
};
