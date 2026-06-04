const tagsService = require('../services/tagsService');
const { sendSuccess, sendError } = require('../utils/response');

const DEFAULT_TENANT_ID = 'default';

// Extracts tenantId from JWT claims if present, otherwise uses the default tenant.
// In a full multi-tenant setup this would come from the resolved tenant middleware.
const resolveTenantId = (request) => request.user?.tenantId ?? DEFAULT_TENANT_ID;

// GET /api/tags
exports.getTags = async (request, reply) => {
  try {
    const tenantId = resolveTenantId(request);
    const tags = await tagsService.getTags(tenantId);
    sendSuccess(reply, tags, 200);
  } catch (err) {
    request.log.error({ err }, 'getTags error');
    sendError(reply, 'Error al obtener etiquetas', 500);
  }
};

// POST /api/tags
exports.createTag = async (request, reply) => {
  try {
    const tenantId = resolveTenantId(request);
    const { name, color } = request.body || {};
    if (!name) return sendError(reply, 'El campo name es obligatorio', 400);
    const tag = await tagsService.createTag(tenantId, { name, color });
    sendSuccess(reply, tag, 201);
  } catch (err) {
    request.log.error({ err }, 'createTag error');
    sendError(reply, 'Error al crear etiqueta', 500);
  }
};

// PUT /api/tags/:id
exports.updateTag = async (request, reply) => {
  try {
    const tenantId = resolveTenantId(request);
    const { id } = request.params;
    const { name, color } = request.body || {};
    const updated = await tagsService.updateTag(id, tenantId, { name, color });
    if (!updated) return sendError(reply, 'Etiqueta no encontrada', 404);
    sendSuccess(reply, updated, 200);
  } catch (err) {
    request.log.error({ err }, 'updateTag error');
    sendError(reply, 'Error al actualizar etiqueta', 500);
  }
};

// DELETE /api/tags/:id
exports.deleteTag = async (request, reply) => {
  try {
    const tenantId = resolveTenantId(request);
    const { id } = request.params;
    const deleted = await tagsService.deleteTag(id, tenantId);
    if (!deleted) return sendError(reply, 'Etiqueta no encontrada', 404);
    sendSuccess(reply, { deleted: true }, 200);
  } catch (err) {
    request.log.error({ err }, 'deleteTag error');
    sendError(reply, 'Error al eliminar etiqueta', 500);
  }
};

// GET /api/tags/:id/conversations
exports.getConversationsByTag = async (request, reply) => {
  try {
    const tenantId = resolveTenantId(request);
    const { id } = request.params;
    const { page = 0, pageSize = 20 } = request.query || {};
    const conversations = await tagsService.getConversationsByTag(id, tenantId, {
      page: parseInt(page) || 0,
      pageSize: parseInt(pageSize) || 20,
    });
    sendSuccess(reply, conversations, 200);
  } catch (err) {
    request.log.error({ err }, 'getConversationsByTag error');
    sendError(reply, 'Error al obtener conversaciones por etiqueta', 500);
  }
};

// GET /api/chat/conversations/:id/tags  (called from chatRoutes prefix)
exports.getConversationTags = async (request, reply) => {
  try {
    const { id } = request.params;
    const tags = await tagsService.getTagsForConversation(id);
    sendSuccess(reply, tags, 200);
  } catch (err) {
    request.log.error({ err }, 'getConversationTags error');
    sendError(reply, 'Error al obtener etiquetas de conversación', 500);
  }
};

// POST /api/chat/conversations/:id/tags
exports.addTagToConversation = async (request, reply) => {
  try {
    const tenantId = resolveTenantId(request);
    const { id } = request.params;
    const { tagId } = request.body || {};
    if (!tagId) return sendError(reply, 'El campo tagId es obligatorio', 400);
    const result = await tagsService.addTagToConversation(id, tagId, tenantId);
    sendSuccess(reply, result ?? { alreadyLinked: true }, 200);
  } catch (err) {
    request.log.error({ err }, 'addTagToConversation error');
    sendError(reply, 'Error al asociar etiqueta', 500);
  }
};

// DELETE /api/chat/conversations/:id/tags/:tagId
exports.removeTagFromConversation = async (request, reply) => {
  try {
    const { id, tagId } = request.params;
    const removed = await tagsService.removeTagFromConversation(id, tagId);
    if (!removed) return sendError(reply, 'Asociación no encontrada', 404);
    sendSuccess(reply, { removed: true }, 200);
  } catch (err) {
    request.log.error({ err }, 'removeTagFromConversation error');
    sendError(reply, 'Error al desasociar etiqueta', 500);
  }
};
