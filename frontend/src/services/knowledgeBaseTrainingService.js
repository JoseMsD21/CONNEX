/**
 * knowledgeBaseTrainingService.js — Frontend service for the trainable KB (Phase 6B).
 * Covers both /api/kb/documents and /api/kb/agents — they share the same backend
 * controller (knowledgeBaseDocumentController.js) and the same settings page
 * (KnowledgeBaseTraining.jsx), so a single service file avoids splitting one
 * cohesive domain into two near-empty files.
 *
 * Components must not import apiClient directly — always go through this service.
 *
 * Backend response convention (AUDIT-ALTO-05, backend/src/utils/response.js):
 * sendSuccess spreads the payload at the TOP LEVEL of the response body — it is
 * NOT nested under a "data" key. The axios interceptor in api.js already unwraps
 * response.data, so calls below resolve directly to { success, documents, total, ... }
 * (or the equivalent shape per endpoint) — never res.data.data.
 */
import apiClient from './api';

// ─── Documents ────────────────────────────────────────────────────────────────
// GET /api/kb/documents -> { success, documents, total, timestamp }

const listDocuments = async () => {
  const res = await apiClient.get('/kb/documents');
  return { documents: res.documents || [], total: res.total || 0 };
};

// POST /api/kb/documents -> { success, document, timestamp } (201)
// payload: { title, sourceType: 'text'|'url', content, sourceUrl? }
const addDocument = async (payload) => {
  const res = await apiClient.post('/kb/documents', payload);
  return res.document;
};

// DELETE /api/kb/documents/:id -> { success, message } (200) | { success:false, error } (404)
const deleteDocument = async (id) => {
  await apiClient.delete(`/kb/documents/${id}`);
};

export const kbDocumentsService = { listDocuments, addDocument, deleteDocument };

// ─── AI Agents ────────────────────────────────────────────────────────────────
// GET /api/kb/agents -> { success, agents, total, timestamp }

const listAgents = async () => {
  const res = await apiClient.get('/kb/agents');
  return { agents: res.agents || [], total: res.total || 0 };
};

// POST /api/kb/agents -> { success, agent, timestamp } (201)
// payload: { name, systemPrompt }
const createAgent = async (payload) => {
  const res = await apiClient.post('/kb/agents', payload);
  return res.agent;
};

// PUT /api/kb/agents/:id -> { success, agent, timestamp } (200) | 404
// payload: { name?, systemPrompt?, isActive? }
const updateAgent = async (id, payload) => {
  const res = await apiClient.put(`/kb/agents/${id}`, payload);
  return res.agent;
};

// DELETE /api/kb/agents/:id -> { success, message } (200) | 404
const deleteAgent = async (id) => {
  await apiClient.delete(`/kb/agents/${id}`);
};

export const kbAgentsService = { listAgents, createAgent, updateAgent, deleteAgent };

// ─── Website Sources (COMP-02 — website crawler ingestion) ────────────────────
// GET /api/kb/website-sources -> { success, sources, total, timestamp }

const listWebsiteSources = async () => {
  const res = await apiClient.get('/kb/website-sources');
  return { sources: res.sources || [], total: res.total || 0 };
};

// POST /api/kb/website-sources -> { success, source, jobId, timestamp } (201)
// payload: { sourceUrl, maxDepth?, includeGlobs?, excludeGlobs?, resyncSchedule? }
// Requires role owner/admin on the backend (403 otherwise).
const createWebsiteSource = async (payload) => {
  const res = await apiClient.post('/kb/website-sources', payload);
  return res.source;
};

// DELETE /api/kb/website-sources/:id -> { success, message } (200) | 404
// Requires role owner/admin on the backend (403 otherwise).
const deleteWebsiteSource = async (id) => {
  await apiClient.delete(`/kb/website-sources/${id}`);
};

export const kbWebsiteSourcesService = { listWebsiteSources, createWebsiteSource, deleteWebsiteSource };
