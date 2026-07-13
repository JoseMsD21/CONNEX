const { connect, mssql, config } = require('./sqlServer');
const { runMigrations } = require('./migrationRunner');
// INFRA-SEARCH-01: initialize Meilisearch indexes after all SQL tables are ready.
const { initSearchIndexes } = require('../services/searchService');

const DB_NAME_PATTERN = /^[a-zA-Z0-9_]+$/;

async function createDatabaseIfNotExists() {
  try {
    const masterConfig = { ...config, database: 'master' };
    const masterPool = await mssql.connect(masterConfig);
    const dbName = process.env.MSSQL_DATABASE || 'connex_dev';

    if (!DB_NAME_PATTERN.test(dbName)) {
      throw new Error(`Invalid MSSQL_DATABASE value: "${dbName}". Only alphanumeric characters and underscores are allowed.`);
    }

    const result = await masterPool.request()
      .input('dbName', mssql.NVarChar(128), dbName)
      .query('SELECT name FROM sys.databases WHERE name = @dbName');

    if (result.recordset.length === 0) {
      // SQL Server DDL (CREATE DATABASE) does not support parameterized input.
      // Safe here because dbName is validated against DB_NAME_PATTERN above,
      // and wrapped in square brackets to escape any edge-case characters.
      await masterPool.request().query(`CREATE DATABASE [${dbName}]`);
    }
    await masterPool.close();
  } catch (err) {
    console.warn(`Note: Database creation skipped (${err.message}). Continuing with table creation...`);
  }
}

async function createTenantsTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[tenants]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[tenants] (
        id               NVARCHAR(50)  PRIMARY KEY,
        name             NVARCHAR(200) NOT NULL,
        slug             NVARCHAR(100) NOT NULL UNIQUE,
        subscriptionPlan NVARCHAR(50)  NOT NULL DEFAULT 'free',
        maxAgents        INT           DEFAULT 5,
        maxConversations INT           DEFAULT 100,
        isActive         BIT           DEFAULT 1,
        createdAt        DATETIME2     DEFAULT SYSUTCDATETIME(),
        updatedAt        DATETIME2     DEFAULT SYSUTCDATETIME(),
        deletedAt        DATETIME2     NULL
      )
    END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM dbo.tenants WHERE id = 'default')
      INSERT INTO dbo.tenants (id, name, slug) VALUES ('default', 'Default Tenant', 'default')
  `);
}

async function createUsersTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[users]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[users] (
        id           NVARCHAR(50)  PRIMARY KEY,
        username     NVARCHAR(100) NOT NULL UNIQUE,
        email        NVARCHAR(100) NULL,
        passwordHash NVARCHAR(200) NOT NULL,
        role         NVARCHAR(20)  NOT NULL DEFAULT 'user',
        lastLoginAt  DATETIME2     NULL,
        isActive     BIT           DEFAULT 1,
        createdAt    DATETIME2     DEFAULT SYSUTCDATETIME()
      )
    END
  `);
}

async function migrateUsersTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.users') AND name = 'email')
      ALTER TABLE dbo.users ADD email NVARCHAR(100) NULL
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.users') AND name = 'role')
      ALTER TABLE dbo.users ADD role NVARCHAR(20) NOT NULL DEFAULT 'user'
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.users') AND name = 'lastLoginAt')
      ALTER TABLE dbo.users ADD lastLoginAt DATETIME2 NULL
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.users') AND name = 'isActive')
      ALTER TABLE dbo.users ADD isActive BIT DEFAULT 1
  `);
  // Backfill rows that received NULL when the column was added via ALTER TABLE.
  // ALTER TABLE only applies the DEFAULT to new rows — existing rows get NULL.
  // This UPDATE is idempotent: rows already set to 1 are unaffected.
  await pool.request().query(`
    UPDATE dbo.users SET isActive = 1 WHERE isActive IS NULL
  `);
  // Refresh token persistence — allows tokens to survive server restarts (BUG-LOW-3)
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.users') AND name = 'refreshToken')
      ALTER TABLE dbo.users ADD refreshToken NVARCHAR(500) NULL
  `);
}

async function createAgentsTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[agents]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[agents] (
        id        NVARCHAR(50)  PRIMARY KEY,
        name      NVARCHAR(100) NOT NULL,
        email     NVARCHAR(100) NULL,
        status    NVARCHAR(20)  DEFAULT 'available',
        createdAt DATETIME2     DEFAULT SYSUTCDATETIME()
      )
    END
  `);
}

async function createTenantMembersTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[tenant_members]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[tenant_members] (
        id          NVARCHAR(50)  PRIMARY KEY,
        tenantId    NVARCHAR(50)  NOT NULL,
        userId      NVARCHAR(50)  NOT NULL,
        role        NVARCHAR(50)  NOT NULL DEFAULT 'agent',
        permissions NVARCHAR(MAX) NULL,
        isActive    BIT           DEFAULT 1,
        joinedAt    DATETIME2     DEFAULT SYSUTCDATETIME(),
        removedAt   DATETIME2     NULL,
        CONSTRAINT FK_TenantMembers_Tenants FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id),
        CONSTRAINT FK_TenantMembers_Users   FOREIGN KEY (userId)   REFERENCES dbo.users(id),
        CONSTRAINT UQ_TenantMember          UNIQUE (tenantId, userId)
      )
    END
  `);
}

async function createConversationsTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[conversations]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[conversations] (
        id            NVARCHAR(50)  PRIMARY KEY,
        name          NVARCHAR(200) NULL,
        participantId NVARCHAR(100) NULL,
        channel       NVARCHAR(50)  NULL,
        lastMessage   NVARCHAR(MAX) NULL,
        assignedTo    NVARCHAR(50)  NULL,
        status        NVARCHAR(20)  DEFAULT 'open',
        createdAt     DATETIME2     DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_Conversations_Agents FOREIGN KEY (assignedTo) REFERENCES dbo.agents(id)
      )
    END
  `);
}

async function createMessagesTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[messages]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[messages] (
        id             NVARCHAR(50)  PRIMARY KEY,
        conversationId NVARCHAR(50)  NOT NULL,
        senderId       NVARCHAR(100) NULL,
        content        NVARCHAR(MAX) NULL,
        createdAt      DATETIME2     DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_Messages_Conversations FOREIGN KEY (conversationId) REFERENCES dbo.conversations(id)
      )
    END
  `);
}

async function migrateConversationsCore(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.conversations') AND name = 'assignedAt')
      ALTER TABLE dbo.conversations ADD assignedAt DATETIME2 NULL
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.conversations') AND name = 'tenantId')
      ALTER TABLE dbo.conversations ADD tenantId NVARCHAR(50) NOT NULL DEFAULT 'default'
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.conversations') AND name = 'primaryContactId')
      ALTER TABLE dbo.conversations ADD primaryContactId NVARCHAR(50) NULL
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.conversations') AND name = 'updatedAt')
      ALTER TABLE dbo.conversations ADD updatedAt DATETIME2 DEFAULT SYSUTCDATETIME()
  `);
}

async function migrateConversationsAudit(pool) {
  // Backfill for conversations tables created before 'status' was part of the base
  // CREATE TABLE definition — without this, IX_Conversations_Tenant below fails with
  // "Column name 'status' does not exist" on any environment old enough to predate it.
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.conversations') AND name = 'status')
      ALTER TABLE dbo.conversations ADD status NVARCHAR(20) NOT NULL DEFAULT 'open'
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.conversations') AND name = 'priority')
      ALTER TABLE dbo.conversations ADD priority NVARCHAR(20) DEFAULT 'normal'
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.conversations') AND name = 'slaDeadline')
      ALTER TABLE dbo.conversations ADD slaDeadline DATETIME2 NULL
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.conversations') AND name = 'closedAt')
      ALTER TABLE dbo.conversations ADD closedAt DATETIME2 NULL
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.conversations') AND name = 'closedBy')
      ALTER TABLE dbo.conversations ADD closedBy NVARCHAR(50) NULL
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.conversations') AND name = 'IX_Conversations_Tenant')
      CREATE INDEX IX_Conversations_Tenant ON dbo.conversations(tenantId, status, createdAt)
  `);
}

async function migrateMessagesCore(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.messages') AND name = 'tenantId')
      ALTER TABLE dbo.messages ADD tenantId NVARCHAR(50) NOT NULL DEFAULT 'default'
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.messages') AND name = 'messageType')
      ALTER TABLE dbo.messages ADD messageType NVARCHAR(20) DEFAULT 'text'
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.messages') AND name = 'deliveryStatus')
      ALTER TABLE dbo.messages ADD deliveryStatus NVARCHAR(20) DEFAULT 'sent'
  `);
}

async function migrateMessagesMedia(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.messages') AND name = 'readAt')
      ALTER TABLE dbo.messages ADD readAt DATETIME2 NULL
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.messages') AND name = 'metadata')
      ALTER TABLE dbo.messages ADD metadata NVARCHAR(MAX) NULL
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.messages') AND name = 'attachmentUrl')
      ALTER TABLE dbo.messages ADD attachmentUrl NVARCHAR(500) NULL
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.messages') AND name = 'IX_Messages_Tenant')
      CREATE INDEX IX_Messages_Tenant ON dbo.messages(tenantId, conversationId, createdAt)
  `);
}

// BACK-07: add externalId column and a filtered unique index to prevent duplicate
// messages when the same webhook is delivered more than once by the provider.
// The index is filtered (WHERE externalId IS NOT NULL) so existing rows with
// NULL externalId are not affected.
async function migrateMessagesExternalId(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.messages') AND name = 'externalId')
      ALTER TABLE dbo.messages ADD externalId NVARCHAR(200) NULL
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.messages') AND name = 'UQ_Messages_ExternalId')
      CREATE UNIQUE INDEX UQ_Messages_ExternalId
        ON dbo.messages(externalId)
        WHERE externalId IS NOT NULL
  `);
}

// DATA-02: add rawPayload column to persist the full provider payload for audit and
// media message reconstruction. NULL for messages originating from the CONNEX chat UI.
async function migrateMessagesRawPayload(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.messages') AND name = 'rawPayload')
      ALTER TABLE dbo.messages ADD rawPayload NVARCHAR(MAX) NULL
  `);
}

async function createWhatsAppChannelsTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[whatsapp_channels]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[whatsapp_channels] (
        id                NVARCHAR(50)  PRIMARY KEY,
        tenantId          NVARCHAR(50)  NOT NULL DEFAULT 'default',
        phoneNumberId     NVARCHAR(200) NULL,
        businessAccountId NVARCHAR(200) NULL,
        accessToken       NVARCHAR(500) NULL,
        verifyToken       NVARCHAR(200) NULL,
        isConnected       BIT           DEFAULT 0,
        createdAt         DATETIME2     DEFAULT SYSUTCDATETIME(),
        updatedAt         DATETIME2     DEFAULT SYSUTCDATETIME()
      )
    END
  `);
}

async function createTelegramChannelsTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[telegram_channels]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[telegram_channels] (
        id          NVARCHAR(50)  PRIMARY KEY,
        tenantId    NVARCHAR(50)  NOT NULL DEFAULT 'default',
        botToken    NVARCHAR(500) NULL,
        botUsername NVARCHAR(100) NULL,
        webhookUrl  NVARCHAR(500) NULL,
        secretToken NVARCHAR(200) NULL,
        isConnected BIT           DEFAULT 0,
        createdAt   DATETIME2     DEFAULT SYSUTCDATETIME(),
        updatedAt   DATETIME2     DEFAULT SYSUTCDATETIME()
      )
    END
  `);
}

async function migrateWhatsAppAppSecret(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.whatsapp_channels') AND name = 'appSecret')
      ALTER TABLE dbo.whatsapp_channels ADD appSecret NVARCHAR(200) NULL
  `);
}

async function migrateChannelStatusColumns(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.whatsapp_channels') AND name = 'lastMessageAt')
      ALTER TABLE dbo.whatsapp_channels ADD lastMessageAt DATETIME2 NULL
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.whatsapp_channels') AND name = 'lastError')
      ALTER TABLE dbo.whatsapp_channels ADD lastError NVARCHAR(500) NULL
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.telegram_channels') AND name = 'lastMessageAt')
      ALTER TABLE dbo.telegram_channels ADD lastMessageAt DATETIME2 NULL
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.telegram_channels') AND name = 'lastError')
      ALTER TABLE dbo.telegram_channels ADD lastError NVARCHAR(500) NULL
  `);
}

