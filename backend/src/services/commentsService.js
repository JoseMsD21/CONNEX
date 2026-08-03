/**
 * commentsService — internal agent comments on conversations.
 * Comments are not visible to the end customer; they are team collaboration notes.
 * Supports @mentions as a JSON array of userId strings.
 * Follows the dual DB/memory pattern: all functions check db.isConfigured first.
 */
const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');
const notificationsItemService = require('./notificationsItemService');

// In-memory fallback store (used when SQL Server is unavailable).
let inMemoryComments = [];

const MENTION_NOTIFICATION_TITLE = 'Te mencionaron en un comentario';
// Matches dbo.notifications.body NVARCHAR(500) — truncated defensively so a
// long comment can never trigger a silent DB truncation or a driver error.
const MENTION_NOTIFICATION_BODY_MAX_LENGTH = 500;

/**
 * Inserts a comment row in DB mode. Extracted so addComment stays under the
 * project's 30-line function limit once notification wiring is added.
 */
async function insertCommentRow(pool, id, tenantId, conversationId, authorId, content, mentionsJson) {
  await pool.request()
    .input('id',             db.mssql.NVarChar(36),           id)
    .input('tenantId',       db.mssql.NVarChar(36),           tenantId)
    .input('conversationId', db.mssql.NVarChar(36),           conversationId)
    .input('authorId',       db.mssql.NVarChar(36),           authorId)
    .input('content',        db.mssql.NVarChar(db.mssql.MAX), content)
    .input('mentions',       db.mssql.NVarChar(db.mssql.MAX), mentionsJson)
    .query(`
      INSERT INTO dbo.conversation_comments
        (id, tenantId, conversationId, authorId, content, mentions)
      VALUES (@id, @tenantId, @conversationId, @authorId, @content, @mentions)
    `);
}

/**
 * Adds an internal comment to a conversation.
 * mentions is an optional array of userId strings for @mention notifications.
 */
async function addComment(tenantId, conversationId, authorId, content, mentions) {
  const id = uuidv4();
  const now = new Date().toISOString();
  const mentionsJson = mentions && mentions.length > 0 ? JSON.stringify(mentions) : null;
  const comment = buildCommentObject(id, tenantId, conversationId, authorId, content, mentionsJson, now);

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await insertCommentRow(pool, id, tenantId, conversationId, authorId, content, mentionsJson);
      notifyMentionedUsers(tenantId, conversationId, id, mentions, content);
      return comment;
    } catch (err) {
      console.warn('DB failed, falling back to memory (addComment):', err.message);
    }
  }

  inMemoryComments.push(comment);
  notifyMentionedUsers(tenantId, conversationId, id, mentions, content);
  return comment;
}

/**
 * Fires one 'mention' notification per mentioned userId. Fire-and-forget by
 * design: a notification failure must never fail or delay comment creation,
 * so callers do not await this — only a console.warn is logged on rejection.
 */
function notifyMentionedUsers(tenantId, conversationId, commentId, mentions, content) {
  if (!mentions || mentions.length === 0) return;
  const body = truncateForNotificationBody(content);
  for (const mentionedUserId of mentions) {
    notificationsItemService
      .createNotification(tenantId, mentionedUserId, 'mention', MENTION_NOTIFICATION_TITLE, body, { conversationId, commentId })
      .catch(err => console.warn('Failed to create mention notification:', err.message));
  }
}

function truncateForNotificationBody(text) {
  if (text.length <= MENTION_NOTIFICATION_BODY_MAX_LENGTH) return text;
  return `${text.slice(0, MENTION_NOTIFICATION_BODY_MAX_LENGTH - 1)}…`;
}

/**
 * Returns all comments for a conversation, oldest-first.
 * authorName is resolved via a JOIN in DB mode; falls back to null in memory mode.
 */
async function getComments(tenantId, conversationId) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('tenantId',       db.mssql.NVarChar(36), tenantId)
        .input('conversationId', db.mssql.NVarChar(36), conversationId)
        .query(`
          SELECT cc.id, cc.tenantId, cc.conversationId, cc.authorId,
                 cc.content, cc.mentions, cc.createdAt, cc.updatedAt,
                 u.username AS authorName
          FROM dbo.conversation_comments cc
          LEFT JOIN dbo.users u ON u.id = cc.authorId
          WHERE cc.tenantId = @tenantId AND cc.conversationId = @conversationId
          ORDER BY cc.createdAt ASC
        `);
      return result.recordset.map(normalizeDbRow);
    } catch (err) {
      console.warn('DB failed, falling back to memory (getComments):', err.message);
    }
  }

  return inMemoryComments
    .filter(c => c.tenantId === tenantId && c.conversationId === conversationId)
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
}

/**
 * Deletes a comment. Only the original author can delete their own comment.
 * Returns true if the comment was deleted, false if not found or not authorized.
 */
async function deleteComment(tenantId, commentId, authorId) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('id',       db.mssql.NVarChar(36), commentId)
        .input('tenantId', db.mssql.NVarChar(36), tenantId)
        .input('authorId', db.mssql.NVarChar(36), authorId)
        .query(`
          DELETE FROM dbo.conversation_comments
          WHERE id = @id AND tenantId = @tenantId AND authorId = @authorId
        `);
      return (result.rowsAffected[0] ?? 0) > 0;
    } catch (err) {
      console.warn('DB failed, falling back to memory (deleteComment):', err.message);
    }
  }

  const idx = inMemoryComments.findIndex(
    c => c.id === commentId && c.tenantId === tenantId && c.authorId === authorId,
  );
  if (idx === -1) return false;
  inMemoryComments.splice(idx, 1);
  return true;
}

// ---------------------------------------------------------------------------
// Private helpers
// ---------------------------------------------------------------------------

function buildCommentObject(id, tenantId, conversationId, authorId, content, mentionsJson, now) {
  return {
    id,
    tenantId,
    conversationId,
    authorId,
    content,
    mentions: parseMentions(mentionsJson),
    createdAt: now,
    updatedAt: now,
  };
}

function normalizeDbRow(row) {
  return {
    id:             row.id,
    tenantId:       row.tenantId,
    conversationId: row.conversationId,
    authorId:       row.authorId,
    authorName:     row.authorName ?? null,
    content:        row.content,
    mentions:       parseMentions(row.mentions),
    createdAt:      row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
    updatedAt:      row.updatedAt instanceof Date ? row.updatedAt.toISOString() : row.updatedAt,
  };
}

function parseMentions(raw) {
  if (!raw) return [];
  try { return JSON.parse(raw); } catch { return []; }
}

module.exports = { addComment, getComments, deleteComment };
