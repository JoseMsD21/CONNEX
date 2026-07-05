/**
 * emailController.js — Email channel endpoints.
 *
 * Routes (all require JWT + resolveTenant middleware):
 *   GET  /api/channels/email/config — get tenant SMTP/IMAP config (secrets stripped)
 *   POST /api/channels/email/config — save tenant SMTP/IMAP config
 *   POST /api/channels/email/send   — send an outbound email
 */

const emailService = require('../services/emailService');
const { sendSuccess, sendError } = require('../utils/response');

// Matches a bare CR or LF anywhere in the string.
const CRLF_CHAR_PATTERN = /[\r\n]/;

// AUDIT-ALTO-01: defense in depth against SMTP header injection. `to` and
// `subject` end up as raw headers in nodemailer's sendMail() — a \r\n inside
// them lets an attacker inject extra headers (e.g. "Bcc: attacker@evil.com").
// The Fastify schema already blocks this with a regex pattern, but that
// validation can be bypassed by odd payload shapes (arrays, objects coerced
// to strings), so this is the last line of defense before the service call.
// Intentionally NOT applied to `text`/`html` — line breaks there are legitimate.
const containsCrlfInjection = (to, subject) =>
  CRLF_CHAR_PATTERN.test(to) || CRLF_CHAR_PATTERN.test(subject);

// ─── GET /api/channels/email/config ──────────────────────────────────────────

exports.getConfig = async (request, reply) => {
  try {
    const tenantId = request.tenantId;
    const config = await emailService.fetchChannelConfig(tenantId);
    sendSuccess(reply, { config });
  } catch (error) {
    request.log.error({ err: error }, 'emailController.getConfig error');
    sendError(reply, 'Error al obtener configuración de email', 500);
  }
};

// ─── POST /api/channels/email/config ─────────────────────────────────────────

exports.saveConfig = async (request, reply) => {
  try {
    const tenantId = request.tenantId;
    const body = request.body || {};
    const config = await emailService.persistChannelConfig(tenantId, body);
    sendSuccess(reply, { config }, 200);
  } catch (error) {
    request.log.error({ err: error }, 'emailController.saveConfig error');
    sendError(reply, 'Error al guardar configuración de email', 500);
  }
};

// ─── POST /api/channels/email/send ───────────────────────────────────────────

exports.sendEmail = async (request, reply) => {
  try {
    const tenantId = request.tenantId;
    const { to, subject, text, html } = request.body || {};

    if (!to)      return sendError(reply, 'El campo to es obligatorio', 400);
    if (!subject) return sendError(reply, 'El campo subject es obligatorio', 400);
    if (!text && !html) return sendError(reply, 'Se requiere text o html en el cuerpo', 400);
    if (containsCrlfInjection(to, subject)) {
      return sendError(reply, 'Caracteres no permitidos en el destinatario o asunto', 400);
    }

    const result = await emailService.sendEmail(tenantId, { to, subject, text, html });
    sendSuccess(reply, { message: result }, 200);
  } catch (error) {
    request.log.error({ err: error }, 'emailController.sendEmail error');
    sendError(reply, error.message || 'Error al enviar email', 500);
  }
};

/*
 * curl examples:
 *
 * Get config:
 *   curl -s -b "connex_access=<token>" http://localhost:4000/api/channels/email/config
 *
 * Save config:
 *   curl -s -X POST -b "connex_access=<token>" -H "Content-Type: application/json" \
 *     -d '{"smtpHost":"smtp.gmail.com","smtpPort":587,"smtpUser":"user@gmail.com","smtpPass":"app-password","fromName":"CONNEX","fromEmail":"user@gmail.com"}' \
 *     http://localhost:4000/api/channels/email/config
 *
 * Send email:
 *   curl -s -X POST -b "connex_access=<token>" -H "Content-Type: application/json" \
 *     -d '{"to":"cliente@example.com","subject":"Respuesta a tu consulta","text":"Hola, te respondemos..."}' \
 *     http://localhost:4000/api/channels/email/send
 */
