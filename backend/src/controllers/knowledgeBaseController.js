/**
 * knowledgeBaseController.js — CRUD + search for knowledge base articles.
 *
 * Routes (all require JWT):
 *   GET    /api/knowledge-base           — list articles (paginated)
 *   GET    /api/knowledge-base/:id       — get single article
 *   POST   /api/knowledge-base           — create article
 *   PUT    /api/knowledge-base/:id       — update article
 *   DELETE /api/knowledge-base/:id       — soft-delete article
 *   POST   /api/knowledge-base/search    — search by query string
 */

const knowledgeBaseService = require('../services/knowledgeBaseService');
const { sendSuccess, sendError } = require('../utils/response');

const DEFAULT_TENANT_ID = 'default';
const DEFAULT_PAGE_SIZE = 20;

const resolveTenantId = (request) => request.user?.tenantId || DEFAULT_TENANT_ID;

// ─── GET /api/knowledge-base ──────────────────────────────────────────────────

exports.listArticles = async (request, reply) => {
  try {
    const tenantId = resolveTenantId(request);
    const { page = 0, limit = DEFAULT_PAGE_SIZE } = request.query || {};
    const result = await knowledgeBaseService.listArticles(
      tenantId,
      Math.max(0, parseInt(page, 10) || 0),
      Math.max(1, parseInt(limit, 10) || DEFAULT_PAGE_SIZE)
    );
    sendSuccess(reply, result);
  } catch (error) {
    request.log.error({ err: error }, 'knowledgeBaseController.listArticles error');
    sendError(reply, 'Error al listar artículos', 500);
  }
};

// ─── GET /api/knowledge-base/:id ─────────────────────────────────────────────

exports.getArticle = async (request, reply) => {
  try {
    const tenantId = resolveTenantId(request);
    const { id } = request.params;
    const article = await knowledgeBaseService.getArticleById(id, tenantId);
    if (!article) return sendError(reply, 'Artículo no encontrado', 404);
    sendSuccess(reply, { article });
  } catch (error) {
    request.log.error({ err: error }, 'knowledgeBaseController.getArticle error');
    sendError(reply, 'Error al obtener artículo', 500);
  }
};

// ─── POST /api/knowledge-base ─────────────────────────────────────────────────

exports.createArticle = async (request, reply) => {
  try {
    const tenantId = resolveTenantId(request);
    const { title, content, category } = request.body || {};

    if (!title) return sendError(reply, 'El campo title es obligatorio', 400);
    if (!content) return sendError(reply, 'El campo content es obligatorio', 400);

    const article = await knowledgeBaseService.createArticle(tenantId, { title, content, category });
    sendSuccess(reply, { article }, 201);
  } catch (error) {
    request.log.error({ err: error }, 'knowledgeBaseController.createArticle error');
    sendError(reply, 'Error al crear artículo', 500);
  }
};

// ─── PUT /api/knowledge-base/:id ─────────────────────────────────────────────

exports.updateArticle = async (request, reply) => {
  try {
    const tenantId = resolveTenantId(request);
    const { id } = request.params;
    const { title, content, category } = request.body || {};

    const updated = await knowledgeBaseService.updateArticle(id, tenantId, { title, content, category });
    if (!updated) return sendError(reply, 'Artículo no encontrado', 404);
    sendSuccess(reply, { article: updated });
  } catch (error) {
    request.log.error({ err: error }, 'knowledgeBaseController.updateArticle error');
    sendError(reply, 'Error al actualizar artículo', 500);
  }
};

// ─── DELETE /api/knowledge-base/:id ──────────────────────────────────────────

exports.deleteArticle = async (request, reply) => {
  try {
    const tenantId = resolveTenantId(request);
    const { id } = request.params;
    const deleted = await knowledgeBaseService.deleteArticle(id, tenantId);
    if (!deleted) return sendError(reply, 'Artículo no encontrado', 404);
    sendSuccess(reply, { message: 'Artículo eliminado correctamente' });
  } catch (error) {
    request.log.error({ err: error }, 'knowledgeBaseController.deleteArticle error');
    sendError(reply, 'Error al eliminar artículo', 500);
  }
};

// ─── POST /api/knowledge-base/search ─────────────────────────────────────────

exports.searchArticles = async (request, reply) => {
  try {
    const tenantId = resolveTenantId(request);
    const { query } = request.body || {};
    if (!query) return sendError(reply, 'El campo query es obligatorio', 400);

    const articles = await knowledgeBaseService.searchArticles(tenantId, query);
    sendSuccess(reply, { articles, total: articles.length });
  } catch (error) {
    request.log.error({ err: error }, 'knowledgeBaseController.searchArticles error');
    sendError(reply, 'Error al buscar artículos', 500);
  }
};

/*
 * curl examples:
 *
 * List:   curl -s -b "connex_access=<token>" http://localhost:4000/api/knowledge-base
 * Create: curl -s -X POST -b "connex_access=<token>" -H "Content-Type: application/json" \
 *           -d '{"title":"Política de devoluciones","content":"Tienes 30 días...","category":"políticas"}' \
 *           http://localhost:4000/api/knowledge-base
 * Search: curl -s -X POST -b "connex_access=<token>" -H "Content-Type: application/json" \
 *           -d '{"query":"devolución"}' http://localhost:4000/api/knowledge-base/search
 */