async function migrateChannelTenantId(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.whatsapp_channels') AND name = 'tenantId')
      ALTER TABLE dbo.whatsapp_channels ADD tenantId NVARCHAR(50) NOT NULL DEFAULT 'default'
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.telegram_channels') AND name = 'tenantId')
      ALTER TABLE dbo.telegram_channels ADD tenantId NVARCHAR(50) NOT NULL DEFAULT 'default'
  `);
}

async function createContactsTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[contacts]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[contacts] (
        id                NVARCHAR(50)  PRIMARY KEY,
        tenantId          NVARCHAR(50)  NOT NULL DEFAULT 'default',
        name              NVARCHAR(200) NOT NULL,
        email             NVARCHAR(100) NULL,
        phone             NVARCHAR(50)  NULL,
        whatsappPhone     NVARCHAR(20)  NULL,
        telegramId        NVARCHAR(50)  NULL,
        webIdentifier     NVARCHAR(100) NULL,
        company           NVARCHAR(200) NULL,
        notes             NVARCHAR(MAX) NULL,
        tags              NVARCHAR(MAX) NULL,
        customFields      NVARCHAR(MAX) NULL,
        lastInteractionAt DATETIME2     NULL,
        status            NVARCHAR(50)  DEFAULT 'lead',
        createdAt         DATETIME2     DEFAULT SYSUTCDATETIME(),
        updatedAt         DATETIME2     DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_Contacts_Tenants FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id)
      )
    END
  `);
}

async function migrateContactsChannels(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.contacts') AND name = 'tenantId')
      ALTER TABLE dbo.contacts ADD tenantId NVARCHAR(50) NOT NULL DEFAULT 'default'
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.contacts') AND name = 'whatsappPhone')
      ALTER TABLE dbo.contacts ADD whatsappPhone NVARCHAR(20) NULL
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.contacts') AND name = 'telegramId')
      ALTER TABLE dbo.contacts ADD telegramId NVARCHAR(50) NULL
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.contacts') AND name = 'webIdentifier')
      ALTER TABLE dbo.contacts ADD webIdentifier NVARCHAR(100) NULL
  `);
}

async function createNotificationPrefsTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[notification_prefs]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[notification_prefs] (
        id              NVARCHAR(50) PRIMARY KEY,
        userId          NVARCHAR(50) NOT NULL,
        emailAlerts     BIT          NOT NULL DEFAULT 1,
        newConversation BIT          NOT NULL DEFAULT 1,
        messageReceived BIT          NOT NULL DEFAULT 1,
        agentAssigned   BIT          NOT NULL DEFAULT 1,
        createdAt       DATETIME2    DEFAULT SYSUTCDATETIME(),
        updatedAt       DATETIME2    DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_NotificationPrefs_Users FOREIGN KEY (userId) REFERENCES dbo.users(id),
        CONSTRAINT UQ_NotificationPrefs_User  UNIQUE (userId)
      )
    END
  `);
}

async function migrateContactsCRM(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.contacts') AND name = 'tags')
      ALTER TABLE dbo.contacts ADD tags NVARCHAR(MAX) NULL
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.contacts') AND name = 'customFields')
      ALTER TABLE dbo.contacts ADD customFields NVARCHAR(MAX) NULL
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.contacts') AND name = 'lastInteractionAt')
      ALTER TABLE dbo.contacts ADD lastInteractionAt DATETIME2 NULL
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.contacts') AND name = 'status')
      ALTER TABLE dbo.contacts ADD status NVARCHAR(50) DEFAULT 'lead'
  `);
}

// T15 delta: adds channel + channelUserId to contacts and the unique index
// that prevents duplicate contacts per (tenant, channel, channelUserId).
// DB-BAJA-01: these columns and the UQ_Contacts_ChannelIdentity index are
// retired by migration 002_drop_contacts_legacy_columns.sql. This function
// is kept to ensure environments that were never seeded with those columns
// can still reach the migration cleanly (ADD is idempotent; the migration
// then drops them). New environments skip the ADD because the column will
// not exist and the DROP in the migration is also a no-op via IF EXISTS.
async function migrateContactsChannelIdentity(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.contacts') AND name = 'channel')
      ALTER TABLE dbo.contacts ADD channel NVARCHAR(50) NULL
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.contacts') AND name = 'channelUserId')
      ALTER TABLE dbo.contacts ADD channelUserId NVARCHAR(200) NULL
  `);
  // Unique index on (tenantId, channel, channelUserId) — NULL values are excluded
  // automatically by SQL Server filtered unique indexes, so duplicate NULLs are allowed.
  // Skipped if migration 002 has already dropped the columns (index will not exist).
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.contacts') AND name = 'UQ_Contacts_ChannelIdentity')
    AND EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.contacts') AND name = 'channel')
      CREATE UNIQUE INDEX UQ_Contacts_ChannelIdentity
        ON dbo.contacts(tenantId, channel, channelUserId)
        WHERE channel IS NOT NULL AND channelUserId IS NOT NULL
  `);
}

// T16: roles table — stores named permission sets per tenant.
// isSystem flags built-in roles that cannot be deleted.
async function createRolesTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[roles]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[roles] (
        id          NVARCHAR(50)  PRIMARY KEY,
        tenantId    NVARCHAR(50)  NOT NULL,
        name        NVARCHAR(100) NOT NULL,
        permissions NVARCHAR(MAX) NULL,
        isSystem    BIT           DEFAULT 0,
        createdAt   DATETIME2     DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_Roles_Tenants FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id),
        CONSTRAINT UQ_Role_TenantName UNIQUE (tenantId, name)
      )
    END
  `);
}

// T16: tenant_invitations — pending email invitations to join a tenant.
// token is a one-time UUID sent in the invite link; acceptedAt marks completion.
async function createTenantInvitationsTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[tenant_invitations]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[tenant_invitations] (
        id         NVARCHAR(50)  PRIMARY KEY,
        tenantId   NVARCHAR(50)  NOT NULL,
        email      NVARCHAR(100) NOT NULL,
        role       NVARCHAR(50)  NOT NULL DEFAULT 'agent',
        token      NVARCHAR(200) NOT NULL UNIQUE,
        expiresAt  DATETIME2     NOT NULL,
        acceptedAt DATETIME2     NULL,
        createdBy  NVARCHAR(50)  NULL,
        createdAt  DATETIME2     DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_TenantInvitations_Tenants FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id)
      )
    END
  `);
}

// T16: api_tokens — hashed API keys for machine-to-machine access per tenant.
// tokenHash stores bcrypt hash of the raw token (raw token shown once at creation).
async function createApiTokensTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[api_tokens]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[api_tokens] (
        id          NVARCHAR(50)  PRIMARY KEY,
        tenantId    NVARCHAR(50)  NOT NULL,
        name        NVARCHAR(200) NOT NULL,
        tokenHash   NVARCHAR(200) NOT NULL,
        lastUsedAt  DATETIME2     NULL,
        expiresAt   DATETIME2     NULL,
        createdBy   NVARCHAR(50)  NULL,
        isActive    BIT           DEFAULT 1,
        createdAt   DATETIME2     DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_ApiTokens_Tenants FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id)
      )
    END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.api_tokens') AND name = 'IX_ApiTokens_Tenant')
      CREATE INDEX IX_ApiTokens_Tenant ON dbo.api_tokens(tenantId, isActive)
  `);
}

// Phase 5 — Bloque 3: add permissions column to api_tokens.
// Stores a JSON array of permission strings (e.g. ["read", "admin"]).
async function migrateApiTokensPermissions(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.api_tokens') AND name = 'permissions')
      ALTER TABLE dbo.api_tokens ADD permissions NVARCHAR(MAX) NULL
  `);
}

// ---------------------------------------------------------------------------
// Phase 3 — AI & Automation tables
// ---------------------------------------------------------------------------

// Zero-downtime migration: adds customApiKey column to ai_configs if it doesn't exist.
// Runs after createAiConfigsTable so the base table is guaranteed to exist first.
async function migrateAiConfigsCustomApiKey(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.ai_configs') AND name = 'customApiKey')
      ALTER TABLE dbo.ai_configs ADD customApiKey NVARCHAR(500) NULL
  `);
}

// ai_configs: one row per tenant, stores AI provider settings and feature flags.
// UNIQUE index on tenantId ensures there is exactly one config per tenant.
async function createAiConfigsTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[ai_configs]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[ai_configs] (
        id                 NVARCHAR(50)  NOT NULL PRIMARY KEY,
        tenantId           NVARCHAR(50)  NOT NULL DEFAULT 'default',
        isEnabled          BIT           NOT NULL DEFAULT 0,
        provider           NVARCHAR(50)  NOT NULL DEFAULT 'claude',
        modelName          NVARCHAR(100) NOT NULL DEFAULT 'claude-sonnet-4-6',
        systemPrompt       NVARCHAR(MAX) NULL,
        autoReplyEnabled   BIT           NOT NULL DEFAULT 0,
        escalationEnabled  BIT           NOT NULL DEFAULT 1,
        escalationKeywords NVARCHAR(MAX) NULL,
        monthlyTokenLimit  INT           NOT NULL DEFAULT 100000,
        createdAt          DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
        updatedAt          DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME()
      )
    END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.ai_configs') AND name = 'UQ_AiConfigs_Tenant')
      CREATE UNIQUE INDEX UQ_AiConfigs_Tenant ON dbo.ai_configs(tenantId)
  `);
}

// ai_interactions: audit log of every AI call — used for token usage tracking
// and for computing GET /api/ai/usage aggregates.
async function createAiInteractionsTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[ai_interactions]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[ai_interactions] (
        id             NVARCHAR(50)  NOT NULL PRIMARY KEY,
        tenantId       NVARCHAR(50)  NOT NULL DEFAULT 'default',
        conversationId NVARCHAR(50)  NOT NULL,
        messageId      NVARCHAR(50)  NULL,
        prompt         NVARCHAR(MAX) NOT NULL,
        response       NVARCHAR(MAX) NULL,
        tokensUsed     INT           NOT NULL DEFAULT 0,
        modelUsed      NVARCHAR(100) NOT NULL,
        latencyMs      INT           NOT NULL DEFAULT 0,
        wasEscalated   BIT           NOT NULL DEFAULT 0,
        createdAt      DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME()
      )
    END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.ai_interactions') AND name = 'IX_AiInteractions_Tenant')
      CREATE INDEX IX_AiInteractions_Tenant ON dbo.ai_interactions(tenantId, createdAt)
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.ai_interactions') AND name = 'IX_AiInteractions_Conversation')
      CREATE INDEX IX_AiInteractions_Conversation ON dbo.ai_interactions(conversationId)
  `);
}

// workflows: automation rules evaluated on every incoming message.
// MAX_ACTIVE_WORKFLOWS_PER_TENANT = 20 is enforced at the service layer.
async function createWorkflowsTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[workflows]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[workflows] (
        id           NVARCHAR(50)  NOT NULL PRIMARY KEY,
        tenantId     NVARCHAR(50)  NOT NULL DEFAULT 'default',
        name         NVARCHAR(200) NOT NULL,
        triggerType  NVARCHAR(50)  NOT NULL,
        triggerValue NVARCHAR(MAX) NULL,
        actionType   NVARCHAR(50)  NOT NULL,
        actionValue  NVARCHAR(MAX) NULL,
        isActive     BIT           NOT NULL DEFAULT 1,
        createdAt    DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
        updatedAt    DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME()
      )
    END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.workflows') AND name = 'IX_Workflows_Tenant')
      CREATE INDEX IX_Workflows_Tenant ON dbo.workflows(tenantId, isActive)
  `);
}

// knowledge_base: articles used as context for AI replies (RAG Fase 3).
// The embedding column stores a JSON float array; semantic search is Fase 4.
// In Fase 3 search uses LIKE on title and content.
async function createKnowledgeBaseTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[knowledge_base]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[knowledge_base] (
        id        NVARCHAR(50)   NOT NULL PRIMARY KEY,
        tenantId  NVARCHAR(50)   NOT NULL DEFAULT 'default',
        title     NVARCHAR(200)  NOT NULL,
        content   NVARCHAR(MAX)  NOT NULL,
        embedding NVARCHAR(MAX)  NULL,
        category  NVARCHAR(100)  NULL,
        isActive  BIT            NOT NULL DEFAULT 1,
        createdAt DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME(),
        updatedAt DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME()
      )
    END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.knowledge_base') AND name = 'IX_KnowledgeBase_Tenant')
      CREATE INDEX IX_KnowledgeBase_Tenant ON dbo.knowledge_base(tenantId, isActive)
  `);
}

