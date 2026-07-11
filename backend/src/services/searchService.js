/**
 * searchService.js — Meilisearch integration for full-text search across CONNEX indexes.
 *
 * Uses the native fetch API to call the Meilisearch REST API directly.
 * No Meilisearch SDK dependency — keeps the bundle lean and avoids version drift.
 *
 * Graceful no-op: when MEILISEARCH_URL is not set, all functions return an
 * empty result object and log a single console.warn. They never throw.
 *
 * Indexes managed by this service:
 *   - kb_articles   — knowledge base articles (primary text search)
 *   - kb_documents  — trainable KB documents with RAG chunking (Phase 6B, distinct
 *                     table/service from kb_articles — see knowledgeBaseDocumentService.js)
 *   - contacts      — CRM contacts (name, email, phone)
 *   - conversations — conversation summaries and participant IDs
 */

const MEILISEARCH_NOT_CONFIGURED = { hits: [], error: 'Search not configured' };

const ALLOWED_INDEXES = ['kb_articles', 'kb_documents', 'contacts', 'conversations'];

const DEFAULT_SEARCH_LIMIT = 20;

// ─── Internal helpers ─────────────────────────────────────────────────────────

/**
 * Builds the Authorization header using the configured master key.
 * Returns an empty object when no key is set — Meilisearch still accepts
 * requests in development with no key configured.
 */
const buildHeaders = () => {
  const headers = { 'Content-Type': 'application/json' };
  if (process.env.MEILISEARCH_MASTER_KEY) {
    headers['Authorization'] = `Bearer ${process.env.MEILISEARCH_MASTER_KEY}`;
  }
  return headers;
};

const isMeilisearchConfigured = () => Boolean(process.env.MEILISEARCH_URL);

const buildIndexUrl = (indexName) =>
  `${process.env.MEILISEARCH_URL}/indexes/${indexName}`;

// ─── ensureIndex ──────────────────────────────────────────────────────────────

/**
 * Creates the index if it does not already exist — idempotent.
 * Meilisearch returns 202 on create and 200 when the index is already present.
 */
const ensureIndex = async (indexName, primaryKey = 'id') => {
  if (!isMeilisearchConfigured()) {
    console.warn('searchService.ensureIndex: MEILISEARCH_URL not set — skipping');
    return MEILISEARCH_NOT_CONFIGURED;
  }

  const url = `${process.env.MEILISEARCH_URL}/indexes`;
  const res = await fetch(url, {
    method: 'POST',
    headers: buildHeaders(),
    body: JSON.stringify({ uid: indexName, primaryKey }),
  });

  // 409 Conflict means the index already exists — that is the success case here.
  if (!res.ok && res.status !== 409) {
    const body = await res.text();
    console.warn(`searchService.ensureIndex: failed for "${indexName}" — ${res.status} ${body}`);
  }

  return { index: indexName, primaryKey };
};

// ─── initSearchIndexes ────────────────────────────────────────────────────────

/**
 * Idempotent bootstrap: ensures all application indexes exist in Meilisearch.
 * Called once at server startup from initDb.js, wrapped in a try/catch there.
 */
const initSearchIndexes = async () => {
  if (!isMeilisearchConfigured()) {
    console.warn('searchService.initSearchIndexes: MEILISEARCH_URL not set — skipping index init');
    return;
  }

  await Promise.all(ALLOWED_INDEXES.map((name) => ensureIndex(name, 'id')));
};

// ─── indexDocument ────────────────────────────────────────────────────────────

/**
 * Adds or replaces a document in the given Meilisearch index.
 * Uses the /documents endpoint with PUT which is an upsert by primary key.
 *
 * @param {string} index — one of ALLOWED_INDEXES
 * @param {string} id    — document primary key value
 * @param {object} document — fields to index (must include id)
 * @returns {Promise<object>}
 */
const indexDocument = async (index, id, document) => {
  if (!isMeilisearchConfigured()) return MEILISEARCH_NOT_CONFIGURED;

  const url = `${buildIndexUrl(index)}/documents`;
  const res = await fetch(url, {
    method: 'PUT',
    headers: buildHeaders(),
    body: JSON.stringify([{ id, ...document }]),
  });

  if (!res.ok) {
    const body = await res.text();
    console.warn(`searchService.indexDocument: failed for index "${index}" id "${id}" — ${res.status} ${body}`);
    return { error: `Meilisearch indexDocument failed: ${res.status}` };
  }

  return res.json();
};

// ─── deleteDocument ───────────────────────────────────────────────────────────

/**
 * Removes a document from the given Meilisearch index by its primary key.
 *
 * @param {string} index — one of ALLOWED_INDEXES
 * @param {string} id    — document primary key value to delete
 * @returns {Promise<object>}
 */
const deleteDocument = async (index, id) => {
  if (!isMeilisearchConfigured()) return MEILISEARCH_NOT_CONFIGURED;

  const url = `${buildIndexUrl(index)}/documents/${encodeURIComponent(id)}`;
  const res = await fetch(url, {
    method: 'DELETE',
    headers: buildHeaders(),
  });

  if (!res.ok) {
    const body = await res.text();
    console.warn(`searchService.deleteDocument: failed for index "${index}" id "${id}" — ${res.status} ${body}`);
    return { error: `Meilisearch deleteDocument failed: ${res.status}` };
  }

  return res.json();
};

// ─── search ───────────────────────────────────────────────────────────────────

/**
 * Performs a full-text search query against a Meilisearch index.
 *
 * @param {string} index    — one of ALLOWED_INDEXES
 * @param {string} query    — search string
 * @param {object} options  — Meilisearch search parameters (limit, filter, etc.)
 * @returns {Promise<{ hits: Array, query: string, processingTimeMs: number }>}
 */
const search = async (index, query, options = {}) => {
  if (!isMeilisearchConfigured()) {
    console.warn('searchService.search: MEILISEARCH_URL not set — returning empty results');
    return { ...MEILISEARCH_NOT_CONFIGURED, query };
  }

  const url = `${buildIndexUrl(index)}/search`;
  const res = await fetch(url, {
    method: 'POST',
    headers: buildHeaders(),
    body: JSON.stringify({ q: query, limit: options.limit || DEFAULT_SEARCH_LIMIT, ...options }),
  });

  if (!res.ok) {
    const body = await res.text();
    console.warn(`searchService.search: failed for index "${index}" query "${query}" — ${res.status} ${body}`);
    return { hits: [], query, error: `Meilisearch search failed: ${res.status}` };
  }

  return res.json();
};

module.exports = {
  search,
  indexDocument,
  deleteDocument,
  ensureIndex,
  initSearchIndexes,
  ALLOWED_INDEXES,
};
