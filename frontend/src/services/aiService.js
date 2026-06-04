/**
 * aiService.js — Frontend service for AI configuration and usage endpoints.
 * Components must not import apiClient directly — always go through this service.
 */
import apiClient from './api.js';

export const getAiConfig  = ()       => apiClient.get('/api/ai/config');
export const updateAiConfig = (data) => apiClient.put('/api/ai/config', data);
export const getAiUsage   = ()       => apiClient.get('/api/ai/usage');