// ---------------------------------------------------------------------------
// Phase 6B — IA Entrenable: ai_agents, kb_documents, document_chunks
// ---------------------------------------------------------------------------

// ai_agents: named AI personas per tenant, each with its own system prompt.
// Only one agent is active at a time (isActive = 1 is a soft flag, not a DB constraint).
async function createAiAgentsTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[ai_agents]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[ai_agents] (
        id           NVARCHAR(36)   NOT NULL PRIMARY KEY,
        tenantId     NVARCHAR(50)   NOT NULL,
        name         NVARCHAR(200)  NOT NULL,
        systemPrompt NVARCHAR(MAX)  NOT NULL,
        isActive     BIT            NOT NULL DEFAULT 1,
        createdAt    DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME()
      )
    END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.ai_agents') AND name = 'IX_AiAgents_Tenant')
      CREATE INDEX IX_AiAgents_Tenant ON dbo.ai_agents(tenantId, isActive)
  `);
}

// Zero-downtime migration: adds updatedAt column to ai_agents if it doesn't exist.
// Needed by getActiveAgent(tenantId) to break ties with ORDER BY updatedAt DESC
// when pre-existing dirty data has more than one isActive=1 row for the same tenant.
// Runs after createAiAgentsTable so the base table is guaranteed to exist first.
async function migrateAiAgentsUpdatedAt(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.ai_agents') AND name = 'updatedAt')
    BEGIN ALTER TABLE dbo.ai_agents ADD updatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME() END
  `);
}

// ai_agent_actions: per-agent, per-action-type configuration for COMP-01
// ("AI Agent: Acciones estructuradas configurables"). One row per (agentId, actionType)
// pair, enforced by UQ_AiAgentActions_AgentType. actionType is an application-level enum
// (close_conversation, assign_to_agent, update_lifecycle, update_tags, add_internal_comment)
// validated in the Fastify schema, not as a DB CHECK constraint — same pattern as every
// other enum column in this project.
// Depends on ai_agents existing first (FK_AiAgentActions_Agent, ON DELETE CASCADE).
async function createAiAgentActionsTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[ai_agent_actions]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[ai_agent_actions] (
        id           NVARCHAR(36)   NOT NULL PRIMARY KEY,
        tenantId     NVARCHAR(50)   NOT NULL,
        agentId      NVARCHAR(36)   NOT NULL,
        actionType   NVARCHAR(50)   NOT NULL,
        isEnabled    BIT            NOT NULL DEFAULT 0,
        instructions NVARCHAR(MAX)  NULL,
        createdAt    DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME(),
        updatedAt    DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_AiAgentActions_Agent FOREIGN KEY (agentId) REFERENCES dbo.ai_agents(id) ON DELETE CASCADE,
        CONSTRAINT UQ_AiAgentActions_AgentType UNIQUE (agentId, actionType)
      )
    END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.ai_agent_actions') AND name = 'IX_AiAgentActions_Agent')
      CREATE INDEX IX_AiAgentActions_Agent ON dbo.ai_agent_actions(agentId, isEnabled)
  `);
}

// kb_documents: raw source documents uploaded by the tenant (text / URL / PDF).
// Content is stored in full here; document_chunks holds the chunked version for RAG.
async function createKbDocumentsTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[kb_documents]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[kb_documents] (
        id         NVARCHAR(36)   NOT NULL PRIMARY KEY,
        tenantId   NVARCHAR(50)   NOT NULL,
        title      NVARCHAR(500)  NOT NULL,
        sourceType NVARCHAR(50)   NOT NULL,
        sourceUrl  NVARCHAR(MAX)  NULL,
        content    NVARCHAR(MAX)  NOT NULL,
        createdAt  DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME()
      )
    END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.kb_documents') AND name = 'IX_KbDocuments_Tenant')
      CREATE INDEX IX_KbDocuments_Tenant ON dbo.kb_documents(tenantId, createdAt)
  `);
}

// document_chunks: fixed-size text windows derived from kb_documents for RAG retrieval.
// chunkIndex is the 0-based position within the parent document.
async function createDocumentChunksTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[document_chunks]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[document_chunks] (
        id           NVARCHAR(36)   NOT NULL PRIMARY KEY,
        documentId   NVARCHAR(36)   NOT NULL,
        tenantId     NVARCHAR(50)   NOT NULL,
        chunkIndex   INT            NOT NULL,
        content      NVARCHAR(4000) NOT NULL,
        createdAt    DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME()
      )
    END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.document_chunks') AND name = 'IX_DocChunks_Tenant')
      CREATE INDEX IX_DocChunks_Tenant ON dbo.document_chunks(tenantId, documentId)
  `);
}

// ---------------------------------------------------------------------------
// Phase 4 — CRM Avanzado tables
// ---------------------------------------------------------------------------

// tags: label taxonomy per tenant with colour metadata.
// conversation_tags is the many-to-many join table.
async function createTagsTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[tags]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[tags] (
        id        NVARCHAR(50)  NOT NULL PRIMARY KEY,
        tenantId  NVARCHAR(50)  NOT NULL DEFAULT 'default',
        name      NVARCHAR(100) NOT NULL,
        color     NVARCHAR(20)  NOT NULL DEFAULT '#6B7280',
        createdAt DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
        updatedAt DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_Tags_Tenants FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id)
      )
    END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.tags') AND name = 'IX_Tags_Tenant')
      CREATE INDEX IX_Tags_Tenant ON dbo.tags(tenantId)
  `);
}

// conversation_tags: maps conversations to tags (N:M).
// The UNIQUE index prevents duplicate (conversationId, tagId) pairs.
async function createConversationTagsTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[conversation_tags]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[conversation_tags] (
        id             NVARCHAR(50) NOT NULL PRIMARY KEY,
        conversationId NVARCHAR(50) NOT NULL,
        tagId          NVARCHAR(50) NOT NULL,
        tenantId       NVARCHAR(50) NOT NULL DEFAULT 'default',
        createdAt      DATETIME2    NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_ConvTags_Conversations FOREIGN KEY (conversationId) REFERENCES dbo.conversations(id),
        CONSTRAINT FK_ConvTags_Tags          FOREIGN KEY (tagId)          REFERENCES dbo.tags(id),
        CONSTRAINT UQ_ConvTags               UNIQUE (conversationId, tagId)
      )
    END
  `);
}

// pqr_tickets: Peticiones, Quejas y Reclamos — obligatorio para empresas de servicios en Colombia.
// radicado is the unique human-readable reference number sent to the client.
// slaBreached is a denormalised flag updated by a background job when slaDeadline passes.
async function createPqrTicketsTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[pqr_tickets]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[pqr_tickets] (
        id          NVARCHAR(50)   NOT NULL PRIMARY KEY,
        radicado    NVARCHAR(30)   NOT NULL UNIQUE,
        tenantId    NVARCHAR(50)   NOT NULL DEFAULT 'default',
        contactId   NVARCHAR(50)   NULL,
        type        NVARCHAR(20)   NOT NULL,   -- 'peticion' | 'queja' | 'reclamo'
        subject     NVARCHAR(500)  NOT NULL,
        description NVARCHAR(MAX)  NOT NULL,
        status      NVARCHAR(30)   NOT NULL DEFAULT 'recibido',
                                   -- 'recibido' | 'en_proceso' | 'resuelto' | 'cerrado'
        priority    NVARCHAR(20)   NOT NULL DEFAULT 'media',
        channel     NVARCHAR(50)   NULL,
        assignedTo  NVARCHAR(50)   NULL,
        resolvedAt  DATETIME2      NULL,
        closedAt    DATETIME2      NULL,
        slaDeadline DATETIME2      NOT NULL,
        slaBreached BIT            NOT NULL DEFAULT 0,
        resolution  NVARCHAR(MAX)  NULL,
        createdAt   DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME(),
        updatedAt   DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME()
      )
    END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.pqr_tickets') AND name = 'IX_PqrTickets_Tenant_Status')
      CREATE INDEX IX_PqrTickets_Tenant_Status ON dbo.pqr_tickets(tenantId, status, createdAt)
  `);
}

// pqr_notes: internal agent comments on a PQR ticket.
// ON DELETE CASCADE propagates when the parent pqr_ticket is deleted.
// IX_PqrNotes_Ticket covers the primary read path (all notes for a ticket ordered by time).
async function createPqrNotesTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[pqr_notes]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[pqr_notes] (
        id         NVARCHAR(50)  NOT NULL PRIMARY KEY,
        ticketId   NVARCHAR(50)  NOT NULL,
        tenantId   NVARCHAR(50)  NOT NULL,
        authorId   NVARCHAR(50)  NOT NULL,
        authorName NVARCHAR(200) NOT NULL,
        content    NVARCHAR(MAX) NOT NULL,
        isInternal BIT           NOT NULL DEFAULT 1,
        createdAt  DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_PqrNotes_Ticket FOREIGN KEY (ticketId) REFERENCES dbo.pqr_tickets(id) ON DELETE CASCADE
      )
    END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_PqrNotes_Ticket' AND object_id = OBJECT_ID('dbo.pqr_notes'))
      CREATE INDEX IX_PqrNotes_Ticket ON dbo.pqr_notes(ticketId, createdAt)
  `);
}

// agent_capacity: operational availability per tenant member (1:1 with tenant_members).
// currentStatus is calculated automatically by the assignment engine.
// Separated from tenant_members to avoid polluting the membership schema with
// high-frequency operational data.
async function createAgentCapacityTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[agent_capacity]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[agent_capacity] (
        id                        NVARCHAR(50)  NOT NULL PRIMARY KEY,
        memberId                  NVARCHAR(50)  NOT NULL,
        tenantId                  NVARCHAR(50)  NOT NULL,
        currentStatus             NVARCHAR(20)  NOT NULL DEFAULT 'offline',
        activeConversations       INT           NOT NULL DEFAULT 0,
        maxConcurrentConversations INT          NULL,
        avgResponseTimeSeconds    INT           NULL,
        lastAssignedAt            DATETIME2     NULL,
        lastStatusChangeAt        DATETIME2     NULL DEFAULT SYSUTCDATETIME(),
        createdAt                 DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
        updatedAt                 DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME()
      )
    END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_AgentCapacity_TenantMembers')
      ALTER TABLE dbo.agent_capacity
        ADD CONSTRAINT FK_AgentCapacity_TenantMembers
        FOREIGN KEY (memberId) REFERENCES dbo.tenant_members(id)
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_AgentCapacity_Tenants')
      ALTER TABLE dbo.agent_capacity
        ADD CONSTRAINT FK_AgentCapacity_Tenants
        FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id)
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.agent_capacity') AND name = 'UQ_AgentCapacity_Member')
      ALTER TABLE dbo.agent_capacity
        ADD CONSTRAINT UQ_AgentCapacity_Member UNIQUE (memberId)
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.agent_capacity') AND name = 'IX_AgentCapacity_Tenant_Status_Load')
      CREATE INDEX IX_AgentCapacity_Tenant_Status_Load
        ON dbo.agent_capacity (tenantId, currentStatus, activeConversations, lastAssignedAt)
  `);
}

