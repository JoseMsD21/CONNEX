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

  // Public — Meta calls these directly to verify the webhook and deliver messages
  fastify.get('/webhook', verifyWebhook);
  fastify.post('/webhook', receiveWebhook);

  // Protected — only authenticated agents can read/write config and send replies
  fastify.get('/config', { preHandler: auth }, getConfig);
  fastify.put('/config', { preHandler: [auth, resolveTenant] }, saveConfig);
  fastify.post('/send', {
    preHandler: [auth, resolveTenant, checkUsageLimits('message')],
    schema: { body: { type: 'object' } },
  }, sendReply);
};
