const assignmentService = require('../services/assignmentService');
const { sendSuccess, sendError } = require('../utils/response');

// GET /api/tenants/:tenantId/assignment-config
exports.getAssignmentConfig = async (request, reply) => {
  try {
    // Use request.tenantId from resolveTenant middleware — NEVER trust request.params.tenantId.
    // Using the URL param would allow cross-tenant data access (IDOR vulnerability).
    const tenantId = request.tenantId;
    const config = await assignmentService.getAssignmentConfig(tenantId);
    sendSuccess(reply, config, 200);
  } catch (err) {
    request.log.error({ err }, 'getAssignmentConfig error');
    sendError(reply, 'Error al obtener configuración de asignación', 500);
  }
};

// PUT /api/tenants/:tenantId/assignment-config
exports.updateAssignmentConfig = async (request, reply) => {
  try {
    // Use request.tenantId from resolveTenant middleware — NEVER trust request.params.tenantId.
    // Using the URL param would allow cross-tenant data access (IDOR vulnerability).
    const tenantId = request.tenantId;
    const updates = request.body || {};
    const updated = await assignmentService.updateAssignmentConfig(tenantId, updates);
    sendSuccess(reply, updated, 200);
  } catch (err) {
    request.log.error({ err }, 'updateAssignmentConfig error');
    sendError(reply, 'Error al actualizar configuración de asignación', 500);
  }
};

// GET /api/tenants/:tenantId/agent-load
exports.getTeamLoadSnapshot = async (request, reply) => {
  try {
    // Use request.tenantId from resolveTenant middleware — NEVER trust request.params.tenantId.
    // Using the URL param would allow cross-tenant data access (IDOR vulnerability).
    const tenantId = request.tenantId;
    const agents = await assignmentService.getTeamLoadSnapshot(tenantId);
    // Wrap array in an object so sendSuccess can spread it into { success, agents, timestamp }
    // (BE-MEDIO-01: was sending raw array, breaking the { success: true, ... } contract)
    sendSuccess(reply, { agents }, 200);
  } catch (err) {
    request.log.error({ err }, 'getTeamLoadSnapshot error');
    sendError(reply, 'Error al obtener snapshot de carga del equipo', 500);
  }
};

// GET /api/agent/status — agent reads their own current status
exports.getAgentStatus = async (request, reply) => {
  try {
    // Use request.tenantId from resolveTenant middleware — NEVER trust request.params.tenantId.
    // Using the URL param would allow cross-tenant data access (IDOR vulnerability).
    const tenantId = request.tenantId;
    const memberId = request.user?.sub ?? request.user?.id;
    const result = await assignmentService.getAgentStatus(memberId, tenantId);
    sendSuccess(reply, result, 200);
  } catch (err) {
    request.log.error({ err }, 'getAgentStatus error');
    sendError(reply, 'Error al obtener estado del agente', 500);
  }
};

// PUT /api/agent/status — agent sets their own status
exports.setAgentStatus = async (request, reply) => {
  try {
    // Use request.tenantId from resolveTenant middleware — NEVER trust request.params.tenantId.
    // Using the URL param would allow cross-tenant data access (IDOR vulnerability).
    const tenantId = request.tenantId;
    const memberId = request.user?.sub ?? request.user?.id;
    const { status } = request.body || {};
    if (!status) return sendError(reply, 'El campo status es obligatorio', 400);
    const result = await assignmentService.setAgentStatus(
      memberId, tenantId, status, request.server,
    );
    sendSuccess(reply, result, 200);
  } catch (err) {
    // setAgentStatus throws a descriptive Error for invalid status values
    if (err.message?.includes('Status inválido')) {
      return sendError(reply, err.message, 400);
    }
    request.log.error({ err }, 'setAgentStatus error');
    sendError(reply, 'Error al actualizar estado del agente', 500);
  }
};
