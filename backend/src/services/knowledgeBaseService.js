/**
 * knowledgeBaseService.js — CRUD + search for the tenant knowledge base.
 *
 * Dual-mode: SQL Server when available, in-memory fallback otherwise.
 * Soft-delete via isActive=0 — records are never hard-deleted in DB.
 * Search uses cosine similarity when OPENAI_API_KEY is set (Phase 5 IA-01),
 * otherwise falls back to LIKE on title and content.
 */

const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');
const { generateEmbedding, rankArticlesBySimilarity } = require('../utils/embeddingHelper');
const cache = require('../utils/cacheManager');

const { DEFAULT_TENANT_ID } = require('../config/constants');

const buildKbListKey  = (tenantId, page, pageSize) => `kb:${tenantId}:list:${page}:${pageSize}`;
const buildKbItemKey  = (tenantId, articleId) => `kb:${tenantId}:${articleId}`;
const buildKbPrefix   = (tenantId) => `kb:${tenantId}`;

const DEFAULT_PAGE = 0;
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const MAX_SEARCH_RESULTS = 20;
// Caps the embedding fetch for cosine-similarity ranking — prevents full-table
// scans when a tenant has thousands of KB articles.
const KB_EMBEDDING_SEARCH_LIMIT = 200;

// MT-09: In strict mode, every public function must receive a real tenantId.
// Only rejects a MISSING tenantId — does NOT special-case 'default' anymore (AUDIT-MT-01):
// resolveTenant is the single source of truth for whether 'default' is allowed through
// in strict mode (active membership required there).
// Read process.env at call time so tests can toggle the flag without restarts.
const validateStrictTenantId = (tenantId, context) => {
  if (process.env.MULTI_TENANT_STRICT === 'true' && !tenantId) {
    throw new Error(`[${context}] tenantId real requerido en modo strict. Recibido: ${tenantId}`);
  }
};

// ─── In-memory store ──────────────────────────────────────────────────────────

const articlesMemory = [];

// ─── Helper: serialize DB row to safe object ──────────────────────────────────

const serializeArticle = (row) => ({
  id: row.id,
  tenantId: row.tenantId,
  title: row.title,
  content: row.content,
  category: row.category,
  isActive: Boolean(row.isActive),
  createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
  updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : row.updatedAt,
});

// ─── listArticles ─────────────────────────────────────────────────────────────

const listArticles = async (tenantId = DEFAULT_TENANT_ID, page = DEFAULT_PAGE, pageSize = DEFAULT_PAGE_SIZE) => {
  validateStrictTenantId(tenantId, 'knowledgeBaseService.listArticles');
  const safePage = Math.max(0, page);
  const safeSize = Math.min(MAX_PAGE_SIZE, Math.max(1, pageSize));

  const cacheKey = buildKbListKey(tenantId, safePage, safeSize);
  const cached = await cache.get(cacheKey);
  if (cached) return cached;

  const pageResult = await fetchArticlesPage(tenantId, safePage, safeSize);
  await cache.set(cacheKey, pageResult, cache.TTL_KNOWLEDGE_BASE);
  return pageResult;
};

const fetchArticlesPage = async (tenantId, safePage, safeSize) => {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .input('offset', db.mssql.Int, safePage * safeSize)
        .input('pageSize', db.mssql.Int, safeSize)
        .query(`
          SELECT id, tenantId, title, content, category, isActive, createdAt, updatedAt
          FROM dbo.knowledge_base
          WHERE tenantId = @tenantId AND isActive = 1
          ORDER BY createdAt DESC
          OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY
        `);

      const countResult = await pool.request()
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .query(`SELECT COUNT(*) AS total FROM dbo.knowledge_base WHERE tenantId = @tenantId AND isActive = 1`);

      return {
        items: result.recordset.map(serializeArticle),
        total: countResult.recordset[0]?.total || 0,
        page: safePage,
        pageSize: safeSize,
      };
    } catch (err) {
      console.warn('knowledgeBaseService.listArticles DB error, using memory:', err.message);
    }
  }

  const tenantArticles = articlesMemory.filter((a) => a.tenantId === tenantId && a.isActive);
  const start = safePage * safeSize;
  return {
    items: tenantArticles.slice(start, start + safeSize),
    total: tenantArticles.length,
    page: safePage,
    pageSize: safeSize,
  };
};

// ─── getArticleById ───────────────────────────────────────────────────────────

const getArticleById = async (id, tenantId = DEFAULT_TENANT_ID) => {
  validateStrictTenantId(tenantId, 'knowledgeBaseService.getArticleById');

  const cacheKey = buildKbItemKey(tenantId, id);
  const cached = await cache.get(cacheKey);
  if (cached) return cached;

  const article = await fetchArticleByIdFromSource(id, tenantId);
  if (article) await cache.set(cacheKey, article, cache.TTL_KNOWLEDGE_BASE);
  return article;
};

