/**
 * onboardingRoutes.js
 *
 * Routes for the tenant onboarding checklist.
 * All routes require a valid JWT (auth) and a verified tenant membership (resolveTenant).
 *
 * Registered in index.js with prefix /api/onboarding.
 */

const onboardingController = require('../controllers/onboardingController');
const auth          = require('../middleware/auth');
const resolveTenant = require('../middleware/resolveTenant');

const preHandler = [auth, resolveTenant];

module.exports = async function onboardingRoutes(fastify) {
  fastify.get('/status', { preHandler }, onboardingController.getStatus);
};
