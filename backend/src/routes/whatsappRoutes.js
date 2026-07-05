const {
  verifyWebhook,
  receiveWebhook,
  getConfig,
  saveConfig,
  sendReply,
} = require('../controllers/whatsappController');
const auth               = require('../middleware/auth');
const resolveTenant      = require('../middleware/resolveTenant');
const checkUsageLimits   = require('../middleware/checkUsageLimits');

// Maximum field lengths — prevents oversized input from reaching the controller (SEC-NEW-01).
const MAX_TOKEN_LENGTH   = 500;
const MAX_ID_LENGTH      = 100;
const MAX_CONTENT_LENGTH = 10000;

// SEC-NEW-01: Schema for PUT /config — WhatsApp channel credentials.
// Sensitive fields (accessToken, appSecret) are write-only; never returned in GET.
const saveConfigSchema = {
  body: {
    type: 'object',
    additionalProperties: false,
    properties: {
      phoneNumberId:       { type: 'string', maxLength: MAX_ID_LENGTH },
      businessAccountId:   { type: 'string', maxLength: MAX_ID_LENGTH },
      accessToken:         { type: 'string', maxLength: MAX_TOKEN_LENGTH },
      verifyToken:         { type: 'string', maxLength: MAX_TOKEN_LENGTH },
      appSecret:           { type: 'string', maxLength: MAX_TOKEN_LENGTH },
    },
  },
};

// SEC-NEW-01: Schema for POST /send — outbound message to a WhatsApp phone number.
// Controller uses `toPhone` and `content` as field names (matching whatsappController.sendReply).
const sendReplySchema = {
  body: {
    type: 'object',
    required: ['conversationId', 'toPhone', 'content'],
    additionalProperties: false,
    properties: {
      conversationId: { type: 'string', maxLength: 50 },
      toPhone:        { type: 'string', maxLength: 30 },
      content:        { type: 'string', maxLength: MAX_CONTENT_LENGTH },
    },
  },
};

module.exports = async (fastify) => {
  // Capture raw body as Buffer so HMAC-SHA256 signature can be verified in receiveWebhook
  fastify.addContentTypeParser('application/json', { parseAs: 'buffer' }, (req, body, done) => {
    req.rawBody = body;
    try {
      done(null, body.length ? JSON.parse(body.toString()) : {});
    } catch (err) {
      err.statusCode = 400;
      done(err);
    }
  });

  // Public — Meta calls these directly to verify the webhook and deliver messages.
  // High rate limit because Meta servers send bursts of updates from many phone numbers.
  const WEBHOOK_RATE_LIMIT = { max: 1000, timeWindow: '1 minute' };
  fastify.get('/webhook',  { config: { rateLimit: WEBHOOK_RATE_LIMIT } }, verifyWebhook);
  fastify.post('/webhook', { config: { rateLimit: WEBHOOK_RATE_LIMIT } }, receiveWebhook);

  // Protected — only authenticated agents can read/write config and send replies.
  // MT-04: /send requires resolveTenant so request.tenantId is set before the handler runs.
  // BILLING-02: checkUsageLimits enforces per-tenant monthly message quotas.
  // AUDIT-MT-03: getConfig/saveConfig are tenant-scoped (Map keyed by tenantId in
  // whatsappService.js) — resolveTenant is required so request.tenantId is set before
  // the controller reads/writes the config for the caller's own tenant, not another's.
  fastify.get('/config', { preHandler: [auth, resolveTenant] }, getConfig);
  fastify.put('/config', { preHandler: [auth, resolveTenant], schema: saveConfigSchema }, saveConfig);
  fastify.post('/send', {
    preHandler: [auth, resolveTenant, checkUsageLimits('message')],
    schema: sendReplySchema,
  }, sendReply);
};
