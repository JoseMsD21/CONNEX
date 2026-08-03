const chatService = require('../services/chatService');
const agentService = require('../services/agentService');
const conversationStatusesService = require('../services/conversationStatusesService');
const conversationSummaryService = require('../services/conversationSummaryService');
const notificationsItemService = require('../services/notificationsItemService');
const tenantMembersService = require('../services/tenantMembersService');
const { sendSuccess, sendError } = require('../utils/response');
const { emitToRoom, emitBroadcast } = require('../utils/webhookHelper');

const { DEFAULT_TENANT_ID } = require('../config/constants');

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

const ASSIGNMENT_NOTIFICATION_TITLE = 'Conversación asignada';
const ASSIGNMENT_NOTIFICATION_BODY = 'Se te asignó una nueva conversación';

// Notification Center prep (UX-APP-06): fire-and-forget assignment notification.
// Never awaited by callers — a notification failure must never affect the HTTP
// response, which already reflects the successful assignment by this point.
function notifyMemberAssignment(tenantId, memberId, conversationId) {
  resolveAndNotifyMember(tenantId, memberId, conversationId)
    .catch(err => console.warn('notifyMemberAssignment failed:', err.message));
}

// memberId is tenant_members.id, not a userId — must be resolved first so the
// notification is stored under the real dbo.users.id the recipient's JWT carries.
async function resolveAndNotifyMember(tenantId, memberId, conversationId) {
  const member = await tenantMembersService.getMemberById(tenantId, memberId);
  if (!member) return;
  await notificationsItemService.createNotification(
    tenantId, member.userId, 'assignment', ASSIGNMENT_NOTIFICATION_TITLE, ASSIGNMENT_NOTIFICATION_BODY,
    { conversationId },
  );
}

// MT-04: request.tenantId is injected by resolveTenant middleware.
// Socket.IO sendMessage handlers in index.js call chatService directly (not this controller),
// so this function is only called from HTTP routes where resolveTenant has already run.
// Never fall back to request.user?.tenantId — that would bypass active-membership verification.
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

exports.getConversations = async (request, reply) => {
  try {
    const { search, status, filter, page = 0, pageSize = DEFAULT_PAGE_SIZE } = request.query || {};
    const parsedPage = Math.max(0, parseInt(page) || 0);
    const parsedPageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, parseInt(pageSize) || DEFAULT_PAGE_SIZE));
    const tenantId = resolveTenantId(request);
    // currentUserId is required by filter=mine — always comes from the verified JWT, never from the body.
    const currentUserId = request.user?.sub;
    const result = await chatService.fetchConversations({ tenantId, search, status, filter, currentUserId, page: parsedPage, pageSize: parsedPageSize });
    return sendSuccess(reply, result, 200);
  } catch (error) {
    request.log.error({ err: error }, 'getConversations error');
    return sendError(reply, 'Error al obtener conversaciones', 500);
  }
};

exports.getConversationById = async (request, reply) => {
  try {
    const { id } = request.params;
    const tenantId = resolveTenantId(request);
    const conv = await chatService.getConversationById(id, tenantId);
    if (!conv) return sendError(reply, 'Conversación no encontrada', 404);
    return sendSuccess(reply, conv, 200);
  } catch (error) {
    request.log.error({ err: error }, 'getConversationById error');
    return sendError(reply, 'Error al obtener conversación', 500);
  }
};

exports.createConversation = async (request, reply) => {
  try {
    const { name, participantId, channel } = request.body || {};
    // Require at least one identifier so findOrCreate on channels can work
    if (!participantId?.trim() && !name?.trim()) {
      return sendError(reply, 'Se requiere participantId o name para crear una conversación', 400);
    }
    const tenantId = resolveTenantId(request);
    const conv = await chatService.createConversation({ name, participantId, channel }, tenantId);
    return sendSuccess(reply, conv, 201);
  } catch (error) {
    request.log.error({ err: error }, 'createConversation error');
    return sendError(reply, 'Error al crear conversación', 500);
  }
};

