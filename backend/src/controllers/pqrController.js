/**
 * PQR Controller — Peticiones, Quejas y Reclamos.
 * GET /api/pqr/:radicado is a public endpoint (no auth required).
 * All other endpoints require JWT.
 */
const pqrService = require('../services/pqrService');
const { sendSuccess, sendError } = require('../utils/response');

const DEFAULT_TENANT_ID = 'default';
const resolveTenantId = (request) => request.user?.tenantId ?? DEFAULT_TENANT_ID;

// POST /api/pqr — create ticket
exports.createTicket = async (request, reply) => {
  try {
    const tenantId = resolveTenantId(request);
    const { type, subject, description, contactId, channel } = request.body || {};
    if (!type || !subject || !description) {
      return sendError(reply, 'Los campos type, subject y description son obligatorios', 400);
    }
    const ticket = await pqrService.createPqrTicket(tenantId, {
      type, subject, description, contactId, channel,
    });
    sendSuccess(reply, ticket, 201);
  } catch (err) {
    if (err.message?.includes('Tipo inválido') || err.message?.includes('obligatorios')) {
      return sendError(reply, err.message, 400);
    }
    request.log.error({ err }, 'createTicket error');
    sendError(reply, 'Error al crear el ticket PQR', 500);
  }
};

// GET /api/pqr/:radicado — public lookup by radicado
exports.getByRadicado = async (request, reply) => {
  try {
    const { radicado } = request.params;
    const ticket = await pqrService.getTicketByRadicado(radicado);
    if (!ticket) return sendError(reply, 'Radicado no encontrado', 404);
    sendSuccess(reply, ticket, 200);
  } catch (err) {
    request.log.error({ err }, 'getByRadicado error');
    sendError(reply, 'Error al consultar el radicado', 500);
  }
};

// GET /api/pqr — list tickets for the tenant
exports.listTickets = async (request, reply) => {
  try {
    const tenantId = resolveTenantId(request);
    const { status, page = 0, pageSize = 20 } = request.query || {};
    const result = await pqrService.listTickets(tenantId, {
      status,
      page:     parseInt(page)     || 0,
      pageSize: parseInt(pageSize) || 20,
    });
    sendSuccess(reply, result, 200);
  } catch (err) {
    request.log.error({ err }, 'listTickets error');
    sendError(reply, 'Error al listar tickets PQR', 500);
  }
};

// PATCH /api/pqr/:id/status — update ticket status
exports.updateStatus = async (request, reply) => {
  try {
    const tenantId = resolveTenantId(request);
    const { id } = request.params;
    const { status, resolution } = request.body || {};
    if (!status) return sendError(reply, 'El campo status es obligatorio', 400);
    const updated = await pqrService.updateTicketStatus(id, tenantId, { status, resolution });
    if (!updated) return sendError(reply, 'Ticket no encontrado', 404);
    sendSuccess(reply, updated, 200);
  } catch (err) {
    if (err.message?.includes('Estado inválido')) {
      return sendError(reply, err.message, 400);
    }
    request.log.error({ err }, 'updateStatus error');
    sendError(reply, 'Error al actualizar estado del ticket', 500);
  }
};

/*
 * curl de prueba — crear PQR:
 * curl -X POST http://localhost:4000/api/pqr \
 *   -H "Authorization: Bearer TU_JWT" \
 *   -H "Content-Type: application/json" \
 *   -d '{"type":"queja","subject":"Demora en atención","description":"Llevo 2 horas esperando"}'
 *
 * curl de prueba — consulta pública por radicado:
 * curl http://localhost:4000/api/pqr/PQR-2026-defa-00001
 *
 * curl de prueba — actualizar estado:
 * curl -X PATCH http://localhost:4000/api/pqr/ID_DEL_TICKET/status \
 *   -H "Authorization: Bearer TU_JWT" \
 *   -H "Content-Type: application/json" \
 *   -d '{"status":"resuelto","resolution":"Se atendió al cliente correctamente"}'
 */
