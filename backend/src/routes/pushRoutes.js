const auth           = require('../middleware/auth');
const resolveTenant  = require('../middleware/resolveTenant');
const pushController = require('../controllers/pushController');

// Public endpoint: vapid-public-key does not require authentication.
// Protected endpoints: subscribe and unsubscribe require a valid JWT + tenant context.
const protectedHandlers = [auth, resolveTenant];

module.exports = async function pushRoutes(fastify) {
  // Public — browser needs the key before the user is authenticated.
  fastify.get('/vapid-public-key', pushController.getVapidPublicKey);

  // Protected — user must be logged in to register or remove a device.
  fastify.post('/subscribe',   { preHandler: protectedHandlers }, pushController.subscribe);
  fastify.delete('/unsubscribe', { preHandler: protectedHandlers }, pushController.unsubscribe);
};
