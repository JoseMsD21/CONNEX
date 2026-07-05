const pipelineService = require('../services/pipelineService');
const chatService     = require('../services/chatService');
const { sendSuccess, sendError } = require('../utils/response');
const { DEFAULT_TENANT_ID } = require('../config/constants');

const DEFAULT_STAGE_COLOR    = '#6B7280';
const DEFAULT_SORT_ORDER     = 0;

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

exports.listStages = async (request, reply) => {
  try {
    const tenantId = resolveTenantId(request);
    const stages = await pipelineService.listStagesByTenant(tenantId);
    return sendSuccess(reply, { stages }, 200);
  } catch (error) {
    request.log.error({ err: error }, 'listStages error');
    return sendError(reply, 'Error al obtener las etapas del pipeline', 500);
  }
};

exports.createStage = async (request, reply) => {
  try {
    const { name, color, sortOrder, isDefault } = request.body || {};
    if (!name || !name.trim()) return sendError(reply, 'El campo name es obligatorio', 400);

    const tenantId  = resolveTenantId(request);
    const stageColor = color || DEFAULT_STAGE_COLOR;
    const stageOrder = sortOrder !== undefined ? sortOrder : DEFAULT_SORT_ORDER;
    const stageDefault = isDefault === true;

    const stage = await pipelineService.createStage(tenantId, name.trim(), stageColor, stageOrder, stageDefault);
    return sendSuccess(reply, { stage }, 201);
  } catch (error) {
    request.log.error({ err: error }, 'createStage error');
    return sendError(reply, 'Error al crear la etapa del pipeline', 500);
  }
};

exports.updateStage = async (request, reply) => {
  try {
    const { id } = request.params;
    const { name, color, sortOrder, isDefault } = request.body || {};
    if (!name || !name.trim()) return sendError(reply, 'El campo name es obligatorio', 400);

    const tenantId = resolveTenantId(request);
    const stageColor   = color || DEFAULT_STAGE_COLOR;
    const stageOrder   = sortOrder !== undefined ? sortOrder : DEFAULT_SORT_ORDER;
    const stageDefault = isDefault === true;

    const stage = await pipelineService.updateStage(id, tenantId, {
      name: name.trim(),
      color: stageColor,
      sortOrder: stageOrder,
      isDefault: stageDefault,
    });
    if (!stage) return sendError(reply, 'Etapa no encontrada', 404);
    return sendSuccess(reply, { stage }, 200);
  } catch (error) {
    request.log.error({ err: error }, 'updateStage error');
    return sendError(reply, 'Error al actualizar la etapa del pipeline', 500);
  }
};

exports.deleteStage = async (request, reply) => {
  try {
    const { id } = request.params;
    const tenantId = resolveTenantId(request);

    const result = await pipelineService.deleteStage(id, tenantId);
    if (!result) return sendError(reply, 'Etapa no encontrada', 404);
    if (result.error === 'HAS_CONVERSATIONS') {
      return sendError(reply, `No se puede eliminar: ${result.count} conversación(es) asignada(s) a esta etapa`, 409);
    }
    if (result.error === 'HAS_CONTACTS') {
      return sendError(reply, `No se puede eliminar: ${result.count} contacto(s) asignado(s) a esta etapa`, 409);
    }
    return sendSuccess(reply, { id }, 200);
  } catch (error) {
    request.log.error({ err: error }, 'deleteStage error');
    return sendError(reply, 'Error al eliminar la etapa del pipeline', 500);
  }
};

exports.moveContact = async (request, reply) => {
  try {
    const { contactId } = request.params;
    const { stageId, notes } = request.body || {};
    if (!stageId) return sendError(reply, 'El campo stageId es obligatorio', 400);

    const tenantId = resolveTenantId(request);
    const record = await pipelineService.moveContact(tenantId, contactId, stageId, notes ?? null);
    return sendSuccess(reply, { record }, 200);
  } catch (error) {
    request.log.error({ err: error }, 'moveContact error');
    return sendError(reply, 'Error al mover el contacto a la etapa', 500);
  }
};

exports.getKanbanBoard = async (request, reply) => {
  try {
    const tenantId = resolveTenantId(request);
    const board = await pipelineService.getKanbanBoard(tenantId);
    return sendSuccess(reply, board, 200);
  } catch (error) {
    request.log.error({ err: error }, 'getKanbanBoard error');
    return sendError(reply, 'Error al obtener el tablero Kanban', 500);
  }
};

exports.assignStage = async (request, reply) => {
  try {
    const { id: conversationId } = request.params;
    const { stageId }            = request.body || {};
    const tenantId               = resolveTenantId(request);

    const result = await pipelineService.assignConversationToStage(conversationId, stageId ?? null, tenantId);
    if (!result) return sendError(reply, 'Conversación o etapa no encontrada', 404);

    // Keep the in-memory store in sync when DB is unavailable.
    await chatService.updateConversationPipelineStageId(conversationId, stageId ?? null, tenantId);

    return sendSuccess(reply, { conversationId, stageId: stageId ?? null }, 200);
  } catch (error) {
    request.log.error({ err: error }, 'assignStage error');
    return sendError(reply, 'Error al asignar la conversación a la etapa', 500);
  }
};
