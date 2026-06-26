const IS_PRODUCTION = process.env.NODE_ENV === 'production';

// INFRA-MON-01: report unhandled server errors to GlitchTip.
// No-op when GLITCHTIP_DSN is not configured.
const errorTracker = require('../utils/errorTracker');

// Generic message returned in production to avoid leaking internal paths or
// stack traces to potential attackers (SEC-10).
const GENERIC_SERVER_ERROR = 'Error interno del servidor';

const HTTP_STATUS_TOO_MANY_REQUESTS = 429;

// Builds the response body for rate-limit errors (HTTP 429).
// Uses { success, message } instead of { success, error } to match
// the project security spec: generic, user-friendly, no internal detail.
const buildRateLimitResponse = (reply, errorMessage) => {
  reply.status(HTTP_STATUS_TOO_MANY_REQUESTS).send({
    success: false,
    message: errorMessage,
    timestamp: new Date().toISOString(),
  });
};

// Centralized error handler — registered with fastify.setErrorHandler().
// In production: 5xx errors always return a generic message; the real error
// is logged server-side only. 4xx errors from AppError/validation are safe
// to forward because they were crafted explicitly by our own code.
const errorHandler = async (error, request, reply) => {
  const statusCode = error.statusCode || 500;

  // Always log the full error server-side using the Fastify request logger so
  // the request-id and structured JSON pipeline are preserved in production.
  request.log.error({
    statusCode,
    message: error.message,
    path: request.url,
    ...(IS_PRODUCTION ? {} : { stack: error.stack }),
  });

  // INFRA-MON-01: forward 5xx errors to GlitchTip for error tracking.
  // 4xx errors are client mistakes, not bugs — skip them to reduce noise.
  if (statusCode >= 500) {
    errorTracker.captureError(error, {
      url: request.url,
      method: request.method,
      statusCode,
    });
  }

  // Rate-limit errors use { message } shape per security spec — no internal detail exposed.
  if (statusCode === HTTP_STATUS_TOO_MANY_REQUESTS) {
    return buildRateLimitResponse(reply, error.message);
  }

  // In production, 5xx responses use a generic message so internal paths and
  // module names are never visible to the client.
  const isServerError = statusCode >= 500;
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
