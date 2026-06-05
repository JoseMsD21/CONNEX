const tenantMembersService = require('../services/tenantMembersService');
const { sendSuccess, sendError } = require('../utils/response');

// MT-06: reads tenantId from URL param (:tenantId) and validates it matches the
// JWT tenant so a member of Tenant A cannot manage Tenant B's members.
// request.tenantId is injected by resolveTenant middleware.
const validateTenantAccess = (request, reply) => {
  const urlTenantId = request.params?.tenantId;
  const jwtTenantId = request.tenantId;
  if (urlTenantId && jwtTenantId && urlTenantId !== jwtTenantId) {
    sendError(reply, 'Acceso denegado al tenant', 403);
    return false;
  }
  return true;
};

exports.listMembers = async (request, reply) => {
  try {
    if (!validateTenantAccess(request, reply)) return;
    const tenantId = request.params.tenantId;
    const members = await tenantMembersService.getTenantMembers(tenantId);
    return sendSuccess(reply, { members }, 200);
  } catch (err) {
    request.log.error({ err }, 'listMembers error');
    return sendError(reply, 'Error al listar miembros', 500);
  }
};

exports.inviteMember = async (request, reply) => {
  try {
    if (!validateTenantAccess(request, reply)) return;
    const tenantId = request.params.tenantId;
    const { email, role = 'agent' } = request.body || {};
    if (!email) return sendError(reply, 'email requerido', 400);

    const invitation = await tenantMembersService.inviteMember(
      tenantId, email, role, request.user?.sub
    );
    return sendSuccess(reply, {
      invitationId: invitation.id,
      token: invitation.token,
      expiresAt: invitation.expiresAt,
    }, 201);
  } catch (err) {
    if (err.message?.startsWith('Invalid role')) return sendError(reply, err.message, 400);
    request.log.error({ err }, 'inviteMember error');
    return sendError(reply, 'Error al crear invitación', 500);
  }
};

exports.removeMember = async (request, reply) => {
  try {
    if (!validateTenantAccess(request, reply)) return;
    const { membId } = request.params;
    await tenantMembersService.removeMember(membId);
    return sendSuccess(reply, { removed: true }, 200);
  } catch (err) {
    request.log.error({ err }, 'removeMember error');
    return sendError(reply, 'Error al remover miembro', 500);
  }
};

exports.updateMemberRole = async (request, reply) => {
  try {
    if (!validateTenantAccess(request, reply)) return;
    const tenantId = request.params.tenantId;
    const { membId } = request.params;
    const { role } = request.body || {};
    if (!role) return sendError(reply, 'role requerido', 400);

    await tenantMembersService.updateMemberRole(tenantId, membId, role);
    return sendSuccess(reply, { updated: true }, 200);
  } catch (err) {
    if (err.message?.startsWith('Invalid role')) return sendError(reply, err.message, 400);
    request.log.error({ err }, 'updateMemberRole error');
    return sendError(reply, 'Error al actualizar rol', 500);
  }
};

exports.acceptInvitation = async (request, reply) => {
  try {
    const { token } = request.body || {};
    const userId = request.user?.sub;
    if (!token) return sendError(reply, 'token requerido', 400);

    const membership = await tenantMembersService.acceptInvitation(token, userId);
    if (!membership) return sendError(reply, 'Invitación inválida, expirada o ya aceptada', 404);
    return sendSuccess(reply, { membership }, 200);
  } catch (err) {
    request.log.error({ err }, 'acceptInvitation error');
    return sendError(reply, 'Error al aceptar invitación', 500);
  }
};

/*
 * curl de prueba — listar miembros:
 * curl http://localhost:4000/api/tenants/default/members \
 *   -H "Authorization: Bearer TU_JWT"
 *
 * curl de prueba — invitar miembro:
 * curl -X POST http://localhost:4000/api/tenants/default/members/invite \
 *   -H "Authorization: Bearer TU_JWT" \
 *   -H "Content-Type: application/json" \
 *   -d '{"email":"agente@empresa.com","role":"agent"}'
 */