exports.postMessage = async (request, reply) => {
  try {
    const { id } = request.params;
    const { content } = request.body || {};
    if (!content) return sendError(reply, 'Mensaje vacío', 400);
    const senderId = request.user?.sub;

    const tenantId = resolveTenantId(request);
    const msg = await chatService.addMessage(id, { content, senderId }, tenantId);
    if (!msg) return sendError(reply, 'Conversación no encontrada', 404);

    // Emit Socket.IO event so all clients in the tenant-scoped room receive it in real time.
    // Room name MUST include tenantId — clients join tenant:{tenantId}:conversation:{id}.
    emitToRoom(request.server, `tenant:${tenantId}:conversation:${id}`, 'message', { conversationId: id, message: msg });

    return sendSuccess(reply, msg, 201);
  } catch (error) {
    request.log.error({ err: error }, 'postMessage error');
    return sendError(reply, 'Error al enviar mensaje', 500);
  }
};

exports.assignConversation = async (request, reply) => {
  try {
    const { conversationId } = request.params;
    const { agentId } = request.body || {};

    if (!conversationId) return sendError(reply, 'Conversation ID is required', 400);
    if (!agentId) return sendError(reply, 'Agent ID is required', 400);

    const tenantId = resolveTenantId(request);
    const updatedConv = await chatService.assignConversationToAgent(conversationId, agentId, agentService, tenantId);
    if (!updatedConv) return sendError(reply, 'Conversation or agent not found', 404);

    // NOTE: no assignment notification is created here on purpose. agentId
    // refers to the legacy dbo.agents table, which has no relationship to
    // dbo.users — there is no real userId to notify. Creating one anyway would
    // either violate the notifications.userId FK in DB mode or write an orphan
    // record in memory that the assignee could never retrieve. The canonical,
    // user-linked path is assignConversationToMember below (memberId → tenant_members
    // → userId), which IS wired to notifications. Tracked as DEUDA-NOTIF-01 in
    // docs/PENDING.md pending an architecture decision on the legacy agents table.
    // Notify room participants of the new assignment
    emitToRoom(request.server, `tenant:${tenantId}:conversation:${conversationId}`, 'agentAssigned', {
      conversationId,
      agentId,
      assignedAt: updatedConv.assignedAt,
    });

    return sendSuccess(reply, updatedConv, 200);
  } catch (error) {
    request.log.error({ err: error }, 'assignConversation error');
    return sendError(reply, 'Error assigning conversation', 500);
  }
};

// PUT /api/chat/conversations/:id/status
// Updates the status of a conversation. Valid values: 'open', 'pending', 'closed'.
// Returns the updated conversation id and new status on success.
const VALID_STATUSES = new Set(['open', 'pending', 'closed']);

exports.updateConversationStatus = async (request, reply) => {
  try {
    const { id } = request.params;
    const { status } = request.body || {};

    if (!status) return sendError(reply, 'El campo status es obligatorio', 400);
    if (!VALID_STATUSES.has(status)) {
      return sendError(reply, `Status inválido. Valores permitidos: ${[...VALID_STATUSES].join(', ')}`, 400);
    }

    const tenantId = resolveTenantId(request);
    const conv = await chatService.getConversationById(id, tenantId);
    if (!conv) return sendError(reply, 'Conversación no encontrada', 404);

    const result = await chatService.updateConversationStatus(id, status, tenantId, request.server);
    if (!result.success) return sendError(reply, result.error || 'Error al actualizar status', 500);

    return sendSuccess(reply, { id, status }, 200);
  } catch (error) {
    request.log.error({ err: error }, 'updateConversationStatus error');
    return sendError(reply, 'Error al actualizar el status de la conversación', 500);
  }
};

