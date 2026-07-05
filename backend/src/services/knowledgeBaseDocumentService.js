/**
 * knowledgeBaseDocumentService.js — Document-based KB with chunking for RAG (Phase 6B).
 *
 * Stores full documents in kb_documents and fixed-size text windows in document_chunks.
 * Search is LIKE-based (no embeddings) — sufficient for Phase 6B with low document volume.
 *
 * Dual-mode: SQL Server when db.isConfigured, in-memory Maps otherwise.
 */

const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');

const CHUNK_SIZE = 500;
const CHUNK_OVERLAP = 50;
const MAX_SEARCH_RESULTS = 5;
const CHUNK_CONTENT_MAX = 4000;

// ─── In-memory fallback stores ────────────────────────────────────────────────

// Map<docId, documentObject>
const documentsMemory = new Map();
// Map<chunkId, chunkObject>
const chunksMemory = new Map();

// ─── Text chunking helpers ────────────────────────────────────────────────────

/**
 * Splits text into overlapping windows of ~CHUNK_SIZE characters.
 * Overlap allows semantic context to bleed across chunk boundaries.
 *
 * @param {string} text
 * @returns {string[]}
 */
const chunkText = (text) => {
  const chunks = [];
  let start = 0;

  while (start < text.length) {
    const end = Math.min(start + CHUNK_SIZE, text.length);
    chunks.push(text.slice(start, end));
    if (end === text.length) break;
    start += CHUNK_SIZE - CHUNK_OVERLAP;
  }

  return chunks;
};

/**
 * Builds chunk objects from raw text windows for a given document.
 *
 * @param {string} documentId
 * @param {string} tenantId
 * @param {string[]} textWindows
 * @returns {object[]}
 */
const buildChunkObjects = (documentId, tenantId, textWindows) =>
  textWindows.map((window, index) => ({
    id: uuidv4(),
    documentId,
    tenantId,
    chunkIndex: index,
    content: window.slice(0, CHUNK_CONTENT_MAX),
    createdAt: new Date().toISOString(),
  }));

// ─── DB persistence helpers ───────────────────────────────────────────────────

const insertDocumentInDb = async (pool, doc) => {
  await pool.request()
    .input('id',         db.mssql.NVarChar(36),         doc.id)
    .input('tenantId',   db.mssql.NVarChar(36),         doc.tenantId)
    .input('title',      db.mssql.NVarChar(500),        doc.title)
    .input('sourceType', db.mssql.NVarChar(50),         doc.sourceType)
    .input('sourceUrl',  db.mssql.NVarChar(db.mssql.MAX), doc.sourceUrl || null)
    .input('content',    db.mssql.NVarChar(db.mssql.MAX), doc.content)
    .query(`
      INSERT INTO dbo.kb_documents (id, tenantId, title, sourceType, sourceUrl, content)
      VALUES (@id, @tenantId, @title, @sourceType, @sourceUrl, @content)
    `);
};

const insertChunksInDb = async (pool, chunks) => {
  for (const chunk of chunks) {
    await pool.request()
      .input('id',         db.mssql.NVarChar(36),   chunk.id)
      .input('documentId', db.mssql.NVarChar(36),   chunk.documentId)
      .input('tenantId',   db.mssql.NVarChar(36),   chunk.tenantId)
      .input('chunkIndex', db.mssql.Int,             chunk.chunkIndex)
      .input('content',    db.mssql.NVarChar(4000),  chunk.content)
      .query(`
        INSERT INTO dbo.document_chunks (id, documentId, tenantId, chunkIndex, content)
        VALUES (@id, @documentId, @tenantId, @chunkIndex, @content)
      `);
  }
};

// AUDIT-MEDIO Hallazgo 3: the document INSERT and the per-chunk INSERTs used to
// run outside any transaction — a failure mid-chunk left the document row
// committed with only a partial chunk set, so RAG search would silently return
// incomplete results with no indication anything had failed. Wrapping both in a
// single transaction makes the write all-or-nothing.
const insertDocumentWithChunksInDb = async (pool, doc, chunks) => {
  const tx = pool.transaction();
  await tx.begin();
  try {
    await insertDocumentInDb(tx, doc);
    await insertChunksInDb(tx, chunks);
    await tx.commit();
  } catch (txErr) {
    try { await tx.rollback(); } catch (_) { /* already rolled back */ }
    throw txErr;
  }
};

// ─── addDocument ──────────────────────────────────────────────────────────────

/**
 * Stores a document and its derived text chunks.
 *
 * @param {string} tenantId
 * @param {{ title: string, sourceType: string, sourceUrl?: string, content: string }} data
 * @returns {Promise<object>} Saved document with chunk count
 */
const addDocument = async (tenantId, { title, sourceType, sourceUrl, content }) => {
  const doc = {
    id: uuidv4(),
    tenantId,
    title,
    sourceType,
    sourceUrl: sourceUrl || null,
    content,
    createdAt: new Date().toISOString(),
  };

  const textWindows = chunkText(content);
  const chunks = buildChunkObjects(doc.id, tenantId, textWindows);

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await insertDocumentWithChunksInDb(pool, doc, chunks);
      return { ...doc, chunkCount: chunks.length };
    } catch (err) {
      console.warn('knowledgeBaseDocumentService.addDocument DB error, using memory:', err.message);
    }
  }

  documentsMemory.set(doc.id, doc);
  chunks.forEach((c) => chunksMemory.set(c.id, c));
  return { ...doc, chunkCount: chunks.length };
};

