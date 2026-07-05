/**
 * searchRoutes.js — Routes for the full-text search endpoint.
 *
 * All routes require a valid JWT (auth middleware) and a resolved tenantId
 * (resolveTenant middleware). The tenantId is not forwarded to Meilisearch
 * in this initial integration — search results are not yet tenant-scoped at
 * the Meilisearch layer. Tenant isolation relies on what was indexed (only
 * documents belonging to the authenticated tenant should be indexed with a
 * tenantId filter field). Filter-by-tenant support can be added in a later
 * iteration using Meilisearch's filter/facet API.
 *
 * Registered in index.js under the prefix /api/search.
 */

const auth = require('../middleware/auth');
const resolveTenant = require('../middleware/resolveTenant');
const searchController = require('../controllers/searchController');

// SEC-NEW-02: search is a read-only, cheap Meilisearch lookup (no LLM/DB-heavy cost),
// so it gets a much more generous per-route limit than the write-heavy/costly endpoints
// (reports/campaigns/AI). 60/min still protects Meilisearch from a scripted scraping loop.
const SEARCH_RATE_LIMIT = { max: 60, timeWindow: '1 minute' };

async function searchRoutes(fastify) {
  /**
   * GET /api/search?q=texto&index=kb_articles
   *
   * Requires: Authorization cookie (connex_access JWT)
   *
   * curl -b "connex_access=<token>" \
   *   "http://localhost:4000/api/search?q=configuracion&index=kb_articles"
   */
  fastify.get('/', {
    preHandler: [auth, resolveTenant],
    config: { rateLimit: SEARCH_RATE_LIMIT },
  }, searchController.search);
}

module.exports = searchRoutes;
