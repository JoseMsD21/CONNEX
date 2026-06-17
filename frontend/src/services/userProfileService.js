/**
 * userProfileService.js — Frontend service for user profile endpoints.
 *
 * Uses the shared apiClient (axios instance with withCredentials + refresh interceptor).
 * Components never import apiClient directly — they always go through services.
 * Note: baseURL in api.js already includes /api — paths here must not repeat it.
 */

import apiClient from './api';

const userProfileService = {
  /**
   * Updates mutable profile fields for the authenticated user.
   * Sends only the fields provided — the backend ignores unknown keys.
   *
   * @param {{ username?: string, email?: string }} fields
   * @returns {Promise<{ id: string, username: string, email: string, role: string }>}
   */
  updateProfile: async (fields) => {
    // api.js interceptor returns response.data; sendSuccess spreads payload
    // into root: body is { success, user, timestamp } — no nested data key
    const res = await apiClient.patch('/users/me', fields);
    return res.user;
  },
};

export default userProfileService;
