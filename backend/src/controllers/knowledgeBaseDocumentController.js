/**
 * knowledgeBaseDocumentController.js — REST handlers for documents and AI agents (Phase 6B),
 * extended with structured actions per agent (COMP-01) and website crawler ingestion (COMP-02).
 *
 * Routes (prefix /api/kb, all require JWT + resolveTenant):
 *   GET    /api/kb/documents           — list tenant documents
 *   POST   /api/kb/documents           — add document with auto-chunking
 *   DELETE /api/kb/documents/:id       — delete document and its chunks
 *   GET    /api/kb/agents              — list AI agents for tenant (includes actions[])
 *   POST   /api/kb/agents              — create AI agent (accepts optional actions[])
 *   PUT    /api/kb/agents/:id          — update AI agent (accepts optional actions[])
 *   DELETE /api/kb/agents/:id          — delete AI agent
 *   GET    /api/kb/website-sources     — list tenant website crawl sources
 *   POST   /api/kb/website-sources     — create source + enqueue 'kb:crawl-website' job
 *   DELETE /api/kb/website-sources/:id — delete source + its crawled documents/chunks
 *
 * request.tenantId is injected by resolveTenant before any handler runs.
 */

const kbDocumentService      = require('../services/knowledgeBaseDocumentService');
const aiAgentService         = require('../services/aiAgentService');
const kbWebsiteSourceService = require('../services/kbWebsiteSourceService');
const jobQueue                = require('../queues/jobQueue');
const { assertSafeToFetch }  = require('../utils/websiteCrawler');
const { sendSuccess, sendError } = require('../utils/response');
const { ACTION_TYPES, MAX_ACTION_INSTRUCTIONS_LENGTH } = require('../config/constants');

const VALID_SOURCE_TYPES = ['text', 'url', 'pdf'];

// COMP-01: Validates the optional `actions` array of createAgent/updateAgent
// bodies BEFORE any DB call — rejects unknown actionType or oversized
// instructions with a 400. Returns an error message, or null when valid.
const validateAgentActions = (actions) => {
  if (actions === undefined) return null;
  if (!Array.isArray(actions)) return 'El campo actions debe ser un array';

  for (const action of actions) {
    if (!ACTION_TYPES.includes(action?.actionType)) {
      return `actionType debe ser uno de: ${ACTION_TYPES.join(', ')}`;
    }
    if (action.instructions && action.instructions.length > MAX_ACTION_INSTRUCTIONS_LENGTH) {
      return `instructions no puede superar ${MAX_ACTION_INSTRUCTIONS_LENGTH} caracteres`;
    }
  }
  return null;
};

// ─── Documents ────────────────────────────────────────────────────────────────

exports.listDocuments = async (request, reply) => {
  try {
    const documents = await kbDocumentService.getDocuments(request.tenantId);
    sendSuccess(reply, { documents, total: documents.length });
  } catch (error) {
    request.log.error({ err: error }, 'knowledgeBaseDocumentController.listDocuments error');
    sendError(reply, 'Error al listar documentos', 500);
  }
};

exports.addDocument = async (request, reply) => {
  try {
    const { title, sourceType, content, sourceUrl } = request.body || {};

    if (!title)   return sendError(reply, 'El campo title es obligatorio', 400);
    if (!content) return sendError(reply, 'El campo content es obligatorio', 400);
    if (!VALID_SOURCE_TYPES.includes(sourceType)) {
      return sendError(reply, `sourceType debe ser uno de: ${VALID_SOURCE_TYPES.join(', ')}`, 400);
    }

    const document = await kbDocumentService.addDocument(request.tenantId, {
      title, sourceType, content, sourceUrl,
    });
    sendSuccess(reply, { document }, 201);
  } catch (error) {
    request.log.error({ err: error }, 'knowledgeBaseDocumentController.addDocument error');
    sendError(reply, 'Error al agregar documento', 500);
  }
};

exports.deleteDocument = async (request, reply) => {
  try {
    const deleted = await kbDocumentService.deleteDocument(request.tenantId, request.params.id);
    if (!deleted) return sendError(reply, 'Documento no encontrado', 404);
    sendSuccess(reply, { message: 'Documento eliminado correctamente' });
  } catch (error) {
    request.log.error({ err: error }, 'knowledgeBaseDocumentController.deleteDocument error');
    sendError(reply, 'Error al eliminar documento', 500);
  }
};

