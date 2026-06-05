const auth                    = require('../middleware/auth');
const resolveTenant           = require('../middleware/resolveTenant');
const notificationsController = require('../controllers/notificationsController');

// MT-04: notifications routes use [auth, resolveTenant] to inject request.tenantId.
const preHandler = [auth, resolveTenant];

module.exports = async function notificationsRoutes(fastify) {
  fastify.get('/prefs', { preHandler }, notificationsController.getPrefs);
  fastify.put('/prefs', { preHandler }, notificationsController.savePrefs);
};
