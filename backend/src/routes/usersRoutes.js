/**
 * usersRoutes.js — User profile routes.
 *
 * Registered under /api/users in index.js.
 * All routes require a valid JWT (auth middleware).
 */

const auth = require('../middleware/auth');
const userController = require('../controllers/userController');

module.exports = async function usersRoutes(fastify) {
  // PATCH /api/users/me — update mutable profile fields
  fastify.patch('/me', { preHandler: auth }, userController.updateMe);
};
