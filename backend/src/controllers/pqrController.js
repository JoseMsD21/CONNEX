/**
 * PQR Controller — Peticiones, Quejas y Reclamos.
 * GET /api/pqr/:radicado is a public endpoint (no auth required).
 * All other endpoints require JWT.
 */
const pqrService = require('../services/pqrService');
const { sendSuccess, sendError } = require('../utils/response');

// POST /api/pqr — create ticket
exports.createTicket = async (request, reply) => {
  try {
    const tenantId = request.tenantId;
    const { type, subject, description, contactId, channel } = request.body || {};
    if (!type || !subject || !description) {
      return sendError(reply, 'Los campos type, subject y description son obligatorios', 400);
    }
    const ticket = await pqrService.createPqrTicket(tenantId, {
      type, subject, description, contactId, channel,
    });
    sendSuccess(reply, { ticket }, 201);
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
// BUG-FIX: frontend sends page as base-1 (first page = 1).
// The service uses base-0 internally. Convert here at the HTTP boundary
// so the service contract stays unchanged.
exports.listTickets = async (request, reply) => {
  try {
    const tenantId = request.tenantId;
    const { status, page = 1, pageSize = 20 } = request.query || {};
    const pageIndex = Math.max(0, parseInt(page) - 1) || 0;
    const result = await pqrService.listTickets(tenantId, {
      status,
      page:     pageIndex,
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
    const tenantId = request.tenantId;
    const { id } = request.params;
    const { status, resolution } = request.body || {};
    if (!status) return sendError(reply, 'El campo status es obligatorio', 400);
    const updated = await pqrService.updateTicketStatus(id, tenantId, { status, resolution });
    if (!updated) return sendError(reply, 'Ticket no encontrado', 404);
    sendSuccess(reply, { ticket: updated }, 200);
  } catch (err) {
    if (err.message?.includes('Estado inválido')) {
      return sendError(reply, err.message, 400);
    }
    request.log.error({ err }, 'updateStatus error');
    sendError(reply, 'Error al actualizar estado del ticket', 500);
  }
};

// GET /api/pqr/:id/notes — list notes for a ticket
exports.listNotes = async (request, reply) => {
  try {
    const tenantId = request.tenantId;
    const { id } = request.params;
    const notes = await pqrService.listNotes(id, tenantId);
    sendSuccess(reply, { notes }, 200);
  } catch (err) {
    request.log.error({ err }, 'listNotes error');
    sendError(reply, 'Error al listar notas del ticket', 500);
  }
};

// POST /api/pqr/:id/notes — add a note to a ticket
exports.addNote = async (request, reply) => {
  try {
    const tenantId = request.tenantId;
    const { id } = request.params;
    const { content, isInternal } = request.body || {};
    if (!content?.trim()) return sendError(reply, 'El contenido es obligatorio', 400);

    const user = request.user;
    const authorName = user.username || user.email || 'Agente';

    const note = await pqrService.addNote(id, tenantId, {
      authorId:   user.sub,
      authorName,
      content,
      isInternal: isInternal !== false,
    });
    if (!note) return sendError(reply, 'Ticket no encontrado', 404);
    sendSuccess(reply, { note }, 201);
  } catch (err) {
    request.log.error({ err }, 'addNote error');
    sendError(reply, 'Error al agregar nota al ticket', 500);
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
 * curl de prueba — listar tickets (página 1, base-1 desde el frontend):
 * curl "http://localhost:4000/api/pqr?page=1&pageSize=20" \
 *   -H "Authorization: Bearer TU_JWT"
 *
 * curl de prueba — actualizar estado:
 * curl -X PATCH http://localhost:4000/api/pqr/ID_DEL_TICKET/status \
 *   -H "Authorization: Bearer TU_JWT" \
 *   -H "Content-Type: application/json" \
 *   -d '{"status":"resuelto","resolution":"Se atendió al cliente correctamente"}'
 *
 * curl de prueba — listar notas:
 * curl http://localhost:4000/api/pqr/ID_DEL_TICKET/notes \
 *   -H "Authorization: Bearer TU_JWT"
 *
 * curl de prueba — agregar nota interna:
 * curl -X POST http://localhost:4000/api/pqr/ID_DEL_TICKET/notes \
 *   -H "Authorization: Bearer TU_JWT" \
 *   -H "Content-Type: application/json" \
 *   -d '{"content":"Cliente contactado por teléfono. Espera respuesta de área técnica.","isInternal":true}'
 *
 * curl de prueba — error: contenido vacío:
 * curl -X POST http://localhost:4000/api/pqr/ID_DEL_TICKET/notes \
 *   -H "Authorization: Bearer TU_JWT" \
 *   -H "Content-Type: application/json" \
 *   -d '{"content":""}'
 * → 400 El contenido es obligatorio
 */
