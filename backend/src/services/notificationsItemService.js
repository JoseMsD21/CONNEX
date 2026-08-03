const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');

// ---------------------------------------------------------------------------
// In-memory fallback store: Map<userId, Array<notification>>
// ---------------------------------------------------------------------------
const notificationsMemory = new Map();

const DEFAULT_LIMIT = 30;

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function getMemoryList(userId) {
  if (!notificationsMemory.has(userId)) notificationsMemory.set(userId, []);
  return notificationsMemory.get(userId);
}

function buildNotificationRecord(tenantId, userId, type, title, body, metadata) {
  return {
    id: uuidv4(),
    tenantId,
    userId,
    type,
    title,
    body,
    isRead: false,
    metadata: metadata ?? null,
    createdAt: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Inserts a notification for a user. Stores in DB first; falls back to memory.
 */
async function createNotification(tenantId, userId, type, title, body, metadata) {
  const notification = buildNotificationRecord(tenantId, userId, type, title, body, metadata);

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await pool.request()
        .input('id',       db.mssql.NVarChar(50),          notification.id)
        .input('tenantId', db.mssql.NVarChar(50),          tenantId)
        .input('userId',   db.mssql.NVarChar(50),          userId)
        .input('type',     db.mssql.NVarChar(50),          type)
        .input('title',    db.mssql.NVarChar(200),         title)
        .input('body',     db.mssql.NVarChar(500),         body)
        .input('metadata', db.mssql.NVarChar(db.mssql.MAX), metadata ? JSON.stringify(metadata) : null)
        .query(`
          INSERT INTO dbo.notifications (id, tenantId, userId, type, title, body, isRead, metadata)
          VALUES (@id, @tenantId, @userId, @type, @title, @body, 0, @metadata)
        `);
      return notification;
    } catch (err) {
      console.warn('DB createNotification failed, falling back to memory:', err.message);
    }
  }

  getMemoryList(userId).unshift(notification);
  return notification;
}

/**
 * Returns the most recent notifications for a user (newest first).
 */
async function getUserNotifications(userId, limit = DEFAULT_LIMIT) {
  const safeLimit = Math.min(limit, 100);

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const res = await pool.request()
        .input('userId', db.mssql.NVarChar(50), userId)
        .input('limit',  db.mssql.Int,          safeLimit)
        .query(`
          SELECT TOP (@limit) id, tenantId, userId, type, title, body, isRead, metadata, createdAt
          FROM dbo.notifications
          WHERE userId = @userId
          ORDER BY createdAt DESC
        `);
      return res.recordset;
    } catch (err) {
      console.warn('DB getUserNotifications failed, falling back to memory:', err.message);
    }
  }

  return getMemoryList(userId)
    .slice()
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, safeLimit);
}

/**
 * Returns the count of unread notifications for a user.
 */
async function getUnreadCount(userId) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const res = await pool.request()
        .input('userId', db.mssql.NVarChar(50), userId)
        .query(`
          SELECT COUNT(*) AS cnt
          FROM dbo.notifications
          WHERE userId = @userId AND isRead = 0
        `);
      return res.recordset[0]?.cnt ?? 0;
    } catch (err) {
      console.warn('DB getUnreadCount failed, falling back to memory:', err.message);
    }
  }

  return getMemoryList(userId).filter(n => !n.isRead).length;
}

/**
 * Marks a single notification as read. The userId check prevents cross-user access.
 * Returns the updated notification or null if not found.
 */
async function markAsRead(notificationId, userId) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await pool.request()
        .input('id',     db.mssql.NVarChar(50), notificationId)
        .input('userId', db.mssql.NVarChar(50), userId)
        .query(`
          UPDATE dbo.notifications
          SET isRead = 1
          WHERE id = @id AND userId = @userId
        `);
      const res = await pool.request()
        .input('id',     db.mssql.NVarChar(50), notificationId)
        .input('userId', db.mssql.NVarChar(50), userId)
        .query(`
          SELECT id, tenantId, userId, type, title, body, isRead, metadata, createdAt
          FROM dbo.notifications
          WHERE id = @id AND userId = @userId
        `);
      return res.recordset[0] ?? null;
    } catch (err) {
      console.warn('DB markAsRead failed, falling back to memory:', err.message);
    }
  }

  const list = getMemoryList(userId);
  const target = list.find(n => n.id === notificationId);
  if (!target) return null;
  target.isRead = true;
  return { ...target };
}

/**
 * Marks all unread notifications for a user as read.
 * Returns the count of updated records.
 */
async function markAllAsRead(userId) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const res = await pool.request()
        .input('userId', db.mssql.NVarChar(50), userId)
        .query(`
          UPDATE dbo.notifications
          SET isRead = 1
          WHERE userId = @userId AND isRead = 0
        `);
      return { updatedCount: res.rowsAffected[0] ?? 0 };
    } catch (err) {
      console.warn('DB markAllAsRead failed, falling back to memory:', err.message);
    }
  }

  const list = getMemoryList(userId);
  let updatedCount = 0;
  for (const notification of list) {
    if (!notification.isRead) {
      notification.isRead = true;
      updatedCount += 1;
    }
  }
  return { updatedCount };
}

/**
 * Deletes a single notification. The userId check prevents cross-user access —
 * same scope-by-userId pattern as markAsRead, both in the SQL WHERE clause and
 * in the in-memory array filter.
 * Returns true if a row was deleted, false if not found or owned by another user.
 * The caller must map false to a generic 404 — never reveal whether the id
 * existed for a different user (enumeration protection).
 */
async function deleteNotification(notificationId, userId) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('id',     db.mssql.NVarChar(50), notificationId)
        .input('userId', db.mssql.NVarChar(50), userId)
        .query(`
          DELETE FROM dbo.notifications
          WHERE id = @id AND userId = @userId
        `);
      return (result.rowsAffected[0] ?? 0) > 0;
    } catch (err) {
      console.warn('DB deleteNotification failed, falling back to memory:', err.message);
    }
  }

  const list = getMemoryList(userId);
  const idx = list.findIndex(n => n.id === notificationId);
  if (idx === -1) return false;
  list.splice(idx, 1);
  return true;
}

module.exports = {
  createNotification,
  getUserNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
  deleteNotification,
};
