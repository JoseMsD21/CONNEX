const quickRepliesController = require('../controllers/quickRepliesController');
const auth                   = require('../middleware/auth');
const resolveTenant          = require('../middleware/resolveTenant');

const preHandler = [auth, resolveTenant];

// Maximum field lengths — prevents oversized input from reaching the controller (SEC-NEW-01).
const MAX_SHORTCUT_LENGTH = 50;
const MAX_CONTENT_LENGTH  = 2000;

// SEC-NEW-01: Schema for POST /quick-replies — enforces required fields and max lengths.
const createQuickReplySchema = {
  body: {
    type: 'object',
    required: ['shortcut', 'content'],
    additionalProperties: false,
    properties: {
      shortcut: { type: 'string', maxLength: MAX_SHORTCUT_LENGTH },
      content:  { type: 'string', maxLength: MAX_CONTENT_LENGTH },
    },
  },
};

module.exports = async function quickRepliesRoutes(fastify) {
  fastify.get('/quick-replies',      { preHandler }, quickRepliesController.getQuickReplies);
  fastify.post('/quick-replies',     { preHandler, schema: createQuickReplySchema }, quickRepliesController.createQuickReply);
  fastify.delete('/quick-replies/:id', { preHandler }, quickRepliesController.deleteQuickReply);
};
