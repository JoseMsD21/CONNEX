/**
 * searchController.js — HTTP handlers for the /api/search endpoint.
 *
 * GET /api/search?q=texto&index=kb_articles
 *
 * Validates the index name against the allowlist in searchService to prevent
 * callers from querying arbitrary Meilisearch indexes. The query string `q`
 * is required; missing or empty values return a 400 before hitting Meilisearch.
 */

const searchService = require('../services/searchService');
const { sendSuccess, sendError } = require('../utils/response');

const MIN_QUERY_LENGTH = 1;

// AUDIT-DEAD-04: GLOBAL_SEARCH_ENABLED — feature flag for the global search endpoint.
// The Meilisearch write-path (searchService.indexDocument) was only wired into the
// contacts/conversations/KB-documents write-paths in this same change, so existing
// tenants start with an empty or near-empty index. Defaulting this to 'false' keeps
// GET /api/search returning 200 with an empty result set (not an error) until the
// write-path has had enough time running in production to populate real data —
// this avoids the frontend showing a "global search" that looks broken or stale.
// Set GLOBAL_SEARCH_ENABLED=true in .env once the index is verified to be populated.
const GLOBAL_SEARCH_ENABLED = process.env.GLOBAL_SEARCH_ENABLED === 'true';

/**
 * GET /api/search?q=<query>&index=<index>
 *
 * Query params:
 *   q     — search text (required, min 1 character)
 *   index — Meilisearch index name (optional, default: kb_articles)
 *
 * Returns { results, query, index } on success.
 */
exports.search = async (request, reply) => {
  try {
    const { q, index = 'kb_articles' } = request.query || {};

    if (!q || q.trim().length < MIN_QUERY_LENGTH) {
      return sendError(reply, 'El parámetro "q" es requerido y no puede estar vacío', 400);
    }

    if (!searchService.ALLOWED_INDEXES.includes(index)) {
      return sendError(
        reply,
        `Índice inválido. Valores permitidos: ${searchService.ALLOWED_INDEXES.join(', ')}`,
        400
      );
    }

    if (!GLOBAL_SEARCH_ENABLED) {
      return sendSuccess(reply, { results: [], query: q.trim(), index, processingTimeMs: 0 });
    }

    const result = await searchService.search(index, q.trim());

    return sendSuccess(reply, {
      results: result.hits || [],
      query: q.trim(),
      index,
      processingTimeMs: result.processingTimeMs,
    });
  } catch (error) {
    request.log.error({ err: error }, 'Failed to execute search query');
    return sendError(reply, error.message, 500);
  }
};
