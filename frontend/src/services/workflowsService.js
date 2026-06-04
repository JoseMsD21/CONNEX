/**
 * workflowsService.js — Frontend service for automation workflows endpoints.
 * Components must not import apiClient directly — always go through this service.
 */
import apiClient from './api.js';

export const getWorkflows   = ()           => apiClient.get('/api/workflows');
export const getWorkflow    = (id)         => apiClient.get(`/api/workflows/${id}`);
export const createWorkflow = (data)       => apiClient.post('/api/workflows', data);
export const updateWorkflow = (id, data)   => apiClient.put(`/api/workflows/${id}`, data);
export const deleteWorkflow = (id)         => apiClient.delete(`/api/workflows/${id}`);
export const toggleWorkflow = (id)         => apiClient.patch(`/api/workflows/${id}/toggle`);
