/**
 * commentsRoutes — internal agent comments on conversations.
 * All routes are scoped under /api/chat (registered in index.js with prefix /api/chat).
 * Path pattern: /conversations/:conversationId/comments[/:commentId]
 */
const commentsController = require('../controllers/commentsController');
const auth         = require('../middleware/auth');
const resolveTenant = require('../middleware/resolveTenant');

const MAX_CONTENT_LENGTH = 5000;

// Schema for POST /conversations/:conversationId/comments
const addCommentSchema = {
  body: {
    type: 'object',
    required: ['content'],
    additionalProperties: false,
    properties: {
      content:  { type: 'string', minLength: 1, maxLength: MAX_CONTENT_LENGTH },
      mentions: { type: 'array', items: { type: 'string', maxLength: 50 } },
    },
  },
};

module.exports = async function commentsRoutes(fastify) {
  const preHandler = [auth, resolveTenant];

  // List all internal comments for a conversation.
  fastify.get(
    '/conversations/:conversationId/comments',
    { preHandler },
    commentsController.getComments,
  );

  // Add a new internal comment to a conversation.
  fastify.post(
    '/conversations/:conversationId/comments',
    { preHandler, schema: addCommentSchema },
    commentsController.addComment,
  );

  // Delete a comment — only the author can delete their own comment.
  fastify.delete(
    '/conversations/:conversationId/comments/:commentId',
    { preHandler },
    commentsController.deleteComment,
  );
};
