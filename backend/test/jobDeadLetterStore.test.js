/**
 * jobDeadLetterStore.test.js — AUDIT-MEDIO regression tests.
 *
 * jobQueue.js (backend/src/queues/jobQueue.js) is the in-process fallback used
 * when REDIS_URL is not set. Before this fix, if the Node process restarted
 * while a job was mid-execution, the job's status simply disappeared — no row,
 * no log, no trace. jobDeadLetterStore.js (backend/src/queues/jobDeadLetterStore.js)
 * adds a small ledger: markRunning() writes a row before the handler runs,
 * markResolved() deletes it on success, markFailed() finalizes it as 'failed'
 * on permanent failure, and recoverOrphanedJobs() (called at server startup,
 * and exposed directly here for testing) finalizes any row still 'running' —
 * evidence of a process that died mid-job in a previous run.
 *
 * Covers:
 *   1. In-memory fallback (db.isConfigured = false, mandatory per project rules):
 *      - a permanently failing job is recorded in the dead-letter and is queryable.
 *      - a successful job leaves no dead-letter residue.
 *      - a job "interrupted" mid-execution (simulated without killing the real
 *        test process) is recovered as failed by recoverOrphanedJobs().
 *   2. SQL Server path (db.isConfigured = true, mocked mssql pool — migration
 *      007_job_dead_letters.sql is NOT executed against any real database):
 *      - the same three scenarios, going through the SQL branch of
 *        jobDeadLetterStore.js instead of the in-memory Map.
 *   3. Resilience: SQL Server "configured" but unreachable still falls back to
 *      memory instead of losing the record (project rule: every service must
 *      degrade to the in-memory fallback when the DB connection fails).
 *
 * node:test runs each file in its own process, so mutating db.isConfigured /
 * db.connect here does not leak into other test files.
 */
'use strict';

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');

const db = require('../src/db/sqlServer');
db.isConfigured = false;

const jobQueue = require('../src/queues/jobQueue');

const POLL_INTERVAL_MS = 15;
const POLL_TIMEOUT_MS = 3000;
const ORPHAN_ERROR_MESSAGE = 'Process restarted while job was in progress';

// ─── Polling helper — jobs run via setImmediate, so status flips async ────────

