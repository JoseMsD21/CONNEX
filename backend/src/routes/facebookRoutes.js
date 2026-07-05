'use strict';

const {
  verifyWebhook,
  receiveWebhook,
  getConfig,
  saveConfig,
  sendReply,
} = require('../controllers/facebookController');
const auth             = require('../middleware/auth');
const resolveTenant    = require('../middleware/resolveTenant');
const checkUsageLimits = require('../middleware/checkUsageLimits');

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
  // High rate limit because Meta servers send bursts of updates from many FB pages.
  const WEBHOOK_RATE_LIMIT = { max: 1000, timeWindow: '1 minute' };
  fastify.get('/webhook',  { config: { rateLimit: WEBHOOK_RATE_LIMIT } }, verifyWebhook);
  fastify.post('/webhook', { config: { rateLimit: WEBHOOK_RATE_LIMIT } }, receiveWebhook);

  // Maximum field lengths — prevents oversized input from reaching the controller (SEC-NEW-01).
  const MAX_TOKEN_LENGTH   = 500;
  const MAX_ID_LENGTH      = 100;
  const MAX_CONTENT_LENGTH = 10000;

  // SEC-NEW-01: Schema for PUT /config — Facebook channel credentials (write-only fields).
  const saveConfigSchema = {
    body: {
      type: 'object',
      additionalProperties: false,
      properties: {
        pageId:          { type: 'string', maxLength: MAX_ID_LENGTH },
        pageAccessToken: { type: 'string', maxLength: MAX_TOKEN_LENGTH },
        appSecret:       { type: 'string', maxLength: MAX_TOKEN_LENGTH },
        verifyToken:     { type: 'string', maxLength: MAX_TOKEN_LENGTH },
      },
    },
  };

  // SEC-NEW-01: Schema for POST /send — outbound message to a Facebook Messenger recipient.
  // Field is named `text` (not `message`) to match the Facebook Messenger API convention.
  const sendReplySchema = {
    body: {
      type: 'object',
      required: ['conversationId', 'recipientId', 'text'],
      additionalProperties: false,
      properties: {
        conversationId: { type: 'string', maxLength: 50 },
        recipientId:    { type: 'string', maxLength: MAX_ID_LENGTH },
        text:           { type: 'string', maxLength: MAX_CONTENT_LENGTH },
      },
    },
  };

  // Protected — only authenticated agents can read/write config and send replies.
  // AUDIT-MT-03: GET now requires resolveTenant too — config is tenant-scoped
  // (Map keyed by tenantId in facebookService.js), so request.tenantId must be
  // set before the controller reads the caller's own tenant's config.
  fastify.get('/config', { preHandler: [auth, resolveTenant] }, getConfig);
  fastify.put('/config', { preHandler: [auth, resolveTenant], schema: saveConfigSchema }, saveConfig);
  fastify.post('/send', {
    preHandler: [auth, resolveTenant, checkUsageLimits('message')],
    schema: sendReplySchema,
  }, sendReply);
};
