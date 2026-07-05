/**
 * jobDeadLetterStore.js — Persistent trace of jobQueue.js job lifecycle.
 *
 * AUDIT-MEDIO: jobQueue.js had no way to prove a job existed once its status
 * disappeared (Node process restart while running, and Redis is not active —
 * exactly the scenario the in-process fallback path exists for). This module
 * keeps a small ledger, one row per job execution attempt:
 *   - markRunning()        — written the instant a job starts executing.
 *   - markResolved()       — deletes the row on success (no dead letter kept).
 *   - markFailed()         — finalizes the row as 'failed' on permanent failure.
 *   - recoverOrphanedJobs() — called once at server startup, before any new job
 *     runs. Any row still 'running' at that point can only be a leftover from
 *     a process that died mid-job in a previous run — it is finalized as
 *     failed instead of vanishing without a trace.
 *
 * Storage: SQL Server (dbo.job_dead_letters, see migrations/007_job_dead_letters.sql)
 * when db.isConfigured. Falls back to an in-memory Map keyed by jobId otherwise —
 * mandatory per project rules so a failed job is never lost silently even
 * without SQL Server configured.
 */

const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');

const ORPHAN_ERROR_MESSAGE = 'Process restarted while job was in progress';
const MAX_ERROR_MESSAGE_LENGTH = 500;

/** @type {Map<string, object>} */
const memoryLedger = new Map();

// ─── Row helpers ──────────────────────────────────────────────────────────────

const buildLedgerRow = (jobId, jobType, tenantId, payload) => ({
  id: uuidv4(),
  jobId,
  jobType,
  tenantId: tenantId ?? null,
  payload: payload ?? null,
  status: 'running',
  errorMessage: null,
  createdAt: new Date().toISOString(),
  failedAt: null,
});

const truncateErrorMessage = (errorMessage) =>
  String(errorMessage ?? 'Unknown error').slice(0, MAX_ERROR_MESSAGE_LENGTH);

// ─── SQL persistence ──────────────────────────────────────────────────────────

const upsertRunningRowInDb = async (row) => {
  const pool = await db.connect();
  await pool.request()
    .input('id',       db.mssql.NVarChar(50),          row.id)
    .input('jobId',    db.mssql.NVarChar(50),          row.jobId)
    .input('jobType',  db.mssql.NVarChar(100),         row.jobType)
    .input('tenantId', db.mssql.NVarChar(50),          row.tenantId)
    .input('payload',  db.mssql.NVarChar(db.mssql.MAX), JSON.stringify(row.payload))
    .query(`
      IF EXISTS (SELECT 1 FROM dbo.job_dead_letters WHERE jobId = @jobId)
        UPDATE dbo.job_dead_letters
        SET status = 'running', errorMessage = NULL, failedAt = NULL
        WHERE jobId = @jobId
      ELSE
        INSERT INTO dbo.job_dead_letters (id, jobId, jobType, tenantId, payload, status, createdAt)
        VALUES (@id, @jobId, @jobType, @tenantId, @payload, 'running', SYSUTCDATETIME())
    `);
};

const deleteRunningRowInDb = async (jobId) => {
  const pool = await db.connect();
  await pool.request()
    .input('jobId', db.mssql.NVarChar(50), jobId)
    .query(`DELETE FROM dbo.job_dead_letters WHERE jobId = @jobId AND status = 'running'`);
};

const upsertFailedRowInDb = async (jobId, jobType, tenantId, payload, errorMessage) => {
  const pool = await db.connect();
  await pool.request()
    .input('id',           db.mssql.NVarChar(50),          uuidv4())
    .input('jobId',        db.mssql.NVarChar(50),          jobId)
    .input('jobType',      db.mssql.NVarChar(100),         jobType ?? 'unknown')
    .input('tenantId',     db.mssql.NVarChar(50),          tenantId ?? null)
    .input('payload',      db.mssql.NVarChar(db.mssql.MAX), JSON.stringify(payload ?? null))
    .input('errorMessage', db.mssql.NVarChar(MAX_ERROR_MESSAGE_LENGTH), truncateErrorMessage(errorMessage))
    .query(`
      IF EXISTS (SELECT 1 FROM dbo.job_dead_letters WHERE jobId = @jobId)
        UPDATE dbo.job_dead_letters
        SET status = 'failed', errorMessage = @errorMessage, failedAt = SYSUTCDATETIME()
        WHERE jobId = @jobId
      ELSE
        INSERT INTO dbo.job_dead_letters (id, jobId, jobType, tenantId, payload, status, errorMessage, createdAt, failedAt)
        VALUES (@id, @jobId, @jobType, @tenantId, @payload, 'failed', @errorMessage, SYSUTCDATETIME(), SYSUTCDATETIME())
    `);
};

