const auth          = require('../middleware/auth');
const resolveTenant = require('../middleware/resolveTenant');
const kbController  = require('../controllers/knowledgeBaseController');

// MT-04: knowledge base routes use [auth, resolveTenant] to inject request.tenantId.
// /search is registered BEFORE /:id so Fastify does not treat "search" as a dynamic param.
const preHandler = [auth, resolveTenant];

// Maximum field lengths — prevents oversized input from reaching the controller (SEC-NEW-01).
const MAX_TITLE_LENGTH    = 200;
const MAX_CONTENT_LENGTH  = 50000;
const MAX_CATEGORY_LENGTH = 100;
const MAX_QUERY_LENGTH    = 500;

// SEC-NEW-01: Schema for POST / — enforces required fields and max lengths.
const createArticleSchema = {
  body: {
    type: 'object',
    required: ['title', 'content'],
    additionalProperties: false,
    properties: {
      title:    { type: 'string', maxLength: MAX_TITLE_LENGTH },
      content:  { type: 'string', maxLength: MAX_CONTENT_LENGTH },
      category: { type: 'string', maxLength: MAX_CATEGORY_LENGTH },
    },
  },
};

// SEC-NEW-01: Schema for PUT /:id — same fields as create; none are required on update.
const updateArticleSchema = {
  body: {
    type: 'object',
    additionalProperties: false,
    properties: {
      title:    { type: 'string', maxLength: MAX_TITLE_LENGTH },
      content:  { type: 'string', maxLength: MAX_CONTENT_LENGTH },
      category: { type: 'string', maxLength: MAX_CATEGORY_LENGTH },
    },
  },
};

// SEC-NEW-01: Schema for POST /search — enforces the query field.
const searchArticleSchema = {
  body: {
    type: 'object',
    required: ['query'],
    additionalProperties: false,
    properties: {
      query: { type: 'string', maxLength: MAX_QUERY_LENGTH },
    },
  },
};

module.exports = async (fastify) => {
  fastify.post('/search', { preHandler, schema: searchArticleSchema }, kbController.searchArticles);
  fastify.get('/',        { preHandler }, kbController.listArticles);
  fastify.get('/:id',     { preHandler }, kbController.getArticle);
  fastify.post('/',       { preHandler, schema: createArticleSchema }, kbController.createArticle);
  fastify.put('/:id',     { preHandler, schema: updateArticleSchema }, kbController.updateArticle);
  fastify.delete('/:id',  { preHandler }, kbController.deleteArticle);
};
