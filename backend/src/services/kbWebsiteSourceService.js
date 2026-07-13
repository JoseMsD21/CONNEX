/**
 * kbWebsiteSourceService.js — CRUD for kb_website_sources (COMP-02: website crawler ingestion).
 *
 * Dual-mode: SQL Server when db.isConfigured, in-memory array fallback otherwise.
 *
 * Also registers the 'kb:crawl-website' job handler at module load time — same
 * pattern as reportsService.js's 'report:generate' (registerWorker called at
 * top level so it is wired before any job of that type is enqueued).
 */

const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');
const { registerWorker } = require('../queues/jobQueue');
const kbDocumentService = require('./knowledgeBaseDocumentService');
const { crawlWebsite, extractPageText, extractPageTitle, fetchWithTimeout } = require('../utils/websiteCrawler');

const DEFAULT_MAX_DEPTH = 3;
const DEFAULT_RESYNC_SCHEDULE = 'never';

// ─── In-memory fallback store ─────────────────────────────────────────────────

/** @type {object[]} */
const websiteSourcesMemory = [];

// ─── Serialization ─────────────────────────────────────────────────────────────

const parseGlobsJson = (value) => {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
};

const serializeWebsiteSource = (row) => ({
  id: row.id,
  tenantId: row.tenantId,
  sourceUrl: row.sourceUrl,
  maxDepth: row.maxDepth,
  includeGlobs: parseGlobsJson(row.includeGlobs),
  excludeGlobs: parseGlobsJson(row.excludeGlobs),
  resyncSchedule: row.resyncSchedule,
  status: row.status,
  jobId: row.jobId || null,
  lastError: row.lastError || null,
  lastSyncedAt: row.lastSyncedAt instanceof Date ? row.lastSyncedAt.toISOString() : (row.lastSyncedAt || null),
  pagesIndexed: row.pagesIndexed || 0,
  createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
  updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : row.updatedAt,
});

// ─── createWebsiteSource ────────────────────────────────────────────────────────

const insertWebsiteSourceInDb = async (pool, source) => {
  await pool.request()
    .input('id',             db.mssql.NVarChar(36),          source.id)
    .input('tenantId',       db.mssql.NVarChar(50),          source.tenantId)
    .input('sourceUrl',      db.mssql.NVarChar(db.mssql.MAX), source.sourceUrl)
    .input('maxDepth',       db.mssql.Int,                   source.maxDepth)
    .input('includeGlobs',   db.mssql.NVarChar(db.mssql.MAX), JSON.stringify(source.includeGlobs))
    .input('excludeGlobs',   db.mssql.NVarChar(db.mssql.MAX), JSON.stringify(source.excludeGlobs))
    .input('resyncSchedule', db.mssql.NVarChar(20),          source.resyncSchedule)
    .input('status',         db.mssql.NVarChar(20),          source.status)
    .query(`
      INSERT INTO dbo.kb_website_sources
        (id, tenantId, sourceUrl, maxDepth, includeGlobs, excludeGlobs, resyncSchedule, status)
      VALUES
        (@id, @tenantId, @sourceUrl, @maxDepth, @includeGlobs, @excludeGlobs, @resyncSchedule, @status)
    `);
};

/**
 * Creates a website source row (status 'pending'). The caller (controller) is
 * responsible for enqueueing the 'kb:crawl-website' job afterward and persisting
 * the returned jobId via updateWebsiteSourceStatus — creation and enqueueing are
 * split so a job-queue failure never leaves a half-created row.
 *
 * @param {string} tenantId
 * @param {{ sourceUrl: string, maxDepth?: number, includeGlobs?: string[], excludeGlobs?: string[], resyncSchedule?: string }} data
 * @returns {Promise<object>}
 */
const createWebsiteSource = async (tenantId, { sourceUrl, maxDepth, includeGlobs, excludeGlobs, resyncSchedule }) => {
  const now = new Date().toISOString();
  const source = {
    id: uuidv4(),
    tenantId,
    sourceUrl,
    maxDepth: maxDepth ?? DEFAULT_MAX_DEPTH,
    includeGlobs: includeGlobs || [],
    excludeGlobs: excludeGlobs || [],
    resyncSchedule: resyncSchedule || DEFAULT_RESYNC_SCHEDULE,
    status: 'pending',
    jobId: null,
    lastError: null,
    lastSyncedAt: null,
    pagesIndexed: 0,
    createdAt: now,
    updatedAt: now,
  };

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await insertWebsiteSourceInDb(pool, source);
      return serializeWebsiteSource(source);
    } catch (err) {
      console.warn('kbWebsiteSourceService.createWebsiteSource DB error, using memory:', err.message);
    }
  }

  websiteSourcesMemory.push(source);
  return serializeWebsiteSource(source);
};

