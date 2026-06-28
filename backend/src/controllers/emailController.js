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
