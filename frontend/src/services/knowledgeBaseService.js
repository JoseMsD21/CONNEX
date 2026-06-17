/**
 * knowledgeBaseService.js — Frontend service for knowledge base CRUD endpoints.
 * Components must not import apiClient directly — always go through this service.
 * Note: baseURL in api.js already includes /api — paths here must not repeat it.
 */
import apiClient from './api.js';

// Backend uses 0-based pagination: page=0 means offset 0 (first page).
export const getArticles    = (page = 0, limit = 20) => apiClient.get(`/knowledge-base?page=${page}&limit=${limit}`);
export const getArticle     = (id)        => apiClient.get(`/knowledge-base/${id}`);
export const createArticle  = (data)      => apiClient.post('/knowledge-base', data);
export const updateArticle  = (id, data)  => apiClient.put(`/knowledge-base/${id}`, data);
export const deleteArticle  = (id)        => apiClient.delete(`/knowledge-base/${id}`);
export const searchArticles = (query)     => apiClient.post('/knowledge-base/search', { query });
