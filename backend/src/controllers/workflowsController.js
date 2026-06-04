/**
 * workflowsController.js — CRUD + toggle for automation workflows.
 *
 * Routes (all require JWT):
 *   GET    /api/workflows           — list all workflows for the tenant
 *   GET    /api/workflows/:id       — get single workflow
 *   POST   /api/workflows           — create workflow
 *   PUT    /api/workflows/:id       — update workflow
 *   DELETE /api/workflows/:id       — delete workflow
 *   PATCH  /api/workflows/:id/toggle — toggle isActive
 */

const workflowsService = require('../services/workflowsService');
const { sendSuccess, sendError } = require('../utils/response');

const DEFAULT_TENANT_ID = 'default';

const resolveTenantId = (request) => request.user?.tenantId || DEFAULT_TENANT_ID;

// ─── GET /api/workflows ───────────────────────────────────────────────────────

exports.listWorkflows = async (request, reply) => {
  try {
    const tenantId = resolveTenantId(request);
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
    const tenantId = resolveTenantId(request);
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
    const tenantId = resolveTenantId(request);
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
    const tenantId = resolveTenantId(request);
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
    const tenantId = resolveTenantId(request);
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
    const tenantId = resolveTenantId(request);
    const { id } = request.params;
    const toggled = await workflowsService.toggleWorkflow(id, tenantId);
    if (!toggled) return sendError(reply, 'Workflow no encontrado', 404);
    sendSuccess(reply, { workflow: toggled });
  } catch (error) {
    request.log.error({ err: error }, 'workflowsController.toggleWorkflow error');
    sendError(reply, 'Error al cambiar estado del workflow', 500);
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
 */
