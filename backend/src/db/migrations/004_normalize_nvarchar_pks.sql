-- =============================================================================
-- Migration 004: Normalize UUID columns from NVARCHAR(36) to NVARCHAR(50)
-- =============================================================================
-- Purpose: Phase 6B/6C/6D tables were created with NVARCHAR(36) for id and
-- tenantId columns, while all Phase 1-5 tables used NVARCHAR(50). Both sizes
-- are functionally correct for UUID v4 (36 chars), but the inconsistency
-- causes implicit conversion warnings in JOINs and FK validations.
-- This migration aligns all UUID columns to NVARCHAR(50), matching the
-- convention documented in DATABASE.md and enforced across Phase 1-5 tables.
--
-- Strategy per column type:
--   PK columns with DEFAULT NEWID(): DROP default constraint → ALTER COLUMN →
--     re-add default.
--   PK columns without default: ALTER COLUMN directly (no constraint to drop).
--   FK columns: drop FK constraint → ALTER COLUMN → re-add FK constraint.
--   Columns in UNIQUE constraints or indexes: SQL Server does NOT require
--     dropping indexes for column type widening (NVARCHAR(36) → NVARCHAR(50))
--     when the change does not affect the key byte length in the index
--     structure in an incompatible way. However, named constraints on the
--     column (UQ, PK) must be dropped and re-added when altering a column
--     that participates in them.
--
-- Idempotency: every ALTER is wrapped in a NOT EXISTS guard on sys.columns
-- that checks the current max_length. NVARCHAR(50) = max_length 100 bytes.
-- NVARCHAR(36) = max_length 72 bytes.
-- If the column is already 100 bytes (NVARCHAR(50)) the block is skipped.
--
-- Safety notes:
--   - All operations are DDL-only (no data changes needed — values fit in both sizes).
--   - Constraints referencing changed columns are rebuilt immediately after ALTER.
--   - Tables with cascade FK chains are listed in dependency order.
--   - Columns that legitimately use NVARCHAR(36) for non-UUID data do NOT appear here.
-- =============================================================================

-- Helper shorthand:
-- max_length = 100 means the column is already NVARCHAR(50) → skip.
-- max_length = 72  means the column is NVARCHAR(36) → needs normalization.

-- =============================================================================
-- TABLE: ai_agents
-- Columns to fix: id (PK, no default), tenantId (FK → tenants.id)
-- =============================================================================

-- ai_agents.id — PK, no DEFAULT constraint to worry about
IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.ai_agents') AND name = 'id' AND max_length = 72
)
BEGIN
  -- Drop PK first; PKs block column alteration
  IF EXISTS (
    SELECT 1 FROM sys.key_constraints
    WHERE parent_object_id = OBJECT_ID('dbo.ai_agents') AND type = 'PK'
  )
  BEGIN
    DECLARE @pk_ai_agents NVARCHAR(200);
    SELECT @pk_ai_agents = name
      FROM sys.key_constraints
     WHERE parent_object_id = OBJECT_ID('dbo.ai_agents') AND type = 'PK';
    EXEC('ALTER TABLE dbo.ai_agents DROP CONSTRAINT [' + @pk_ai_agents + ']');
  END
  ALTER TABLE dbo.ai_agents ALTER COLUMN id NVARCHAR(50) NOT NULL;
  -- Restore PK
  ALTER TABLE dbo.ai_agents ADD CONSTRAINT PK_ai_agents PRIMARY KEY (id);
END

-- ai_agents.tenantId — no FK constraint defined in initDb.js (only an index)
IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.ai_agents') AND name = 'tenantId' AND max_length = 72
)
BEGIN
  ALTER TABLE dbo.ai_agents ALTER COLUMN tenantId NVARCHAR(50) NOT NULL;
END

-- =============================================================================
-- TABLE: kb_documents
-- Columns to fix: id (PK), tenantId (no FK constraint, only index)
-- =============================================================================

IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.kb_documents') AND name = 'id' AND max_length = 72
)
BEGIN
  DECLARE @pk_kb_documents NVARCHAR(200);
  SELECT @pk_kb_documents = name
    FROM sys.key_constraints
   WHERE parent_object_id = OBJECT_ID('dbo.kb_documents') AND type = 'PK';
  IF @pk_kb_documents IS NOT NULL
    EXEC('ALTER TABLE dbo.kb_documents DROP CONSTRAINT [' + @pk_kb_documents + ']');
  ALTER TABLE dbo.kb_documents ALTER COLUMN id NVARCHAR(50) NOT NULL;
  ALTER TABLE dbo.kb_documents ADD CONSTRAINT PK_kb_documents PRIMARY KEY (id);
END

IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.kb_documents') AND name = 'tenantId' AND max_length = 72
)
BEGIN
  ALTER TABLE dbo.kb_documents ALTER COLUMN tenantId NVARCHAR(50) NOT NULL;
END

-- =============================================================================
-- TABLE: document_chunks
-- Columns to fix: id (PK), documentId (FK → kb_documents.id ON DELETE CASCADE),
--                 tenantId (no FK constraint)
-- Dependency order: fix document_chunks before kb_documents FK references are rebuilt.
-- =============================================================================

-- document_chunks.documentId FK must be dropped before altering documentId or
-- kb_documents.id (which is its referenced column).
IF EXISTS (
  SELECT 1 FROM sys.foreign_keys
  WHERE name = 'FK_DocChunks_KbDocuments'
    AND parent_object_id = OBJECT_ID('dbo.document_chunks')
)
BEGIN
  ALTER TABLE dbo.document_chunks DROP CONSTRAINT FK_DocChunks_KbDocuments;
END

IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.document_chunks') AND name = 'id' AND max_length = 72
)
BEGIN
  DECLARE @pk_doc_chunks NVARCHAR(200);
  SELECT @pk_doc_chunks = name
    FROM sys.key_constraints
   WHERE parent_object_id = OBJECT_ID('dbo.document_chunks') AND type = 'PK';
  IF @pk_doc_chunks IS NOT NULL
    EXEC('ALTER TABLE dbo.document_chunks DROP CONSTRAINT [' + @pk_doc_chunks + ']');
  ALTER TABLE dbo.document_chunks ALTER COLUMN id NVARCHAR(50) NOT NULL;
  ALTER TABLE dbo.document_chunks ADD CONSTRAINT PK_document_chunks PRIMARY KEY (id);
END

IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.document_chunks') AND name = 'documentId' AND max_length = 72
)
BEGIN
  ALTER TABLE dbo.document_chunks ALTER COLUMN documentId NVARCHAR(50) NOT NULL;
END

IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.document_chunks') AND name = 'tenantId' AND max_length = 72
)
BEGIN
  ALTER TABLE dbo.document_chunks ALTER COLUMN tenantId NVARCHAR(50) NOT NULL;
END

-- Restore FK after both columns have been widened
IF NOT EXISTS (
  SELECT 1 FROM sys.foreign_keys
  WHERE name = 'FK_DocChunks_KbDocuments'
    AND parent_object_id = OBJECT_ID('dbo.document_chunks')
)
BEGIN
  ALTER TABLE dbo.document_chunks
    ADD CONSTRAINT FK_DocChunks_KbDocuments
    FOREIGN KEY (documentId) REFERENCES dbo.kb_documents(id) ON DELETE CASCADE;
END

-- =============================================================================
-- TABLE: quick_replies
-- Columns to fix: id (PK with DEFAULT NEWID()), tenantId (FK → tenants.id via
--                 FK_QuickReplies_Tenant; also part of UQ_QuickReplies_TenantShortcut)
-- =============================================================================

-- quick_replies.id — PK with DEFAULT NEWID()
IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.quick_replies') AND name = 'id' AND max_length = 72
)
BEGIN
  -- Drop the DEFAULT NEWID() constraint on id
  DECLARE @df_qr_id NVARCHAR(200);
  SELECT @df_qr_id = dc.name
    FROM sys.default_constraints dc
    JOIN sys.columns c ON dc.parent_object_id = c.object_id AND dc.parent_column_id = c.column_id
   WHERE c.object_id = OBJECT_ID('dbo.quick_replies') AND c.name = 'id';
  IF @df_qr_id IS NOT NULL
    EXEC('ALTER TABLE dbo.quick_replies DROP CONSTRAINT [' + @df_qr_id + ']');

  -- Drop PK
  DECLARE @pk_qr NVARCHAR(200);
  SELECT @pk_qr = name FROM sys.key_constraints
   WHERE parent_object_id = OBJECT_ID('dbo.quick_replies') AND type = 'PK';
  IF @pk_qr IS NOT NULL
    EXEC('ALTER TABLE dbo.quick_replies DROP CONSTRAINT [' + @pk_qr + ']');

  ALTER TABLE dbo.quick_replies ALTER COLUMN id NVARCHAR(50) NOT NULL;
  ALTER TABLE dbo.quick_replies ADD CONSTRAINT PK_quick_replies PRIMARY KEY (id);
  ALTER TABLE dbo.quick_replies ADD DEFAULT NEWID() FOR id;
