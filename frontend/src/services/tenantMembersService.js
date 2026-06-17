import apiClient from './api.js';

// Frontend service for tenant member management.
// baseURL in api.js already includes /api — paths here must not repeat it.
// All functions unwrap the apiClient response (interceptor returns response.data).
const tenantMembersService = {
  async listMembers(tenantId) {
    const res = await apiClient.get(`/tenants/${tenantId}/members`);
    return res.members ?? res;
  },

  async inviteMember(tenantId, email, role) {
    const res = await apiClient.post(`/tenants/${tenantId}/members/invite`, { email, role });
    return res;
  },

  async removeMember(tenantId, membId) {
    const res = await apiClient.delete(`/tenants/${tenantId}/members/${membId}`);
    return res;
  },

  async updateMemberRole(tenantId, membId, role) {
    const res = await apiClient.patch(`/tenants/${tenantId}/members/${membId}/role`, { role });
    return res;
  },

  async acceptInvitation(token) {
    const res = await apiClient.post('/tenants/invitations/accept', { token });
    return res;
  },
};

export default tenantMembersService;
