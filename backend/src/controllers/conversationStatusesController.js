const conversationStatusesService = require('../services/conversationStatusesService');
const { sendSuccess, sendError } = require('../utils/response');

const { DEFAULT_TENANT_ID } = require('../config/constants');

// resolveTenant middleware guarantees request.tenantId is set.
// The DEFAULT_TENANT_ID fallback covers the MULTI_TENANT_STRICT=false window only.
const resolveTenantId = (request) => request.tenantId ?? DEFAULT_TENANT_ID;

// Hex color format: # followed by exactly 6 hexadecimal characters.
const HEX_COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/;

exports.getConversationStatuses = async (request, reply) => {
  try {
    const tenantId = resolveTenantId(request);
    const items = await conversationStatusesService.listConversationStatuses(tenantId);
    return sendSuccess(reply, { items }, 200);
  } catch (error) {
    request.log.error({ err: error }, 'getConversationStatuses error');
    return sendError(reply, 'Error al obtener los estados de conversación', 500);
  }
};

exports.createConversationStatus = async (request, reply) => {
  try {
    const { name, color } = request.body || {};

    if (!name || !name.trim()) return sendError(reply, 'El campo name es obligatorio', 400);
    if (!color || !color.trim()) return sendError(reply, 'El campo color es obligatorio', 400);
    if (!HEX_COLOR_PATTERN.test(color)) return sendError(reply, 'El color debe ser un valor hexadecimal válido (ej: #3B82F6)', 400);

    const tenantId = resolveTenantId(request);
    const item = await conversationStatusesService.createConversationStatus(tenantId, name.trim(), color.trim());
    return sendSuccess(reply, { item }, 201);
  } catch (error) {
    request.log.error({ err: error }, 'createConversationStatus error');
    return sendError(reply, 'Error al crear el estado de conversación', 500);
  }
};
