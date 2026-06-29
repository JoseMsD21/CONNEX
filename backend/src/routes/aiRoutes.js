const auth          = require('../middleware/auth');
const resolveTenant = require('../middleware/resolveTenant');
const aiController  = require('../controllers/aiController');

// MT-04: AI routes use [auth, resolveTenant] to inject request.tenantId.
const preHandler = [auth, resolveTenant];

// Maximum field lengths — prevents oversized input from reaching the controller (SEC-NEW-01).
const MAX_SYSTEM_PROMPT_LENGTH     = 10000;
const MAX_KEYWORD_LENGTH           = 100;
const MAX_KEYWORDS_COUNT           = 50;
const MAX_MODEL_NAME_LENGTH        = 100;
const MAX_CONVERSATION_ID_LENGTH   = 50;
const MAX_DRAFT_LENGTH             = 2000;

// SEC-NEW-01: Schema for PUT /config — all fields optional (partial update pattern).
// ALLOWED_CONFIG_FIELDS in the controller filters unknown properties as an extra layer.
const updateAiConfigSchema = {
  body: {
    type: 'object',
    additionalProperties: false,
    properties: {
      isEnabled:           { type: 'boolean' },
      autoReplyEnabled:    { type: 'boolean' },
      escalationEnabled:   { type: 'boolean' },
      provider:            { type: 'string', maxLength: MAX_MODEL_NAME_LENGTH },
      modelName:           { type: 'string', maxLength: MAX_MODEL_NAME_LENGTH },
      systemPrompt:        { type: 'string', maxLength: MAX_SYSTEM_PROMPT_LENGTH },
      monthlyTokenLimit:   { type: 'number', minimum: 0 },
      escalationKeywords:  {
        type: 'array',
        maxItems: MAX_KEYWORDS_COUNT,
        items: { type: 'string', maxLength: MAX_KEYWORD_LENGTH },
      },
    },
  },
};

// SEC-NEW-01: Schema for POST /suggest-reply.
const suggestReplySchema = {
  body: {
    type: 'object',
    required: ['conversationId'],
    additionalProperties: false,
    properties: {
      conversationId: { type: 'string', maxLength: MAX_CONVERSATION_ID_LENGTH },
      currentDraft:   { type: 'string', maxLength: MAX_DRAFT_LENGTH },
    },
  },
};

module.exports = async (fastify) => {
  fastify.get('/config',         { preHandler }, aiController.getConfig);
  fastify.put('/config',         { preHandler, schema: updateAiConfigSchema }, aiController.updateConfig);
  fastify.get('/usage',          { preHandler }, aiController.getUsage);
  fastify.post('/suggest-reply', { preHandler, schema: suggestReplySchema }, aiController.suggestReply);
};