// ─── getWebsiteSources / getWebsiteSourceById ───────────────────────────────────

const SELECT_COLUMNS = `id, tenantId, sourceUrl, maxDepth, includeGlobs, excludeGlobs, resyncSchedule,
       status, jobId, lastError, lastSyncedAt, pagesIndexed, createdAt, updatedAt`;

/**
 * Lists all website sources for a tenant.
 * @param {string} tenantId
 * @returns {Promise<object[]>}
 */
const getWebsiteSources = async (tenantId) => {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .query(`SELECT ${SELECT_COLUMNS} FROM dbo.kb_website_sources WHERE tenantId = @tenantId ORDER BY createdAt DESC`);
      return result.recordset.map(serializeWebsiteSource);
    } catch (err) {
      console.warn('kbWebsiteSourceService.getWebsiteSources DB error, using memory:', err.message);
    }
  }

  return websiteSourcesMemory
    .filter((s) => s.tenantId === tenantId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .map(serializeWebsiteSource);
};

/**
 * Fetches a single website source by id, scoped to tenant.
 * @param {string} tenantId
 * @param {string} id
 * @returns {Promise<object|null>}
 */
const getWebsiteSourceById = async (tenantId, id) => {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('id',       db.mssql.NVarChar(36), id)
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .query(`SELECT ${SELECT_COLUMNS} FROM dbo.kb_website_sources WHERE id = @id AND tenantId = @tenantId`);
      return result.recordset[0] ? serializeWebsiteSource(result.recordset[0]) : null;
    } catch (err) {
      console.warn('kbWebsiteSourceService.getWebsiteSourceById DB error, using memory:', err.message);
    }
  }

  const found = websiteSourcesMemory.find((s) => s.id === id && s.tenantId === tenantId);
  return found ? serializeWebsiteSource(found) : null;
};

// ─── updateWebsiteSourceStatus ───────────────────────────────────────────────────

// Builds the dynamic SET clause + inputs for only the fields present in patch —
// avoids overwriting columns the caller didn't intend to touch (e.g. the
// controller only sets jobId right after creation; the job worker only sets
// status/pagesIndexed/lastSyncedAt/lastError).
const buildStatusUpdateRequest = (pool, id, patch) => {
  const req = pool.request().input('id', db.mssql.NVarChar(36), id);
  const setClauses = ['updatedAt = SYSUTCDATETIME()'];

  if (patch.status !== undefined)       { setClauses.push('status = @status');            req.input('status', db.mssql.NVarChar(20), patch.status); }
  if (patch.jobId !== undefined)        { setClauses.push('jobId = @jobId');               req.input('jobId', db.mssql.NVarChar(50), patch.jobId); }
  if (patch.lastError !== undefined)    { setClauses.push('lastError = @lastError');       req.input('lastError', db.mssql.NVarChar(db.mssql.MAX), patch.lastError); }
  if (patch.pagesIndexed !== undefined) { setClauses.push('pagesIndexed = @pagesIndexed'); req.input('pagesIndexed', db.mssql.Int, patch.pagesIndexed); }
  if (patch.lastSyncedAt !== undefined) { setClauses.push('lastSyncedAt = @lastSyncedAt'); req.input('lastSyncedAt', db.mssql.DateTime2, new Date(patch.lastSyncedAt)); }

  return { req, setClauses };
};

/**
 * Updates status/progress fields on a website source row. Used by the
 * 'kb:crawl-website' job handler (status/lastError/pagesIndexed/lastSyncedAt)
 * and by the controller (jobId, right after enqueueing).
 *
 * @param {string} id
 * @param {{ status?: string, jobId?: string, lastError?: string|null, pagesIndexed?: number, lastSyncedAt?: string }} patch
 * @returns {Promise<boolean>}
 */
const updateWebsiteSourceStatus = async (id, patch) => {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const { req, setClauses } = buildStatusUpdateRequest(pool, id, patch);
      const result = await req.query(`UPDATE dbo.kb_website_sources SET ${setClauses.join(', ')} WHERE id = @id`);
      return result.rowsAffected[0] > 0;
    } catch (err) {
      console.warn('kbWebsiteSourceService.updateWebsiteSourceStatus DB error, using memory:', err.message);
    }
  }

  const source = websiteSourcesMemory.find((s) => s.id === id);
  if (!source) return false;
  Object.assign(source, patch, { updatedAt: new Date().toISOString() });
  return true;
};

// ─── deleteWebsiteSource ──────────────────────────────────────────────────────────

