/**
 * knowledgeBaseRoutes.js — Routes for knowledge base CRUD + search.
 * All routes require JWT authentication via the auth preHandler.
 *
 * Note: /search is registered BEFORE /:id so Fastify does not interpret
 * the literal "search" as a dynamic :id parameter.
 */

const auth = require('../middleware/auth');
const kbController = require('../controllers/knowledgeBaseController');

module.exports = async (fastify) => {
  fastify.post('/search',     { preHandler: auth }, kbController.searchArticles);
  fastify.get('/',            { preHandler: auth }, kbController.listArticles);
  fastify.get('/:id',         { preHandler: auth }, kbController.getArticle);
  fastify.post('/',           { preHandler: auth }, kbController.createArticle);
  fastify.put('/:id',         { preHandler: auth }, kbController.updateArticle);
  fastify.delete('/:id',      { preHandler: auth }, kbController.deleteArticle);
};
