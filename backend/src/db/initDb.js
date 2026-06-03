const { connect, mssql, config } = require('./sqlServer');
const { runMigrations } = require('./migrationRunner');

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
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.contacts') AND name = 'UQ_Contacts_ChannelIdentity')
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

// ---------------------------------------------------------------------------
// Phase 3 — AI & Automation tables
// ---------------------------------------------------------------------------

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

    // Phase 3 — AI & Automation
    await createAiConfigsTable(pool);
    await createAiInteractionsTable(pool);
    await createWorkflowsTable(pool);
    await createKnowledgeBaseTable(pool);

    // Run versioned migrations after all baseline tables exist
    await runMigrations();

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
