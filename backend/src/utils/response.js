// Utilidades para respuestas estandarizadas
/**
 * Sends a standardized success response.
 *
 * CONVENTION (AUDIT-ALTO-05): `data` is spread directly at the top level of the
 * response body — it is NOT nested under a "data" key. Callers must pass the
 * exact value they want the client to receive, never pre-wrapped.
 *
 *   sendSuccess(reply, { campaigns })      -> { success, campaigns, timestamp }
 *   sendSuccess(reply, campaign, 201)      -> { success, ...campaign, timestamp }
 *
 * Do NOT do this — it creates an inconsistent nested "data" key that the
 * frontend/other endpoints don't expect:
 *
 *   sendSuccess(reply, { data: campaign }) -> { success, data: campaign, timestamp } // WRONG
 *
 * If the payload is not an object (e.g. an array or primitive), wrap it under
 * a descriptive key first (e.g. { items: list }), never under a generic "data" key.
 *
 * @param {import('fastify').FastifyReply} reply
 * @param {object} [data] - Plain object whose own keys are spread into the response body.
 * @param {number} [statusCode]
 */
const sendSuccess = (reply, data = {}, statusCode = 200) => {
  reply.status(statusCode).send({
    success: true,
    ...data,
    timestamp: new Date().toISOString(),
  });
};

const sendError = (reply, message, statusCode = 500) => {
  reply.status(statusCode).send({
    success: false,
    error: message,
    timestamp: new Date().toISOString(),
  });
};

module.exports = { sendSuccess, sendError };