// tenant_assignment_config: one row per tenant — configures how conversations
// are distributed to agents (manual vs automatic mode, overflow handling, SLA).
async function createTenantAssignmentConfigTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[tenant_assignment_config]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[tenant_assignment_config] (
        id                   NVARCHAR(50)   NOT NULL PRIMARY KEY,
        tenantId             NVARCHAR(50)   NOT NULL UNIQUE,
        assignmentMode       NVARCHAR(20)   NOT NULL DEFAULT 'manual',
        defaultMaxConcurrent INT            NOT NULL DEFAULT 10,
        maxQueueSize         INT            NOT NULL DEFAULT 50,
        queueTimeoutMinutes  INT            NOT NULL DEFAULT 60,
        overflowMessage      NVARCHAR(500)  NULL,
        afterHoursMessage    NVARCHAR(500)  NULL,
        queueTimeoutMessage  NVARCHAR(500)  NULL,
        businessHours        NVARCHAR(MAX)  NULL,
        timezone             NVARCHAR(100)  NOT NULL DEFAULT 'America/Bogota',
        createdAt            DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME(),
        updatedAt            DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME()
      )
    END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_TenantAssignmentConfig_Tenants')
      ALTER TABLE dbo.tenant_assignment_config
        ADD CONSTRAINT FK_TenantAssignmentConfig_Tenants
        FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id)
  `);
  // Seed the default tenant config if it does not exist yet
  await pool.request().query(`
    IF NOT EXISTS (SELECT 1 FROM dbo.tenant_assignment_config WHERE tenantId = 'default')
      INSERT INTO dbo.tenant_assignment_config (id, tenantId)
      VALUES ('default-assign-cfg', 'default')
  `);
}

// contact_channels: multi-channel identity for contacts.
// One contact can have multiple channel identities (WhatsApp + Telegram + web).
// The UNIQUE filtered index prevents the same (channel, channelUserId) from
// belonging to two different contacts within the same tenant.
async function createContactChannelsTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[contact_channels]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[contact_channels] (
        id              NVARCHAR(50)  NOT NULL PRIMARY KEY,
        contactId       NVARCHAR(50)  NOT NULL,
        tenantId        NVARCHAR(50)  NOT NULL,
        channel         NVARCHAR(50)  NOT NULL,
        channelUserId   NVARCHAR(200) NOT NULL,
        channelUserName NVARCHAR(200) NULL,
        isPrimary       BIT           NOT NULL DEFAULT 0,
        isActive        BIT           NOT NULL DEFAULT 1,
        firstContactAt  DATETIME2     NULL,
        lastContactAt   DATETIME2     NULL,
        createdAt       DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
        updatedAt       DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_ContactChannels_Contacts FOREIGN KEY (contactId) REFERENCES dbo.contacts(id),
        CONSTRAINT FK_ContactChannels_Tenants  FOREIGN KEY (tenantId)  REFERENCES dbo.tenants(id)
      )
    END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.contact_channels') AND name = 'UQ_ContactChannels_TenantChannelUser')
      CREATE UNIQUE INDEX UQ_ContactChannels_TenantChannelUser
        ON dbo.contact_channels (tenantId, channel, channelUserId)
        WHERE isActive = 1
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.contact_channels') AND name = 'IX_ContactChannels_Contact')
      CREATE INDEX IX_ContactChannels_Contact ON dbo.contact_channels (contactId, isActive)
  `);
}

// contact_custom_field_definitions: per-tenant schema for dynamic CRM fields.
// Values are stored as JSON in contacts.customFields.
async function createContactCustomFieldDefinitionsTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[contact_custom_field_definitions]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[contact_custom_field_definitions] (
        id           NVARCHAR(50)   NOT NULL PRIMARY KEY,
        tenantId     NVARCHAR(50)   NOT NULL,
        fieldKey     NVARCHAR(100)  NOT NULL,
        label        NVARCHAR(200)  NOT NULL,
        fieldType    NVARCHAR(50)   NOT NULL DEFAULT 'text',
        options      NVARCHAR(MAX)  NULL,
        isRequired   BIT            NOT NULL DEFAULT 0,
        displayOrder INT            NOT NULL DEFAULT 0,
        isActive     BIT            NOT NULL DEFAULT 1,
        createdAt    DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME(),
        updatedAt    DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_ContactCustomFieldDefs_Tenants FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id),
        CONSTRAINT UQ_ContactCustomField_TenantKey   UNIQUE (tenantId, fieldKey)
      )
    END
  `);
}

// CRM migrations: new columns on contacts required by T23.
// Each column is added idempotently; safe to run multiple times.
async function migrateContactsCrm360(pool) {
  const CONTACTS_CRM360_COLUMNS = new Set([
    'lastName', 'jobTitle', 'industry', 'address', 'city', 'country',
    'leadScore', 'customerValue', 'sourceChannel', 'primaryContactId',
    'mergedAt', 'mergedBy', 'deletedAt',
  ]);
  const columns = [
    ['lastName',         'NVARCHAR(200) NULL'],
    ['jobTitle',         'NVARCHAR(200) NULL'],
    ['industry',         'NVARCHAR(100) NULL'],
    ['address',         'NVARCHAR(500) NULL'],
    ['city',             'NVARCHAR(100) NULL'],
    ['country',          "NVARCHAR(100) NULL DEFAULT 'Colombia'"],
    ['leadScore',        'INT NULL'],
    ['customerValue',    'INT NULL'],
    ['sourceChannel',    'NVARCHAR(50)  NULL'],
    ['primaryContactId', 'NVARCHAR(50)  NULL'],
    ['mergedAt',         'DATETIME2     NULL'],
    ['mergedBy',         'NVARCHAR(50)  NULL'],
    ['deletedAt',        'DATETIME2     NULL'],
  ];
  for (const [col, typeDef] of columns) {
    if (!CONTACTS_CRM360_COLUMNS.has(col)) throw new Error(`Column name not in whitelist: ${col}`);
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.contacts') AND name = '${col}')
        ALTER TABLE dbo.contacts ADD ${col} ${typeDef}
    `);
  }
  // Index for 360° history query (conversations by primaryContactId)
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.conversations') AND name = 'IX_Conversations_Contact')
      CREATE INDEX IX_Conversations_Contact
        ON dbo.conversations (tenantId, primaryContactId, createdAt)
        WHERE primaryContactId IS NOT NULL
  `);
  // Indexes for contacts search and pagination
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.contacts') AND name = 'IX_Contacts_Tenant_Status_Created')
      CREATE INDEX IX_Contacts_Tenant_Status_Created
        ON dbo.contacts (tenantId, status, createdAt)
        WHERE deletedAt IS NULL
  `);
}

// Adds assignedToMember to conversations as a zero-downtime migration.
// assignedTo (FK->agents) is kept intact for backward compatibility.
// Code should migrate to use assignedToMember (FK->tenant_members) in Phase 2.
async function migrateConversationsAssignedMember(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.conversations') AND name = 'assignedToMember')
      ALTER TABLE dbo.conversations ADD assignedToMember NVARCHAR(50) NULL
  `);
}

async function createConversationAuditTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[conversation_audit]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[conversation_audit] (
        id             NVARCHAR(50)  PRIMARY KEY,
        conversationId NVARCHAR(50)  NOT NULL,
        userId         NVARCHAR(50)  NULL,
        action         NVARCHAR(50)  NOT NULL,
        oldValue       NVARCHAR(200) NULL,
        newValue       NVARCHAR(200) NULL,
        createdAt      DATETIME2     DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_ConvAudit_Conversations FOREIGN KEY (conversationId) REFERENCES dbo.conversations(id)
      )
    END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.conversation_audit') AND name = 'IX_ConvAudit_Conversation')
      CREATE INDEX IX_ConvAudit_Conversation ON dbo.conversation_audit(conversationId, createdAt)
  `);
  // BUG-MEDIO-04: Migrate FK to ON DELETE CASCADE so audit rows are cleaned up
  // automatically when a conversation is deleted. Cannot change the CREATE TABLE
  // above since the table may already exist in production — drop + re-add instead.
  await pool.request().query(`
    IF EXISTS (
      SELECT * FROM sys.foreign_keys
      WHERE name = 'FK_ConvAudit_Conversations'
        AND delete_referential_action_desc = 'NO_ACTION'
    )
    BEGIN
      ALTER TABLE dbo.conversation_audit DROP CONSTRAINT FK_ConvAudit_Conversations;
      ALTER TABLE dbo.conversation_audit ADD CONSTRAINT FK_ConvAudit_Conversations
        FOREIGN KEY (conversationId) REFERENCES dbo.conversations(id) ON DELETE CASCADE;
    END
  `);
  // BUG-MEDIO-04: Index on userId for audit queries filtered by actor (e.g. "who did what").
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.conversation_audit') AND name = 'IX_ConvAudit_User')
      CREATE INDEX IX_ConvAudit_User ON dbo.conversation_audit(userId, createdAt DESC)
  `);
}

// Phase 5 — Bloque 7: immutable audit log of billing events per tenant.
// Append-only — no DELETE endpoint exists for this table.
// messageCount stores a snapshot of the cycle counter at the moment of the event.
async function createBillingEventsTable(pool) {
  // DB-BAJO-03: Use SYSUTCDATETIME() (100ns precision) for consistency with all
  // other tables in this schema — GETUTCDATE() only has 1-3ms precision.
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'dbo.billing_events') AND type in (N'U'))
    BEGIN
      CREATE TABLE dbo.billing_events (
        id           NVARCHAR(50)  NOT NULL PRIMARY KEY,
        tenantId     NVARCHAR(50)  NOT NULL,
        eventType    NVARCHAR(50)  NOT NULL,
        messageCount INT           DEFAULT 0,
        metadata     NVARCHAR(MAX) NULL,
        createdAt    DATETIME2     DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_BillingEvents_Tenant FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id)
      )
    END
  `);
  // DB-BAJO-04: Index created as an independent statement so it is applied even
  // when the table already exists (upgrade scenario where the IF NOT EXISTS block
  // above is skipped). Mirrors the pattern used by all other indexes in this file.
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.billing_events') AND name = 'IX_BillingEvents_Tenant_Date')
      CREATE INDEX IX_BillingEvents_Tenant_Date ON dbo.billing_events(tenantId, createdAt)
  `);
}

// BILLING-IA-05: add trial columns to tenants table.
// trialEndsAt: UTC timestamp when the 7-day trial expires; NULL = not on trial.
// plan: active billing plan key — mirrors the keys in AI_DEFAULTS_BY_PLAN in constants.js.
// Both columns are nullable/defaulted so existing tenant rows are not affected.
async function migrateTenantTrialColumns(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='tenants' AND COLUMN_NAME='trialEndsAt')
      ALTER TABLE dbo.tenants ADD trialEndsAt DATETIME2 NULL
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='tenants' AND COLUMN_NAME='plan')
      ALTER TABLE dbo.tenants ADD [plan] NVARCHAR(50) DEFAULT 'trial'
  `);
}

// Phase 5 — Multi-tenant: add billing-cycle limit columns to tenants table.
// Each column is added idempotently; safe to run multiple times.
async function migrateTenantLimits(pool) {
  const TENANT_LIMITS_COLUMNS = new Set([
    'maxMessagesPerMonth', 'maxKnowledgeBaseItems', 'currentMonthMessages', 'billingCycleResetAt',
  ]);
  const columns = [
    ['maxMessagesPerMonth',  'INT DEFAULT 10000'],
    ['maxKnowledgeBaseItems','INT DEFAULT 100'],
    ['currentMonthMessages', 'INT DEFAULT 0'],
    ['billingCycleResetAt',  'DATETIME2 NULL'],
  ];
  for (const [col, typeDef] of columns) {
    if (!TENANT_LIMITS_COLUMNS.has(col)) throw new Error(`Column name not in whitelist: ${col}`);
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.tenants') AND name = '${col}')
        ALTER TABLE dbo.tenants ADD ${col} ${typeDef}
    `);
  }
}

// notifications: individual notification events shown in the header bell.
// Distinct from notification_prefs (boolean toggles per user).
// IX_Notifications_User_Read covers the primary read path: unread count + list by user.
// IX_Notifications_Tenant covers tenant-scoped administrative queries.
async function createNotificationsTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[notifications]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[notifications] (
        id        NVARCHAR(50)  NOT NULL PRIMARY KEY,
        tenantId  NVARCHAR(50)  NOT NULL,
        userId    NVARCHAR(50)  NOT NULL,
        type      NVARCHAR(50)  NOT NULL,
        title     NVARCHAR(200) NOT NULL,
        body      NVARCHAR(500) NOT NULL,
        isRead    BIT           NOT NULL DEFAULT 0,
        metadata  NVARCHAR(MAX) NULL,
        createdAt DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_Notifications_Tenants FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id),
        CONSTRAINT FK_Notifications_Users   FOREIGN KEY (userId)   REFERENCES dbo.users(id)
      )
    END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Notifications_User_Read'
                  AND object_id = OBJECT_ID('dbo.notifications'))
      CREATE INDEX IX_Notifications_User_Read ON dbo.notifications(userId, isRead, createdAt DESC)
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Notifications_Tenant'
                  AND object_id = OBJECT_ID('dbo.notifications'))
      CREATE INDEX IX_Notifications_Tenant ON dbo.notifications(tenantId, createdAt DESC)
  `);
}

