/**
 * userProfileService.js — Frontend service for user profile endpoints.
 *
 * Uses the shared apiClient (axios instance with withCredentials + refresh interceptor).
 * Components never import apiClient directly — they always go through services.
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
    const res = await apiClient.patch('/api/users/me', fields);
    // sendSuccess spreads payload: body is { success, user, timestamp } — no nested data key
    return res.user;
  },
};

export default userProfileService;
