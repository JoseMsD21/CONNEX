import apiClient from './api';

const USER_KEY = 'connex_user';

const authService = {
  async login(email, password, rememberMe = false) {
    // Token is delivered as an HttpOnly cookie — only user metadata is returned in the body
    const data = await apiClient.post('/auth/login', { email, password, rememberMe });
    const user = data.user || null;
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    return { user };
  },

  async register(name, email, password) {
    const data = await apiClient.post('/auth/register', { name, email, password });
    const user = data.user || null;
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    return { user };
  },

  async refresh() {
    return apiClient.post('/auth/refresh');
  },

  async changePassword(currentPassword, newPassword) {
    return apiClient.post('/auth/change-password', { currentPassword, newPassword });
  },

  async logout() {
    try {
      // Ask the server to clear the HttpOnly cookies
      await apiClient.post('/auth/logout');
    } catch (_err) {
      // Even if the request fails, remove local user data
    }
    localStorage.removeItem(USER_KEY);
  },

  getUser() {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
    } catch {
      return null;
    }
  },

  isAuthenticated() {
    return !!this.getUser();
  },

  clearLocalUser() {
    localStorage.removeItem(USER_KEY);
  },

  setCompanyName(name) {
    const user = this.getUser();
    if (user) localStorage.setItem(USER_KEY, JSON.stringify({ ...user, companyName: name }));
  },

  // MT-05: switch-tenant — asks the server to issue new cookies with the selected tenantId.
  // The connex_access cookie is set by the server; the frontend only updates localStorage metadata.
  // See ARCHITECTURE_MULTITENANT.md Amendment 1 Brecha 1a for the correct HttpOnly cookie pattern.
  async switchTenant(tenantId) {
    const data = await apiClient.post('/auth/switch-tenant', { tenantId });
    const user = this.getUser();
    if (user) {
      const updatedUser = { ...user, tenantId: data.tenantId, tenantRole: data.tenantRole };
      localStorage.setItem(USER_KEY, JSON.stringify(updatedUser));
    }
    return data; // { tenantId, tenantRole }
  },

  // MT-07: getTenants — returns all active tenant memberships for the authenticated user.
  // Powers the TenantSwitcher dropdown. Returns array of { id, tenantId, tenantName, role }.
  async getTenants() {
    const data = await apiClient.get('/auth/tenants');
    return data.tenants || [];
  },
};

export default authService;
