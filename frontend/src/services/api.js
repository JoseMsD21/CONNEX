import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Interceptor para manejar errores
apiClient.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const requestUrl = error.config?.url || '';
    const isAuthEndpoint = requestUrl.includes('/auth/login') || requestUrl.includes('/auth/register');

    if (error.response?.status === 401 && !isAuthEndpoint) {
      // Expired or invalid token — force re-login and surface a message on the login page
      try {
        localStorage.removeItem('connex_token');
        sessionStorage.setItem('connex_flash', 'Tu sesión expiró. Por favor inicia sesión de nuevo.');
      } catch (_e) {}
      window.location.href = '/login';
    }
    console.error('API Error:', error.response?.data || error.message);
    throw error;
  }
);

// Attach Authorization header from localStorage
apiClient.interceptors.request.use((config) => {
  try {
    const token = localStorage.getItem('connex_token');
    if (token) config.headers.Authorization = `Bearer ${token}`;
  } catch (e) {}
  return config;
});

export default apiClient;
