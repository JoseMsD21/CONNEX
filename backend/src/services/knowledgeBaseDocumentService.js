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
// AUDIT-DEAD-04: keeps the Meilisearch "kb_documents" index in sync — no-op
// when MEILISEARCH_URL is unset.
const searchService = require('./searchService');

const CHUNK_SIZE = 500;
const CHUNK_OVERLAP = 50;
const MAX_SEARCH_RESULTS = 5;
const CHUNK_CONTENT_MAX = 4000;

// AUDIT-BAJO (2026-07-03): document_chunks has 5 columns per row (id, documentId,
// tenantId, chunkIndex, content). SQL Server caps a single query at ~2100
// parameters, which is the binding limit here (2100 / 5 = 420) — well before
// its separate 1000-row INSERT...VALUES limit. 400 keeps a safety margin under
// both, mirroring the same bulk-insert pattern used in campaignService.js.
const CHUNK_BULK_INSERT_BATCH_SIZE = 400;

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
    .input('id',              db.mssql.NVarChar(36),         doc.id)
    .input('tenantId',        db.mssql.NVarChar(36),         doc.tenantId)
    .input('title',           db.mssql.NVarChar(500),        doc.title)
    .input('sourceType',      db.mssql.NVarChar(50),         doc.sourceType)
    .input('sourceUrl',       db.mssql.NVarChar(db.mssql.MAX), doc.sourceUrl || null)
    .input('content',         db.mssql.NVarChar(db.mssql.MAX), doc.content)
    .input('websiteSourceId', db.mssql.NVarChar(36),         doc.websiteSourceId || null)
    .query(`
      INSERT INTO dbo.kb_documents (id, tenantId, title, sourceType, sourceUrl, content, websiteSourceId)
      VALUES (@id, @tenantId, @title, @sourceType, @sourceUrl, @content, @websiteSourceId)
    `);
};

// Builds a parameterized bulk INSERT statement for one batch of chunk rows.
const buildBulkInsertChunksQuery = (rows) => {
  const valuePlaceholders = rows.map((_, i) =>
    `(@id${i}, @documentId${i}, @tenantId${i}, @chunkIndex${i}, @content${i})`
  ).join(',\n        ');
  return `INSERT INTO dbo.document_chunks (id, documentId, tenantId, chunkIndex, content)
    VALUES ${valuePlaceholders}`;
};

// Executes a single bulk INSERT for one batch (max CHUNK_BULK_INSERT_BATCH_SIZE rows).
const insertChunkBatchToDb = async (pool, rows) => {
  const req = pool.request();
  rows.forEach((chunk, i) => {
    req.input(`id${i}`,         db.mssql.NVarChar(36),   chunk.id);
    req.input(`documentId${i}`, db.mssql.NVarChar(36),   chunk.documentId);
    req.input(`tenantId${i}`,   db.mssql.NVarChar(36),   chunk.tenantId);
    req.input(`chunkIndex${i}`, db.mssql.Int,            chunk.chunkIndex);
    req.input(`content${i}`,    db.mssql.NVarChar(4000), chunk.content);
  });
  await req.query(buildBulkInsertChunksQuery(rows));
};

