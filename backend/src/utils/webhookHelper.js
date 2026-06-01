/**
 * Shared Socket.IO helpers for webhook controllers.
 * Centralizes event emission so WhatsApp and Telegram controllers
 * do not duplicate the same try/catch + server?.io pattern.
 */

/**
 * Emits an event to a specific Socket.IO room.
 * Failures are silently swallowed — message is already persisted in DB.
 *
 * @param {import('fastify').FastifyInstance} server - Fastify server instance
 * @param {string} room - Socket.IO room name (e.g. 'conversation:abc-123')
 * @param {string} event - Event name to emit
 * @param {object} data - Payload to send
 */
const emitToRoom = (server, room, event, data) => {
  try {
    if (server?.io) server.io.to(room).emit(event, data);
  } catch (_err) {
    // Socket.IO failure is non-critical — message is already stored
  }
};

/**
 * Broadcasts an event to all connected Socket.IO clients.
 * Failures are silently swallowed.
 *
 * @param {import('fastify').FastifyInstance} server - Fastify server instance
 * @param {string} event - Event name to broadcast
 * @param {object} data - Payload to send
 */
const emitBroadcast = (server, event, data) => {
  try {
    if (server?.io) server.io.emit(event, data);
  } catch (_err) {
    // Socket.IO failure is non-critical — message is already stored
  }
};

module.exports = { emitToRoom, emitBroadcast };
