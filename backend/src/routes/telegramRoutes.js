const {
  receiveWebhook,
  getConfig,
  saveConfig,
  sendReply,
} = require('../controllers/telegramController');
const auth = require('../middleware/auth');

module.exports = async (fastify) => {
  // Public — Telegram calls this endpoint to deliver message updates
  fastify.post('/webhook', receiveWebhook);

  // Protected — only authenticated agents can read/write config and send replies
  fastify.get('/config', { preHandler: auth }, getConfig);
  fastify.put('/config', { preHandler: auth }, saveConfig);
  fastify.post('/send', { preHandler: auth }, sendReply);
};
