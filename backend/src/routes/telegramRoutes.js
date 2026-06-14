const {
  receiveWebhook,
  getConfig,
  saveConfig,
  sendReply,
} = require('../controllers/telegramController');
const auth             = require('../middleware/auth');
const resolveTenant    = require('../middleware/resolveTenant');
const checkUsageLimits = require('../middleware/checkUsageLimits');

module.exports = async (fastify) => {
  // Public — Telegram calls this endpoint to deliver message updates
  fastify.post('/webhook', receiveWebhook);

  // Protected — only authenticated agents can read/write config and send replies.
  // MT-04: /send requires resolveTenant so request.tenantId is set before the handler runs.
  // BILLING-02: checkUsageLimits enforces per-tenant monthly message quotas.
  // getConfig and saveConfig read the global channel config (not tenant-scoped yet — MT-09).
  fastify.get('/config', { preHandler: auth }, getConfig);
  fastify.put('/config', { preHandler: auth }, saveConfig);
  fastify.post('/send', {
    preHandler: [auth, resolveTenant, checkUsageLimits('message')],
    schema: { body: { type: 'object' } },
  }, sendReply);
};