// ---------------------------------------------------------------------------
// Phase 6A — Sprint 3: UX features
// ---------------------------------------------------------------------------

// quick_replies: per-tenant canned responses triggered by a shortcut keyword.
// shortcut is the slash-command typed by the agent (e.g. "saludo").
// content is the full message text that gets pasted into the reply box.
// IX_QuickReplies_Tenant covers the primary read path: all shortcuts for a tenant.
async function createQuickRepliesTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[quick_replies]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[quick_replies] (
        id        NVARCHAR(36)   NOT NULL PRIMARY KEY DEFAULT NEWID(),
        tenantId  NVARCHAR(50)   NOT NULL,
        shortcut  NVARCHAR(50)   NOT NULL,
        title     NVARCHAR(200)  NULL,
        content   NVARCHAR(MAX)  NOT NULL,
        createdAt DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_QuickReplies_Tenant FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id),
        CONSTRAINT UQ_QuickReplies_TenantShortcut UNIQUE (tenantId, shortcut)
      )
    END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.quick_replies') AND name = 'title')
    BEGIN ALTER TABLE dbo.quick_replies ADD title NVARCHAR(200) NULL END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.quick_replies') AND name = 'UQ_QuickReplies_TenantShortcut')
      ALTER TABLE dbo.quick_replies ADD CONSTRAINT UQ_QuickReplies_TenantShortcut UNIQUE (tenantId, shortcut)
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.quick_replies') AND name = 'IX_QuickReplies_Tenant')
      CREATE INDEX IX_QuickReplies_Tenant ON dbo.quick_replies(tenantId)
  `);
  // Seed three example quick replies for the default tenant — only when table is empty.
  await pool.request().query(`
    IF (SELECT COUNT(1) FROM dbo.quick_replies WHERE tenantId = 'default') = 0
    BEGIN
      INSERT INTO dbo.quick_replies (tenantId, shortcut, content) VALUES
        ('default', 'saludo',  'Hola, buen día. Gracias por contactarnos. ¿En qué podemos ayudarte hoy?'),
        ('default', 'horario', 'Nuestro horario de atención es de lunes a viernes de 8:00 AM a 6:00 PM hora Colombia.'),
        ('default', 'cierre',  '¿Hay algo más en que pueda ayudarte? Ha sido un placer atenderte. ¡Hasta pronto!')
    END
  `);
}

// conversation_statuses: per-tenant custom status labels with colour coding.
// isDefault marks statuses that are pre-selected when a conversation is created.
// sortOrder controls display order in the UI kanban / dropdown.
// IX_ConvStatuses_Tenant covers the primary read path: all statuses sorted for a tenant.
// instagram_channels: stores Instagram Page DM integration config per tenant.
// pageAccessToken and appSecret are sensitive — never return in API responses.
// verifyToken is used only to verify the webhook subscription with Meta.
async function createInstagramChannelsTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[instagram_channels]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[instagram_channels] (
        id              NVARCHAR(50)     PRIMARY KEY,
        tenantId        NVARCHAR(50)     NOT NULL DEFAULT 'default',
        pageId          NVARCHAR(100)    NULL,
        pageAccessToken NVARCHAR(500)    NULL,
        appSecret       NVARCHAR(255)    NULL,
        verifyToken     NVARCHAR(255)    NULL,
        isConnected     BIT              DEFAULT 0,
        lastMessageAt   DATETIME2        NULL,
        lastError       NVARCHAR(500)    NULL,
        createdAt       DATETIME2        DEFAULT SYSUTCDATETIME()
      )
    END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.instagram_channels') AND name = 'IX_InstagramChannels_Tenant')
      CREATE INDEX IX_InstagramChannels_Tenant ON dbo.instagram_channels(tenantId)
  `);
}

// facebook_channels: stores Facebook Messenger Page integration config per tenant.
// pageAccessToken and appSecret are sensitive — never return in API responses.
// verifyToken is used only to verify the webhook subscription with Meta.
async function createFacebookChannelsTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[facebook_channels]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[facebook_channels] (
        id              NVARCHAR(50)     PRIMARY KEY,
        tenantId        NVARCHAR(50)     NOT NULL DEFAULT 'default',
        pageId          NVARCHAR(100)    NULL,
        pageAccessToken NVARCHAR(500)    NULL,
        appSecret       NVARCHAR(255)    NULL,
        verifyToken     NVARCHAR(255)    NULL,
        isConnected     BIT              DEFAULT 0,
        lastMessageAt   DATETIME2        NULL,
        lastError       NVARCHAR(500)    NULL,
        createdAt       DATETIME2        DEFAULT SYSUTCDATETIME()
      )
    END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.facebook_channels') AND name = 'IX_FacebookChannels_Tenant')
      CREATE INDEX IX_FacebookChannels_Tenant ON dbo.facebook_channels(tenantId)
  `);
}

async function createConversationStatusesTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[conversation_statuses]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[conversation_statuses] (
        id        NVARCHAR(36)  NOT NULL PRIMARY KEY DEFAULT NEWID(),
        tenantId  NVARCHAR(50)  NOT NULL,
        name      NVARCHAR(100) NOT NULL,
        color     NVARCHAR(7)   NOT NULL,
        isDefault BIT           NOT NULL DEFAULT 0,
        sortOrder INT           NOT NULL DEFAULT 0,
        createdAt DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_ConvStatuses_Tenant FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id)
      )
    END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.conversation_statuses') AND name = 'IX_ConvStatuses_Tenant')
      CREATE INDEX IX_ConvStatuses_Tenant ON dbo.conversation_statuses(tenantId, sortOrder)
  `);
  // AUD-08: unique constraint to prevent duplicate status names within the same tenant.
  // Idempotent: checks sys.objects before adding — safe to run on existing databases.
  await pool.request().query(`
    IF NOT EXISTS (
      SELECT * FROM sys.objects
      WHERE object_id = OBJECT_ID(N'UQ_ConvStatuses_TenantName') AND type IN (N'UQ')
    )
      ALTER TABLE dbo.conversation_statuses
        ADD CONSTRAINT UQ_ConvStatuses_TenantName UNIQUE (tenantId, name)
  `);
  // Seed six default statuses for the default tenant — only when table is empty.
  // isDefault=1 for "Abierta" and "Cerrada" to mark start/end-of-lifecycle states.
  await pool.request().query(`
    IF (SELECT COUNT(1) FROM dbo.conversation_statuses WHERE tenantId = 'default') = 0
    BEGIN
      INSERT INTO dbo.conversation_statuses (tenantId, name, color, isDefault, sortOrder) VALUES
        ('default', 'Abierta',      '#3B82F6', 1, 0),
        ('default', 'En progreso',  '#8B5CF6', 0, 1),
        ('default', 'En revisión',  '#F59E0B', 0, 2),
        ('default', 'En espera',    '#92400E', 0, 3),
        ('default', 'Dependencia',  '#06B6D4', 0, 4),
        ('default', 'Cerrada',      '#10B981', 1, 5)
    END
  `);
}

// migrateConversationsStatusId: adds the statusId column to conversations so that
// each conversation can reference a row in conversation_statuses.
// NULL is intentional — existing rows have no custom status yet, which means
// the UI should fall back to the built-in status field.
// FK is documented here but NOT implemented as a constraint: adding a FK via
// ALTER TABLE on an existing table with rows requires all rows to satisfy the
// constraint instantly, which is too risky in production without a backfill step.
// Relationship: conversations.statusId → conversation_statuses.id (logical only).
async function migrateConversationsStatusId(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.conversations') AND name = 'statusId')
      ALTER TABLE dbo.conversations ADD statusId NVARCHAR(36) NULL
  `);
}

// pipeline_stages: per-tenant sales pipeline stages for CRM deal tracking.
// sortOrder controls the left-to-right column order in the Kanban board.
// isDefault marks the stage assigned automatically to new conversations.
// color stores a hex value (#RRGGBB) used as the column header background.
// IX_PipelineStages_Tenant covers the primary read path: all stages for a
// tenant ordered by sortOrder for Kanban rendering.
async function createPipelineStagesTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[pipeline_stages]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[pipeline_stages] (
        id          NVARCHAR(36)   NOT NULL PRIMARY KEY DEFAULT NEWID(),
        tenantId    NVARCHAR(50)   NOT NULL,
        name        NVARCHAR(100)  NOT NULL,
        description NVARCHAR(500)  NULL,
        color       NVARCHAR(7)    NOT NULL DEFAULT '#6B7280',
        sortOrder   INT            NOT NULL DEFAULT 0,
        isDefault   BIT            NOT NULL DEFAULT 0,
        createdAt   DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME(),
        updatedAt   DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_PipelineStages_Tenant FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id),
        CONSTRAINT UQ_PipelineStages_TenantName UNIQUE (tenantId, name)
      )
    END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.pipeline_stages') AND name = 'description')
    BEGIN ALTER TABLE dbo.pipeline_stages ADD description NVARCHAR(500) NULL END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.pipeline_stages') AND name = 'updatedAt')
    BEGIN ALTER TABLE dbo.pipeline_stages ADD updatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME() END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.pipeline_stages') AND name = 'UQ_PipelineStages_TenantName')
      ALTER TABLE dbo.pipeline_stages ADD CONSTRAINT UQ_PipelineStages_TenantName UNIQUE (tenantId, name)
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.pipeline_stages') AND name = 'IX_PipelineStages_Tenant')
      CREATE INDEX IX_PipelineStages_Tenant ON dbo.pipeline_stages(tenantId, sortOrder)
  `);
  // Seed six default pipeline stages for the default tenant — only when table is empty.
  // isDefault=1 for "Lead" to mark the entry stage for new conversations.
  await pool.request().query(`
    IF (SELECT COUNT(1) FROM dbo.pipeline_stages WHERE tenantId = 'default') = 0
    BEGIN
      INSERT INTO dbo.pipeline_stages (tenantId, name, color, sortOrder, isDefault) VALUES
        ('default', 'Lead',        '#3B82F6', 0, 1),
        ('default', 'Calificado',  '#8B5CF6', 1, 0),
        ('default', 'Propuesta',   '#F59E0B', 2, 0),
        ('default', 'Negociación', '#EF4444', 3, 0),
        ('default', 'Ganado',      '#10B981', 4, 0),
        ('default', 'Perdido',     '#6B7280', 5, 0)
    END
  `);
}