END

-- quick_replies.tenantId — participates in FK_QuickReplies_Tenant and UQ_QuickReplies_TenantShortcut
IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.quick_replies') AND name = 'tenantId' AND max_length = 72
)
BEGIN
  -- Drop the UQ constraint (covers tenantId + shortcut)
  IF EXISTS (
    SELECT 1 FROM sys.key_constraints
    WHERE parent_object_id = OBJECT_ID('dbo.quick_replies') AND name = 'UQ_QuickReplies_TenantShortcut'
  )
    ALTER TABLE dbo.quick_replies DROP CONSTRAINT UQ_QuickReplies_TenantShortcut;

  -- Drop FK
  IF EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = 'FK_QuickReplies_Tenant' AND parent_object_id = OBJECT_ID('dbo.quick_replies')
  )
    ALTER TABLE dbo.quick_replies DROP CONSTRAINT FK_QuickReplies_Tenant;

  ALTER TABLE dbo.quick_replies ALTER COLUMN tenantId NVARCHAR(50) NOT NULL;

  -- Restore FK and UQ
  IF NOT EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = 'FK_QuickReplies_Tenant' AND parent_object_id = OBJECT_ID('dbo.quick_replies')
  )
    ALTER TABLE dbo.quick_replies
      ADD CONSTRAINT FK_QuickReplies_Tenant FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id);

  IF NOT EXISTS (
    SELECT 1 FROM sys.key_constraints
    WHERE parent_object_id = OBJECT_ID('dbo.quick_replies') AND name = 'UQ_QuickReplies_TenantShortcut'
  )
    ALTER TABLE dbo.quick_replies
      ADD CONSTRAINT UQ_QuickReplies_TenantShortcut UNIQUE (tenantId, shortcut);
END

-- =============================================================================
-- TABLE: conversation_statuses
-- Columns to fix: id (PK with DEFAULT NEWID()), tenantId (FK → tenants.id,
--                 also in UQ_ConvStatuses_TenantName)
-- Note: conversations.statusId references this id logically (no FK constraint),
--       so that column is handled separately at the end of this migration.
-- =============================================================================

IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.conversation_statuses') AND name = 'id' AND max_length = 72
)
BEGIN
  -- Drop DEFAULT NEWID() on id
  DECLARE @df_cs_id NVARCHAR(200);
  SELECT @df_cs_id = dc.name
    FROM sys.default_constraints dc
    JOIN sys.columns c ON dc.parent_object_id = c.object_id AND dc.parent_column_id = c.column_id
   WHERE c.object_id = OBJECT_ID('dbo.conversation_statuses') AND c.name = 'id';
  IF @df_cs_id IS NOT NULL
    EXEC('ALTER TABLE dbo.conversation_statuses DROP CONSTRAINT [' + @df_cs_id + ']');

  DECLARE @pk_cs NVARCHAR(200);
  SELECT @pk_cs = name FROM sys.key_constraints
   WHERE parent_object_id = OBJECT_ID('dbo.conversation_statuses') AND type = 'PK';
  IF @pk_cs IS NOT NULL
    EXEC('ALTER TABLE dbo.conversation_statuses DROP CONSTRAINT [' + @pk_cs + ']');

  ALTER TABLE dbo.conversation_statuses ALTER COLUMN id NVARCHAR(50) NOT NULL;
  ALTER TABLE dbo.conversation_statuses ADD CONSTRAINT PK_conversation_statuses PRIMARY KEY (id);
  ALTER TABLE dbo.conversation_statuses ADD DEFAULT NEWID() FOR id;
END

IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.conversation_statuses') AND name = 'tenantId' AND max_length = 72
)
BEGIN
  IF EXISTS (
    SELECT 1 FROM sys.key_constraints
    WHERE parent_object_id = OBJECT_ID('dbo.conversation_statuses') AND name = 'UQ_ConvStatuses_TenantName'
  )
    ALTER TABLE dbo.conversation_statuses DROP CONSTRAINT UQ_ConvStatuses_TenantName;

  IF EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = 'FK_ConvStatuses_Tenant' AND parent_object_id = OBJECT_ID('dbo.conversation_statuses')
  )
    ALTER TABLE dbo.conversation_statuses DROP CONSTRAINT FK_ConvStatuses_Tenant;

  ALTER TABLE dbo.conversation_statuses ALTER COLUMN tenantId NVARCHAR(50) NOT NULL;

  IF NOT EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = 'FK_ConvStatuses_Tenant' AND parent_object_id = OBJECT_ID('dbo.conversation_statuses')
  )
    ALTER TABLE dbo.conversation_statuses
      ADD CONSTRAINT FK_ConvStatuses_Tenant FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id);

  IF NOT EXISTS (
    SELECT 1 FROM sys.objects
    WHERE object_id = OBJECT_ID(N'UQ_ConvStatuses_TenantName') AND type IN (N'UQ')
  )
    ALTER TABLE dbo.conversation_statuses
      ADD CONSTRAINT UQ_ConvStatuses_TenantName UNIQUE (tenantId, name);
END

-- =============================================================================
-- TABLE: pipeline_stages
-- Columns to fix: id (PK with DEFAULT NEWID()), tenantId (FK → tenants.id,
--                 also in UQ_PipelineStages_TenantName)
-- Must be done BEFORE contact_pipeline and conversation tables that reference it.
-- =============================================================================

IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.pipeline_stages') AND name = 'id' AND max_length = 72
)
BEGIN
  -- Drop FK referencing pipeline_stages.id from contact_pipeline first
  IF EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = 'FK_ContactPipeline_Stages' AND parent_object_id = OBJECT_ID('dbo.contact_pipeline')
  )
    ALTER TABLE dbo.contact_pipeline DROP CONSTRAINT FK_ContactPipeline_Stages;

  DECLARE @df_ps_id NVARCHAR(200);
  SELECT @df_ps_id = dc.name
    FROM sys.default_constraints dc
    JOIN sys.columns c ON dc.parent_object_id = c.object_id AND dc.parent_column_id = c.column_id
   WHERE c.object_id = OBJECT_ID('dbo.pipeline_stages') AND c.name = 'id';
  IF @df_ps_id IS NOT NULL
    EXEC('ALTER TABLE dbo.pipeline_stages DROP CONSTRAINT [' + @df_ps_id + ']');

  IF EXISTS (
    SELECT 1 FROM sys.key_constraints
    WHERE parent_object_id = OBJECT_ID('dbo.pipeline_stages') AND name = 'UQ_PipelineStages_TenantName'
  )
    ALTER TABLE dbo.pipeline_stages DROP CONSTRAINT UQ_PipelineStages_TenantName;

  DECLARE @pk_ps NVARCHAR(200);
  SELECT @pk_ps = name FROM sys.key_constraints
   WHERE parent_object_id = OBJECT_ID('dbo.pipeline_stages') AND type = 'PK';
  IF @pk_ps IS NOT NULL
    EXEC('ALTER TABLE dbo.pipeline_stages DROP CONSTRAINT [' + @pk_ps + ']');

  ALTER TABLE dbo.pipeline_stages ALTER COLUMN id NVARCHAR(50) NOT NULL;
  ALTER TABLE dbo.pipeline_stages ADD CONSTRAINT PK_pipeline_stages PRIMARY KEY (id);
  ALTER TABLE dbo.pipeline_stages ADD DEFAULT NEWID() FOR id;
END

IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.pipeline_stages') AND name = 'tenantId' AND max_length = 72
)
BEGIN
  IF EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = 'FK_PipelineStages_Tenant' AND parent_object_id = OBJECT_ID('dbo.pipeline_stages')
  )
    ALTER TABLE dbo.pipeline_stages DROP CONSTRAINT FK_PipelineStages_Tenant;

  ALTER TABLE dbo.pipeline_stages ALTER COLUMN tenantId NVARCHAR(50) NOT NULL;

  IF NOT EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = 'FK_PipelineStages_Tenant' AND parent_object_id = OBJECT_ID('dbo.pipeline_stages')
  )
    ALTER TABLE dbo.pipeline_stages
      ADD CONSTRAINT FK_PipelineStages_Tenant FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id);
