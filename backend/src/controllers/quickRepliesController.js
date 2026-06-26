const quickRepliesService = require('../services/quickRepliesService');
const { sendSuccess, sendError } = require('../utils/response');

const { DEFAULT_TENANT_ID } = require('../config/constants');

// resolveTenant middleware guarantees request.tenantId is set.
// When MULTI_TENANT_STRICT=true, a missing tenantId means the route preHandler is
// misconfigured — we fail fast to prevent silent cross-tenant data leaks (MT-09).
const resolveTenantId = (request) => {
  if (request.tenantId) return request.tenantId;
  if (process.env.MULTI_TENANT_STRICT === 'true') {
    // resolveTenant middleware must have set request.tenantId before this point.
    // If missing, the route preHandler is misconfigured — fail fast instead of
    // silently falling back to the default tenant and leaking cross-tenant data.
    throw new Error('tenantId missing from request after resolveTenant — route misconfiguration');
  }
  return DEFAULT_TENANT_ID;
};

// Validates that the shortcut does not contain a slash — the frontend
// adds the "/" prefix when displaying shortcuts. Storing without "/" keeps
// shortcuts consistent across tenants and avoids double-slash bugs.
const SHORTCUT_SLASH_PATTERN = /\//;

exports.getQuickReplies = async (request, reply) => {
  try {
    const tenantId = resolveTenantId(request);
    const items = await quickRepliesService.listQuickReplies(tenantId);
    return sendSuccess(reply, { items }, 200);
  } catch (error) {
    request.log.error({ err: error }, 'getQuickReplies error');
    return sendError(reply, 'Error al obtener respuestas rápidas', 500);
  }
};

exports.createQuickReply = async (request, reply) => {
  try {
    const { shortcut, content } = request.body || {};

    if (!shortcut || !shortcut.trim()) return sendError(reply, 'El campo shortcut es obligatorio', 400);
    if (SHORTCUT_SLASH_PATTERN.test(shortcut)) return sendError(reply, 'El atajo no debe incluir el carácter /', 400);
    if (!content || !content.trim()) return sendError(reply, 'El campo content es obligatorio', 400);

    const tenantId = resolveTenantId(request);
    const item = await quickRepliesService.createQuickReply(tenantId, shortcut.trim(), content.trim());
    return sendSuccess(reply, { item }, 201);
  } catch (error) {
    request.log.error({ err: error }, 'createQuickReply error');
    return sendError(reply, 'Error al crear respuesta rápida', 500);
  }
};

exports.deleteQuickReply = async (request, reply) => {
  try {
    const { id } = request.params;
    const tenantId = resolveTenantId(request);
    const deleted = await quickRepliesService.deleteQuickReply(id, tenantId);
    if (!deleted) return sendError(reply, 'Respuesta rápida no encontrada', 404);
    return sendSuccess(reply, { id }, 200);
  } catch (error) {
    request.log.error({ err: error }, 'deleteQuickReply error');
    return sendError(reply, 'Error al eliminar respuesta rápida', 500);
  }
};