const fetchArticleByIdFromSource = async (id, tenantId) => {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('id', db.mssql.NVarChar(50), id)
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .query(`
          SELECT id, tenantId, title, content, category, isActive, createdAt, updatedAt
          FROM dbo.knowledge_base
          WHERE id = @id AND tenantId = @tenantId AND isActive = 1
        `);
      if (result.recordset.length === 0) return null;
      return serializeArticle(result.recordset[0]);
    } catch (err) {
      console.warn('knowledgeBaseService.getArticleById DB error, using memory:', err.message);
    }
  }

  return articlesMemory.find((a) => a.id === id && a.tenantId === tenantId && a.isActive) || null;
};

// ─── createArticle ────────────────────────────────────────────────────────────

/**
 * Generates and serializes an embedding for the article text.
 * Returns null string if OPENAI_API_KEY is absent or generation fails.
 * Caller stores the result as-is — never throws.
 */
const buildEmbeddingJson = async (title, content) => {
  try {
    const vec = await generateEmbedding(`${title} ${content}`);
    return vec ? JSON.stringify(vec) : null;
  } catch (err) {
    console.warn('knowledgeBaseService: embedding generation failed:', err.message);
    return null;
  }
};

const createArticle = async (tenantId = DEFAULT_TENANT_ID, { title, content, category }) => {
  validateStrictTenantId(tenantId, 'knowledgeBaseService.createArticle');
  const article = {
    id: uuidv4(),
    tenantId,
    title,
    content,
    category: category || null,
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const embeddingJson = await buildEmbeddingJson(title, content);
      await pool.request()
        .input('id', db.mssql.NVarChar(50), article.id)
        .input('tenantId', db.mssql.NVarChar(50), article.tenantId)
        .input('title', db.mssql.NVarChar(200), article.title)
        .input('content', db.mssql.NVarChar(db.mssql.MAX), article.content)
        .input('category', db.mssql.NVarChar(100), article.category)
        .input('embedding', db.mssql.NVarChar(db.mssql.MAX), embeddingJson)
        .query(`
          INSERT INTO dbo.knowledge_base (id, tenantId, title, content, category, embedding)
          VALUES (@id, @tenantId, @title, @content, @category, @embedding)
        `);
      await cache.invalidatePattern(buildKbPrefix(tenantId));
      return article;
    } catch (err) {
      console.warn('knowledgeBaseService.createArticle DB error, using memory:', err.message);
    }
  }

  articlesMemory.push(article);
  await cache.invalidatePattern(buildKbPrefix(tenantId));
  return article;
};

// ─── updateArticle ────────────────────────────────────────────────────────────

const updateArticle = async (id, tenantId = DEFAULT_TENANT_ID, updates) => {
  validateStrictTenantId(tenantId, 'knowledgeBaseService.updateArticle');
  const existing = await getArticleById(id, tenantId);
  if (!existing) return null;

  const updated = {
    ...existing,
    title: updates.title !== undefined ? updates.title : existing.title,
    content: updates.content !== undefined ? updates.content : existing.content,
    category: updates.category !== undefined ? updates.category : existing.category,
    updatedAt: new Date().toISOString(),
  };

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const embeddingJson = await buildEmbeddingJson(updated.title, updated.content);
      await pool.request()
        .input('id', db.mssql.NVarChar(50), id)
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .input('title', db.mssql.NVarChar(200), updated.title)
        .input('content', db.mssql.NVarChar(db.mssql.MAX), updated.content)
        .input('category', db.mssql.NVarChar(100), updated.category)
        .input('updatedAt', db.mssql.DateTime2, new Date())
        .input('embedding', db.mssql.NVarChar(db.mssql.MAX), embeddingJson)
        .query(`
          UPDATE dbo.knowledge_base
          SET title = @title, content = @content, category = @category,
              updatedAt = @updatedAt, embedding = @embedding
          WHERE id = @id AND tenantId = @tenantId
        `);
      await cache.invalidatePattern(buildKbPrefix(tenantId));
      return updated;
    } catch (err) {
      console.warn('knowledgeBaseService.updateArticle DB error, using memory:', err.message);
    }
  }

  const idx = articlesMemory.findIndex((a) => a.id === id && a.tenantId === tenantId);
  if (idx !== -1) articlesMemory[idx] = updated;
  await cache.invalidatePattern(buildKbPrefix(tenantId));
  return updated;
};

// ─── deleteArticle (soft-delete) ──────────────────────────────────────────────