// Same transactional pattern as deleteDocumentAndChunksInDb in
// knowledgeBaseDocumentService.js — chunks, then documents, then the source
// row, all in one transaction so a mid-delete failure never leaves orphaned rows.
const deleteWebsiteSourceInDb = async (pool, tenantId, id) => {
  const tx = pool.transaction();
  await tx.begin();
  try {
    await tx.request()
      .input('websiteSourceId', db.mssql.NVarChar(36), id)
      .input('tenantId',        db.mssql.NVarChar(50), tenantId)
      .query(`
        DELETE dc FROM dbo.document_chunks dc
        INNER JOIN dbo.kb_documents d ON dc.documentId = d.id
        WHERE d.websiteSourceId = @websiteSourceId AND d.tenantId = @tenantId
      `);
    await tx.request()
      .input('websiteSourceId', db.mssql.NVarChar(36), id)
      .input('tenantId',        db.mssql.NVarChar(50), tenantId)
      .query(`DELETE FROM dbo.kb_documents WHERE websiteSourceId = @websiteSourceId AND tenantId = @tenantId`);
    const result = await tx.request()
      .input('id',       db.mssql.NVarChar(36), id)
      .input('tenantId', db.mssql.NVarChar(50), tenantId)
      .query(`DELETE FROM dbo.kb_website_sources WHERE id = @id AND tenantId = @tenantId`);
    await tx.commit();
    return result.rowsAffected[0] > 0;
  } catch (txErr) {
    try { await tx.rollback(); } catch (_) { /* already rolled back */ }
    throw txErr;
  }
};

/**
 * Deletes a website source and every document/chunk it produced.
 * DB mode: single transaction (chunks → documents → source row), all-or-nothing.
 * Memory mode: cascades via kbDocumentService.deleteDocumentsByWebsiteSourceId,
 * which owns the in-memory document/chunk Maps.
 *
 * @param {string} tenantId
 * @param {string} id
 * @returns {Promise<boolean>}
 */
const deleteWebsiteSource = async (tenantId, id) => {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      return await deleteWebsiteSourceInDb(pool, tenantId, id);
    } catch (err) {
      console.warn('kbWebsiteSourceService.deleteWebsiteSource DB error, using memory:', err.message);
    }
  }

  const index = websiteSourcesMemory.findIndex((s) => s.id === id && s.tenantId === tenantId);
  if (index === -1) return false;
  kbDocumentService.deleteDocumentsByWebsiteSourceId(tenantId, id);
  websiteSourcesMemory.splice(index, 1);
  return true;
};

// ─── Job handler: kb:crawl-website (COMP-02) ─────────────────────────────────────

// Fetches one crawled page and indexes it as a kb_documents row. Isolated
// per-page error handling — a single failing page is skipped and never
// aborts the rest of the job, per the crawler's fault-isolation contract.
const crawlAndIndexPage = async (tenantId, websiteSourceId, url) => {
  try {
    const res = await fetchWithTimeout(url);
    if (!res.ok) return false;
    const html = await res.text();
    const text = extractPageText(html);
    if (!text) return false;

    const title = extractPageTitle(html) || url;
    await kbDocumentService.addDocument(tenantId, {
      title, sourceType: 'website', sourceUrl: url, content: text, websiteSourceId,
    });
    return true;
  } catch (err) {
    console.warn(`kb:crawl-website: failed to index page ${url} — ${err.message}`);
    return false;
  }
};

const crawlAndIndexAllPages = async (tenantId, websiteSourceId, urls) => {
  let indexedCount = 0;
  for (const url of urls) {
    const indexed = await crawlAndIndexPage(tenantId, websiteSourceId, url);
    if (indexed) indexedCount += 1;
  }
  return indexedCount;
};

// Registered at module load time (same convention as reportsService.js's
// 'report:generate') so the handler is wired before any job of this type
// is enqueued by the controller or the resync scheduler.
registerWorker('kb:crawl-website', async ({ tenantId, websiteSourceId, sourceUrl, maxDepth, includeGlobs, excludeGlobs }) => {
  await updateWebsiteSourceStatus(websiteSourceId, { status: 'in_progress' });

  try {
    const urls = await crawlWebsite({ sourceUrl, maxDepth, includeGlobs, excludeGlobs });
    const pagesIndexed = await crawlAndIndexAllPages(tenantId, websiteSourceId, urls);

    await updateWebsiteSourceStatus(websiteSourceId, {
      status: 'completed',
      pagesIndexed,
      lastSyncedAt: new Date().toISOString(),
      lastError: null,
    });
    return { pagesIndexed };
  } catch (err) {
    // Only a crawl-level failure (e.g. crawlWebsite itself throwing) reaches
    // here — per-page failures are already swallowed by crawlAndIndexPage.
    await updateWebsiteSourceStatus(websiteSourceId, { status: 'failed', lastError: err.message });
    throw err;
  }
});

module.exports = {
  createWebsiteSource,
  getWebsiteSources,
  getWebsiteSourceById,
  updateWebsiteSourceStatus,
  deleteWebsiteSource,
};
