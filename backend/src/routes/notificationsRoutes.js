const auth                          = require('../middleware/auth');
const resolveTenant                  = require('../middleware/resolveTenant');
const notificationsController        = require('../controllers/notificationsController');
const notificationsItemController    = require('../controllers/notificationsItemController');

// MT-04: notifications routes use [auth, resolveTenant] to inject request.tenantId.
const preHandler = [auth, resolveTenant];

// SEC-NEW-01: Schema for PUT /prefs. All fields are optional booleans (partial update) —
// the controller's pickAllowedPrefs() already filters to ALLOWED_PREF_KEYS, this schema
// rejects unknown fields and wrong types before the controller runs.
const savePrefsSchema = {
  body: {
    type: 'object',
    additionalProperties: false,
    properties: {
      emailAlerts:      { type: 'boolean' },
      newConversation:  { type: 'boolean' },
      messageReceived:  { type: 'boolean' },
      agentAssigned:    { type: 'boolean' },
    },
  },
};

module.exports = async function notificationsRoutes(fastify) {
  // Preference toggles
  fastify.get('/prefs', { preHandler }, notificationsController.getPrefs);
  fastify.put('/prefs', { preHandler, schema: savePrefsSchema }, notificationsController.savePrefs);

  // Notification items — /read-all MUST be registered before /:id/read so Fastify
  // does not resolve the literal string 'read-all' as the :id parameter.
  fastify.patch('/read-all', { preHandler }, notificationsItemController.markAllRead);
  fastify.get('/',            { preHandler }, notificationsItemController.listNotifications);
  fastify.patch('/:id/read',  { preHandler }, notificationsItemController.markRead);
  fastify.delete('/:id',      { preHandler }, notificationsItemController.deleteNotification);
};
