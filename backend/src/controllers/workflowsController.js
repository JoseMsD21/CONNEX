/**
 * workflowsController.js — CRUD + toggle for automation workflows.
 *
 * Routes (all require JWT + resolveTenant middleware):
 *   GET    /api/workflows              — list all workflows for the tenant
 *   GET    /api/workflows/:id          — get single workflow
 *   POST   /api/workflows              — create workflow
 *   PUT    /api/workflows/:id          — update workflow
 *   DELETE /api/workflows/:id          — delete workflow
 *   PATCH  /api/workflows/:id/toggle   — toggle isActive
 *
 * request.tenantId is set by resolveTenant before any handler runs.
 */

const workflowsService = require('../services/workflowsService');
const { sendSuccess, sendError } = require('../utils/response');

// ─── GET /api/workflows ───────────────────────────────────────────────────────

exports.listWorkflows = async (request, reply) => {
  try {
    const tenantId = request.tenantId;
    const workflows = await workflowsService.listWorkflows(tenantId);
    sendSuccess(reply, { workflows, total: workflows.length });
  } catch (error) {
    request.log.error({ err: error }, 'workflowsController.listWorkflows error');
    sendError(reply, 'Error al listar workflows', 500);
  }
};

// ─── GET /api/workflows/:id ───────────────────────────────────────────────────

exports.getWorkflow = async (request, reply) => {
  try {
    const tenantId = request.tenantId;
    const { id } = request.params;
    const workflow = await workflowsService.getWorkflowById(id, tenantId);
    if (!workflow) return sendError(reply, 'Workflow no encontrado', 404);
    sendSuccess(reply, { workflow });
  } catch (error) {
    request.log.error({ err: error }, 'workflowsController.getWorkflow error');
    sendError(reply, 'Error al obtener workflow', 500);
  }
};

// ─── POST /api/workflows ──────────────────────────────────────────────────────

exports.createWorkflow = async (request, reply) => {
  try {
    const tenantId = request.tenantId;
    const { name, triggerType, triggerValue, actionType, actionValue, isActive } = request.body || {};

    if (!name) return sendError(reply, 'El campo name es obligatorio', 400);
    if (!triggerType) return sendError(reply, 'El campo triggerType es obligatorio', 400);
    if (!actionType) return sendError(reply, 'El campo actionType es obligatorio', 400);

    const workflow = await workflowsService.createWorkflow(tenantId, {
      name, triggerType, triggerValue, actionType, actionValue, isActive,
    });
    sendSuccess(reply, { workflow }, 201);
  } catch (error) {
    request.log.error({ err: error }, 'workflowsController.createWorkflow error');
    const statusCode = error.message.includes('inválido') || error.message.includes('Límite') ? 400 : 500;
    sendError(reply, error.message || 'Error al crear workflow', statusCode);
  }
};

// ─── PUT /api/workflows/:id ───────────────────────────────────────────────────

exports.updateWorkflow = async (request, reply) => {
  try {
    const tenantId = request.tenantId;
    const { id } = request.params;
    const updates = request.body || {};

    const updated = await workflowsService.updateWorkflow(id, tenantId, updates);
    if (!updated) return sendError(reply, 'Workflow no encontrado', 404);
    sendSuccess(reply, { workflow: updated });
  } catch (error) {
    request.log.error({ err: error }, 'workflowsController.updateWorkflow error');
    sendError(reply, 'Error al actualizar workflow', 500);
  }
};

// ─── DELETE /api/workflows/:id ────────────────────────────────────────────────

exports.deleteWorkflow = async (request, reply) => {
  try {
    const tenantId = request.tenantId;
    const { id } = request.params;
    const deleted = await workflowsService.deleteWorkflow(id, tenantId);
    if (!deleted) return sendError(reply, 'Workflow no encontrado', 404);
    sendSuccess(reply, { message: 'Workflow eliminado correctamente' });
  } catch (error) {
    request.log.error({ err: error }, 'workflowsController.deleteWorkflow error');
    sendError(reply, 'Error al eliminar workflow', 500);
  }
};

// ─── PATCH /api/workflows/:id/toggle ─────────────────────────────────────────

exports.toggleWorkflow = async (request, reply) => {
  try {
    const tenantId = request.tenantId;
    const { id } = request.params;
    const toggled = await workflowsService.toggleWorkflow(id, tenantId);
    if (!toggled) return sendError(reply, 'Workflow no encontrado', 404);
    sendSuccess(reply, { workflow: toggled });
  } catch (error) {
    request.log.error({ err: error }, 'workflowsController.toggleWorkflow error');
    sendError(reply, 'Error al cambiar estado del workflow', 500);
  }
};

// ─── POST /api/workflows/validate ────────────────────────────────────────────

exports.validateSteps = async (request, reply) => {
  try {
    const { steps } = request.body || {};
    if (!steps) return sendError(reply, 'El campo steps es obligatorio', 400);
    const result = workflowsService.validateWorkflowSteps(steps);
    sendSuccess(reply, result, 200);
  } catch (error) {
    request.log.error({ err: error }, 'workflowsController.validateSteps error');
    sendError(reply, 'Error al validar steps', 500);
  }
};

// ─── POST /api/workflows/:id/execute ─────────────────────────────────────────

exports.executeWorkflow = async (request, reply) => {
  try {
    const tenantId = request.tenantId;
    const { id } = request.params;
    const context = request.body || {};
    const result = await workflowsService.executeWorkflowSteps(tenantId, id, context);
    sendSuccess(reply, result, 200);
  } catch (error) {
    request.log.error({ err: error }, 'workflowsController.executeWorkflow error');
    const statusCode = error.message.includes('no encontrado') ? 404 : 500;
    sendError(reply, error.message || 'Error al ejecutar workflow', statusCode);
  }
};

/*
 * curl examples:
 *
 * List:   curl -s -b "connex_access=<token>" http://localhost:4000/api/workflows
 * Create: curl -s -X POST -b "connex_access=<token>" -H "Content-Type: application/json" \
 *           -d '{"name":"Respuesta precio","triggerType":"keyword","triggerValue":"precio","actionType":"auto_reply","actionValue":"Nuestros precios están en el catálogo. ¿En qué puedo ayudarte?"}' \
 *           http://localhost:4000/api/workflows
 * Toggle: curl -s -X PATCH -b "connex_access=<token>" http://localhost:4000/api/workflows/<id>/toggle
 *
 * Validate steps:
 *   curl -s -X POST -b "connex_access=<token>" -H "Content-Type: application/json" \
 *     -d '{"steps":[{"type":"trigger","config":"keyword"},{"type":"action","config":"auto_reply"}]}' \
 *     http://localhost:4000/api/workflows/validate
 *
 * Execute (manual test):
 *   curl -s -X POST -b "connex_access=<token>" -H "Content-Type: application/json" \
 *     -d '{"conversationId":"<conv-id>"}' \
 *     http://localhost:4000/api/workflows/<id>/execute
 */
