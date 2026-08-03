import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

// Vite exposes BASE_URL from vite.config.js `base` option (defaults to '/').
// Using it here ensures the redirect works both at root and under a subdirectory
// (e.g. '/connex/' → redirect becomes '/connex/login' instead of '/login').
const APP_BASE_PATH = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');

// Event names consumed by NetworkErrorBanner (frontend/src/components/ui/NetworkErrorBanner.jsx).
// Dispatched as window CustomEvents rather than importing React state here —
// this module must stay framework-agnostic and the project has no pub/sub library.
const NETWORK_ERROR_EVENT = 'connex:network-error';
const NETWORK_RECOVERED_EVENT = 'connex:network-recovered';

// Tracks whether the banner is currently showing, so a successful response
// only fires the "recovered" event when there was actually an error to recover from.
let hasActiveNetworkError = false;

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  // Required for the browser to send and receive HttpOnly cookies cross-origin
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// True when the request never reached the server (offline, DNS failure, server
// down, timeout) as opposed to a normal HTTP error response (4xx/5xx). Canceled
// requests (e.g. AbortController on unmount) are excluded — they are not connectivity issues.
function isNetworkFailure(error) {
  return !error.response && error.code !== 'ERR_CANCELED';
}

function notifyNetworkError() {
  hasActiveNetworkError = true;
  window.dispatchEvent(new CustomEvent(NETWORK_ERROR_EVENT));
}

function notifyNetworkRecovered() {
  if (!hasActiveNetworkError) return;
  hasActiveNetworkError = false;
  window.dispatchEvent(new CustomEvent(NETWORK_RECOVERED_EVENT));
}

// Intercept 401 responses: if the access token has expired, attempt a silent
// refresh before propagating the error to the caller.
apiClient.interceptors.response.use(
  (response) => {
    notifyNetworkRecovered();
    return response.data;
  },
  async (error) => {
    if (isNetworkFailure(error)) {
      notifyNetworkError();
    }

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