END

-- Restore UQ_PipelineStages_TenantName after both id and tenantId are widened
IF NOT EXISTS (
  SELECT 1 FROM sys.key_constraints
  WHERE parent_object_id = OBJECT_ID('dbo.pipeline_stages') AND name = 'UQ_PipelineStages_TenantName'
)
  ALTER TABLE dbo.pipeline_stages ADD CONSTRAINT UQ_PipelineStages_TenantName UNIQUE (tenantId, name);

-- =============================================================================
-- TABLE: contact_pipeline
-- Columns to fix: id (PK), tenantId (FK → tenants.id), contactId (FK → contacts.id),
--                 stageId (FK → pipeline_stages.id — was dropped above, restore at end)
-- =============================================================================

IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.contact_pipeline') AND name = 'id' AND max_length = 72
)
BEGIN
  -- Drop UQ_ContactPipeline_Contact before altering id (id is not in UQ but PK must drop first)
  IF EXISTS (
    SELECT 1 FROM sys.key_constraints
    WHERE parent_object_id = OBJECT_ID('dbo.contact_pipeline') AND name = 'UQ_ContactPipeline_Contact'
  )
    ALTER TABLE dbo.contact_pipeline DROP CONSTRAINT UQ_ContactPipeline_Contact;

  DECLARE @pk_cp NVARCHAR(200);
  SELECT @pk_cp = name FROM sys.key_constraints
   WHERE parent_object_id = OBJECT_ID('dbo.contact_pipeline') AND type = 'PK';
  IF @pk_cp IS NOT NULL
    EXEC('ALTER TABLE dbo.contact_pipeline DROP CONSTRAINT [' + @pk_cp + ']');

  ALTER TABLE dbo.contact_pipeline ALTER COLUMN id NVARCHAR(50) NOT NULL;
  ALTER TABLE dbo.contact_pipeline ADD CONSTRAINT PK_contact_pipeline PRIMARY KEY (id);
END

IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.contact_pipeline') AND name = 'tenantId' AND max_length = 72
)
BEGIN
  IF EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = 'FK_ContactPipeline_Tenants' AND parent_object_id = OBJECT_ID('dbo.contact_pipeline')
  )
    ALTER TABLE dbo.contact_pipeline DROP CONSTRAINT FK_ContactPipeline_Tenants;

  ALTER TABLE dbo.contact_pipeline ALTER COLUMN tenantId NVARCHAR(50) NOT NULL;

  IF NOT EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = 'FK_ContactPipeline_Tenants' AND parent_object_id = OBJECT_ID('dbo.contact_pipeline')
  )
    ALTER TABLE dbo.contact_pipeline
      ADD CONSTRAINT FK_ContactPipeline_Tenants FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id);
END

IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.contact_pipeline') AND name = 'contactId' AND max_length = 72
)
BEGIN
  IF EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = 'FK_ContactPipeline_Contacts' AND parent_object_id = OBJECT_ID('dbo.contact_pipeline')
  )
    ALTER TABLE dbo.contact_pipeline DROP CONSTRAINT FK_ContactPipeline_Contacts;

  ALTER TABLE dbo.contact_pipeline ALTER COLUMN contactId NVARCHAR(50) NOT NULL;

  IF NOT EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = 'FK_ContactPipeline_Contacts' AND parent_object_id = OBJECT_ID('dbo.contact_pipeline')
  )
    ALTER TABLE dbo.contact_pipeline
      ADD CONSTRAINT FK_ContactPipeline_Contacts FOREIGN KEY (contactId) REFERENCES dbo.contacts(id);
END

IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.contact_pipeline') AND name = 'stageId' AND max_length = 72
)
BEGIN
  -- FK_ContactPipeline_Stages was already dropped above when fixing pipeline_stages.id
  ALTER TABLE dbo.contact_pipeline ALTER COLUMN stageId NVARCHAR(50) NOT NULL;
END

