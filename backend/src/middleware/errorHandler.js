const IS_PRODUCTION = process.env.NODE_ENV === 'production';

// Generic message returned in production to avoid leaking internal paths or
// stack traces to potential attackers (SEC-10).
const GENERIC_SERVER_ERROR = 'Error interno del servidor';

// Centralized error handler — registered with fastify.setErrorHandler().
// In production: 5xx errors always return a generic message; the real error
// is logged server-side only. 4xx errors from AppError/validation are safe
// to forward because they were crafted explicitly by our own code.
const errorHandler = async (error, request, reply) => {
  const statusCode = error.statusCode || 500;
  const isServerError = statusCode >= 500;

  // Always log the full error server-side — never suppress operational errors.
  console.error(`[${new Date().toISOString()}] Error:`, {
    statusCode,
    message: error.message,
    path: request.url,
    ...(IS_PRODUCTION ? {} : { stack: error.stack }),
  });

  // In production, 5xx responses use a generic message so internal paths and
  // module names are never visible to the client.
  const clientMessage = IS_PRODUCTION && isServerError
    ? GENERIC_SERVER_ERROR
    : (error.message || GENERIC_SERVER_ERROR);

  reply.status(statusCode).send({
    success: false,
    error: clientMessage,
    timestamp: new Date().toISOString(),
  });
};

module.exports = errorHandler;
