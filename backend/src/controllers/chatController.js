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