// ─── getDocuments ─────────────────────────────────────────────────────────────

/**
 * Lists all documents for a tenant (no pagination needed at Phase 6B scale).
 *
 * @param {string} tenantId
 * @returns {Promise<object[]>}
 */
const getDocuments = async (tenantId) => {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('tenantId', db.mssql.NVarChar(36), tenantId)
        .query(`
          SELECT id, tenantId, title, sourceType, sourceUrl, createdAt
          FROM dbo.kb_documents
          WHERE tenantId = @tenantId
          ORDER BY createdAt DESC
        `);
      return result.recordset.map(serializeDocument);
    } catch (err) {
      console.warn('knowledgeBaseDocumentService.getDocuments DB error, using memory:', err.message);
    }
  }

  return Array.from(documentsMemory.values())
    .filter((d) => d.tenantId === tenantId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
};

// ─── deleteDocument ───────────────────────────────────────────────────────────

/**
 * Hard-deletes a document and all its chunks from the tenant's KB.
 *
 * @param {string} tenantId
 * @param {string} documentId
 * @returns {Promise<boolean>}
 */
const deleteDocument = async (tenantId, documentId) => {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await pool.request()
        .input('documentId', db.mssql.NVarChar(36), documentId)
        .input('tenantId',   db.mssql.NVarChar(36), tenantId)
        .query(`DELETE FROM dbo.document_chunks WHERE documentId = @documentId AND tenantId = @tenantId`);
      const result = await pool.request()
        .input('id',       db.mssql.NVarChar(36), documentId)
        .input('tenantId', db.mssql.NVarChar(36), tenantId)
        .query(`DELETE FROM dbo.kb_documents WHERE id = @id AND tenantId = @tenantId`);
      return result.rowsAffected[0] > 0;
    } catch (err) {
      console.warn('knowledgeBaseDocumentService.deleteDocument DB error, using memory:', err.message);
    }
  }

  if (!documentsMemory.has(documentId)) return false;
  documentsMemory.delete(documentId);
  for (const [id, c] of chunksMemory.entries()) {
    if (c.documentId === documentId) chunksMemory.delete(id);
  }
  return true;
};

// ─── searchRelevantChunks ─────────────────────────────────────────────────────

/**
 * LIKE-based chunk search — returns the top `limit` chunks matching the query.
 * No embeddings required; sufficient for Phase 6B document volumes.
 *
 * @param {string} tenantId
 * @param {string} query
 * @param {number} limit
 * @returns {Promise<object[]>}
 */
const searchRelevantChunks = async (tenantId, query, limit = MAX_SEARCH_RESULTS) => {
  if (!query) return [];

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const likeParam = `%${query}%`;
      const result = await pool.request()
        .input('tenantId',  db.mssql.NVarChar(36),  tenantId)
        .input('query',     db.mssql.NVarChar(500),  likeParam)
        .input('limit',     db.mssql.Int,            limit)
        .query(`
          SELECT TOP (@limit) dc.id, dc.documentId, dc.chunkIndex, dc.content,
                 d.title AS documentTitle
          FROM dbo.document_chunks dc
          INNER JOIN dbo.kb_documents d ON dc.documentId = d.id
          WHERE dc.tenantId = @tenantId AND dc.content LIKE @query
          ORDER BY dc.documentId, dc.chunkIndex
        `);
      return result.recordset;
    } catch (err) {
      console.warn('knowledgeBaseDocumentService.searchRelevantChunks DB error, using memory:', err.message);
    }
  }

  const lowerQuery = query.toLowerCase();
  return Array.from(chunksMemory.values())
    .filter((c) => c.tenantId === tenantId && c.content.toLowerCase().includes(lowerQuery))
    .slice(0, limit);
};

// ─── buildKnowledgeContext ────────────────────────────────────────────────────

/**
 * Builds a formatted string of relevant KB chunks to inject into the LLM system prompt.
 * Returns an empty string when no chunks match — caller skips injection in that case.
 *
 * @param {string} tenantId
 * @param {string} query
 * @returns {Promise<string>}
 */
const buildKnowledgeContext = async (tenantId, query) => {
  const chunks = await searchRelevantChunks(tenantId, query, MAX_SEARCH_RESULTS);
  if (chunks.length === 0) return '';

  const lines = chunks.map((c, i) => {
    const source = c.documentTitle ? `[${c.documentTitle}]` : `[chunk-${i + 1}]`;
    return `${source}\n${c.content}`;
  });

  return lines.join('\n\n---\n\n');
};

// ─── Serialization helper ─────────────────────────────────────────────────────

const serializeDocument = (row) => ({
  id: row.id,
  tenantId: row.tenantId,
  title: row.title,
  sourceType: row.sourceType,
  sourceUrl: row.sourceUrl || null,
  createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
});

// ─── Public API ───────────────────────────────────────────────────────────────

module.exports = {
  addDocument,
  getDocuments,
  deleteDocument,
  searchRelevantChunks,
  buildKnowledgeContext,
};
