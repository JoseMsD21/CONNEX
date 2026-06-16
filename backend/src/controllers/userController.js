/**
 * userController.js — HTTP handlers for user profile management.
 *
 * PATCH /api/users/me  — update mutable profile fields (username, email).
 * All handlers require the auth middleware (request.user is always set).
 */

const userService = require('../services/userService');
const { sendSuccess, sendError } = require('../utils/response');

/**
 * PATCH /api/users/me
 *
 * Accepts a partial body with any subset of: { username, email }.
 * Unknown fields are silently ignored by the service layer.
 * Returns the updated public profile (no passwordHash).
 *
 * curl example:
 *   curl -X PATCH http://localhost:4000/api/users/me \
 *     -b "connex_access=<token>" \
 *     -H "Content-Type: application/json" \
 *     -d '{"username":"NuevoNombre","email":"nuevo@ejemplo.com"}'
 */
exports.updateMe = async (request, reply) => {
  try {
    const userId = request.user?.sub;
    if (!userId) return sendError(reply, 'Usuario no autenticado', 401);

    const body = request.body || {};
    const updatedUser = await userService.updateProfile(userId, body);
    if (!updatedUser) return sendError(reply, 'Usuario no encontrado', 404);
    return sendSuccess(reply, { user: updatedUser }, 200);
  } catch (err) {
    request.log.error({ err }, 'userController.updateMe error');
    return sendError(reply, 'Error al actualizar el perfil', 500);
  }
};
