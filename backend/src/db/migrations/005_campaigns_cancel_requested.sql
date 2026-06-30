-- Migration 005: Add cancelRequested column to campaigns table for mid-flight cancellation support.
-- Allows operators to stop an active campaign between batches without killing the process.
--
-- Safe to run multiple times: IF NOT EXISTS guard prevents duplicate column addition.

IF NOT EXISTS (
  SELECT * FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.campaigns') AND name = 'cancelRequested'
)
BEGIN
  ALTER TABLE dbo.campaigns
  ADD cancelRequested BIT NOT NULL DEFAULT 0;
END
