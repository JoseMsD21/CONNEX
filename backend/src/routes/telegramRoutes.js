const {
  receiveWebhook,
  getConfig,
  saveConfig,
  sendReply,
} = require('../controllers/telegramController');
const auth             = require('../middleware/auth');
const resolveTenant    = require('../middleware/resolveTenant');
const checkUsageLimits = require('../middleware/checkUsageLimits');

// Maximum field lengths — prevents oversized input from reaching the controller (SEC-NEW-01).
const MAX_TOKEN_LENGTH   = 500;
const MAX_CONTENT_LENGTH = 10000;

// SEC-NEW-01: Schema for PUT /config — Telegram bot token (write-only, never returned in GET).
const saveConfigSchema = {
  body: {
    type: 'object',
    required: ['botToken'],
    additionalProperties: false,
    properties: {
      botToken: { type: 'string', maxLength: MAX_TOKEN_LENGTH },
    },
  },
};

// SEC-NEW-01: Schema for POST /send — outbound message to a Telegram chat.
// Controller uses `chatId` and `content` as field names (matching telegramController.sendReply).
const sendReplySchema = {
  body: {
    type: 'object',
    required: ['conversationId', 'chatId', 'content'],
    additionalProperties: false,
    properties: {
      conversationId: { type: 'string', maxLength: 50 },
      chatId:         { type: ['string', 'number'] },
      content:        { type: 'string', maxLength: MAX_CONTENT_LENGTH },
    },
  },
};

module.exports = async (fastify) => {
  // Public — Telegram calls this endpoint to deliver message updates.
  // High rate limit because Telegram servers send bursts of updates.
  const WEBHOOK_RATE_LIMIT = { max: 1000, timeWindow: '1 minute' };
  fastify.post('/webhook', { config: { rateLimit: WEBHOOK_RATE_LIMIT } }, receiveWebhook);

  // Protected — only authenticated agents can read/write config and send replies.
  // MT-04: /send requires resolveTenant so request.tenantId is set before the handler runs.
  // BILLING-02: checkUsageLimits enforces per-tenant monthly message quotas.
  // AUDIT-MT-03: getConfig/saveConfig are tenant-scoped (Map keyed by tenantId in
  // telegramService.js) — resolveTenant is required so request.tenantId is set before
  // the controller reads/writes the config for the caller's own tenant, not another's.
  fastify.get('/config', { preHandler: [auth, resolveTenant] }, getConfig);
  fastify.put('/config', { preHandler: [auth, resolveTenant], schema: saveConfigSchema }, saveConfig);
  fastify.post('/send', {
    preHandler: [auth, resolveTenant, checkUsageLimits('message')],
    schema: sendReplySchema,
  }, sendReply);
};