// contact_pipeline: tracks which pipeline stage each contact is in.
// One contact can only be in one stage at a time per tenant.
// notes is optional context for why the contact was moved.
// movedAt records the UTC timestamp of the last stage assignment.
async function createContactPipelineTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[contact_pipeline]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[contact_pipeline] (
        id         NVARCHAR(36)  NOT NULL PRIMARY KEY,
        tenantId   NVARCHAR(50)  NOT NULL,
        contactId  NVARCHAR(50)  NOT NULL,
        stageId    NVARCHAR(36)  NOT NULL,
        notes      NVARCHAR(MAX) NULL,
        movedAt    DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_ContactPipeline_Tenants FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id),
        CONSTRAINT FK_ContactPipeline_Contacts FOREIGN KEY (contactId) REFERENCES dbo.contacts(id),
        CONSTRAINT FK_ContactPipeline_Stages FOREIGN KEY (stageId) REFERENCES dbo.pipeline_stages(id),
        CONSTRAINT UQ_ContactPipeline_Contact UNIQUE (tenantId, contactId)
      )
    END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.contact_pipeline') AND name = 'IX_ContactPipeline_Stage')
      CREATE INDEX IX_ContactPipeline_Stage ON dbo.contact_pipeline(tenantId, stageId)
  `);
}

// conversation_comments: internal agent notes on a conversation.
// Not visible to the end customer — these are team collaboration messages.
// mentions stores a JSON array of userId strings (e.g. ["uuid-1", "uuid-2"]).
// IX_ConvComments_Conversation covers the primary read path: all comments for a conversation.
// Phase 6D — FlowBuilder: stepsMetadata column on workflows table.
// Stores the serialized steps array from the visual builder for round-trip reconstruction.
// NULL means the workflow was created before the FlowBuilder feature existed.
async function migrateWorkflowsStepsMetadata(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.workflows') AND name = 'stepsMetadata')
      ALTER TABLE dbo.workflows ADD stepsMetadata NVARCHAR(MAX) NULL
  `);
}

// Phase 6D — Email channel: SMTP outbound + IMAP inbound config per tenant.
// smtpPass and imapPass are sensitive — never returned in API responses (filtered by emailService).
// UNIQUE on tenantId: exactly one email config per tenant.
async function createEmailConfigsTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[email_configs]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[email_configs] (
        id         NVARCHAR(36)  NOT NULL PRIMARY KEY,
        tenantId   NVARCHAR(50)  NOT NULL UNIQUE,
        smtpHost   NVARCHAR(200) NULL,
        smtpPort   INT           NOT NULL DEFAULT 587,
        smtpUser   NVARCHAR(200) NULL,
        smtpPass   NVARCHAR(MAX) NULL,
        imapHost   NVARCHAR(200) NULL,
        imapPort   INT           NOT NULL DEFAULT 993,
        imapUser   NVARCHAR(200) NULL,
        imapPass   NVARCHAR(MAX) NULL,
        fromName   NVARCHAR(200) NULL,
        fromEmail  NVARCHAR(200) NULL,
        isActive   BIT           NOT NULL DEFAULT 1,
        createdAt  DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
        updatedAt  DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME()
      )
    END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.email_configs') AND name = 'IX_EmailConfigs_Tenant')
      CREATE UNIQUE INDEX IX_EmailConfigs_Tenant ON dbo.email_configs(tenantId)
  `);
}

async function createConversationCommentsTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[conversation_comments]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[conversation_comments] (
        id             NVARCHAR(36)  NOT NULL PRIMARY KEY,
        tenantId       NVARCHAR(50)  NOT NULL,
        conversationId NVARCHAR(36)  NOT NULL,
        authorId       NVARCHAR(36)  NOT NULL,
        content        NVARCHAR(MAX) NOT NULL,
        mentions       NVARCHAR(MAX) NULL,
        createdAt      DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
        updatedAt      DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_ConvComments_Tenants FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id)
      )
    END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.conversation_comments') AND name = 'IX_ConvComments_Conversation')
      CREATE INDEX IX_ConvComments_Conversation ON dbo.conversation_comments(tenantId, conversationId, createdAt)
  `);
}

// push_subscriptions: stores Web Push API subscriptions per user per browser/device.
// One user can have multiple subscriptions (phone, tablet, desktop).
// endpoint is the browser-generated push URL — unique per subscription.
// p256dhKey and authKey are the encryption keys returned by the browser's
// PushSubscription.toJSON().keys object; required by the web-push library to encrypt payloads.
// userAgent is stored for debugging / device identification only — never exposed in responses.
async function createPushSubscriptionsTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[push_subscriptions]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[push_subscriptions] (
        id        NVARCHAR(36)  NOT NULL PRIMARY KEY,
        tenantId  NVARCHAR(50)  NOT NULL,
        userId    NVARCHAR(36)  NOT NULL,
        endpoint  NVARCHAR(MAX) NOT NULL,
        p256dhKey NVARCHAR(MAX) NOT NULL,
        authKey   NVARCHAR(MAX) NOT NULL,
        userAgent NVARCHAR(500) NULL,
        createdAt DATETIME2     DEFAULT SYSUTCDATETIME()
      )
    END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.push_subscriptions') AND name = 'IX_PushSubscriptions_User')
      CREATE INDEX IX_PushSubscriptions_User ON dbo.push_subscriptions(tenantId, userId)
  `);
}

// migrateConversationsPipelineStageId: adds the pipelineStageId column to
// conversations so that each conversation can be placed in a pipeline stage.
// NULL is intentional — existing rows have no stage yet; the UI defaults to
// the isDefault stage when pipelineStageId is NULL.
// FK is logical, not implemented as a constraint: backfilling all existing rows
// before adding a FK constraint is too risky in a production migration.
// Relationship: conversations.pipelineStageId → pipeline_stages.id (logical only).
async function migrateConversationsPipelineStageId(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.conversations') AND name = 'pipelineStageId')
      ALTER TABLE dbo.conversations ADD pipelineStageId NVARCHAR(36) NULL
  `);
}

// Phase 6C — AI Conversation Summary: adds aiSummary column to conversations.
// Generated fire-and-forget when a conversation is closed (status = 'closed').
// NULL means no summary has been generated yet (AI disabled, or conversation not yet closed).
async function migrateConversationsAiSummary(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='conversations' AND COLUMN_NAME='aiSummary')
      ALTER TABLE dbo.conversations ADD aiSummary NVARCHAR(MAX) NULL
  `);
}

// BILLING-PAGOS-01: Stripe customer and subscription ID columns on tenants.
// stripeCustomerId: Stripe's cus_xxx identifier — used to create checkout sessions without
//   re-creating the customer on every purchase. Avoids duplicate customer records in Stripe.
// stripeSubscriptionId: Stripe's sub_xxx identifier — set after checkout.session.completed.
// Both are nullable: rows created before Stripe integration have neither value populated.
async function migrateTenantStripeColumns(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='tenants' AND COLUMN_NAME='stripeCustomerId')
      ALTER TABLE dbo.tenants ADD stripeCustomerId NVARCHAR(200) NULL
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='tenants' AND COLUMN_NAME='stripeSubscriptionId')
      ALTER TABLE dbo.tenants ADD stripeSubscriptionId NVARCHAR(200) NULL
  `);
}

// BILLING-PAGOS-02: Wompi payment reference columns on tenants.
// wompiReference: unique reference sent with each payment link; returned in webhook events
//   so the handler can match the event back to the correct tenant.
// wompiTransactionId: Wompi's transaction ID received in transaction.updated APPROVED events;
//   stored for audit and dispute resolution only — never returned in API responses.
// Both are nullable: only populated after a Wompi payment is initiated or completed.
async function migrateTenantWompiColumns(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='tenants' AND COLUMN_NAME='wompiReference')
      ALTER TABLE dbo.tenants ADD wompiReference NVARCHAR(200) NULL
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='tenants' AND COLUMN_NAME='wompiTransactionId')
      ALTER TABLE dbo.tenants ADD wompiTransactionId NVARCHAR(200) NULL
  `);
}

// DB-01: composite index for findOpenConversationByParticipant — eliminates full
// scan on conversations when looking up an open conversation by channel participant.
// Column order matches the WHERE clause: tenantId → channel → participantId → status.
//
// DB-02: filtered index on users(refreshToken) — eliminates full scan on every
// refresh-token lookup. WHERE refreshToken IS NOT NULL keeps index compact by
// excluding rows that have never been issued a refresh token.
//
// DB-04 (two indexes): assignedToMember covers Inbox queries that filter by agent
// assignment; pipelineStageId covers the deleteStage cascade check that finds all
// conversations in a stage before reassigning them.
//
// All four indexes are created idempotently — safe to run on every server start.
async function migratePerformanceIndexes(pool) {
  // DB-01
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Conversations_ParticipantChannel'
                  AND object_id = OBJECT_ID('dbo.conversations'))
      CREATE INDEX IX_Conversations_ParticipantChannel
        ON dbo.conversations(tenantId, channel, participantId, status)
  `);
  // DB-02
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Users_RefreshToken'
                  AND object_id = OBJECT_ID('dbo.users'))
      CREATE INDEX IX_Users_RefreshToken ON dbo.users(refreshToken)
      WHERE refreshToken IS NOT NULL
  `);
  // DB-04 (a): Inbox filter by assigned agent member
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Conversations_AssignedToMember'
                  AND object_id = OBJECT_ID('dbo.conversations'))
      CREATE INDEX IX_Conversations_AssignedToMember ON dbo.conversations(assignedToMember)
  `);
  // DB-04 (b): deleteStage / Kanban filter by pipeline stage
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Conversations_PipelineStageId'
                  AND object_id = OBJECT_ID('dbo.conversations'))
      CREATE INDEX IX_Conversations_PipelineStageId ON dbo.conversations(pipelineStageId)
  `);
}

// Phase 5 — Multi-tenant: performance indexes for channel and member lookups.
// All indexes are created idempotently using IF NOT EXISTS guards.
//
// DB-MEDIO-05: IX_Contacts_Tenant (tenantId, status, createdAt) is redundant with
// IX_Contacts_Tenant_Status_Created (same columns, filtered WHERE deletedAt IS NULL).
// Removed to eliminate duplicate write overhead on every INSERT/UPDATE of contacts.
//
// DB-MEDIO-06: Added IX_Messages_Conversation for queries that filter only by
// conversationId (e.g. Socket.IO room message load without tenantId context).
async function migrateTenantPhase5Indexes(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_WhatsappChannels_Tenant'
                  AND object_id = OBJECT_ID('dbo.whatsapp_channels'))
      CREATE INDEX IX_WhatsappChannels_Tenant ON dbo.whatsapp_channels(tenantId)
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_TelegramChannels_Tenant'
                  AND object_id = OBJECT_ID('dbo.telegram_channels'))
      CREATE INDEX IX_TelegramChannels_Tenant ON dbo.telegram_channels(tenantId)
  `);
  // Drop redundant IX_Contacts_Tenant — covered by IX_Contacts_Tenant_Status_Created.
  // The DROP is safe to run multiple times; the IF EXISTS guard prevents errors.
  await pool.request().query(`
    IF EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Contacts_Tenant'
              AND object_id = OBJECT_ID('dbo.contacts'))
      DROP INDEX IX_Contacts_Tenant ON dbo.contacts
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_TenantMembers_User'
                  AND object_id = OBJECT_ID('dbo.tenant_members'))
      CREATE INDEX IX_TenantMembers_User ON dbo.tenant_members(userId, isActive)
  `);
  // DB-MEDIO-06: compound index optimised for conversationId-only lookups.
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Messages_Conversation'
                  AND object_id = OBJECT_ID('dbo.messages'))
      CREATE INDEX IX_Messages_Conversation ON dbo.messages(conversationId, createdAt)
  `);
  // AUD-07: IX_Conversations_Participant is a duplicate of IX_Conversations_ParticipantChannel
  // (same columns, same table — added in migratePerformanceIndexes).
  // Drop the duplicate to eliminate double write overhead on every INSERT/UPDATE in conversations.
  await pool.request().query(`
    IF EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Conversations_Participant'
              AND object_id = OBJECT_ID('dbo.conversations'))
      DROP INDEX IX_Conversations_Participant ON dbo.conversations
  `);
  // DB-BAJO-01(a) / DB-01: unique filtered index on users(email).
  // The WHERE clause is mandatory because email is nullable — SQL Server only allows
  // one NULL per column in a non-filtered UNIQUE index, which would prevent creating
  // users without an email address. The filter excludes NULLs so multiple NULL rows
  // are allowed while still enforcing uniqueness among rows that have an email.
  //
  // Migration strategy (idempotent, safe for production):
  //   1. Index exists WITHOUT filter (has_filter = 0) → DROP + recreate with filter.
  //   2. Index does not exist → CREATE with filter.
  //   3. Index already exists WITH filter (has_filter = 1) → no-op.
  await pool.request().query(`
    IF EXISTS (
      SELECT * FROM sys.indexes
      WHERE name = 'IX_Users_Email'
        AND object_id = OBJECT_ID('dbo.users')
        AND has_filter = 0
    )
      DROP INDEX IX_Users_Email ON dbo.users
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Users_Email'
                  AND object_id = OBJECT_ID('dbo.users'))
      CREATE UNIQUE INDEX IX_Users_Email ON dbo.users(email) WHERE email IS NOT NULL
  `);
  // DB-BAJO-01(b): index on conversation_tags(tagId) covers queries that filter
  // by tag alone (e.g. "all conversations with this tag") — the existing UNIQUE
  // composite (conversationId, tagId) does not cover this access pattern.
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name='IX_ConvTags_TagId'
                  AND object_id=OBJECT_ID('dbo.conversation_tags'))
      CREATE INDEX IX_ConvTags_TagId ON dbo.conversation_tags(tagId)
  `);
  // slaBreachChecker runs hourly and scans all open tickets to mark SLA violations.
  // Without this index the job does a full table scan on every execution; with it,
  // the engine seeks directly to rows where slaDeadline has passed and status is
  // still open. INCLUDE columns avoid a key-lookup to satisfy the SELECT list.
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_PqrTickets_SlaDeadline'
                  AND object_id = OBJECT_ID('dbo.pqr_tickets'))
      CREATE INDEX IX_PqrTickets_SlaDeadline ON dbo.pqr_tickets(slaDeadline, status, slaBreached)
      INCLUDE (id, tenantId, radicado, subject)
  `);
  // Covers admin queries that list internal notes scoped to a tenant ordered by time,
  // e.g. audit dashboards or per-tenant note exports.
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_PqrNotes_Tenant'
                  AND object_id = OBJECT_ID('dbo.pqr_notes'))
      CREATE INDEX IX_PqrNotes_Tenant ON dbo.pqr_notes(tenantId, createdAt)
  `);
  // Covers the invitation lookup used during acceptance: find pending invitations
  // by tenant + email filtered on acceptedAt IS NULL. Also speeds up duplicate
  // invitation checks before issuing a new invite to the same address.
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_TenantInvitations_Email'
                  AND object_id = OBJECT_ID('dbo.tenant_invitations'))
      CREATE INDEX IX_TenantInvitations_Email ON dbo.tenant_invitations(tenantId, email, acceptedAt)
  `);
  // Covers the roles list endpoint which filters by tenant and separates system
  // roles from custom ones (isSystem). Without this, every role list request
  // scans all roles across all tenants.
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Roles_Tenant'
                  AND object_id = OBJECT_ID('dbo.roles'))
      CREATE INDEX IX_Roles_Tenant ON dbo.roles(tenantId, isSystem)
  `);
}

