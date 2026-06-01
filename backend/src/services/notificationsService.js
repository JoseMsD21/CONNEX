const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');

const DEFAULT_PREFS = {
  emailAlerts: true,
  newConversation: true,
  messageReceived: true,
  agentAssigned: true,
};

// In-memory fallback: userId → prefs object
const inMemoryPrefs = new Map();

const buildPrefsFromRow = (row) => ({
  id: row.id,
  userId: row.userId,
  emailAlerts: row.emailAlerts === true || row.emailAlerts === 1,
  newConversation: row.newConversation === true || row.newConversation === 1,
  messageReceived: row.messageReceived === true || row.messageReceived === 1,
  agentAssigned: row.agentAssigned === true || row.agentAssigned === 1,
  updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : row.updatedAt,
});

const getPrefsByUserIdFromDb = async (pool, userId) => {
  const result = await pool.request()
    .input('userId', db.mssql.NVarChar(50), userId)
    .query(`
      SELECT id, userId, emailAlerts, newConversation, messageReceived, agentAssigned, updatedAt
      FROM dbo.notification_prefs
      WHERE userId = @userId
    `);
  return result.recordset[0] || null;
};

const upsertPrefsInDb = async (pool, userId, prefs) => {
  const now = new Date().toISOString();
  const existing = await getPrefsByUserIdFromDb(pool, userId);

  if (existing) {
    await pool.request()
      .input('userId', db.mssql.NVarChar(50), userId)
      .input('emailAlerts', db.mssql.Bit, prefs.emailAlerts ? 1 : 0)
      .input('newConversation', db.mssql.Bit, prefs.newConversation ? 1 : 0)
      .input('messageReceived', db.mssql.Bit, prefs.messageReceived ? 1 : 0)
      .input('agentAssigned', db.mssql.Bit, prefs.agentAssigned ? 1 : 0)
      .input('updatedAt', db.mssql.DateTime2, new Date())
      .query(`
        UPDATE dbo.notification_prefs
        SET emailAlerts = @emailAlerts,
            newConversation = @newConversation,
            messageReceived = @messageReceived,
            agentAssigned = @agentAssigned,
            updatedAt = @updatedAt
        WHERE userId = @userId
      `);
    return { ...existing, ...prefs, updatedAt: now };
  }

  const id = uuidv4();
  await pool.request()
    .input('id', db.mssql.NVarChar(50), id)
    .input('userId', db.mssql.NVarChar(50), userId)
    .input('emailAlerts', db.mssql.Bit, prefs.emailAlerts ? 1 : 0)
    .input('newConversation', db.mssql.Bit, prefs.newConversation ? 1 : 0)
    .input('messageReceived', db.mssql.Bit, prefs.messageReceived ? 1 : 0)
    .input('agentAssigned', db.mssql.Bit, prefs.agentAssigned ? 1 : 0)
    .query(`
      INSERT INTO dbo.notification_prefs (id, userId, emailAlerts, newConversation, messageReceived, agentAssigned)
      VALUES (@id, @userId, @emailAlerts, @newConversation, @messageReceived, @agentAssigned)
    `);
  return { id, userId, ...prefs, updatedAt: now };
};

module.exports = {
  getPrefs: async (userId) => {
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        const row = await getPrefsByUserIdFromDb(pool, userId);
        if (row) return buildPrefsFromRow(row);
        return { userId, ...DEFAULT_PREFS };
      } catch (err) {
        console.warn('DB getPrefs failed, falling back to memory:', err.message);
      }
    }
    const stored = inMemoryPrefs.get(userId);
    return stored ? { ...stored } : { userId, ...DEFAULT_PREFS };
  },

  savePrefs: async (userId, prefs) => {
    const merged = { ...DEFAULT_PREFS, ...prefs };

    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        const result = await upsertPrefsInDb(pool, userId, merged);
        return buildPrefsFromRow({ ...result, userId });
      } catch (err) {
        console.warn('DB savePrefs failed, falling back to memory:', err.message);
      }
    }

    const entry = {
      id: inMemoryPrefs.get(userId)?.id || uuidv4(),
      userId,
      ...merged,
      updatedAt: new Date().toISOString(),
    };
    inMemoryPrefs.set(userId, entry);
    return { ...entry };
  },
};
