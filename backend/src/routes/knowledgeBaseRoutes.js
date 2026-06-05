const auth          = require('../middleware/auth');
const resolveTenant = require('../middleware/resolveTenant');
const kbController  = require('../controllers/knowledgeBaseController');

// MT-04: knowledge base routes use [auth, resolveTenant] to inject request.tenantId.
// /search is registered BEFORE /:id so Fastify does not treat "search" as a dynamic param.
const preHandler = [auth, resolveTenant];

module.exports = async (fastify) => {
  fastify.post('/search', { preHandler }, kbController.searchArticles);
  fastify.get('/',        { preHandler }, kbController.listArticles);
  fastify.get('/:id',     { preHandler }, kbController.getArticle);
  fastify.post('/',       { preHandler }, kbController.createArticle);
  fastify.put('/:id',     { preHandler }, kbController.updateArticle);
  fastify.delete('/:id',  { preHandler }, kbController.deleteArticle);
};
