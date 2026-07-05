const crmService = require('../services/crmContactsService');
const { sendSuccess, sendError } = require('../utils/response');

// GET /api/contacts/:id/channels
exports.getContactChannels = async (request, reply) => {
  try {
    // Use request.tenantId set by resolveTenant middleware — never read tenantId from JWT claims directly.
    const tenantId = request.tenantId;
    const { id } = request.params;
    const channels = await crmService.getContactChannels(id, tenantId);
    // AUDIT-ALTO-05: use a descriptive key ("channels"), consistent with the
    // dominant sendSuccess convention across the API (e.g. { tags }, { workflows }),
    // instead of a generic "data" wrapper.
    sendSuccess(reply, { channels });
  } catch (err) {
    request.log.error({ err }, 'getContactChannels error');
    sendError(reply, 'Error al obtener canales del contacto', 500);
  }
};

// POST /api/contacts/:id/channels
exports.addChannelToContact = async (request, reply) => {
  try {
    // Use request.tenantId set by resolveTenant middleware.
    const tenantId = request.tenantId;
    const { id } = request.params;
    const { channel, channelUserId, channelUserName } = request.body || {};
    if (!channel || !channelUserId) {
      return sendError(reply, 'Los campos channel y channelUserId son obligatorios', 400);
    }
    const result = await crmService.addChannelToContact(id, tenantId, channel, channelUserId, channelUserName);
    sendSuccess(reply, result, 201);
  } catch (err) {
    request.log.error({ err }, 'addChannelToContact error');
    sendError(reply, 'Error al agregar canal al contacto', 500);
  }
};

// DELETE /api/contacts/:id/channels/:channelId
exports.removeChannelFromContact = async (request, reply) => {
  try {
    // Use request.tenantId set by resolveTenant middleware.
    const tenantId = request.tenantId;
    const { channelId } = request.params;
    const removed = await crmService.removeChannelFromContact(channelId, tenantId);
    if (!removed) return sendError(reply, 'Canal no encontrado', 404);
    sendSuccess(reply, { removed: true }, 200);
  } catch (err) {
    request.log.error({ err }, 'removeChannelFromContact error');
    sendError(reply, 'Error al desvincular canal', 500);
  }
};

// GET /api/contacts/:id/conversations
exports.getContactConversations = async (request, reply) => {
  try {
    // Use request.tenantId set by resolveTenant middleware.
    const tenantId = request.tenantId;
    const { id } = request.params;
    const { page = 0, limit = 20, status } = request.query || {};
    const conversations = await crmService.getContactConversations(id, tenantId, {
      page: parseInt(page) || 0,
      limit: parseInt(limit) || 20,
      status,
    });
    // AUDIT-ALTO-05: descriptive key ("conversations") instead of generic "data".
    sendSuccess(reply, { conversations });
  } catch (err) {
    request.log.error({ err }, 'getContactConversations error');
    sendError(reply, 'Error al obtener conversaciones del contacto', 500);
  }
};

// GET /api/contacts/:id/stats
exports.getContactStats = async (request, reply) => {
  try {
    // Use request.tenantId set by resolveTenant middleware.
    const tenantId = request.tenantId;
    const { id } = request.params;
    const stats = await crmService.getContactStats(id, tenantId);
    sendSuccess(reply, stats, 200);
  } catch (err) {
    request.log.error({ err }, 'getContactStats error');
    sendError(reply, 'Error al obtener estadísticas del contacto', 500);
  }
};

// GET /api/tenants/:tenantId/contact-fields
exports.getCustomFieldDefinitions = async (request, reply) => {
  try {
    // Use request.tenantId set by resolveTenant middleware — never trust the URL param.
    // Trusting request.params.tenantId would allow Tenant-A to read Tenant-B's field definitions.
    const tenantId = request.tenantId;
    const defs = await crmService.getCustomFieldDefinitions(tenantId);
    // AUDIT-ALTO-05: descriptive key ("fieldDefinitions") instead of generic "data".
    sendSuccess(reply, { fieldDefinitions: defs });
  } catch (err) {
    request.log.error({ err }, 'getCustomFieldDefinitions error');
    sendError(reply, 'Error al obtener definiciones de campos personalizados', 500);
  }
};

// POST /api/tenants/:tenantId/contact-fields
exports.createCustomFieldDefinition = async (request, reply) => {
  try {
    // Use request.tenantId set by resolveTenant middleware — never trust the URL param.
    const tenantId = request.tenantId;
    const { fieldKey, label, fieldType, options, isRequired, displayOrder } = request.body || {};
    if (!fieldKey || !label) {
      return sendError(reply, 'Los campos fieldKey y label son obligatorios', 400);
    }
    const def = await crmService.upsertCustomFieldDefinition(tenantId, {
      fieldKey, label, fieldType, options, isRequired, displayOrder,
    });
    sendSuccess(reply, def, 201);
  } catch (err) {
    request.log.error({ err }, 'createCustomFieldDefinition error');
    sendError(reply, 'Error al crear campo personalizado', 500);
  }
};

// PUT /api/tenants/:tenantId/contact-fields/:fieldId
exports.updateCustomFieldDefinition = async (request, reply) => {
  try {
    // Use request.tenantId set by resolveTenant middleware — never trust the URL param.
    const tenantId = request.tenantId;
    const updates = request.body || {};
    if (!updates.fieldKey || !updates.label) {
      return sendError(reply, 'Los campos fieldKey y label son obligatorios', 400);
    }
    const def = await crmService.upsertCustomFieldDefinition(tenantId, updates);
    sendSuccess(reply, def, 200);
  } catch (err) {
    request.log.error({ err }, 'updateCustomFieldDefinition error');
    sendError(reply, 'Error al actualizar campo personalizado', 500);
  }
};
