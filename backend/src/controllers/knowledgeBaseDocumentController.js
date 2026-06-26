/**
 * knowledgeBaseDocumentController.js — REST handlers for documents and AI agents (Phase 6B).
 *
 * Routes (prefix /api/kb, all require JWT + resolveTenant):
 *   GET    /api/kb/documents         — list tenant documents
 *   POST   /api/kb/documents         — add document with auto-chunking
 *   DELETE /api/kb/documents/:id     — delete document and its chunks
 *   GET    /api/kb/agents            — list AI agents for tenant
 *   POST   /api/kb/agents            — create AI agent
 *   PUT    /api/kb/agents/:id        — update AI agent
 *   DELETE /api/kb/agents/:id        — delete AI agent
 *
 * request.tenantId is injected by resolveTenant before any handler runs.
 */

const kbDocumentService = require('../services/knowledgeBaseDocumentService');
const aiAgentService    = require('../services/aiAgentService');
const { sendSuccess, sendError } = require('../utils/response');

const VALID_SOURCE_TYPES = ['text', 'url', 'pdf'];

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
    const { name, systemPrompt } = request.body || {};

    if (!name)         return sendError(reply, 'El campo name es obligatorio', 400);
    if (!systemPrompt) return sendError(reply, 'El campo systemPrompt es obligatorio', 400);

    const agent = await aiAgentService.createAgent(request.tenantId, { name, systemPrompt });
    sendSuccess(reply, { agent }, 201);
  } catch (error) {
    request.log.error({ err: error }, 'knowledgeBaseDocumentController.createAgent error');
    sendError(reply, 'Error al crear agente IA', 500);
  }
};

exports.updateAgent = async (request, reply) => {
  try {
    const { name, systemPrompt, isActive } = request.body || {};
    const updated = await aiAgentService.updateAgent(
      request.tenantId,
      request.params.id,
      { name, systemPrompt, isActive }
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
 */