-- Restore UQ and FK for contact_pipeline after all columns are fixed
IF NOT EXISTS (
  SELECT 1 FROM sys.key_constraints
  WHERE parent_object_id = OBJECT_ID('dbo.contact_pipeline') AND name = 'UQ_ContactPipeline_Contact'
)
  ALTER TABLE dbo.contact_pipeline
    ADD CONSTRAINT UQ_ContactPipeline_Contact UNIQUE (tenantId, contactId);

IF NOT EXISTS (
  SELECT 1 FROM sys.foreign_keys
  WHERE name = 'FK_ContactPipeline_Stages' AND parent_object_id = OBJECT_ID('dbo.contact_pipeline')
)
  ALTER TABLE dbo.contact_pipeline
    ADD CONSTRAINT FK_ContactPipeline_Stages FOREIGN KEY (stageId) REFERENCES dbo.pipeline_stages(id);

-- =============================================================================
-- TABLE: conversation_comments
-- Columns to fix: id (PK), tenantId (FK → tenants.id via FK_ConvComments_Tenants),
--                 conversationId (NVARCHAR(36), logical FK only — no constraint),
--                 authorId (NVARCHAR(36), logical FK only — no constraint)
-- =============================================================================

IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.conversation_comments') AND name = 'id' AND max_length = 72
)
BEGIN
  DECLARE @pk_cc NVARCHAR(200);
  SELECT @pk_cc = name FROM sys.key_constraints
   WHERE parent_object_id = OBJECT_ID('dbo.conversation_comments') AND type = 'PK';
  IF @pk_cc IS NOT NULL
    EXEC('ALTER TABLE dbo.conversation_comments DROP CONSTRAINT [' + @pk_cc + ']');

  ALTER TABLE dbo.conversation_comments ALTER COLUMN id NVARCHAR(50) NOT NULL;
  ALTER TABLE dbo.conversation_comments ADD CONSTRAINT PK_conversation_comments PRIMARY KEY (id);
END

IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.conversation_comments') AND name = 'tenantId' AND max_length = 72
)
BEGIN
  IF EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = 'FK_ConvComments_Tenants' AND parent_object_id = OBJECT_ID('dbo.conversation_comments')
  )
    ALTER TABLE dbo.conversation_comments DROP CONSTRAINT FK_ConvComments_Tenants;

  ALTER TABLE dbo.conversation_comments ALTER COLUMN tenantId NVARCHAR(50) NOT NULL;

  IF NOT EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = 'FK_ConvComments_Tenants' AND parent_object_id = OBJECT_ID('dbo.conversation_comments')
  )
    ALTER TABLE dbo.conversation_comments
      ADD CONSTRAINT FK_ConvComments_Tenants FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id);
END

-- conversationId and authorId: logical FKs only (no constraints) — safe to ALTER directly
IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.conversation_comments') AND name = 'conversationId' AND max_length = 72
)
BEGIN
  ALTER TABLE dbo.conversation_comments ALTER COLUMN conversationId NVARCHAR(50) NOT NULL;
END

IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.conversation_comments') AND name = 'authorId' AND max_length = 72
)
BEGIN
  ALTER TABLE dbo.conversation_comments ALTER COLUMN authorId NVARCHAR(50) NOT NULL;
END

-- =============================================================================
-- TABLE: email_configs
-- Columns to fix: id (PK), tenantId (UNIQUE, no explicit FK constraint in initDb.js)
-- Note: IX_EmailConfigs_Tenant is a UNIQUE INDEX on tenantId — indexes on columns
-- being widened do not require drop/rebuild for this type change in SQL Server,
-- but the UNIQUE index is effectively a constraint and must be dropped if
-- tenantId is part of it. Check whether it was created as an index or constraint.
-- =============================================================================

IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.email_configs') AND name = 'id' AND max_length = 72
)
BEGIN
  DECLARE @pk_ec NVARCHAR(200);
  SELECT @pk_ec = name FROM sys.key_constraints
   WHERE parent_object_id = OBJECT_ID('dbo.email_configs') AND type = 'PK';
  IF @pk_ec IS NOT NULL
    EXEC('ALTER TABLE dbo.email_configs DROP CONSTRAINT [' + @pk_ec + ']');

  ALTER TABLE dbo.email_configs ALTER COLUMN id NVARCHAR(50) NOT NULL;
  ALTER TABLE dbo.email_configs ADD CONSTRAINT PK_email_configs PRIMARY KEY (id);
