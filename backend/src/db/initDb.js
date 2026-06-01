const { connect, mssql, config } = require('./sqlServer');

async function createDatabaseIfNotExists() {
  try {
    // Connect to master database first (to create connex_dev if needed)
    const masterConfig = { ...config, database: 'master' };
    const masterPool = await mssql.connect(masterConfig);
    const dbName = process.env.MSSQL_DATABASE || 'connex_dev';

    // Reject names with special characters to prevent SQL injection via bracket escaping
    const DB_NAME_PATTERN = /^[a-zA-Z0-9_]+$/;
    if (!DB_NAME_PATTERN.test(dbName)) {
      throw new Error(`Invalid MSSQL_DATABASE value: "${dbName}". Only alphanumeric characters and underscores are allowed.`);
    }

    // Parameterized query — prevents SQL injection via MSSQL_DATABASE env var
    const result = await masterPool.request()
      .input('dbName', mssql.NVarChar(128), dbName)
      .query('SELECT name FROM sys.databases WHERE name = @dbName');
    
    if (result.recordset.length === 0) {
      console.log(`Creating database: ${dbName}`);
      await masterPool.request().query(`CREATE DATABASE [${dbName}]`);
      console.log(`✓ Database ${dbName} created`);
    } else {
      console.log(`✓ Database ${dbName} already exists`);
    }
    
    await masterPool.close();
  } catch (err) {
    // If user doesn't have permission to create DB, continue (DB might already exist)
    console.warn(`Note: Database creation skipped (${err.message}). Continuing with table creation...`);
  }
}