// Phase 6D — Anti-spam: opt-out registry per tenant.
// Contacts that have opted out of campaign messages are stored here.
// UQ_campaign_optouts_tenant_phone prevents duplicate opt-outs for the same
// (tenantId, phone) pair — idempotent opt-out registrations are safe to call
// multiple times without creating duplicate rows.
// optedOutAt uses SYSUTCDATETIME() for consistency with all other tables.
async function createCampaignOptoutsTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'campaign_optouts')
    BEGIN
      CREATE TABLE dbo.campaign_optouts (
        id         NVARCHAR(50)  NOT NULL,
        tenantId   NVARCHAR(50)  NOT NULL,
        phone      NVARCHAR(50)  NOT NULL,
        optedOutAt DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
        reason     NVARCHAR(200) NULL,
        CONSTRAINT PK_campaign_optouts             PRIMARY KEY (id),
        CONSTRAINT UQ_campaign_optouts_tenant_phone UNIQUE (tenantId, phone)
      )
    END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.campaign_optouts') AND name = 'IX_CampaignOptouts_Tenant')
      CREATE INDEX IX_CampaignOptouts_Tenant ON dbo.campaign_optouts(tenantId, optedOutAt)
  `);
}

// Phase 6D — Anti-spam: new rate-limit and health-signal columns on campaigns.
// hourlyRateLimit: maximum messages per hour the sender is allowed to dispatch.
//   Default 1000 matches Meta's recommended sustained throughput for Tier 1 accounts.
// blockRate: float (0.0–1.0) snapshot of the block/report ratio at send time.
//   Updated by the monitoring job; triggers an alert when it exceeds a threshold.
// templateName: optional HSM template name used for the campaign message.
//   Required when sending via Meta's template API (outside the 24-hour window).
async function migrateCampaignsAntiSpam(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='campaigns' AND COLUMN_NAME='hourlyRateLimit')
      ALTER TABLE dbo.campaigns ADD hourlyRateLimit INT DEFAULT 1000
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='campaigns' AND COLUMN_NAME='blockRate')
      ALTER TABLE dbo.campaigns ADD blockRate FLOAT DEFAULT 0
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='campaigns' AND COLUMN_NAME='templateName')
      ALTER TABLE dbo.campaigns ADD templateName NVARCHAR(200) NULL
  `);
}

// Phase 6D — Anti-spam: opt-out flag on individual campaign recipients.
// isOptedOut=1 means the contact requested to stop receiving campaign messages
// before this send was dispatched. The sendCampaign() loop skips opted-out
// recipients without consuming a WhatsApp message credit.
async function migrateCampaignRecipientsOptOut(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='campaign_recipients' AND COLUMN_NAME='isOptedOut')
      ALTER TABLE dbo.campaign_recipients ADD isOptedOut BIT DEFAULT 0
  `);
}

// Phase 6D — Campañas masivas de WhatsApp.
// campaigns: one row per broadcast campaign; status drives the state machine:
//   draft → sending → completed | failed.
// recipientCount is set when recipients are added; sentCount/failedCount are
// incremented atomically by sendCampaign() as each message resolves.
async function createCampaignsTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[campaigns]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[campaigns] (
        id             NVARCHAR(36)  NOT NULL PRIMARY KEY,
        tenantId       NVARCHAR(50)  NOT NULL,
        name           NVARCHAR(300) NOT NULL,
        message        NVARCHAR(MAX) NOT NULL,
        channel        NVARCHAR(50)  NOT NULL DEFAULT 'whatsapp',
        status         NVARCHAR(50)  NOT NULL DEFAULT 'draft',
        scheduledAt    DATETIME2     NULL,
        sentAt         DATETIME2     NULL,
        recipientCount INT           NOT NULL DEFAULT 0,
        sentCount      INT           NOT NULL DEFAULT 0,
        failedCount    INT           NOT NULL DEFAULT 0,
        createdAt      DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_Campaigns_Tenants FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id)
      )
    END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.campaigns') AND name = 'IX_Campaigns_Tenant_Status')
      CREATE INDEX IX_Campaigns_Tenant_Status ON dbo.campaigns(tenantId, status, createdAt)
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.campaigns') AND name = 'cancelRequested')
      ALTER TABLE dbo.campaigns ADD cancelRequested BIT NOT NULL DEFAULT 0
  `);
}

// failed_jobs: dead-letter store for BullMQ jobs that exhaust all retries.
// rawPayload enables manual replay. Keyed by BullMQ job ID (string, up to 50 chars).
async function createFailedJobsTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[failed_jobs]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[failed_jobs] (
        id           NVARCHAR(50)           NOT NULL PRIMARY KEY,
        queueName    NVARCHAR(100)          NOT NULL,
        jobName      NVARCHAR(200)          NOT NULL,
        rawPayload   NVARCHAR(MAX)          NOT NULL,
        errorMessage NVARCHAR(1000)         NOT NULL,
        attempts     INT                    NOT NULL DEFAULT 0,
        createdAt    DATETIME2              NOT NULL DEFAULT SYSUTCDATETIME()
      )
    END
  `);
}

// campaign_recipients: one row per contact per campaign.
// status: 'pending' → 'sent' | 'failed'.
// error stores the API error message when status = 'failed'.
// IX_CampaignRecipients_Campaign covers the primary read path: all recipients for a campaign.
async function createCampaignRecipientsTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[campaign_recipients]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[campaign_recipients] (
        id         NVARCHAR(36)  NOT NULL PRIMARY KEY,
        campaignId NVARCHAR(36)  NOT NULL,
        contactId  NVARCHAR(36)  NOT NULL,
        phone      NVARCHAR(50)  NULL,
        status     NVARCHAR(50)  NOT NULL DEFAULT 'pending',
        sentAt     DATETIME2     NULL,
        error      NVARCHAR(500) NULL,
        CONSTRAINT FK_CampaignRecipients_Campaigns FOREIGN KEY (campaignId) REFERENCES dbo.campaigns(id) ON DELETE CASCADE
      )
    END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.campaign_recipients') AND name = 'IX_CampaignRecipients_Campaign')
      CREATE INDEX IX_CampaignRecipients_Campaign ON dbo.campaign_recipients(campaignId, status)
  `);
}

// ---------------------------------------------------------------------------
// Phase 6E — Competitive parity: COMP-02, COMP-03, COMP-05
// ---------------------------------------------------------------------------

// COMP-02: kb_website_sources — configuration/"parent job" for a website crawl.
// One row per crawl job the tenant configured; N crawled pages are stored as
// individual dbo.kb_documents rows (sourceType = 'website') linked back to this
// row via kb_documents.websiteSourceId (see migrateKbDocumentsWebsiteSource below).
// jobId references the ephemeral jobId issued by jobQueue.js — not a real FK,
// jobs are not persisted once finished.
// No FK constraints to kb_documents on purpose: cascade delete/resync is handled
// by the service in a transaction, same pattern as deleteDocumentAndChunksInDb.
async function createKbWebsiteSourcesTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[kb_website_sources]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[kb_website_sources] (
        id             NVARCHAR(36)   NOT NULL PRIMARY KEY,
        tenantId       NVARCHAR(50)   NOT NULL,
        sourceUrl      NVARCHAR(MAX)  NOT NULL,
        maxDepth       INT            NOT NULL DEFAULT 3,
        includeGlobs   NVARCHAR(MAX)  NULL,
        excludeGlobs   NVARCHAR(MAX)  NULL,
        resyncSchedule NVARCHAR(20)   NOT NULL DEFAULT 'never',
                                      -- 'never' | 'daily' | 'weekly'
        status         NVARCHAR(20)   NOT NULL DEFAULT 'pending',
                                      -- 'pending' | 'in_progress' | 'completed' | 'failed'
        jobId          NVARCHAR(50)   NULL,
        lastError      NVARCHAR(MAX)  NULL,
        lastSyncedAt   DATETIME2      NULL,
        pagesIndexed   INT            NOT NULL DEFAULT 0,
        createdAt      DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME(),
        updatedAt      DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME()
      )
    END
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.kb_website_sources') AND name = 'IX_KbWebsiteSources_Tenant')
      CREATE INDEX IX_KbWebsiteSources_Tenant ON dbo.kb_website_sources(tenantId, status)
  `);
}

// COMP-02: links each crawled page (dbo.kb_documents row) back to the
// kb_website_sources job that created it. NULL for documents ingested via
// sourceType 'text' | 'url' | 'pdf'. sourceType now also accepts 'website'
// for individually crawled pages (enum enforced in the controller, not here —
// same convention as every other enum column in this project).
// No FK constraint on purpose (see createKbWebsiteSourcesTable comment above) —
// the service manages cascade delete/resync manually in a transaction.
async function migrateKbDocumentsWebsiteSource(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.kb_documents') AND name = 'websiteSourceId')
      ALTER TABLE dbo.kb_documents ADD websiteSourceId NVARCHAR(36) NULL
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.kb_documents') AND name = 'IX_KbDocuments_WebsiteSource')
      CREATE INDEX IX_KbDocuments_WebsiteSource ON dbo.kb_documents(websiteSourceId)
  `);
}

