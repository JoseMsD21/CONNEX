const contactsService = require('../services/contactsService');
const { sendSuccess, sendError } = require('../utils/response');

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

// request.tenantId is set by resolveTenant middleware before any handler runs.
const resolveTenantId = (request) => request.tenantId;

exports.getContacts = async (request, reply) => {
  try {
    const { search, page = 0, pageSize = DEFAULT_PAGE_SIZE } = request.query || {};
    const parsedPage     = Math.max(0, parseInt(page) || 0);
    const parsedPageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, parseInt(pageSize) || DEFAULT_PAGE_SIZE));
    const tenantId = resolveTenantId(request);
    const result = await contactsService.fetchContacts({ tenantId, search, page: parsedPage, pageSize: parsedPageSize });
    sendSuccess(reply, result, 200);
  } catch (err) {
    request.log.error({ err }, 'getContacts error');
    sendError(reply, 'Error al obtener contactos', 500);
  }
};

exports.getContactById = async (request, reply) => {
  try {
    const { id } = request.params;
    const tenantId = resolveTenantId(request);
    const contact = await contactsService.getContactById(id, tenantId);
    if (!contact) return sendError(reply, 'Contacto no encontrado', 404);
    sendSuccess(reply, { contact }, 200);
  } catch (err) {
    request.log.error({ err }, 'getContactById error');
    sendError(reply, 'Error al obtener contacto', 500);
  }
};

exports.createContact = async (request, reply) => {
  try {
    const { name, email, phone, company, notes } = request.body || {};
    if (!name || !name.trim()) return sendError(reply, 'El nombre del contacto es requerido', 400);
    const tenantId = resolveTenantId(request);
    const contact = await contactsService.createContact({ name: name.trim(), email, phone, company, notes, tenantId });
    sendSuccess(reply, { contact }, 201);
  } catch (err) {
    request.log.error({ err }, 'createContact error');
    sendError(reply, 'Error al crear contacto', 500);
  }
};

exports.updateContact = async (request, reply) => {
  try {
    const { id } = request.params;
    const { name, email, phone, company, notes } = request.body || {};
    const tenantId = resolveTenantId(request);
    const updated = await contactsService.updateContact(id, { name, email, phone, company, notes }, tenantId);
    if (!updated) return sendError(reply, 'Contacto no encontrado', 404);
    sendSuccess(reply, { contact: updated }, 200);
  } catch (err) {
    request.log.error({ err }, 'updateContact error');
    sendError(reply, 'Error al actualizar contacto', 500);
  }
};

exports.deleteContact = async (request, reply) => {
  try {
    const { id } = request.params;
    const tenantId = resolveTenantId(request);
    const deleted = await contactsService.deleteContact(id, tenantId);
    if (!deleted) return sendError(reply, 'Contacto no encontrado', 404);
    sendSuccess(reply, { deleted: true }, 200);
  } catch (err) {
    request.log.error({ err }, 'deleteContact error');
    sendError(reply, 'Error al eliminar contacto', 500);
  }
};

/*
 * curl de prueba — listar contactos:
 * curl http://localhost:4000/api/contacts -H "Authorization: Bearer TU_JWT"
 *
 * curl de prueba — crear contacto:
 * curl -X POST http://localhost:4000/api/contacts \
 *   -H "Authorization: Bearer TU_JWT" \
 *   -H "Content-Type: application/json" \
 *   -d '{"name":"Pedro Rojas","email":"pedro@empresa.com","phone":"+57 300 111 2222","company":"Mi Empresa"}'
 */