async function initDb() {
  try {
    // First, create database if it doesn't exist
    await createDatabaseIfNotExists();
    
    const pool = await connect();

    // users table
    const createUsers = `
      IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[users]') AND type in (N'U'))
      BEGIN
        CREATE TABLE [dbo].[users] (
          id NVARCHAR(50) PRIMARY KEY,
          username NVARCHAR(100) NOT NULL UNIQUE,
          email NVARCHAR(100) NULL,
          passwordHash NVARCHAR(200) NOT NULL,
          role NVARCHAR(20) NOT NULL DEFAULT 'user',
          createdAt DATETIME2 DEFAULT SYSUTCDATETIME()
        )
      END
    `;

    // agents table (team members)
    const createAgents = `
      IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[agents]') AND type in (N'U'))
      BEGIN
        CREATE TABLE [dbo].[agents] (
          id NVARCHAR(50) PRIMARY KEY,
          name NVARCHAR(100) NOT NULL,
          email NVARCHAR(100) NULL,
          status NVARCHAR(20) DEFAULT 'available',
          createdAt DATETIME2 DEFAULT SYSUTCDATETIME()
        )
      END
    `;

    // conversations table
    const createConversations = `
      IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[conversations]') AND type in (N'U'))
      BEGIN
        CREATE TABLE [dbo].[conversations] (
          id NVARCHAR(50) PRIMARY KEY,
          name NVARCHAR(200) NULL,
          participantId NVARCHAR(100) NULL,
          channel NVARCHAR(50) NULL,
          lastMessage NVARCHAR(MAX) NULL,
          assignedTo NVARCHAR(50) NULL,
          status NVARCHAR(20) DEFAULT 'open',
          createdAt DATETIME2 DEFAULT SYSUTCDATETIME(),
          CONSTRAINT FK_Conversations_Agents FOREIGN KEY (assignedTo) REFERENCES dbo.agents(id)
        )
      END
    `;

    // messages table
    const createMessages = `
      IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[messages]') AND type in (N'U'))
      BEGIN
        CREATE TABLE [dbo].[messages] (
          id NVARCHAR(50) PRIMARY KEY,
          conversationId NVARCHAR(50) NOT NULL,
          senderId NVARCHAR(100) NULL,
          content NVARCHAR(MAX) NULL,
          createdAt DATETIME2 DEFAULT SYSUTCDATETIME(),
          CONSTRAINT FK_Messages_Conversations FOREIGN KEY (conversationId) REFERENCES dbo.conversations(id)
        )
      END
    `;

    await pool.request().query(createUsers);
    console.log('✓ Table [users] ready');

    // Add email column to users if it doesn't exist (migration for existing tables)
    const addUsersEmail = `
      IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.users') AND name = 'email')
      BEGIN
        ALTER TABLE dbo.users ADD email NVARCHAR(100) NULL
      END
    `;
    await pool.request().query(addUsersEmail);
    console.log('✓ Column [users.email] ready');

    // Add role column to users if it doesn't exist (migration for existing tables)
    const addUsersRole = `
      IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.users') AND name = 'role')
      BEGIN
        ALTER TABLE dbo.users ADD role NVARCHAR(20) NOT NULL DEFAULT 'user'
      END
    `;
    await pool.request().query(addUsersRole);
    console.log('✓ Column [users.role] ready');

    await pool.request().query(createAgents);
    console.log('✓ Table [agents] ready');

    await pool.request().query(createConversations);
    console.log('✓ Table [conversations] ready');

    await pool.request().query(createMessages);
    console.log('✓ Table [messages] ready');

    // whatsapp_channels table — one row per tenant (id = 'default' until multi-tenant)
    const createWhatsAppChannels = `
      IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[whatsapp_channels]') AND type = N'U')
      BEGIN
        CREATE TABLE [dbo].[whatsapp_channels] (
          id NVARCHAR(50) PRIMARY KEY,
          phoneNumberId NVARCHAR(200) NULL,
          businessAccountId NVARCHAR(200) NULL,
          accessToken NVARCHAR(500) NULL,
          verifyToken NVARCHAR(200) NULL,
          isConnected BIT DEFAULT 0,
          createdAt DATETIME2 DEFAULT SYSUTCDATETIME(),
          updatedAt DATETIME2 DEFAULT SYSUTCDATETIME()
        )
      END
    `;
    await pool.request().query(createWhatsAppChannels);
    console.log('✓ Table [whatsapp_channels] ready');

    // telegram_channels table — one row per tenant (id = 'default' until multi-tenant)
    const createTelegramChannels = `
      IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[telegram_channels]') AND type = N'U')
      BEGIN
        CREATE TABLE [dbo].[telegram_channels] (
          id           NVARCHAR(50)  PRIMARY KEY,
          botToken     NVARCHAR(500) NULL,
          botUsername  NVARCHAR(100) NULL,
          webhookUrl   NVARCHAR(500) NULL,
          secretToken  NVARCHAR(200) NULL,
          isConnected  BIT           DEFAULT 0,
          createdAt    DATETIME2     DEFAULT SYSUTCDATETIME(),
          updatedAt    DATETIME2     DEFAULT SYSUTCDATETIME()
        )
      END
    `;
    await pool.request().query(createTelegramChannels);
    console.log('✓ Table [telegram_channels] ready');

    // Add assignedAt column to conversations if it doesn't exist (migration)
    const addAssignedAt = `
      IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.conversations') AND name = 'assignedAt')
      BEGIN
        ALTER TABLE dbo.conversations ADD assignedAt DATETIME2 NULL
      END
    `;
    await pool.request().query(addAssignedAt);
    console.log('✓ Column [conversations.assignedAt] ready');

    // contacts table — customer contact book
    const createContacts = `
      IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[contacts]') AND type = N'U')
      BEGIN
        CREATE TABLE [dbo].[contacts] (
          id        NVARCHAR(50)   PRIMARY KEY,
          name      NVARCHAR(200)  NOT NULL,
          email     NVARCHAR(100)  NULL,
          phone     NVARCHAR(50)   NULL,
          company   NVARCHAR(200)  NULL,
          notes     NVARCHAR(MAX)  NULL,
          createdAt DATETIME2      DEFAULT SYSUTCDATETIME(),
          updatedAt DATETIME2      DEFAULT SYSUTCDATETIME()
        )
      END
    `;
    await pool.request().query(createContacts);
    console.log('✓ Table [contacts] ready');

    console.log('\n✓ SQL Server: base de datos y tablas inicializadas correctamente');
    return true;
  } catch (err) {
    console.error('✗ SQL Server: error al inicializar:', err.message || err);
    return false;
  }
}

if (require.main === module) {
  // ejecútalo con: node src/db/initDb.js
  initDb().then(ok => process.exit(ok ? 0 : 1));
}

module.exports = { initDb };
