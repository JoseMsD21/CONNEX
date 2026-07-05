const tagsController = require('../controllers/tagsController');
const auth           = require('../middleware/auth');
const resolveTenant  = require('../middleware/resolveTenant');

// MT-04: tags routes use [auth, resolveTenant] to inject request.tenantId.
const preHandler = [auth, resolveTenant];

// Maximum field lengths — prevents oversized input from reaching the controller (SEC-NEW-01).
// 50 chars is generous for a tag label (e.g. "Cliente VIP - Renovación urgente") without
// allowing a tag to become a paragraph.
const MAX_TAG_NAME_LENGTH  = 50;
const MAX_TAG_COLOR_LENGTH = 20; // hex color, e.g. '#3B82F6'

// SEC-NEW-01: Schema for POST / — controller requires name; color is optional.
const createTagSchema = {
  body: {
    type: 'object',
    required: ['name'],
    additionalProperties: false,
    properties: {
      name:  { type: 'string', maxLength: MAX_TAG_NAME_LENGTH },
      color: { type: 'string', maxLength: MAX_TAG_COLOR_LENGTH },
    },
  },
};

// SEC-NEW-01: Schema for PUT /:id — both fields optional (partial update pattern).
const updateTagSchema = {
  body: {
    type: 'object',
    additionalProperties: false,
    properties: {
      name:  { type: 'string', maxLength: MAX_TAG_NAME_LENGTH },
      color: { type: 'string', maxLength: MAX_TAG_COLOR_LENGTH },
    },
  },
};

module.exports = async function tagsRoutes(fastify) {
  fastify.get('/',    { preHandler }, tagsController.getTags);
  fastify.post('/',   { preHandler, schema: createTagSchema }, tagsController.createTag);
  fastify.put('/:id', { preHandler, schema: updateTagSchema }, tagsController.updateTag);
  fastify.delete('/:id', { preHandler }, tagsController.deleteTag);
  fastify.get('/:id/conversations', { preHandler }, tagsController.getConversationsByTag);
};
