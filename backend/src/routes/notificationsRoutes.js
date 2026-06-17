const auth                          = require('../middleware/auth');
const resolveTenant                  = require('../middleware/resolveTenant');
const notificationsController        = require('../controllers/notificationsController');
const notificationsItemController    = require('../controllers/notificationsItemController');

// MT-04: notifications routes use [auth, resolveTenant] to inject request.tenantId.
const preHandler = [auth, resolveTenant];

module.exports = async function notificationsRoutes(fastify) {
  // Preference toggles (existing — do not modify)
  fastify.get('/prefs', { preHandler }, notificationsController.getPrefs);
  fastify.put('/prefs', { preHandler }, notificationsController.savePrefs);

  // Notification items — /read-all MUST be registered before /:id/read so Fastify
  // does not resolve the literal string 'read-all' as the :id parameter.
  fastify.patch('/read-all', { preHandler }, notificationsItemController.markAllRead);
  fastify.get('/',            { preHandler }, notificationsItemController.listNotifications);
  fastify.patch('/:id/read',  { preHandler }, notificationsItemController.markRead);
};