// ─── AI Agents ────────────────────────────────────────────────────────────────

exports.listAgents = async (request, reply) => {
  try {
    const agents = await aiAgentService.getAgents(request.tenantId);
    sendSuccess(reply, { agents, total: agents.length });
  } catch (error) {
    request.log.error({ err: error }, 'knowledgeBaseDocumentController.listAgents error');
    sendError(reply, 'Error al listar agentes IA', 500);
  }
};

exports.createAgent = async (request, reply) => {
  try {
    const { name, systemPrompt, isActive, actions } = request.body || {};

    if (!name)         return sendError(reply, 'El campo name es obligatorio', 400);
    if (!systemPrompt) return sendError(reply, 'El campo systemPrompt es obligatorio', 400);

    const actionsError = validateAgentActions(actions);
    if (actionsError) return sendError(reply, actionsError, 400);

    const agent = await aiAgentService.createAgent(request.tenantId, { name, systemPrompt, isActive, actions });
    sendSuccess(reply, { agent }, 201);
  } catch (error) {
    request.log.error({ err: error }, 'knowledgeBaseDocumentController.createAgent error');
    sendError(reply, 'Error al crear agente IA', 500);
  }
};

exports.updateAgent = async (request, reply) => {
  try {
    const { name, systemPrompt, isActive, actions } = request.body || {};

    const actionsError = validateAgentActions(actions);
    if (actionsError) return sendError(reply, actionsError, 400);

    const updated = await aiAgentService.updateAgent(
      request.tenantId,
      request.params.id,
      { name, systemPrompt, isActive, actions }
    );
    if (!updated) return sendError(reply, 'Agente IA no encontrado', 404);
    sendSuccess(reply, { agent: updated });
  } catch (error) {
    request.log.error({ err: error }, 'knowledgeBaseDocumentController.updateAgent error');
    sendError(reply, 'Error al actualizar agente IA', 500);
  }
};

exports.deleteAgent = async (request, reply) => {
  try {
    const deleted = await aiAgentService.deleteAgent(request.tenantId, request.params.id);
    if (!deleted) return sendError(reply, 'Agente IA no encontrado', 404);
    sendSuccess(reply, { message: 'Agente IA eliminado correctamente' });
  } catch (error) {
    request.log.error({ err: error }, 'knowledgeBaseDocumentController.deleteAgent error');
    sendError(reply, 'Error al eliminar agente IA', 500);
  }
};

// ─── Website Sources (COMP-02) ─────────────────────────────────────────────────

exports.listWebsiteSources = async (request, reply) => {
  try {
    const sources = await kbWebsiteSourceService.getWebsiteSources(request.tenantId);
    sendSuccess(reply, { sources, total: sources.length });
  } catch (error) {
    request.log.error({ err: error }, 'knowledgeBaseDocumentController.listWebsiteSources error');
    sendError(reply, 'Error al listar fuentes de sitio web', 500);
  }
};

// Creates the source row first, then enqueues the crawl job and persists the
// jobId back onto the row — split in two steps so a jobQueue failure never
// leaves a source referencing a jobId that was never actually created.
exports.createWebsiteSource = async (request, reply) => {
  try {
    const { sourceUrl, maxDepth, includeGlobs, excludeGlobs, resyncSchedule } = request.body || {};
    if (!sourceUrl) return sendError(reply, 'El campo sourceUrl es obligatorio', 400);

    // SSRF guard (see websiteCrawler.js assertSafeToFetch): reject upfront with
    // a clear 400 instead of silently producing a 0-pages-indexed crawl job —
    // the same check also runs per-fetch inside the crawler itself for every
    // link discovered mid-crawl, this is just the fast, user-facing rejection.
    try {
      await assertSafeToFetch(sourceUrl);
    } catch (unsafeUrlErr) {
      return sendError(reply, `sourceUrl no es una URL válida para crawlear: ${unsafeUrlErr.message}`, 400);
    }

    const source = await kbWebsiteSourceService.createWebsiteSource(request.tenantId, {
      sourceUrl, maxDepth, includeGlobs, excludeGlobs, resyncSchedule,
    });

    const { jobId } = await jobQueue.enqueueJob('kb:crawl-website', {
      tenantId: request.tenantId,
      websiteSourceId: source.id,
      sourceUrl: source.sourceUrl,
      maxDepth: source.maxDepth,
      includeGlobs: source.includeGlobs,
      excludeGlobs: source.excludeGlobs,
    });
    await kbWebsiteSourceService.updateWebsiteSourceStatus(source.id, { jobId });

    sendSuccess(reply, { source: { ...source, jobId }, jobId }, 201);
  } catch (error) {
    request.log.error({ err: error }, 'knowledgeBaseDocumentController.createWebsiteSource error');
    sendError(reply, 'Error al crear fuente de sitio web', 500);
  }
};

