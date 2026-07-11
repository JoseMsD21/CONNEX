import apiClient from './api';

const USER_KEY = 'connex_user';

const authService = {
  async login(email, password, rememberMe = false, turnstileToken) {
    // Token is delivered as an HttpOnly cookie — only user metadata is returned in the body.
    // turnstileToken is undefined when the Cloudflare Turnstile widget is not configured
    // (no VITE_TURNSTILE_SITE_KEY) — JSON.stringify drops undefined keys, so the backend
    // receives the exact same body as before in that case.
    const data = await apiClient.post('/auth/login', { email, password, rememberMe, turnstileToken });
    const user = data.user || null;
    if (user) localStorage.setItem(USER_KEY, JSON.stringify({ ...user, expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000 }));
    return { user };
  },

  async register(name, email, password, turnstileToken) {
    const data = await apiClient.post('/auth/register', { name, email, password, turnstileToken });
    const user = data.user || null;
    if (user) localStorage.setItem(USER_KEY, JSON.stringify({ ...user, expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000 }));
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
      const data = JSON.parse(localStorage.getItem(USER_KEY) || 'null');
      if (!data) return null;
      if (data.expiresAt && Date.now() > data.expiresAt) {
        localStorage.removeItem(USER_KEY);
        return null;
      }
      return data;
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
  // DT-MT-07: also persist tenantName so TenantSwitcher can display the human-readable name
  // instead of the raw UUID after switching tenants.
  async switchTenant(tenantId) {
    const data = await apiClient.post('/auth/switch-tenant', { tenantId });
    const user = this.getUser();
    if (user) {
      const updatedUser = {
        ...user,
        tenantId:   data.tenantId,
        tenantRole: data.tenantRole,
        tenantName: data.tenantName || null,
      };
      localStorage.setItem(USER_KEY, JSON.stringify(updatedUser));
    }
    return data; // { tenantId, tenantRole, tenantName }
  },

  // MT-07: getTenants — returns all active tenant memberships for the authenticated user.
  // Powers the TenantSwitcher dropdown. Returns array of { id, tenantId, tenantName, role }.
  async getTenants() {
    const data = await apiClient.get('/auth/tenants');
    return data.tenants || [];
  },
};

export default authService;
