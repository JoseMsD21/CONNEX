const auth = require('../middleware/auth');
const notificationsController = require('../controllers/notificationsController');

module.exports = async function notificationsRoutes(fastify) {
  fastify.get('/prefs', { preHandler: auth }, notificationsController.getPrefs);
  fastify.put('/prefs', { preHandler: auth }, notificationsController.savePrefs);
};
