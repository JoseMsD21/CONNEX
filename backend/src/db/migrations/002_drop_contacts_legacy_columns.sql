-- =============================================================================
-- 002_drop_contacts_legacy_columns.sql
-- DB-BAJA-01: Remove legacy channel identity columns from dbo.contacts.
-- Generated: 2026-06-29
--
-- Background:
--   contacts.channel and contacts.channelUserId were added in Phase 1 (T15)
--   as a single-channel identity shortcut. Phase 4 (T23) introduced the
--   contact_channels table as the authoritative multi-channel identity store.
--   initDb.js runs backfillContactChannels() on every startup to ensure all
--   legacy rows were already migrated before this migration runs.
--
-- Safe to run on a live database:
--   - The filtered unique index must be dropped before the columns can be dropped.
--   - Both DROP COLUMN statements are guarded by IF EXISTS checks.
--   - Re-running after the first application is a no-op (schema_migrations
--     prevents re-execution, and IF EXISTS guards protect against errors).
-- =============================================================================

-- Step 1: Drop the filtered unique index that references both columns.
-- SQL Server requires the index to be removed before the columns it covers.
IF EXISTS (
    SELECT * FROM sys.indexes
    WHERE name = 'UQ_Contacts_ChannelIdentity'
      AND object_id = OBJECT_ID('dbo.contacts')
)
    DROP INDEX UQ_Contacts_ChannelIdentity ON dbo.contacts;
GO

-- Step 2: Drop contacts.channel (legacy single-channel identity column).
IF EXISTS (
    SELECT * FROM sys.columns
    WHERE object_id = OBJECT_ID('dbo.contacts') AND name = 'channel'
)
    ALTER TABLE dbo.contacts DROP COLUMN channel;
GO

-- Step 3: Drop contacts.channelUserId (legacy single-channel identity column).
IF EXISTS (
    SELECT * FROM sys.columns
    WHERE object_id = OBJECT_ID('dbo.contacts') AND name = 'channelUserId'
)
    ALTER TABLE dbo.contacts DROP COLUMN channelUserId;
GO
