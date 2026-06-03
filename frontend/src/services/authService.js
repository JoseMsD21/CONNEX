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
};

export default authService;
