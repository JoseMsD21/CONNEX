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

// Maximum field lengths — prevents oversized input from reaching the controller (SEC-NEW-01).
const MAX_NAME_LENGTH         = 100;
const MAX_TRIGGER_TYPE_LENGTH = 50;
const MAX_TRIGGER_VAL_LENGTH  = 500;
const MAX_ACTION_TYPE_LENGTH  = 50;
const MAX_ACTION_VAL_LENGTH   = 2000;

// SEC-NEW-01: Schema for POST / — enforces required fields and max lengths.
const createWorkflowSchema = {
  body: {
    type: 'object',
    required: ['name', 'triggerType', 'actionType'],
    additionalProperties: false,
    properties: {
      name:         { type: 'string', maxLength: MAX_NAME_LENGTH },
      triggerType:  { type: 'string', maxLength: MAX_TRIGGER_TYPE_LENGTH },
      triggerValue: { type: 'string', maxLength: MAX_TRIGGER_VAL_LENGTH },
      actionType:   { type: 'string', maxLength: MAX_ACTION_TYPE_LENGTH },
      actionValue:  { type: 'string', maxLength: MAX_ACTION_VAL_LENGTH },
      isActive:     { type: 'boolean' },
    },
  },
};

// SEC-NEW-01: Schema for PUT /:id — same fields as create; none required on update.
const updateWorkflowSchema = {
  body: {
    type: 'object',
    additionalProperties: false,
    properties: {
      name:         { type: 'string', maxLength: MAX_NAME_LENGTH },
      triggerType:  { type: 'string', maxLength: MAX_TRIGGER_TYPE_LENGTH },
      triggerValue: { type: 'string', maxLength: MAX_TRIGGER_VAL_LENGTH },
      actionType:   { type: 'string', maxLength: MAX_ACTION_TYPE_LENGTH },
      actionValue:  { type: 'string', maxLength: MAX_ACTION_VAL_LENGTH },
      isActive:     { type: 'boolean' },
    },
  },
};

module.exports = async (fastify) => {
  fastify.get('/',                 { preHandler },    workflowsController.listWorkflows);
  fastify.get('/:id',              { preHandler },    workflowsController.getWorkflow);
  fastify.post('/',                { preHandler, schema: createWorkflowSchema }, workflowsController.createWorkflow);
  fastify.post('/validate',        { preHandler },    workflowsController.validateSteps);
  fastify.put('/:id',              { preHandler, schema: updateWorkflowSchema }, workflowsController.updateWorkflow);
  fastify.delete('/:id',           { preHandler },    workflowsController.deleteWorkflow);
  fastify.patch('/:id/toggle',     { preHandler },    workflowsController.toggleWorkflow);
  fastify.post('/:id/execute',     { preHandler: adminHandler }, workflowsController.executeWorkflow);
};
