-- =============================================================================
-- 007_job_dead_letters.sql
-- AUDIT-MEDIO: jobQueue.js has no dead-letter mechanism — add dbo.job_dead_letters.
-- Generated: 2026-07-04
--
-- Background:
--   backend/src/queues/jobQueue.js (general-purpose async job queue, used when
--   REDIS_URL is not set — its in-process Map + setImmediate fallback path) had
--   no persistent trace of a job's lifecycle. If the Node process restarted
--   while a job was mid-execution, the job's status simply disappeared: no row,
--   no log, no way to know it ever existed. That is exactly the scenario this
--   queue exists for (Redis unavailable), which made the gap worse, not better.
--
-- What this table is:
--   Not a pure append-only "failures only" log. It is a small ledger with one
--   row per job execution attempt, written the instant the job starts running
--   (backend/src/queues/jobDeadLetterStore.js -> markRunning):
--     - status = 'running'  -> written before the handler executes.
--     - On success           -> the row is deleted (markResolved). No dead
--                                letter is kept for jobs that finished fine.
--     - On permanent failure -> the row is updated to status = 'failed' with
--                                errorMessage/failedAt populated (markFailed).
--                                Triggers: retries exhausted, no handler
--                                registered for the job type, or an orphaned
--                                'running' row found by recoverOrphanedJobs()
--                                at the next server startup.
--   A row that is still 'running' after a completed pass is, by construction,
--   evidence that the previous process died before finishing the job — it is
--   finalized as 'failed' instead of silently vanishing.
--
-- Fallback behaviour (mandatory project rule):
--   When SQL Server is not configured, jobDeadLetterStore.js keeps the same
--   ledger in an in-process Map keyed by jobId instead of losing the record.
--   That in-memory copy cannot survive a real process kill (there is nothing
--   to persist it), but it does guarantee a failed job is never lost silently
--   *within* the running process, and it stays queryable via getDeadLetter().
--
-- Safe to run multiple times:
--   Guarded by IF NOT EXISTS on the table and both indexes. schema_migrations
--   (migrationRunner.js) additionally prevents re-execution once applied.
--
-- NOT executed against any database as part of this change — file is staged
-- for human review only, per project migration policy.
-- =============================================================================

IF NOT EXISTS (
  SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[job_dead_letters]') AND type = N'U'
)
BEGIN
  CREATE TABLE [dbo].[job_dead_letters] (
    id           NVARCHAR(50)  PRIMARY KEY,
    jobId        NVARCHAR(50)  NOT NULL,
    jobType      NVARCHAR(100) NOT NULL,
    tenantId     NVARCHAR(50)  NULL,
    payload      NVARCHAR(MAX) NULL,
    status       NVARCHAR(20)  NOT NULL DEFAULT 'running',
    errorMessage NVARCHAR(500) NULL,
    createdAt    DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
    failedAt     DATETIME2     NULL
  )
END
GO

-- Lookup by jobId: markResolved/markFailed/getDeadLetter all filter on it.
IF NOT EXISTS (
  SELECT * FROM sys.indexes
  WHERE object_id = OBJECT_ID('dbo.job_dead_letters') AND name = 'IX_JobDeadLetters_JobId'
)
  CREATE INDEX IX_JobDeadLetters_JobId ON dbo.job_dead_letters(jobId)
GO

-- recoverOrphanedJobs() scans for status = 'running' on every server startup.
IF NOT EXISTS (
  SELECT * FROM sys.indexes
  WHERE object_id = OBJECT_ID('dbo.job_dead_letters') AND name = 'IX_JobDeadLetters_Status'
)
  CREATE INDEX IX_JobDeadLetters_Status ON dbo.job_dead_letters(status)
GO