// DELETE /api/chat/conversations/:id
// Permanently removes a conversation and all its messages.
// Only accessible to users with role 'admin' or 'owner' within the tenant.
exports.deleteConversation = async (request, reply) => {
  try {
    const { id } = request.params;
    const tenantId = resolveTenantId(request);
    const deleted = await chatService.deleteConversation(id, tenantId);
    if (!deleted) return sendError(reply, 'Conversación no encontrada', 404);
    // Notify all connected clients so the Inbox removes the deleted conversation in real time.
    emitBroadcast(request.server, 'conversationDeleted', { conversationId: id, tenantId });
    return sendSuccess(reply, { id }, 200);
  } catch (error) {
    request.log.error({ err: error }, 'deleteConversation error');
    return sendError(reply, 'Error al eliminar conversación', 500);
  }
};

// PATCH /api/chat/conversations/:id/status
// Updates the custom statusId field (FK to conversation_statuses).
// Different from PUT /conversations/:id/status which manages the built-in enum (open/pending/closed).
// statusId may be null to clear the custom status assignment.
exports.updateConversationCustomStatus = async (request, reply) => {
  try {
    const { id } = request.params;
    // statusId is explicitly allowed to be null — null clears the custom status.
    const { statusId } = request.body || {};
    const tenantId = resolveTenantId(request);

    const conv = await chatService.getConversationById(id, tenantId);
    if (!conv) return sendError(reply, 'Conversación no encontrada', 404);

    // When statusId is a non-null value, verify it belongs to this tenant before assigning.
    if (statusId != null) {
      const status = await conversationStatusesService.findStatusByIdAndTenant(statusId, tenantId);
      if (!status) return sendError(reply, 'Status no encontrado en este tenant', 404);
    }

    const result = await chatService.updateConversationStatusId(id, statusId ?? null, tenantId);
    if (!result.success) return sendError(reply, result.error || 'Error al actualizar el status', 500);

    emitToRoom(request.server, `tenant:${tenantId}:conversation:${id}`, 'conversationStatusChanged', { conversationId: id, statusId: statusId ?? null });

    return sendSuccess(reply, { id, statusId: statusId ?? null }, 200);
  } catch (error) {
    request.log.error({ err: error }, 'updateConversationCustomStatus error');
    return sendError(reply, 'Error al actualizar el status personalizado', 500);
  }
};

// GET /api/chat/conversations/:id/summary
// Returns the AI-generated summary for a closed conversation.
// summary is null when the conversation has not been closed yet,
// when AI is disabled for the tenant, or when generation failed silently.
exports.getConversationSummary = async (request, reply) => {
  try {
    const { id } = request.params;
    const tenantId = resolveTenantId(request);
    const summary = await conversationSummaryService.getSummary(id, tenantId);
    return sendSuccess(reply, { conversationId: id, summary }, 200);
  } catch (error) {
    request.log.error({ err: error }, 'getConversationSummary error');
    return sendError(reply, 'Error al obtener el resumen de la conversación', 500);
  }
};

// PATCH /api/chat/conversations/:id/assign
// Assigns a conversation to a tenant member via assignedToMember (canonical — DB-01).
// Uses memberId (not agentId) to decouple from the legacy dbo.agents table.
exports.assignConversationToMember = async (request, reply) => {
  try {
    const { id } = request.params;
    const { memberId } = request.body || {};

    if (!memberId) return sendError(reply, 'memberId is required', 400);

    const tenantId = resolveTenantId(request);
    const result = await chatService.assignConversationToMember(id, memberId, tenantId);
    if (!result) return sendError(reply, 'Conversation not found', 404);

    // Broadcast assignment so Inbox updates in real time without a full page reload
    emitBroadcast(request.server, 'conversationAssigned', { conversationId: id, memberId });

    // Fire-and-forget: notify the assigned member (Notification Center prep, UX-APP-06)
    notifyMemberAssignment(tenantId, memberId, id);

    return sendSuccess(reply, { conversation: result });
  } catch (error) {
    request.log.error({ err: error }, 'assignConversationToMember error');
    return sendError(reply, 'Error al asignar conversación', 500);
  }
};
