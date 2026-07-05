const pipelineController = require('../controllers/pipelineController');
const auth               = require('../middleware/auth');
const resolveTenant      = require('../middleware/resolveTenant');
const requireRole        = require('../middleware/requireRole');

const authAndTenant = [auth, resolveTenant];
const adminOnly     = [auth, resolveTenant, requireRole(['admin', 'owner'])];

// Maximum field lengths — prevents oversized input from reaching the controller (SEC-NEW-01).
const MAX_STAGE_NAME_LENGTH = 100;
const MAX_STAGE_COLOR_LENGTH = 20; // hex color, e.g. '#6B7280'
const MAX_STAGE_ID_LENGTH   = 50;
const MAX_NOTES_LENGTH      = 1000;

// SEC-NEW-01: Schema for POST/PUT /stages — controller requires name.
const stageSchema = {
  body: {
    type: 'object',
    required: ['name'],
    additionalProperties: false,
    properties: {
      name:      { type: 'string', maxLength: MAX_STAGE_NAME_LENGTH },
      color:     { type: 'string', maxLength: MAX_STAGE_COLOR_LENGTH },
      sortOrder: { type: 'number' },
      isDefault: { type: 'boolean' },
    },
  },
};

// SEC-NEW-01: Schema for PATCH /conversations/:id/stage.
// stageId is explicitly nullable — null removes the conversation from the pipeline.
const assignStageSchema = {
  body: {
    type: 'object',
    additionalProperties: false,
    properties: {
      stageId: { type: ['string', 'null'], maxLength: MAX_STAGE_ID_LENGTH },
    },
  },
};

// SEC-NEW-01: Schema for POST /contacts/:contactId/move — controller requires stageId.
const moveContactSchema = {
  body: {
    type: 'object',
    required: ['stageId'],
    additionalProperties: false,
    properties: {
      stageId: { type: 'string', maxLength: MAX_STAGE_ID_LENGTH },
      notes:   { type: ['string', 'null'], maxLength: MAX_NOTES_LENGTH },
    },
  },
};

module.exports = async function pipelineRoutes(fastify) {
  // List all pipeline stages for the caller's tenant.
  fastify.get('/stages', { preHandler: authAndTenant }, pipelineController.listStages);

  // Create a new pipeline stage (admin/owner only).
  fastify.post('/stages', { preHandler: adminOnly, schema: stageSchema }, pipelineController.createStage);

  // Update an existing pipeline stage by id (admin/owner only).
  fastify.put('/stages/:id', { preHandler: adminOnly, schema: stageSchema }, pipelineController.updateStage);

  // Delete a pipeline stage — 409 if conversations are assigned (admin/owner only).
  fastify.delete('/stages/:id', { preHandler: adminOnly }, pipelineController.deleteStage);

  // Assign (or remove) a conversation from a pipeline stage.
  // PATCH /api/pipeline/conversations/:id/stage  — stageId: null removes from pipeline.
  fastify.patch('/conversations/:id/stage', { preHandler: authAndTenant, schema: assignStageSchema }, pipelineController.assignStage);

  // Move a contact to a pipeline stage (UPSERT — one stage per contact per tenant).
  // POST /api/pipeline/contacts/:contactId/move  — body: { stageId, notes? }
  fastify.post('/contacts/:contactId/move', { preHandler: authAndTenant, schema: moveContactSchema }, pipelineController.moveContact);

  // Get the full Kanban board: all stages with their assigned contacts.
  // GET /api/pipeline/board
  fastify.get('/board', { preHandler: authAndTenant }, pipelineController.getKanbanBoard);
};
