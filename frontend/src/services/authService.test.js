// Unit tests for authService — mocks apiClient so no real HTTP is issued.
// The api.js interceptor unwraps response.data, so apiClient.post resolves
// directly with the server response body (e.g. { user: {...} }).
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import authService from './authService';

// Mock the api module before any import of authService resolves
vi.mock('./api', () => ({
  default: {
    post: vi.fn(),
    get: vi.fn(),
  },
}));

// Import the mocked client so we can configure return values per test
import apiClient from './api';

const USER_KEY = 'connex_user';

const FAKE_USER = {
  id: 'user-001',
  email: 'qa@connex.io',
  name: 'QA Tester',
  role: 'admin',
};

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

afterEach(() => {
  localStorage.clear();
});

// ---------------------------------------------------------------------------
// login()
// ---------------------------------------------------------------------------
describe('authService.login()', () => {
  test('calls POST /auth/login with email, password and rememberMe', async () => {
    apiClient.post.mockResolvedValueOnce({ user: FAKE_USER });

    await authService.login('qa@connex.io', 'QaTest123!', true);

    expect(apiClient.post).toHaveBeenCalledTimes(1);
    expect(apiClient.post).toHaveBeenCalledWith('/auth/login', {
      email: 'qa@connex.io',
      password: 'QaTest123!',
      rememberMe: true,
    });
  });

  test('saves connex_user to localStorage when the server returns a user', async () => {
    apiClient.post.mockResolvedValueOnce({ user: FAKE_USER });

    await authService.login('qa@connex.io', 'QaTest123!');

    const stored = JSON.parse(localStorage.getItem(USER_KEY));
    expect(stored).not.toBeNull();
    expect(stored.email).toBe('qa@connex.io');
    expect(stored.id).toBe('user-001');
    // expiresAt must be a future timestamp
    expect(stored.expiresAt).toBeGreaterThan(Date.now());
  });

  test('does NOT write to localStorage when server returns no user', async () => {
    apiClient.post.mockResolvedValueOnce({});

    await authService.login('qa@connex.io', 'wrong');

    expect(localStorage.getItem(USER_KEY)).toBeNull();
  });

  test('returns { user } from the server response', async () => {
    apiClient.post.mockResolvedValueOnce({ user: FAKE_USER });

    const result = await authService.login('qa@connex.io', 'QaTest123!');

    expect(result).toEqual({ user: FAKE_USER });
  });

  test('propagates error when apiClient.post rejects', async () => {
    const networkError = new Error('Network Error');
    apiClient.post.mockRejectedValueOnce(networkError);

    await expect(authService.login('qa@connex.io', 'QaTest123!')).rejects.toThrow('Network Error');
  });
});

// ---------------------------------------------------------------------------
// logout()
// ---------------------------------------------------------------------------
describe('authService.logout()', () => {
  test('calls POST /auth/logout', async () => {
    apiClient.post.mockResolvedValueOnce({});

    await authService.logout();

    expect(apiClient.post).toHaveBeenCalledWith('/auth/logout');
  });

  test('removes connex_user from localStorage on successful logout', async () => {
    localStorage.setItem(USER_KEY, JSON.stringify({ ...FAKE_USER, expiresAt: Date.now() + 60_000 }));
    apiClient.post.mockResolvedValueOnce({});

    await authService.logout();

    expect(localStorage.getItem(USER_KEY)).toBeNull();
  });

  test('removes connex_user even when the server request fails', async () => {
    localStorage.setItem(USER_KEY, JSON.stringify({ ...FAKE_USER, expiresAt: Date.now() + 60_000 }));
    apiClient.post.mockRejectedValueOnce(new Error('Server down'));

    await authService.logout();

    // logout swallows the error and still clears local data
    expect(localStorage.getItem(USER_KEY)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// getUser()
// ---------------------------------------------------------------------------
describe('authService.getUser()', () => {
  test('returns null when localStorage is empty', () => {
    expect(authService.getUser()).toBeNull();
  });

  test('returns the user object when data exists and has not expired', () => {
    const stored = { ...FAKE_USER, expiresAt: Date.now() + 60_000 };
    localStorage.setItem(USER_KEY, JSON.stringify(stored));

    const result = authService.getUser();

    expect(result).not.toBeNull();
    expect(result.email).toBe('qa@connex.io');
  });

  test('returns null and removes the key when the session has expired', () => {
    // expiresAt set 1 ms in the past
    const stored = { ...FAKE_USER, expiresAt: Date.now() - 1 };
    localStorage.setItem(USER_KEY, JSON.stringify(stored));

    const result = authService.getUser();

    expect(result).toBeNull();
    // Key must be cleaned up so the next call is also clean
    expect(localStorage.getItem(USER_KEY)).toBeNull();
  });

  test('returns null when the stored value is malformed JSON', () => {
    localStorage.setItem(USER_KEY, 'not-valid-json{{');

    expect(authService.getUser()).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// isAuthenticated()
// ---------------------------------------------------------------------------
describe('authService.isAuthenticated()', () => {
  test('returns false when there is no stored user', () => {
    expect(authService.isAuthenticated()).toBe(false);
  });

  test('returns true when a valid non-expired user exists', () => {
    const stored = { ...FAKE_USER, expiresAt: Date.now() + 60_000 };
    localStorage.setItem(USER_KEY, JSON.stringify(stored));

    expect(authService.isAuthenticated()).toBe(true);
  });

  test('returns false when the stored session has expired', () => {
    const stored = { ...FAKE_USER, expiresAt: Date.now() - 1 };
    localStorage.setItem(USER_KEY, JSON.stringify(stored));

    expect(authService.isAuthenticated()).toBe(false);
  });
});