async function waitUntil(conditionFn) {
  const start = Date.now();
  while (Date.now() - start < POLL_TIMEOUT_MS) {
    const result = await conditionFn();
    if (result) return result;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  throw new Error('waitUntil: condition not met within timeout');
}

const waitForDeadLetterStatus = (jobId, status) =>
  waitUntil(async () => {
    const row = await jobQueue.getJobDeadLetter(jobId);
    return row && row.status === status ? row : null;
  });

// ─── Fake mssql pool — simulates dbo.job_dead_letters without a real DB ───────
// Mirrors the exact query shapes used by jobDeadLetterStore.js so each branch
// (upsert running, delete on success, upsert failed, select, recover orphans)
// is exercised against something that behaves like the real table.

function createFakePool(table) {
  return {
    request() {
      const inputs = {};
      const request = {
        input(name, _type, value) { inputs[name] = value; return request; },
        query: async (sqlText) => runFakeQuery(sqlText, inputs, table),
      };
      return request;
    },
  };
}

function runFakeQuery(sqlText, inputs, table) {
  const sql = sqlText.replace(/\s+/g, ' ').trim();
  if (sql.includes('OUTPUT INSERTED.jobId')) return fakeRecoverOrphans(inputs, table);
  if (sql.startsWith('DELETE FROM dbo.job_dead_letters')) return fakeDeleteRunning(inputs, table);
  if (sql.startsWith('SELECT TOP 1')) return fakeSelectRow(inputs, table);
  if (sql.includes("SET status = 'running'")) return fakeUpsertRunning(inputs, table);
  if (sql.includes("SET status = 'failed'")) return fakeUpsertFailed(inputs, table);
  throw new Error(`createFakePool: unrecognized query — ${sql}`);
}

function fakeUpsertRunning(inputs, table) {
  const existing = table.find((row) => row.jobId === inputs.jobId);
  if (existing) {
    Object.assign(existing, { status: 'running', errorMessage: null, failedAt: null });
  } else {
    table.push({
      id: inputs.id, jobId: inputs.jobId, jobType: inputs.jobType, tenantId: inputs.tenantId,
      payload: inputs.payload, status: 'running', errorMessage: null,
      createdAt: new Date().toISOString(), failedAt: null,
    });
  }
  return { recordset: [], rowsAffected: [1] };
}

function fakeUpsertFailed(inputs, table) {
  const existing = table.find((row) => row.jobId === inputs.jobId);
  if (existing) {
    Object.assign(existing, { status: 'failed', errorMessage: inputs.errorMessage, failedAt: new Date().toISOString() });
  } else {
    table.push({
      id: inputs.id, jobId: inputs.jobId, jobType: inputs.jobType, tenantId: inputs.tenantId,
      payload: inputs.payload, status: 'failed', errorMessage: inputs.errorMessage,
      createdAt: new Date().toISOString(), failedAt: new Date().toISOString(),
    });
  }
  return { recordset: [], rowsAffected: [1] };
}

function fakeDeleteRunning(inputs, table) {
  const before = table.length;
  const remaining = table.filter((row) => !(row.jobId === inputs.jobId && row.status === 'running'));
  table.length = 0;
  table.push(...remaining);
  return { recordset: [], rowsAffected: [before - remaining.length] };
}

function fakeSelectRow(inputs, table) {
  const matches = table
    .filter((row) => row.jobId === inputs.jobId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  return { recordset: matches.slice(0, 1) };
}

function fakeRecoverOrphans(inputs, table) {
  const recovered = [];
  for (const row of table) {
    if (row.status !== 'running') continue;
    Object.assign(row, { status: 'failed', errorMessage: inputs.errorMessage, failedAt: new Date().toISOString() });
    recovered.push({ jobId: row.jobId });
  }
  return { recordset: recovered };
}

// ─── 1. In-memory fallback (db.isConfigured = false) ──────────────────────────

describe('jobDeadLetterStore — fallback en memoria (db.isConfigured = false)', () => {
  before(() => { db.isConfigured = false; });

  test('un job que falla permanentemente queda registrado en el dead-letter y es consultable', async () => {
    jobQueue.registerWorker('test:memory-dead-letter-fail', async () => {
      throw new Error('boom simulated failure');
    });

    const { jobId } = await jobQueue.enqueueJob('test:memory-dead-letter-fail', { tenantId: 'tenant-dl-memory-1' });
    const deadLetter = await waitForDeadLetterStatus(jobId, 'failed');

    assert.equal(deadLetter.jobId, jobId);
    assert.equal(deadLetter.jobType, 'test:memory-dead-letter-fail');
    assert.equal(deadLetter.tenantId, 'tenant-dl-memory-1');
    assert.match(deadLetter.errorMessage, /boom simulated failure/);

    const status = await jobQueue.getJobStatus(jobId);
    assert.equal(status.status, 'failed', 'el status del job también debe reflejar el fallo');
  });

  test('un job exitoso no deja residuo en el dead-letter', async () => {
    jobQueue.registerWorker('test:memory-dead-letter-success', async () => ({ ok: true }));

    const { jobId } = await jobQueue.enqueueJob('test:memory-dead-letter-success', { tenantId: 'tenant-dl-memory-2' });
    await waitUntil(async () => {
      const status = await jobQueue.getJobStatus(jobId);
      return status?.status === 'completed';
    });

    const deadLetter = await jobQueue.getJobDeadLetter(jobId);
    assert.equal(deadLetter, null, 'un job completado con éxito no debe dejar fila en el dead-letter');
  });

  test('recoverOrphanedJobs() detecta un job interrumpido a mitad de ejecución y lo marca failed', async () => {
    // Handler que nunca resuelve — simula un proceso que murió a mitad del job
    // (el "kill" real del proceso no se simula aquí: se simula el estado que
    // ese kill dejaría, y se verifica que la recuperación lo repare).
    jobQueue.registerWorker('test:memory-dead-letter-hang', () => new Promise(() => {}));

    const { jobId } = await jobQueue.enqueueJob('test:memory-dead-letter-hang', { tenantId: 'tenant-dl-memory-3' });
    await waitForDeadLetterStatus(jobId, 'running');

    const recoveredIds = await jobQueue.recoverOrphanedJobs();
    assert.ok(recoveredIds.includes(jobId), 'recoverOrphanedJobs debe reportar el jobId recuperado');

    const deadLetter = await jobQueue.getJobDeadLetter(jobId);
    assert.equal(deadLetter.status, 'failed');
    assert.equal(deadLetter.errorMessage, ORPHAN_ERROR_MESSAGE);
  });
});

// ─── 2. SQL Server path (mocked mssql pool) ───────────────────────────────────

describe('jobDeadLetterStore — persistencia SQL Server (pool simulado, sin BD real)', () => {
  let fakeTable;
  let originalConnect;

  before(() => {
    originalConnect = db.connect;
    fakeTable = [];
    db.isConfigured = true;
    db.connect = async () => createFakePool(fakeTable);
  });

  after(() => {
    db.isConfigured = false;
    db.connect = originalConnect;
  });

  test('un job que falla permanentemente queda registrado en dbo.job_dead_letters (simulado) y es consultable', async () => {
    jobQueue.registerWorker('test:sql-dead-letter-fail', async () => {
      throw new Error('boom sql simulated failure');
    });

    const { jobId } = await jobQueue.enqueueJob('test:sql-dead-letter-fail', { tenantId: 'tenant-dl-sql-1' });
    const deadLetter = await waitForDeadLetterStatus(jobId, 'failed');

    assert.equal(deadLetter.jobId, jobId);
    assert.equal(deadLetter.tenantId, 'tenant-dl-sql-1');
    assert.match(deadLetter.errorMessage, /boom sql simulated failure/);
    assert.ok(fakeTable.some((row) => row.jobId === jobId && row.status === 'failed'));
  });

  test('un job exitoso elimina su fila del ledger SQL (simulado)', async () => {
    jobQueue.registerWorker('test:sql-dead-letter-success', async () => ({ ok: true }));

    const { jobId } = await jobQueue.enqueueJob('test:sql-dead-letter-success', { tenantId: 'tenant-dl-sql-2' });
    await waitUntil(async () => {
      const status = await jobQueue.getJobStatus(jobId);
      return status?.status === 'completed';
    });

    assert.ok(!fakeTable.some((row) => row.jobId === jobId), 'no debe quedar fila para un job resuelto con éxito');
  });

  test('recoverOrphanedJobs() finaliza en SQL (simulado) un job dejado en running por un reinicio', async () => {
    jobQueue.registerWorker('test:sql-dead-letter-hang', () => new Promise(() => {}));

    const { jobId } = await jobQueue.enqueueJob('test:sql-dead-letter-hang', { tenantId: 'tenant-dl-sql-3' });
    await waitForDeadLetterStatus(jobId, 'running');

    const recoveredIds = await jobQueue.recoverOrphanedJobs();
    assert.ok(recoveredIds.includes(jobId));

    const row = fakeTable.find((r) => r.jobId === jobId);
    assert.equal(row.status, 'failed');
    assert.equal(row.errorMessage, ORPHAN_ERROR_MESSAGE);
  });
});

// ─── 3. Resilience: SQL "configured" but unreachable still falls back ─────────

describe('jobDeadLetterStore — SQL Server configurado pero inalcanzable cae a memoria', () => {
  let originalConnect;

  before(() => {
    originalConnect = db.connect;
    db.isConfigured = true;
    db.connect = async () => { throw new Error('ECONNREFUSED simulated — SQL Server unreachable'); };
  });

  after(() => {
    db.isConfigured = false;
    db.connect = originalConnect;
  });

  test('un job fallido no se pierde si SQL Server está configurado pero la conexión falla', async () => {
    jobQueue.registerWorker('test:sql-unreachable-dead-letter', async () => {
      throw new Error('boom unreachable-db failure');
    });

    const { jobId } = await jobQueue.enqueueJob('test:sql-unreachable-dead-letter', { tenantId: 'tenant-dl-unreachable-1' });
    const deadLetter = await waitForDeadLetterStatus(jobId, 'failed');

    assert.equal(deadLetter.jobId, jobId);
    assert.match(deadLetter.errorMessage, /boom unreachable-db failure/);
  });
});
