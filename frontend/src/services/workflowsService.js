/**
 * workflowsService.js — Frontend service for automation workflows endpoints.
 * Components must not import apiClient directly — always go through this service.
 * Note: baseURL in api.js already includes /api — paths here must not repeat it.
 */
import apiClient from './api.js';

export const getWorkflows   = ()           => apiClient.get('/workflows');
export const getWorkflow    = (id)         => apiClient.get(`/workflows/${id}`);
export const createWorkflow = (data)       => apiClient.post('/workflows', data);
export const updateWorkflow = (id, data)   => apiClient.put(`/workflows/${id}`, data);
export const deleteWorkflow = (id)         => apiClient.delete(`/workflows/${id}`);
export const toggleWorkflow = (id)         => apiClient.patch(`/workflows/${id}/toggle`);