END

IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.email_configs') AND name = 'tenantId' AND max_length = 72
)
BEGIN
  -- tenantId has UNIQUE constraint in the CREATE TABLE (inline UNIQUE keyword),
  -- and also a UNIQUE INDEX IX_EmailConfigs_Tenant created separately.
  -- Drop both before altering.
  IF EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID('dbo.email_configs') AND name = 'IX_EmailConfigs_Tenant'
  )
    DROP INDEX IX_EmailConfigs_Tenant ON dbo.email_configs;

  -- Drop inline UNIQUE constraint (SQL Server creates a system-named constraint)
  DECLARE @uq_ec_tenant NVARCHAR(200);
  SELECT TOP 1 @uq_ec_tenant = kc.name
    FROM sys.key_constraints kc
    JOIN sys.index_columns ic ON kc.unique_index_id = ic.index_id
                              AND kc.parent_object_id = ic.object_id
    JOIN sys.columns c ON ic.object_id = c.object_id AND ic.column_id = c.column_id
   WHERE kc.parent_object_id = OBJECT_ID('dbo.email_configs')
     AND kc.type = 'UQ'
     AND c.name = 'tenantId';
  IF @uq_ec_tenant IS NOT NULL
    EXEC('ALTER TABLE dbo.email_configs DROP CONSTRAINT [' + @uq_ec_tenant + ']');

  ALTER TABLE dbo.email_configs ALTER COLUMN tenantId NVARCHAR(50) NOT NULL;

  -- Restore UNIQUE index
  IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID('dbo.email_configs') AND name = 'IX_EmailConfigs_Tenant'
  )
    CREATE UNIQUE INDEX IX_EmailConfigs_Tenant ON dbo.email_configs(tenantId);
END

-- =============================================================================
-- TABLE: campaigns
-- Columns to fix: id (PK), tenantId (FK → tenants.id via FK_Campaigns_Tenants)
-- campaign_recipients.campaignId is a FK → campaigns.id — drop it first.
-- =============================================================================

-- Drop dependent FK in campaign_recipients before altering campaigns.id
IF EXISTS (
  SELECT 1 FROM sys.foreign_keys
  WHERE name = 'FK_CampaignRecipients_Campaigns' AND parent_object_id = OBJECT_ID('dbo.campaign_recipients')
)
  ALTER TABLE dbo.campaign_recipients DROP CONSTRAINT FK_CampaignRecipients_Campaigns;

IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.campaigns') AND name = 'id' AND max_length = 72
)
BEGIN
  DECLARE @pk_camp NVARCHAR(200);
  SELECT @pk_camp = name FROM sys.key_constraints
   WHERE parent_object_id = OBJECT_ID('dbo.campaigns') AND type = 'PK';
  IF @pk_camp IS NOT NULL
    EXEC('ALTER TABLE dbo.campaigns DROP CONSTRAINT [' + @pk_camp + ']');

  ALTER TABLE dbo.campaigns ALTER COLUMN id NVARCHAR(50) NOT NULL;
  ALTER TABLE dbo.campaigns ADD CONSTRAINT PK_campaigns PRIMARY KEY (id);
END

IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.campaigns') AND name = 'tenantId' AND max_length = 72
)
BEGIN
  IF EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = 'FK_Campaigns_Tenants' AND parent_object_id = OBJECT_ID('dbo.campaigns')
  )
    ALTER TABLE dbo.campaigns DROP CONSTRAINT FK_Campaigns_Tenants;

  ALTER TABLE dbo.campaigns ALTER COLUMN tenantId NVARCHAR(50) NOT NULL;

  IF NOT EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = 'FK_Campaigns_Tenants' AND parent_object_id = OBJECT_ID('dbo.campaigns')
  )
    ALTER TABLE dbo.campaigns
      ADD CONSTRAINT FK_Campaigns_Tenants FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id);
END

-- =============================================================================
-- TABLE: campaign_recipients
-- Columns to fix: id (PK), campaignId (FK → campaigns.id ON DELETE CASCADE),
--                 contactId (no FK constraint — logical reference to contacts.id)
-- =============================================================================

IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.campaign_recipients') AND name = 'id' AND max_length = 72
)
BEGIN
  DECLARE @pk_cr NVARCHAR(200);
  SELECT @pk_cr = name FROM sys.key_constraints
   WHERE parent_object_id = OBJECT_ID('dbo.campaign_recipients') AND type = 'PK';
  IF @pk_cr IS NOT NULL
    EXEC('ALTER TABLE dbo.campaign_recipients DROP CONSTRAINT [' + @pk_cr + ']');

  ALTER TABLE dbo.campaign_recipients ALTER COLUMN id NVARCHAR(50) NOT NULL;
  ALTER TABLE dbo.campaign_recipients ADD CONSTRAINT PK_campaign_recipients PRIMARY KEY (id);
END

IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.campaign_recipients') AND name = 'campaignId' AND max_length = 72
)
BEGIN
  -- FK was dropped above; alter directly
  ALTER TABLE dbo.campaign_recipients ALTER COLUMN campaignId NVARCHAR(50) NOT NULL;
END

IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.campaign_recipients') AND name = 'contactId' AND max_length = 72
)
BEGIN
  ALTER TABLE dbo.campaign_recipients ALTER COLUMN contactId NVARCHAR(50) NOT NULL;
END

-- Restore FK for campaign_recipients → campaigns (with ON DELETE CASCADE)
IF NOT EXISTS (
  SELECT 1 FROM sys.foreign_keys
  WHERE name = 'FK_CampaignRecipients_Campaigns' AND parent_object_id = OBJECT_ID('dbo.campaign_recipients')
)
  ALTER TABLE dbo.campaign_recipients
    ADD CONSTRAINT FK_CampaignRecipients_Campaigns
    FOREIGN KEY (campaignId) REFERENCES dbo.campaigns(id) ON DELETE CASCADE;

-- =============================================================================
-- TABLE: push_subscriptions
-- Columns to fix: id (PK), tenantId (no FK constraint), userId (no FK constraint)
-- Note: initDb.js does not define FK constraints for push_subscriptions.
-- =============================================================================

IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.push_subscriptions') AND name = 'id' AND max_length = 72
)
BEGIN
  DECLARE @pk_ps2 NVARCHAR(200);
  SELECT @pk_ps2 = name FROM sys.key_constraints
   WHERE parent_object_id = OBJECT_ID('dbo.push_subscriptions') AND type = 'PK';
  IF @pk_ps2 IS NOT NULL
    EXEC('ALTER TABLE dbo.push_subscriptions DROP CONSTRAINT [' + @pk_ps2 + ']');

  ALTER TABLE dbo.push_subscriptions ALTER COLUMN id NVARCHAR(50) NOT NULL;
  ALTER TABLE dbo.push_subscriptions ADD CONSTRAINT PK_push_subscriptions PRIMARY KEY (id);
END

IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.push_subscriptions') AND name = 'tenantId' AND max_length = 72
)
BEGIN
  ALTER TABLE dbo.push_subscriptions ALTER COLUMN tenantId NVARCHAR(50) NOT NULL;
END

IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.push_subscriptions') AND name = 'userId' AND max_length = 72
)
BEGIN
  ALTER TABLE dbo.push_subscriptions ALTER COLUMN userId NVARCHAR(50) NOT NULL;
END

-- =============================================================================
-- COLUMNS ON EXISTING TABLES: conversations.statusId and conversations.pipelineStageId
-- These columns were added by Phase 6A/Sprint 6 migrations with NVARCHAR(36).
-- They are logical FKs (no constraint) so they can be altered directly.
-- =============================================================================

IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.conversations') AND name = 'statusId' AND max_length = 72
)
BEGIN
  ALTER TABLE dbo.conversations ALTER COLUMN statusId NVARCHAR(50) NULL;
END

IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.conversations') AND name = 'pipelineStageId' AND max_length = 72
)
BEGIN
  ALTER TABLE dbo.conversations ALTER COLUMN pipelineStageId NVARCHAR(50) NULL;
END

-- =============================================================================
-- END OF MIGRATION 004
-- All tables and columns that stored UUID values as NVARCHAR(36) have been
-- normalized to NVARCHAR(50) to match the project-wide convention.
-- =============================================================================
