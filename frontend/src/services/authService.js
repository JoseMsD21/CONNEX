import apiClient from './api';

const TOKEN_KEY = 'connex_token';
const USER_KEY = 'connex_user';

const authService = {
  async login(email, password) {
    const { token, user } = await apiClient.post('/auth/login', { email, password });
    localStorage.setItem(TOKEN_KEY, token);
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    return { token, user };
  },

  async register(companyName, email, password) {
    const { token, user } = await apiClient.post('/auth/register', { companyName, email, password });
    localStorage.setItem(TOKEN_KEY, token);
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    return { token, user };
  },

  async changePassword(currentPassword, newPassword) {
    return apiClient.post('/auth/change-password', { currentPassword, newPassword });
  },

  logout() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  },

  getToken() {
    return localStorage.getItem(TOKEN_KEY);
  },

  getUser() {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY) || '{}');
    } catch {
      return {};
    }
  },

  isAuthenticated() {
    return !!this.getToken();
  },
};

export default authService;