// COMP-03: "AI Suggestions — Persona + fallback a conocimiento general".
// aiPersona: free-text brand voice, prepended to systemPrompt by the AI service.
// allowGeneralKnowledge: 1 (default) keeps today's behaviour (model may answer
// from general knowledge); 0 restricts replies to knowledge_base / kb_documents content only.
// useQuickRepliesAsSource: 0 (default) — when 1, quick_replies content is also
// injected as retrievable context alongside the knowledge base.
async function migrateAiConfigsPersonaAndKnowledge(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.ai_configs') AND name = 'aiPersona')
      ALTER TABLE dbo.ai_configs ADD aiPersona NVARCHAR(2000) NULL
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.ai_configs') AND name = 'allowGeneralKnowledge')
      ALTER TABLE dbo.ai_configs ADD allowGeneralKnowledge BIT NOT NULL DEFAULT 1
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.ai_configs') AND name = 'useQuickRepliesAsSource')
      ALTER TABLE dbo.ai_configs ADD useQuickRepliesAsSource BIT NOT NULL DEFAULT 0
  `);
}

// COMP-05: "Asignación — nuevas estrategias de ruteo".
// assignmentStrategy is orthogonal to tenant_assignment_config.assignmentMode:
// assignmentMode decides WHETHER a conversation is auto-assigned (manual vs
// automatic); assignmentStrategy decides HOW the agent is picked when
// assignmentMode = 'automatic'. Default 'load_based' preserves current behaviour
// (least-busy agent — see agent_capacity.activeConversations).
// roundRobinLastMemberId: pointer to the last tenant_members.id assigned by the
// 'round_robin' strategy, so the next pick continues where it left off.
// newCustomerTeamMemberIds / returningCustomerTeamMemberIds: JSON arrays of
// tenant_members.id used by the 'customer_type' strategy — see
// migrateContactsLanguage / contacts.status below for how "new" vs "returning"
// is determined (status lifecycle + prior conversation history, service-layer logic).
async function migrateTenantAssignmentConfigStrategy(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.tenant_assignment_config') AND name = 'assignmentStrategy')
      ALTER TABLE dbo.tenant_assignment_config ADD assignmentStrategy NVARCHAR(20) NOT NULL DEFAULT 'load_based'
        -- 'load_based' | 'round_robin' | 'shift_based' | 'customer_type' | 'language_based'
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.tenant_assignment_config') AND name = 'roundRobinLastMemberId')
      ALTER TABLE dbo.tenant_assignment_config ADD roundRobinLastMemberId NVARCHAR(50) NULL
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.tenant_assignment_config') AND name = 'newCustomerTeamMemberIds')
      ALTER TABLE dbo.tenant_assignment_config ADD newCustomerTeamMemberIds NVARCHAR(MAX) NULL
  `);
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.tenant_assignment_config') AND name = 'returningCustomerTeamMemberIds')
      ALTER TABLE dbo.tenant_assignment_config ADD returningCustomerTeamMemberIds NVARCHAR(MAX) NULL
  `);
}

// COMP-05: agent profile field consumed by the 'language_based' assignment
// strategy. JSON array of ISO 639-1 codes the agent can attend in, e.g. ["es","en"].
// NULL = no language restriction configured for this member.
async function migrateTenantMembersLanguages(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.tenant_members') AND name = 'languages')
      ALTER TABLE dbo.tenant_members ADD languages NVARCHAR(MAX) NULL
  `);
}

// COMP-05: contact's detected/declared language (e.g. 'es', 'en', 'pt'), matched
// against tenant_members.languages by the 'language_based' assignment strategy.
// No prior column covered this on dbo.contacts.
// Existing contacts.status values (unchanged by this migration, documented here
// for the 'customer_type' strategy that reads them): 'lead' | 'customer' |
// 'churned' | 'blocked' (default 'lead' — see docs/architecture/CRM_CONTACT_MODEL.md).
// "New" vs "returning" customer for 'customer_type' is NOT derived from status
// alone — the service layer combines it with prior conversation history
// (conversations.primaryContactId) to tell a first-time contact from a repeat one.
async function migrateContactsLanguage(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.contacts') AND name = 'language')
      ALTER TABLE dbo.contacts ADD language NVARCHAR(10) NULL
  `);
}

// DB-BALA-01: one-time idempotent backfill — migrate legacy channel identity
// columns (contacts.channel + contacts.channelUserId) into the contact_channels
// table introduced in Phase 4.  Rows that already have a matching entry in
// contact_channels are excluded by the NOT EXISTS guard, so re-running this
// function on subsequent startups is always safe.
// Wrapped in try/catch so a stale schema (contact_channels not yet created in
// a very old environment) does not prevent the rest of initDb from completing.
async function backfillContactChannels(pool) {
  try {
    await pool.request().query(`
      INSERT INTO dbo.contact_channels
        (id, contactId, tenantId, channel, channelUserId, isPrimary, isActive, firstContactAt, lastContactAt, createdAt)
      SELECT
        NEWID(),
        c.id,
        c.tenantId,
        c.channel,
        c.channelUserId,
        1,
        1,
        ISNULL(c.createdAt, SYSUTCDATETIME()),
        ISNULL(c.createdAt, SYSUTCDATETIME()),
        SYSUTCDATETIME()
      FROM dbo.contacts c
      WHERE c.channel IS NOT NULL
        AND c.channelUserId IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM dbo.contact_channels cc
          WHERE cc.contactId      = c.id
            AND cc.channel        = c.channel
            AND cc.channelUserId  = c.channelUserId
        )
    `);
  } catch (err) {
    console.warn('DB-BALA-01 backfill skipped (non-fatal):', err.message);
  }
}

async function initDb() {
  try {
    await createDatabaseIfNotExists();
    const pool = await connect();

    await createTenantsTable(pool);
    await createUsersTable(pool);
    await migrateUsersTable(pool);
    await createAgentsTable(pool);
    await createTenantMembersTable(pool);
    await createConversationsTable(pool);
    await createMessagesTable(pool);
    await migrateConversationsCore(pool);
    await migrateConversationsAudit(pool);
    await migrateConversationsAssignedMember(pool);
    await migrateMessagesCore(pool);
    await migrateMessagesMedia(pool);
    await migrateMessagesExternalId(pool);
    await migrateMessagesRawPayload(pool);
    await createWhatsAppChannelsTable(pool);
    await createTelegramChannelsTable(pool);
    await migrateWhatsAppAppSecret(pool);
    await migrateChannelTenantId(pool);
    await migrateChannelStatusColumns(pool);
    await createContactsTable(pool);
    await migrateContactsChannels(pool);
    await migrateContactsCRM(pool);
    await migrateContactsChannelIdentity(pool);
    await createNotificationPrefsTable(pool);
    await createConversationAuditTable(pool);
    await createRolesTable(pool);
    await createTenantInvitationsTable(pool);
    await createApiTokensTable(pool);
    await migrateApiTokensPermissions(pool);

    // Phase 3 — AI & Automation
    await createAiConfigsTable(pool);
    await migrateAiConfigsCustomApiKey(pool);
    await createAiInteractionsTable(pool);
    await createWorkflowsTable(pool);
    await createKnowledgeBaseTable(pool);

    // Phase 6B — IA Entrenable: AI agents + document-based KB with chunking
    await createAiAgentsTable(pool);
    await migrateAiAgentsUpdatedAt(pool);
    // COMP-01: AI Agent structured actions — depends on ai_agents (FK), must run after it
    await createAiAgentActionsTable(pool);
    await createKbDocumentsTable(pool);
    await createDocumentChunksTable(pool);

    // Phase 4 — CRM Avanzado
    // Step 1: extend contacts schema with new CRM columns and indexes
    await migrateContactsCrm360(pool);
    // Step 2: new tables that depend on contacts and tenants
    await createTagsTable(pool);
    await createConversationTagsTable(pool);
    await createPqrTicketsTable(pool);
    await createPqrNotesTable(pool);
    await createContactChannelsTable(pool);
    await createContactCustomFieldDefinitionsTable(pool);
    // Step 3: assignment engine tables (depend on tenant_members and tenants)
    await createAgentCapacityTable(pool);
    await createTenantAssignmentConfigTable(pool);

    // Phase 5 — Multi-tenant core
    await createBillingEventsTable(pool);
    await migrateTenantTrialColumns(pool);
    await migrateTenantLimits(pool);
    await migrateTenantPhase5Indexes(pool);
    await createNotificationsTable(pool);

    // Phase 6A — Sprint 3: UX features (quick replies + conversation statuses)
    await createQuickRepliesTable(pool);
    await createConversationStatusesTable(pool);
    await migrateConversationsStatusId(pool);

    // Sprint 6 — Pipeline de ventas
    await createPipelineStagesTable(pool);
    await migrateConversationsPipelineStageId(pool);

    // DB-01 / DB-02 / DB-04 — performance indexes for participant lookup,
    // refresh-token lookup, Inbox assignment filter and pipeline stage filter.
    await migratePerformanceIndexes(pool);

    // Instagram DM channel
    await createInstagramChannelsTable(pool);

    // Facebook Messenger channel
    await createFacebookChannelsTable(pool);

    // INFRA-NOTIF-01 — Web Push subscriptions
    await createPushSubscriptionsTable(pool);

    // Phase 6C — AI Conversation Summary
    await migrateConversationsAiSummary(pool);

    // BILLING-PAGOS-01/02: Stripe and Wompi payment columns on tenants
    await migrateTenantStripeColumns(pool);
    await migrateTenantWompiColumns(pool);

    // Phase 6D — Campañas masivas de WhatsApp
    await createCampaignsTable(pool);
    await createCampaignRecipientsTable(pool);
    await createFailedJobsTable(pool);

    // Phase 6D — Anti-spam: opt-out registry + rate-limit/health columns
    await createCampaignOptoutsTable(pool);
    await migrateCampaignsAntiSpam(pool);
    await migrateCampaignRecipientsOptOut(pool);

    // Phase 6C — Pipeline de contactos (contact_pipeline) y comentarios internos
    // contact_pipeline depends on pipeline_stages (created in Sprint 6) and contacts.
    await createContactPipelineTable(pool);
    // conversation_comments depends on tenants; conversations FK is logical only
    // (no constraint added here to avoid backfill risk on existing rows).
    await createConversationCommentsTable(pool);

    // Phase 6D — Email channel config (SMTP + IMAP per tenant)
    await createEmailConfigsTable(pool);

    // Phase 6D — FlowBuilder: stepsMetadata column on workflows for round-trip
    // reconstruction of the visual builder state. NULL = predates FlowBuilder.
    await migrateWorkflowsStepsMetadata(pool);

    // Phase 6E — Competitive parity: COMP-02 (website crawler KB), COMP-03
    // (AI persona + general-knowledge fallback), COMP-05 (assignment strategies)
    await createKbWebsiteSourcesTable(pool);
    await migrateKbDocumentsWebsiteSource(pool);
    await migrateAiConfigsPersonaAndKnowledge(pool);
    await migrateTenantAssignmentConfigStrategy(pool);
    await migrateTenantMembersLanguages(pool);
    await migrateContactsLanguage(pool);

    // DB-BALA-01: backfill legacy contacts.channel/channelUserId into contact_channels.
    // Must run after both contacts and contact_channels tables exist, but BEFORE
    // runMigrations() so that migration 002 can safely drop the source columns.
    await backfillContactChannels(pool);

    // Run versioned migrations after all baseline tables exist and data has been backfilled.
    await runMigrations();

    // INFRA-SEARCH-01: initialize Meilisearch indexes (non-fatal — no-op when MEILISEARCH_URL is not set).
    try {
      await initSearchIndexes();
    } catch (searchErr) {
      console.warn('initDb: Meilisearch index init failed (non-fatal):', searchErr.message);
    }

    console.warn('\n✓ SQL Server: base de datos y tablas inicializadas correctamente');
    return true;
  } catch (err) {
    console.error('✗ SQL Server: error al inicializar:', err.message || err);
    return false;
  }
}

if (require.main === module) {
  initDb().then(ok => process.exit(ok ? 0 : 1));
}

module.exports = { initDb };
