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

// SEC-NEW-02: /suggest-reply calls the Claude API directly — direct monetary cost per
// call (input+output tokens). aiController.js already applies a 1500ms per-agent app-level
// throttle, but that only debounces bursts from the same tab; it is not a hard Fastify-level
// cap and does not protect against multiple tabs/scripts hammering the endpoint. 20/min per
// IP still allows an agent to request a suggestion on every few messages of a busy chat.
const SUGGEST_REPLY_RATE_LIMIT = { max: 20, timeWindow: '1 minute' };

module.exports = async (fastify) => {
  fastify.get('/config',         { preHandler }, aiController.getConfig);
  fastify.put('/config',         { preHandler, schema: updateAiConfigSchema }, aiController.updateConfig);
  fastify.get('/usage',          { preHandler }, aiController.getUsage);
  fastify.post('/suggest-reply', {
    preHandler,
    schema: suggestReplySchema,
    config: { rateLimit: SUGGEST_REPLY_RATE_LIMIT },
  }, aiController.suggestReply);
};
