/**
 * aiService.js — Frontend service for AI configuration and usage endpoints.
 * Components must not import apiClient directly — always go through this service.
 * Note: baseURL in api.js already includes /api — paths here must not repeat it.
 */
import apiClient from './api.js';

export const getAiConfig    = ()       => apiClient.get('/ai/config');
export const updateAiConfig = (data)   => apiClient.put('/ai/config', data);
export const getAiUsage     = ()       => apiClient.get('/ai/usage');