const selectRowInDb = async (jobId) => {
  const pool = await db.connect();
  const res = await pool.request()
    .input('jobId', db.mssql.NVarChar(50), jobId)
    .query(`
      SELECT TOP 1 id, jobId, jobType, tenantId, payload, status, errorMessage, createdAt, failedAt
      FROM dbo.job_dead_letters WHERE jobId = @jobId ORDER BY createdAt DESC
    `);
  return res.recordset[0] ?? null;
};

const recoverOrphanedRowsInDb = async () => {
  const pool = await db.connect();
  const res = await pool.request()
    .input('errorMessage', db.mssql.NVarChar(MAX_ERROR_MESSAGE_LENGTH), ORPHAN_ERROR_MESSAGE)
    .query(`
      UPDATE dbo.job_dead_letters
      SET status = 'failed', errorMessage = @errorMessage, failedAt = SYSUTCDATETIME()
      OUTPUT INSERTED.jobId
      WHERE status = 'running'
    `);
  return res.recordset.map((row) => row.jobId);
};

// ─── In-memory recovery helper ────────────────────────────────────────────────

const recoverOrphanedRowsInMemory = () => {
  const recoveredIds = [];
  for (const [jobId, row] of memoryLedger) {
    if (row.status !== 'running') continue;
    memoryLedger.set(jobId, {
      ...row,
      status: 'failed',
      errorMessage: ORPHAN_ERROR_MESSAGE,
      failedAt: new Date().toISOString(),
    });
    recoveredIds.push(jobId);
  }
  return recoveredIds;
};

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Marks a job as running. Called the instant a job starts executing, before
 * the handler runs — this is the row that survives if the process dies mid-job.
 */
const markRunning = async (jobId, jobType, payload) => {
  const tenantId = payload?.tenantId ?? null;
  const row = buildLedgerRow(jobId, jobType, tenantId, payload);

  if (db.isConfigured) {
    try {
      await upsertRunningRowInDb(row);
      return;
    } catch (err) {
      console.warn(`jobDeadLetterStore: DB insert failed, falling back to memory — ${err.message}`);
    }
  }
  memoryLedger.set(jobId, row);
};

/** Deletes the ledger row for a job that completed successfully. */
const markResolved = async (jobId) => {
  if (db.isConfigured) {
    try {
      await deleteRunningRowInDb(jobId);
      return;
    } catch (err) {
      console.warn(`jobDeadLetterStore: DB delete failed, falling back to memory — ${err.message}`);
    }
  }
  memoryLedger.delete(jobId);
};

/** Finalizes a job as permanently failed — the record that never disappears. */
const markFailed = async (jobId, jobType, payload, errorMessage) => {
  const tenantId = payload?.tenantId ?? null;

  if (db.isConfigured) {
    try {
      await upsertFailedRowInDb(jobId, jobType, tenantId, payload, errorMessage);
      return;
    } catch (err) {
      console.warn(`jobDeadLetterStore: DB upsert failed, falling back to memory — ${err.message}`);
    }
  }
  const existing = memoryLedger.get(jobId) ?? buildLedgerRow(jobId, jobType, tenantId, payload);
  memoryLedger.set(jobId, {
    ...existing,
    status: 'failed',
    errorMessage: truncateErrorMessage(errorMessage),
    failedAt: new Date().toISOString(),
  });
};

/** Returns the ledger row for a job (any status), or null if never tracked. */
const getDeadLetter = async (jobId) => {
  if (db.isConfigured) {
    try {
      return await selectRowInDb(jobId);
    } catch (err) {
      console.warn(`jobDeadLetterStore: DB select failed, falling back to memory — ${err.message}`);
    }
  }
  return memoryLedger.get(jobId) ?? null;
};

/**
 * Finds every job still marked 'running' — orphans left by a process that
 * restarted mid-job — and finalizes them as failed. Call once at startup,
 * before any new job is processed.
 *
 * @returns {Promise<string[]>} jobIds that were recovered.
 */
const recoverOrphanedJobs = async () => {
  if (db.isConfigured) {
    try {
      return await recoverOrphanedRowsInDb();
    } catch (err) {
      console.warn(`jobDeadLetterStore: DB recovery failed, falling back to memory — ${err.message}`);
    }
  }
  return recoverOrphanedRowsInMemory();
};

module.exports = { markRunning, markResolved, markFailed, getDeadLetter, recoverOrphanedJobs };
