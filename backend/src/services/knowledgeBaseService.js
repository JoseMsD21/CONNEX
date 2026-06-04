/**
 * knowledgeBaseService.js — CRUD + search for the tenant knowledge base.
 *
 * Dual-mode: SQL Server when available, in-memory fallback otherwise.
 * Soft-delete via isActive=0 — records are never hard-deleted in DB.
 * Search in Phase 3 uses LIKE on title and content (semantic search in Phase 4).
 */

const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');

const DEFAULT_PAGE = 0;
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const DEFAULT_TENANT_ID = 'default';
const MAX_SEARCH_RESULTS = 20;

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
  const safePage = Math.max(0, page);
  const safeSize = Math.min(MAX_PAGE_SIZE, Math.max(1, pageSize));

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

const createArticle = async (tenantId = DEFAULT_TENANT_ID, { title, content, category }) => {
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
      await pool.request()
        .input('id', db.mssql.NVarChar(50), article.id)
        .input('tenantId', db.mssql.NVarChar(50), article.tenantId)
        .input('title', db.mssql.NVarChar(200), article.title)
        .input('content', db.mssql.NVarChar(db.mssql.MAX), article.content)
        .input('category', db.mssql.NVarChar(100), article.category)
        .query(`
          INSERT INTO dbo.knowledge_base (id, tenantId, title, content, category)
          VALUES (@id, @tenantId, @title, @content, @category)
        `);
      return article;
    } catch (err) {
      console.warn('knowledgeBaseService.createArticle DB error, using memory:', err.message);
    }
  }

  articlesMemory.push(article);
  return article;
};

// ─── updateArticle ────────────────────────────────────────────────────────────

const updateArticle = async (id, tenantId = DEFAULT_TENANT_ID, updates) => {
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
      await pool.request()
        .input('id', db.mssql.NVarChar(50), id)
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .input('title', db.mssql.NVarChar(200), updated.title)
        .input('content', db.mssql.NVarChar(db.mssql.MAX), updated.content)
        .input('category', db.mssql.NVarChar(100), updated.category)
        .input('updatedAt', db.mssql.DateTime2, new Date())
        .query(`
          UPDATE dbo.knowledge_base
          SET title = @title, content = @content, category = @category, updatedAt = @updatedAt
          WHERE id = @id AND tenantId = @tenantId
        `);
      return updated;
    } catch (err) {
      console.warn('knowledgeBaseService.updateArticle DB error, using memory:', err.message);
    }
  }

  const idx = articlesMemory.findIndex((a) => a.id === id && a.tenantId === tenantId);
  if (idx !== -1) articlesMemory[idx] = updated;
  return updated;
};

// ─── deleteArticle (soft-delete) ──────────────────────────────────────────────

const deleteArticle = async (id, tenantId = DEFAULT_TENANT_ID) => {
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
      return true;
    } catch (err) {
      console.warn('knowledgeBaseService.deleteArticle DB error, using memory:', err.message);
    }
  }

  const idx = articlesMemory.findIndex((a) => a.id === id && a.tenantId === tenantId);
  if (idx !== -1) articlesMemory[idx].isActive = false;
  return true;
};

// ─── searchArticles ───────────────────────────────────────────────────────────

const searchArticles = async (tenantId = DEFAULT_TENANT_ID, query) => {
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
 * Used by aiPipeline to build RAG context.
 * @param {string} tenantId
 * @param {string} query
 * @param {number} maxResults
 * @returns {Promise<Array>}
 */
const searchRelevant = async (tenantId, query, maxResults = 3) => {
  const results = await searchArticles(tenantId, query);
  return results.slice(0, maxResults);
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
