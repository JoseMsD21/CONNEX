import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

// Vite exposes BASE_URL from vite.config.js `base` option (defaults to '/').
// Using it here ensures the redirect works both at root and under a subdirectory
// (e.g. '/connex/' → redirect becomes '/connex/login' instead of '/login').
const APP_BASE_PATH = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  // Required for the browser to send and receive HttpOnly cookies cross-origin
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Intercept 401 responses: if the access token has expired, attempt a silent
// refresh before propagating the error to the caller.
apiClient.interceptors.response.use(
  (response) => response.data,
  async (error) => {
    if (error.response?.status === 429) {
      const retryAfterHeader = error.response.headers?.['retry-after'];
      const waitSeconds = retryAfterHeader ? parseInt(retryAfterHeader, 10) : 900;
      const rateLimitErr = new Error('RATE_LIMITED');
      rateLimitErr.isRateLimited = true;
      rateLimitErr.waitSeconds = waitSeconds;
      throw rateLimitErr;
    }

    const isTokenExpired = error.response?.status === 401 &&
      error.response?.data?.code === 'TOKEN_EXPIRED';

    // Avoid infinite loop: don't retry if /auth/refresh itself fails
    if (isTokenExpired && !error.config._isRetry) {
      error.config._isRetry = true;
      try {
        await apiClient.post('/auth/refresh');
        return apiClient(error.config);
      } catch (_refreshErr) {
        // Refresh failed — fall through to the generic 401 handler below
      }
    }

    const requestUrl = error.config?.url || '';
    const isAuthEndpoint = requestUrl.includes('/auth/login') ||
      requestUrl.includes('/auth/register') ||
      requestUrl.includes('/auth/refresh');

    if (error.response?.status === 401 && !isAuthEndpoint) {
      // Session is gone — clean up user data and redirect to login
      try {
        localStorage.removeItem('connex_user');
        sessionStorage.setItem('connex_flash', 'Tu sesión expiró. Por favor inicia sesión de nuevo.');
      } catch (_e) {}
      window.location.href = `${APP_BASE_PATH}/login`;
    }
    throw error;
  }
);

export default apiClient;