exports.deleteWebsiteSource = async (request, reply) => {
  try {
    const deleted = await kbWebsiteSourceService.deleteWebsiteSource(request.tenantId, request.params.id);
    if (!deleted) return sendError(reply, 'Fuente de sitio web no encontrada', 404);
    sendSuccess(reply, { message: 'Fuente de sitio web eliminada correctamente' });
  } catch (error) {
    request.log.error({ err: error }, 'knowledgeBaseDocumentController.deleteWebsiteSource error');
    sendError(reply, 'Error al eliminar fuente de sitio web', 500);
  }
};

/*
 * curl examples:
 *
 * List docs:
 *   curl -s -b "connex_access=<token>" http://localhost:4000/api/kb/documents
 *
 * Add doc:
 *   curl -s -X POST -b "connex_access=<token>" -H "Content-Type: application/json" \
 *     -d '{"title":"Política de devoluciones","sourceType":"text","content":"Tienes 30 días para devolver..."}' \
 *     http://localhost:4000/api/kb/documents
 *
 * Delete doc:
 *   curl -s -X DELETE -b "connex_access=<token>" http://localhost:4000/api/kb/documents/<id>
 *
 * List agents:
 *   curl -s -b "connex_access=<token>" http://localhost:4000/api/kb/agents
 *
 * Create agent:
 *   curl -s -X POST -b "connex_access=<token>" -H "Content-Type: application/json" \
 *     -d '{"name":"Soporte Técnico","systemPrompt":"Eres un experto en soporte técnico..."}' \
 *     http://localhost:4000/api/kb/agents
 *
 * Create agent activo con acciones estructuradas (COMP-01):
 *   curl -s -X POST -b "connex_access=<token>" -H "Content-Type: application/json" \
 *     -d '{"name":"Soporte Técnico","systemPrompt":"Eres un experto en soporte técnico...","isActive":true,"actions":[{"actionType":"close_conversation","isEnabled":true,"instructions":"Cierra la conversación cuando el usuario confirme que su problema fue resuelto."},{"actionType":"update_tags","isEnabled":true,"instructions":"Etiqueta con soporte-tecnico cuando el tema sea técnico."}]}' \
 *     http://localhost:4000/api/kb/agents
 *
 * Update agent — actualiza solo algunas acciones (las omitidas no se resetean):
 *   curl -s -X PUT -b "connex_access=<token>" -H "Content-Type: application/json" \
 *     -d '{"actions":[{"actionType":"assign_to_agent","isEnabled":true,"instructions":"Reasigna a un humano si el usuario lo pide explícitamente."}]}' \
 *     http://localhost:4000/api/kb/agents/<id>
 *
 * List website sources (COMP-02):
 *   curl -s -b "connex_access=<token>" http://localhost:4000/api/kb/website-sources
 *
 * Create website source — encola el crawl como job async, responde con jobId
 * para consultar progreso en GET /api/jobs/<jobId>/status:
 *   curl -s -X POST -b "connex_access=<token>" -H "Content-Type: application/json" \
 *     -d '{"sourceUrl":"https://ejemplo.com","maxDepth":2,"includeGlobs":["/blog/*","/docs/*"],"excludeGlobs":["/blog/tag/*"],"resyncSchedule":"weekly"}' \
 *     http://localhost:4000/api/kb/website-sources
 *
 * Create website source desde un sitemap.xml (usa fetchSitemapUrls en lugar de crawling real):
 *   curl -s -X POST -b "connex_access=<token>" -H "Content-Type: application/json" \
 *     -d '{"sourceUrl":"https://ejemplo.com/sitemap.xml"}' \
 *     http://localhost:4000/api/kb/website-sources
 *
 * Delete website source — borra la fuente y todos los documentos/chunks que generó:
 *   curl -s -X DELETE -b "connex_access=<token>" http://localhost:4000/api/kb/website-sources/<id>
 */
