/**
 * knowledgeBaseService.js — Frontend service for knowledge base CRUD endpoints.
 * Components must not import apiClient directly — always go through this service.
 */
import apiClient from './api.js';

export const getArticles    = (page = 1, limit = 20) => apiClient.get(`/api/knowledge-base?page=${page}&limit=${limit}`);
export const getArticle     = (id)        => apiClient.get(`/api/knowledge-base/${id}`);
export const createArticle  = (data)      => apiClient.post('/api/knowledge-base', data);
export const updateArticle  = (id, data)  => apiClient.put(`/api/knowledge-base/${id}`, data);
export const deleteArticle  = (id)        => apiClient.delete(`/api/knowledge-base/${id}`);
export const searchArticles = (query)     => apiClient.post('/api/knowledge-base/search', { query });
