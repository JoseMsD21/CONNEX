const pipelineController = require('../controllers/pipelineController');
const auth               = require('../middleware/auth');
const resolveTenant      = require('../middleware/resolveTenant');
const requireRole        = require('../middleware/requireRole');

const authAndTenant = [auth, resolveTenant];
const adminOnly     = [auth, resolveTenant, requireRole(['admin', 'owner'])];

module.exports = async function pipelineRoutes(fastify) {
  // List all pipeline stages for the caller's tenant.
  fastify.get('/stages', { preHandler: authAndTenant }, pipelineController.listStages);

  // Create a new pipeline stage (admin/owner only).
  fastify.post('/stages', { preHandler: adminOnly, schema: { body: { type: 'object' } } }, pipelineController.createStage);

  // Update an existing pipeline stage by id (admin/owner only).
  fastify.put('/stages/:id', { preHandler: adminOnly, schema: { body: { type: 'object' } } }, pipelineController.updateStage);

  // Delete a pipeline stage — 409 if conversations are assigned (admin/owner only).
  fastify.delete('/stages/:id', { preHandler: adminOnly }, pipelineController.deleteStage);

  // Assign (or remove) a conversation from a pipeline stage.
  // PATCH /api/pipeline/conversations/:id/stage  — stageId: null removes from pipeline.
  fastify.patch('/conversations/:id/stage', { preHandler: authAndTenant, schema: { body: { type: 'object' } } }, pipelineController.assignStage);

  // Move a contact to a pipeline stage (UPSERT — one stage per contact per tenant).
  // POST /api/pipeline/contacts/:contactId/move  — body: { stageId, notes? }
  fastify.post('/contacts/:contactId/move', { preHandler: authAndTenant, schema: { body: { type: 'object' } } }, pipelineController.moveContact);

  // Get the full Kanban board: all stages with their assigned contacts.
  // GET /api/pipeline/board
  fastify.get('/board', { preHandler: authAndTenant }, pipelineController.getKanbanBoard);
};