const deleteArticle = async (id, tenantId = DEFAULT_TENANT_ID) => {
  validateStrictTenantId(tenantId, 'knowledgeBaseService.deleteArticle');
  const existing = await getArticleById(id, tenantId);
  if (!existing) return false;

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await pool.request()
        .input('id', db.mssql.NVarChar(50), id)
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .input('updatedAt', db.mssql.DateTime2, new Date())
        .query(`
          UPDATE dbo.knowledge_base
          SET isActive = 0, updatedAt = @updatedAt
          WHERE id = @id AND tenantId = @tenantId
        `);
      await cache.invalidatePattern(buildKbPrefix(tenantId));
      return true;
    } catch (err) {
      console.warn('knowledgeBaseService.deleteArticle DB error, using memory:', err.message);
    }
  }

  const idx = articlesMemory.findIndex((a) => a.id === id && a.tenantId === tenantId);
  if (idx !== -1) articlesMemory[idx].isActive = false;
  await cache.invalidatePattern(buildKbPrefix(tenantId));
  return true;
};

// ─── searchArticles ───────────────────────────────────────────────────────────

const searchArticles = async (tenantId = DEFAULT_TENANT_ID, query) => {
  validateStrictTenantId(tenantId, 'knowledgeBaseService.searchArticles');
  if (!query) return [];

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const likeParam = `%${query}%`;
      const result = await pool.request()
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .input('query', db.mssql.NVarChar(200), likeParam)
        .input('maxResults', db.mssql.Int, MAX_SEARCH_RESULTS)
        .query(`
          SELECT TOP (@maxResults) id, tenantId, title, content, category, isActive, createdAt, updatedAt
          FROM dbo.knowledge_base
          WHERE tenantId = @tenantId AND isActive = 1
            AND (title LIKE @query OR content LIKE @query)
          ORDER BY createdAt DESC
        `);
      return result.recordset.map(serializeArticle);
    } catch (err) {
      console.warn('knowledgeBaseService.searchArticles DB error, using memory:', err.message);
    }
  }

  const lowerQuery = query.toLowerCase();
  return articlesMemory
    .filter((a) =>
      a.tenantId === tenantId &&
      a.isActive &&
      (a.title.toLowerCase().includes(lowerQuery) || a.content.toLowerCase().includes(lowerQuery))
    )
    .slice(0, MAX_SEARCH_RESULTS);
};

// ─── searchRelevant (used by AI pipeline) ────────────────────────────────────

/**
 * Returns up to maxResults relevant articles for a given query.
 * When OPENAI_API_KEY is set: embeds the query and ranks by cosine similarity
 * against stored embeddings in DB. Falls back to LIKE search in two cases:
 *   1. No OPENAI_API_KEY (in-memory mode or env not configured).
 *   2. DB is not configured (always uses LIKE on in-memory store).
 *
 * @param {string} tenantId
 * @param {string} query
 * @param {number} maxResults
 * @returns {Promise<Array>}
 */
const searchRelevant = async (tenantId, query, maxResults = 3) => {
  // In-memory mode always uses LIKE — embeddings are not stored in memory
  if (!db.isConfigured) {
    const results = await searchArticles(tenantId, query);
    return results.slice(0, maxResults);
  }

  const queryEmbedding = await generateEmbedding(query);

  // No embedding available — fall back to LIKE search
  if (!queryEmbedding) {
    const results = await searchArticles(tenantId, query);
    return results.slice(0, maxResults);
  }

  // Fetch all active articles with their stored embeddings for ranking
  try {
    const pool = await db.connect();
    const result = await pool.request()
      .input('tenantId', db.mssql.NVarChar(50), tenantId)
      .input('topN', db.mssql.Int, KB_EMBEDDING_SEARCH_LIMIT)
      .query(`
        SELECT TOP (@topN) id, tenantId, title, content, category, isActive, createdAt, updatedAt, embedding
        FROM dbo.knowledge_base
        WHERE tenantId = @tenantId AND isActive = 1
        ORDER BY updatedAt DESC
      `);

    const articlesWithEmbeddings = result.recordset;
    const ranked = rankArticlesBySimilarity(queryEmbedding, articlesWithEmbeddings, maxResults);
    return ranked.map(serializeArticle);
  } catch (err) {
    console.warn('knowledgeBaseService.searchRelevant embedding search failed, using LIKE:', err.message);
    const results = await searchArticles(tenantId, query);
    return results.slice(0, maxResults);
  }
};

module.exports = {
  listArticles,
  getArticleById,
  createArticle,
  updateArticle,
  deleteArticle,
  searchArticles,
  searchRelevant,
};
