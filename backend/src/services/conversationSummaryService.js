/**
 * conversationSummaryService.js — AI-powered conversation summary generator.
 *
 * Triggered fire-and-forget when a conversation is closed.
 * Generates a 3-5 sentence summary in Spanish using the tenant AI config,
 * then persists it to conversations.aiSummary.
 *
 * Fallback: if AI is unavailable or DB is unreachable, saves null silently.
 * In-memory mode: summaries are stored in a Map<conversationId, summary>.
 */

const db = require('../db/sqlServer');
const aiService = require('./aiService');

// In-memory fallback: Map<conversationId, string|null>
const summaryMemoryStore = new Map();

// Maximum number of messages included in the summary prompt.
// Keeps token usage predictable regardless of conversation length.
const MAX_MESSAGES_FOR_SUMMARY = 50;

// ─── Prompt builder ───────────────────────────────────────────────────────────

/**
 * Builds the summary prompt from a message list.
 * Each message is formatted as "Role: content" on a new line.
 *
 * @param {Array<{senderId: string, content: string}>} messages
 * @returns {string}
 */
const buildSummaryPrompt = (messages) => {
  const transcript = messages
    .map((m) => {
      const role = m.senderId === 'ai' ? 'Asistente' : 'Cliente';
      return `${role}: ${m.content}`;
    })
    .join('\n');

  return (
    'Resume esta conversación de soporte en 3-5 oraciones. ' +
    'Incluye: problema del cliente, acciones tomadas por el agente o asistente, y resolución final. ' +
    'Idioma: español. Sé conciso y objetivo.\n\n' +
    `Conversación:\n${transcript}`
  );
};

// ─── DB helpers ───────────────────────────────────────────────────────────────

/**
 * Fetches the last MAX_MESSAGES_FOR_SUMMARY messages for a conversation from DB.
 *
 * @param {import('mssql').ConnectionPool} pool
 * @param {string} conversationId
 * @returns {Promise<Array<{senderId: string, content: string}>>}
 */
const fetchMessagesFromDb = async (pool, conversationId) => {
  const result = await pool.request()
    .input('conversationId', db.mssql.NVarChar(50), conversationId)
    .input('limit', db.mssql.Int, MAX_MESSAGES_FOR_SUMMARY)
    .query(`
      SELECT TOP (@limit) senderId, content
      FROM dbo.messages
      WHERE conversationId = @conversationId
      ORDER BY createdAt ASC
    `);
  return result.recordset || [];
};

/**
 * Persists the AI summary text to conversations.aiSummary in DB.
 *
 * @param {import('mssql').ConnectionPool} pool
 * @param {string} conversationId
 * @param {string|null} summary
 * @returns {Promise<void>}
 */
const saveSummaryToDb = async (pool, conversationId, summary) => {
  await pool.request()
    .input('conversationId', db.mssql.NVarChar(50), conversationId)
    .input('aiSummary', db.mssql.NVarChar(db.mssql.MAX), summary ?? null)
    .query(`
      UPDATE dbo.conversations
      SET aiSummary = @aiSummary
      WHERE id = @conversationId
    `);
};

// ─── Memory helpers ───────────────────────────────────────────────────────────

/**
 * Fetches messages from the in-memory conversations fallback store.
 * Requires the chatService conversations array to be importable, but we
 * avoid a circular import by accepting the message list as a parameter.
 * When called from generateAndSaveSummary, the caller loads messages
 * via chatService.getConversationById which already handles memory fallback.
 *
 * @param {Array<{senderId: string, content: string}>} messages
 * @returns {Array<{senderId: string, content: string}>}
 */
const sliceMessagesForSummary = (messages) =>
  (messages || []).slice(-MAX_MESSAGES_FOR_SUMMARY);

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Generates an AI summary for a closed conversation and persists it.
 * Always resolves — never rejects — so callers can fire-and-forget safely.
 *
 * @param {string} conversationId
 * @param {string} tenantId
 * @param {object|null} tenantConfig - ai_configs record; fetched internally if null
 * @returns {Promise<void>}
 */
const generateAndSaveSummary = async (conversationId, tenantId, tenantConfig) => {
  try {
    const config = tenantConfig || (await aiService.getAiConfig(tenantId));

    // Skip summary generation when AI is disabled for this tenant.
    if (!config?.isEnabled) {
      saveSummaryMemory(conversationId, null);
      return;
    }

    const messages = await loadConversationMessages(conversationId, tenantId);

    if (!messages.length) {
      saveSummaryMemory(conversationId, null);
      return;
    }

    const prompt = buildSummaryPrompt(messages);
    const summary = await aiService.generateResponse(prompt, config);

    await persistSummary(conversationId, summary ?? null);
  } catch (err) {
    // Silently swallow errors — summary generation must never block conversation close.
    console.warn('conversationSummaryService.generateAndSaveSummary failed:', err.message);
  }
};

/**
 * Loads the last MAX_MESSAGES_FOR_SUMMARY messages for a conversation.
 * Uses DB when available, falls back to memory via chatService.
 *
 * @param {string} conversationId
 * @param {string} tenantId
 * @returns {Promise<Array<{senderId: string, content: string}>>}
 */
const loadConversationMessages = async (conversationId, tenantId) => {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      return await fetchMessagesFromDb(pool, conversationId);
    } catch (err) {
      console.warn('conversationSummaryService.loadConversationMessages DB error:', err.message);
    }
  }

  // Memory fallback: load via chatService to avoid duplicating store logic.
  const chatService = require('./chatService');
  const conv = await chatService.getConversationById(conversationId, tenantId);
  return sliceMessagesForSummary(conv?.messages);
};

/**
 * Persists the summary string to DB or memory store.
 *
 * @param {string} conversationId
 * @param {string|null} summary
 * @returns {Promise<void>}
 */
const persistSummary = async (conversationId, summary) => {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await saveSummaryToDb(pool, conversationId, summary);
      return;
    } catch (err) {
      console.warn('conversationSummaryService.persistSummary DB error:', err.message);
    }
  }
  saveSummaryMemory(conversationId, summary);
};

/**
 * Writes a summary to the in-memory fallback store.
 *
 * @param {string} conversationId
 * @param {string|null} summary
 */
const saveSummaryMemory = (conversationId, summary) => {
  summaryMemoryStore.set(conversationId, summary ?? null);
};

/**
 * Returns the stored AI summary for a conversation.
 * Enforces tenant isolation by verifying the conversation belongs to the tenant.
 *
 * @param {string} conversationId
 * @param {string} tenantId
 * @returns {Promise<string|null>}
 */
const getSummary = async (conversationId, tenantId) => {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('conversationId', db.mssql.NVarChar(50), conversationId)
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .query(`
          SELECT aiSummary
          FROM dbo.conversations
          WHERE id = @conversationId AND tenantId = @tenantId
        `);
      if (!result.recordset.length) return null;
      return result.recordset[0].aiSummary ?? null;
    } catch (err) {
      console.warn('conversationSummaryService.getSummary DB error:', err.message);
    }
  }

  // Memory fallback: only return summary if the conversation exists in memory.
  const chatService = require('./chatService');
  const conv = await chatService.getConversationById(conversationId, tenantId);
  if (!conv) return null;
  return summaryMemoryStore.get(conversationId) ?? null;
};

module.exports = {
  generateAndSaveSummary,
  getSummary,
};
