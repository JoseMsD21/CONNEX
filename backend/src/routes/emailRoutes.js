/**
 * emailRoutes.js — Email channel routes.
 * All routes require JWT authentication and tenant resolution.
 *
 * Registered under prefix /api/channels in index.js:
 *   GET  /api/channels/email/config — fetch SMTP/IMAP config (secrets stripped)
 *   POST /api/channels/email/config — save SMTP/IMAP config
 *   POST /api/channels/email/send   — send an outbound email
 */

const auth          = require('../middleware/auth');
const resolveTenant = require('../middleware/resolveTenant');
const emailCtrl     = require('../controllers/emailController');

const preHandler = [auth, resolveTenant];

module.exports = async (fastify) => {
  fastify.get( '/email/config', { preHandler }, emailCtrl.getConfig);
  fastify.post('/email/config', { preHandler }, emailCtrl.saveConfig);
  fastify.post('/email/send',   { preHandler }, emailCtrl.sendEmail);
};
