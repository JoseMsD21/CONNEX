/**
 * commentsController — HTTP handlers for internal agent comments on conversations.
 * All handlers require auth + resolveTenant (enforced at the route level).
 */
const commentsService = require('../services/commentsService');
const { sendSuccess, sendError } = require('../utils/response');
const { DEFAULT_TENANT_ID } = require('../config/constants');

const MAX_COMMENT_LENGTH = 5000;

// resolveTenant middleware sets request.tenantId; this helper centralizes the
// MULTI_TENANT_STRICT guard (same pattern as pipelineController).
const resolveTenantId = (request) => {
  if (request.tenantId) return request.tenantId;
  if (process.env.MULTI_TENANT_STRICT === 'true') {
    throw new Error('tenantId missing from request after resolveTenant — route misconfiguration');
  }
  return DEFAULT_TENANT_ID;
};

exports.getComments = async (request, reply) => {
  try {
    const { conversationId } = request.params;
    const tenantId = resolveTenantId(request);
    const comments = await commentsService.getComments(tenantId, conversationId);
    return sendSuccess(reply, { comments }, 200);
  } catch (error) {
    request.log.error({ err: error }, 'getComments error');
    return sendError(reply, 'Error al obtener los comentarios', 500);
  }
};

exports.addComment = async (request, reply) => {
  try {
    const { conversationId } = request.params;
    const { content, mentions } = request.body || {};

    if (!content || !content.trim()) {
      return sendError(reply, 'El campo content es obligatorio', 400);
    }
    if (content.length > MAX_COMMENT_LENGTH) {
      return sendError(reply, `El comentario no puede superar ${MAX_COMMENT_LENGTH} caracteres`, 400);
    }

    const tenantId = resolveTenantId(request);
    const authorId = request.user?.sub;
    if (!authorId) return sendError(reply, 'Usuario no autenticado', 401);

    const safeMentions = Array.isArray(mentions) ? mentions : [];
    const comment = await commentsService.addComment(
      tenantId, conversationId, authorId, content.trim(), safeMentions,
    );
    return sendSuccess(reply, { comment }, 201);
  } catch (error) {
    request.log.error({ err: error }, 'addComment error');
    return sendError(reply, 'Error al agregar el comentario', 500);
  }
};

exports.deleteComment = async (request, reply) => {
  try {
    const { conversationId, commentId } = request.params;
    const tenantId = resolveTenantId(request);
    const authorId = request.user?.sub;
    if (!authorId) return sendError(reply, 'Usuario no autenticado', 401);

    // conversationId is validated implicitly: DB query scopes to tenantId + commentId + authorId.
    void conversationId;
    const deleted = await commentsService.deleteComment(tenantId, commentId, authorId);
    if (!deleted) return sendError(reply, 'Comentario no encontrado o sin permiso para eliminarlo', 404);
    return sendSuccess(reply, { id: commentId }, 200);
  } catch (error) {
    request.log.error({ err: error }, 'deleteComment error');
    return sendError(reply, 'Error al eliminar el comentario', 500);
  }
};