// Inserts all chunk rows in batches of CHUNK_BULK_INSERT_BATCH_SIZE — a document
// with a normal chunk count fits in a single batch (single roundtrip), and only
// unusually large documents need more than one.
const insertChunksInDb = async (pool, chunks) => {
  for (let i = 0; i < chunks.length; i += CHUNK_BULK_INSERT_BATCH_SIZE) {
    const batch = chunks.slice(i, i + CHUNK_BULK_INSERT_BATCH_SIZE);
    await insertChunkBatchToDb(pool, batch);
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

// ─── Search indexing (AUDIT-DEAD-04) ──────────────────────────────────────────

// Keep indexed documents reasonably small — the full text already lives in
// dbo.kb_documents/document_chunks; Meilisearch only needs enough to match and
// preview search results, not to be the source of truth for content.
const SEARCH_INDEX_CONTENT_MAX_LENGTH = 4000;

// Fire-and-forget: never awaited by callers — a slow or unreachable Meilisearch
// instance must never delay a document upload response.
const indexKbDocumentForSearch = (doc) => {
  if (!doc?.id) return;
  searchService.indexDocument('kb_documents', doc.id, {
    tenantId: doc.tenantId,
    title: doc.title,
    sourceType: doc.sourceType,
    sourceUrl: doc.sourceUrl,
    content: (doc.content || '').slice(0, SEARCH_INDEX_CONTENT_MAX_LENGTH),
  }).catch(err => console.warn('searchService.indexDocument failed:', err.message));
};

// ─── addDocument ──────────────────────────────────────────────────────────────

/**
 * Stores a document and its derived text chunks.
 *
 * @param {string} tenantId
 * @param {{ title: string, sourceType: string, sourceUrl?: string, content: string, websiteSourceId?: string }} data
 * @param websiteSourceId - COMP-02: optional link back to the kb_website_sources row that
 *   crawled this page. Optional/undefined for the pre-existing 'text' | 'url' | 'pdf' callers —
 *   none of them pass it, so it defaults to null and their behavior is unchanged.
 * @returns {Promise<object>} Saved document with chunk count
 */
const addDocument = async (tenantId, { title, sourceType, sourceUrl, content, websiteSourceId }) => {
  const doc = {
    id: uuidv4(),
    tenantId,
    title,
    sourceType,
    sourceUrl: sourceUrl || null,
    content,
    websiteSourceId: websiteSourceId || null,
    createdAt: new Date().toISOString(),
  };

  const textWindows = chunkText(content);
  const chunks = buildChunkObjects(doc.id, tenantId, textWindows);

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await insertDocumentWithChunksInDb(pool, doc, chunks);
      indexKbDocumentForSearch(doc);
      return { ...doc, chunkCount: chunks.length };
    } catch (err) {
      console.warn('knowledgeBaseDocumentService.addDocument DB error, using memory:', err.message);
    }
  }

  documentsMemory.set(doc.id, doc);
  chunks.forEach((c) => chunksMemory.set(c.id, c));
  indexKbDocumentForSearch(doc);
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
          SELECT id, tenantId, title, sourceType, sourceUrl, websiteSourceId, createdAt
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

// AUDIT-BAJO (2026-07-03): the chunks DELETE and the document DELETE used to run
// as two independent statements — a failure on the second (kb_documents) left the
// first (document_chunks) committed, orphaning chunk rows with no parent document.
// Wrapping both in a transaction makes the delete all-or-nothing, mirroring
// insertDocumentWithChunksInDb above.
const deleteDocumentAndChunksInDb = async (pool, tenantId, documentId) => {
  const tx = pool.transaction();
  await tx.begin();
  try {
    await tx.request()
      .input('documentId', db.mssql.NVarChar(36), documentId)
      .input('tenantId',   db.mssql.NVarChar(36), tenantId)
      .query(`DELETE FROM dbo.document_chunks WHERE documentId = @documentId AND tenantId = @tenantId`);
    const result = await tx.request()
      .input('id',       db.mssql.NVarChar(36), documentId)
      .input('tenantId', db.mssql.NVarChar(36), tenantId)
      .query(`DELETE FROM dbo.kb_documents WHERE id = @id AND tenantId = @tenantId`);
    await tx.commit();
    return result.rowsAffected[0] > 0;
  } catch (txErr) {
    try { await tx.rollback(); } catch (_) { /* already rolled back */ }
    throw txErr;
  }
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
      return await deleteDocumentAndChunksInDb(pool, tenantId, documentId);
    } catch (err) {
      console.warn('knowledgeBaseDocumentService.deleteDocument DB error, using memory:', err.message);
    }
  }

  const existing = documentsMemory.get(documentId);
  if (!existing || existing.tenantId !== tenantId) return false;
  documentsMemory.delete(documentId);
  for (const [id, c] of chunksMemory.entries()) {
    if (c.documentId === documentId) chunksMemory.delete(id);
  }
  return true;
};

// ─── deleteDocumentsByWebsiteSourceId (COMP-02) ───────────────────────────────

/**
 * Deletes every in-memory document (and its chunks) linked to a website source.
 *
 * DB mode does NOT use this — kbWebsiteSourceService.deleteWebsiteSource handles
 * the DB cascade directly in its own transaction (chunks → documents → source
 * row), mirroring deleteDocumentAndChunksInDb above. This function only covers
 * the in-memory fallback, since documentsMemory/chunksMemory are private to this
 * module and kbWebsiteSourceService cannot reach into them directly.
 *
 * @param {string} tenantId
 * @param {string} websiteSourceId
 * @returns {number} number of documents deleted
 */
const deleteDocumentsByWebsiteSourceId = (tenantId, websiteSourceId) => {
  const toDelete = Array.from(documentsMemory.values())
    .filter((d) => d.tenantId === tenantId && d.websiteSourceId === websiteSourceId);

  toDelete.forEach((doc) => {
    documentsMemory.delete(doc.id);
    for (const [chunkId, chunk] of chunksMemory.entries()) {
      if (chunk.documentId === doc.id) chunksMemory.delete(chunkId);
    }
  });

  return toDelete.length;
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
  websiteSourceId: row.websiteSourceId || null,
  createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
});

// ─── Public API ───────────────────────────────────────────────────────────────

module.exports = {
  addDocument,
  getDocuments,
  deleteDocument,
  deleteDocumentsByWebsiteSourceId,
  searchRelevantChunks,
  buildKnowledgeContext,
};
