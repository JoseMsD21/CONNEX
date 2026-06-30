'use strict';

const db = require('../db/sqlServer');

const MEMORY_STORE_MAX = 500;
const failedJobsMemory = [];

const buildFailedJobRecord = (queueName, job, err) => ({
  id:         job?.id ?? 'unknown',
  queueName,
  jobName:    job?.name ?? 'unknown',
  rawPayload: JSON.stringify(job?.data ?? {}),
  errorMessage: (err?.message ?? String(err)).slice(0, 999),
  failedAt:   new Date().toISOString(),
  attempts:   job?.attemptsMade ?? 0,
});

const insertFailedJobToDb = async (record) => {
  const pool = await db.connect();
  await pool.request()
    .input('id',           db.mssql.NVarChar(50),          record.id)
    .input('queueName',    db.mssql.NVarChar(100),         record.queueName)
    .input('jobName',      db.mssql.NVarChar(200),         record.jobName)
    .input('rawPayload',   db.mssql.NVarChar(db.mssql.MAX), record.rawPayload)
    .input('errorMessage', db.mssql.NVarChar(1000),        record.errorMessage)
    .input('attempts',     db.mssql.Int,                   record.attempts)
    .query(`
      INSERT INTO dbo.failed_jobs (id, queueName, jobName, rawPayload, errorMessage, attempts)
      VALUES (@id, @queueName, @jobName, @rawPayload, @errorMessage, @attempts)
    `);
};

const storeFailedJobInMemory = (record) => {
  if (failedJobsMemory.length >= MEMORY_STORE_MAX) failedJobsMemory.shift();
  failedJobsMemory.push(record);
};

const persistFailedJob = async (queueName, job, err) => {
  const record = buildFailedJobRecord(queueName, job, err);
  if (db.isConfigured) {
    try {
      await insertFailedJobToDb(record);
      return;
    } catch (dbErr) {
      console.warn(`failedJobsStore: DB write failed for job ${record.id}, falling back to memory:`, dbErr.message);
    }
  }
  storeFailedJobInMemory(record);
};

module.exports = { persistFailedJob };
