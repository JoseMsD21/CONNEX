const chatService = require('../services/chatService');
const agentService = require('../services/agentService');
const { sendSuccess, sendError } = require('../utils/response');

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

exports.getConversations = async (request, reply) => {
  try {
    const { search, status, page = 0, pageSize = DEFAULT_PAGE_SIZE } = request.query || {};
    const parsedPage = Math.max(0, parseInt(page) || 0);
    const parsedPageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, parseInt(pageSize) || DEFAULT_PAGE_SIZE));
    const result = await chatService.fetchConversations({ search, status, page: parsedPage, pageSize: parsedPageSize });
    sendSuccess(reply, result, 200);
  } catch (error) {
    request.log.error({ err: error }, 'getConversations error');
    sendError(reply, 'Error al obtener conversaciones', 500);
  }
};

exports.getConversationById = async (request, reply) => {
  try {
    const { id } = request.params;
    const conv = await chatService.getConversationById(id);
    if (!conv) return sendError(reply, 'Conversación no encontrada', 404);
    sendSuccess(reply, conv, 200);
  } catch (error) {
    request.log.error({ err: error }, 'getConversationById error');
    sendError(reply, 'Error al obtener conversación', 500);
  }
};

exports.createConversation = async (request, reply) => {
  try {
    const { name, participantId, channel } = request.body || {};
    const conv = await chatService.createConversation({ name, participantId, channel });
    sendSuccess(reply, conv, 201);
  } catch (error) {
    request.log.error({ err: error }, 'createConversation error');
    sendError(reply, 'Error al crear conversación', 500);
  }
};

exports.postMessage = async (request, reply) => {
  try {
    const { id } = request.params;
    const { content, senderId } = request.body || {};
    if (!content) return sendError(reply, 'Mensaje vacío', 400);

    const msg = await chatService.addMessage(id, { content, senderId });
    if (!msg) return sendError(reply, 'Conversación no encontrada', 404);

    // Emit Socket.IO event so all clients in the room receive it in real time
    try {
      if (request.server && request.server.io) {
        const room = `conversation:${id}`;
        request.server.io.to(room).emit('message', { conversationId: id, message: msg });
        request.log.info({ room }, 'Message emitted to room');
      }
    } catch (socketErr) {
      request.log.warn({ err: socketErr.message }, 'Socket emit warning');
    }

    sendSuccess(reply, msg, 201);
  } catch (error) {
    request.log.error({ err: error }, 'postMessage error');
    sendError(reply, 'Error al enviar mensaje', 500);
  }
};

exports.assignConversation = async (request, reply) => {
  try {
    const { conversationId } = request.params;
    const { agentId } = request.body || {};

    if (!conversationId) return sendError(reply, 'Conversation ID is required', 400);
    if (!agentId) return sendError(reply, 'Agent ID is required', 400);

    const updatedConv = await chatService.assignConversationToAgent(conversationId, agentId, agentService);
    if (!updatedConv) return sendError(reply, 'Conversation or agent not found', 404);

    // Notify room participants of the new assignment
    try {
      if (request.server?.io) {
        const room = `conversation:${conversationId}`;
        request.server.io.to(room).emit('agentAssigned', {
          conversationId,
          agentId,
          assignedAt: updatedConv.assignedAt,
        });
      }
    } catch (socketErr) {
      request.log.warn({ err: socketErr.message }, 'Socket emit warning');
    }

    sendSuccess(reply, updatedConv, 200);
  } catch (error) {
    request.log.error({ err: error }, 'assignConversation error');
    sendError(reply, 'Error assigning conversation', 500);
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

    const conv = await chatService.getConversationById(id);
    if (!conv) return sendError(reply, 'Conversación no encontrada', 404);

    const result = await chatService.updateConversationStatus(id, status);
    if (!result.success) return sendError(reply, result.error || 'Error al actualizar status', 500);

    return sendSuccess(reply, { id, status }, 200);
  } catch (error) {
    request.log.error({ err: error }, 'updateConversationStatus error');
    return sendError(reply, 'Error al actualizar el status de la conversación', 500);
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

    const result = await chatService.assignConversationToMember(id, memberId);
    if (!result) return sendError(reply, 'Conversation not found', 404);

    // Broadcast assignment so Inbox updates in real time without a full page reload
    try {
      if (request.server?.io) {
        request.server.io.emit('conversationAssigned', { conversationId: id, memberId });
      }
    } catch (socketErr) {
      request.log.warn({ err: socketErr.message }, 'Socket emit warning on assign');
    }

    return sendSuccess(reply, { conversation: result });
  } catch (error) {
    request.log.error({ err: error }, 'assignConversationToMember error');
    return sendError(reply, 'Error al asignar conversación', 500);
  }
};
