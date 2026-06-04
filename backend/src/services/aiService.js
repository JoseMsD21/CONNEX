/**
 * aiService.js — Claude API integration for CONNEX AI module.
 *
 * Dual-mode pattern:
 *   - With ANTHROPIC_API_KEY and SQL Server: full AI features.
 *   - Without ANTHROPIC_API_KEY: demo mode — generateReply returns null, no API calls.
 *   - Without SQL Server: in-memory fallback for ai_configs and ai_interactions.
 *
 * All functions are safe to call regardless of which mode is active.
 */

const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');

const DEFAULT_AI_MODEL = process.env.AI_DEFAULT_MODEL || 'claude-sonnet-4-6';
const MAX_TOKENS_PER_REPLY = parseInt(process.env.AI_MAX_TOKENS_PER_REPLY, 10) || 500;
const DEFAULT_MONTHLY_TOKEN_LIMIT = 100000;

// ─── In-memory fallback stores ────────────────────────────────────────────────

const DEFAULT_AI_CONFIG = {
  id: 'ai-config-default',
  tenantId: 'default',
  isEnabled: false,
  provider: 'claude',
  modelName: DEFAULT_AI_MODEL,
  systemPrompt: null,
  autoReplyEnabled: false,
  escalationEnabled: true,
  escalationKeywords: [],
  monthlyTokenLimit: DEFAULT_MONTHLY_TOKEN_LIMIT,
};

// Map<tenantId, configObject>
const aiConfigMemory = new Map();
// Array of { id, tenantId, tokensUsed, createdAt, ... }
const aiInteractionsMemory = [];

// ─── Anthropic client (lazy — only created when key is present) ───────────────

let anthropicClient = null;

const getAnthropicClient = () => {
  if (anthropicClient) return anthropicClient;
  if (!process.env.ANTHROPIC_API_KEY) return null;

  const Anthropic = require('@anthropic-ai/sdk');
  anthropicClient = new Anthropic.default({ apiKey: process.env.ANTHROPIC_API_KEY });
  return anthropicClient;
};

// ─── generateReply ────────────────────────────────────────────────────────────

/**
 * Calls the Claude API to generate a reply for an incoming message.
 * Uses prompt caching on systemPrompt to reduce costs on repeated calls.
 *
 * @param {Array<{role: string, content: string}>} conversationHistory
 * @param {string|null} systemPrompt - Tenant-specific system instructions
 * @param {object} config - ai_configs record (needs modelName)
 * @param {string} [kbContext] - Optional knowledge base context string
 * @returns {Promise<{content: string|null, tokensUsed: number, model: string|null}>}
 */
const generateReply = async (conversationHistory, systemPrompt, config, kbContext = '') => {
  const client = getAnthropicClient();

  // Demo mode — no API key configured
  if (!client) {
    return { content: null, tokensUsed: 0, model: null };
  }

  try {
    const modelName = config?.modelName || DEFAULT_AI_MODEL;
    const effectivePrompt = buildSystemPrompt(systemPrompt, kbContext);

    const systemBlocks = buildSystemBlocks(effectivePrompt);
    const messages = conversationHistory.map(normalizeHistoryMessage);

    const response = await client.messages.create({
      model: modelName,
      max_tokens: MAX_TOKENS_PER_REPLY,
      system: systemBlocks,
      messages,
    });

    const content = response.content[0]?.text || null;
    const tokensUsed = (response.usage?.input_tokens || 0) + (response.usage?.output_tokens || 0);

    return { content, tokensUsed, model: modelName };
  } catch (err) {
    console.error('aiService.generateReply error:', err.message);
    return { content: null, tokensUsed: 0, model: null };
  }
};

const buildSystemPrompt = (systemPrompt, kbContext) => {
  const base = systemPrompt || 'You are a helpful customer support assistant. Be concise and friendly.';
  if (!kbContext) return base;
  return `${base}\n\nUse the following knowledge base context when relevant:\n${kbContext}`;
};

// Applies prompt caching to the system prompt block (reduces costs 50-80%)
const buildSystemBlocks = (promptText) => [
  {
    type: 'text',
    text: promptText,
    cache_control: { type: 'ephemeral' },
  },
];

const normalizeHistoryMessage = (msg) => ({
  role: msg.role === 'assistant' || msg.senderId === 'ai' ? 'assistant' : 'user',
  content: msg.content || msg.text || '',
});

// ─── getAiConfig ──────────────────────────────────────────────────────────────

/**
 * Reads ai_configs for a tenant. Returns DEFAULT_AI_CONFIG if none found.
 * @param {string} tenantId
 * @returns {Promise<object>}
 */
const getAiConfig = async (tenantId) => {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .query(`
          SELECT id, tenantId, isEnabled, provider, modelName, systemPrompt,
                 autoReplyEnabled, escalationEnabled, escalationKeywords,
                 monthlyTokenLimit, createdAt, updatedAt
          FROM dbo.ai_configs
          WHERE tenantId = @tenantId
        `);

      if (result.recordset.length === 0) return { ...DEFAULT_AI_CONFIG, tenantId };

      return deserializeAiConfig(result.recordset[0]);
    } catch (err) {
      console.warn('aiService.getAiConfig DB error, using memory:', err.message);
    }
  }

  return aiConfigMemory.get(tenantId) || { ...DEFAULT_AI_CONFIG, tenantId };
};

// ─── saveAiConfig ─────────────────────────────────────────────────────────────

/**
 * Saves or updates the AI configuration for a tenant (upsert pattern).
 * @param {string} tenantId
 * @param {object} configData
 * @returns {Promise<object>} Saved config (without internal fields)
 */
const saveAiConfig = async (tenantId, configData) => {
  const existing = await getAiConfig(tenantId);
  const isNew = existing.id === DEFAULT_AI_CONFIG.id && !aiConfigMemory.has(tenantId);

  const merged = buildMergedConfig(existing, configData, tenantId, isNew);

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await upsertAiConfigInDb(pool, merged);
      return merged;
    } catch (err) {
      console.warn('aiService.saveAiConfig DB error, using memory:', err.message);
    }
  }

  aiConfigMemory.set(tenantId, merged);
  return merged;
};

const buildMergedConfig = (existing, data, tenantId, isNew) => ({
  id: isNew ? uuidv4() : existing.id,
  tenantId,
  isEnabled: data.isEnabled !== undefined ? Boolean(data.isEnabled) : existing.isEnabled,
  provider: existing.provider,
  modelName: data.modelName || existing.modelName,
  systemPrompt: data.systemPrompt !== undefined ? data.systemPrompt : existing.systemPrompt,
  autoReplyEnabled: data.autoReplyEnabled !== undefined ? Boolean(data.autoReplyEnabled) : existing.autoReplyEnabled,
  escalationEnabled: data.escalationEnabled !== undefined ? Boolean(data.escalationEnabled) : existing.escalationEnabled,
  escalationKeywords: data.escalationKeywords !== undefined ? data.escalationKeywords : existing.escalationKeywords,
  monthlyTokenLimit: data.monthlyTokenLimit !== undefined ? Number(data.monthlyTokenLimit) : existing.monthlyTokenLimit,
  createdAt: existing.createdAt || new Date().toISOString(),
  updatedAt: new Date().toISOString(),
});

const upsertAiConfigInDb = async (pool, config) => {
  const keywordsJson = JSON.stringify(config.escalationKeywords || []);
  await pool.request()
    .input('id', db.mssql.NVarChar(50), config.id)
    .input('tenantId', db.mssql.NVarChar(50), config.tenantId)
    .input('isEnabled', db.mssql.Bit, config.isEnabled ? 1 : 0)
    .input('modelName', db.mssql.NVarChar(100), config.modelName)
    .input('systemPrompt', db.mssql.NVarChar(db.mssql.MAX), config.systemPrompt)
    .input('autoReplyEnabled', db.mssql.Bit, config.autoReplyEnabled ? 1 : 0)
    .input('escalationEnabled', db.mssql.Bit, config.escalationEnabled ? 1 : 0)
    .input('escalationKeywords', db.mssql.NVarChar(db.mssql.MAX), keywordsJson)
    .input('monthlyTokenLimit', db.mssql.Int, config.monthlyTokenLimit)
    .input('updatedAt', db.mssql.DateTime2, new Date())
    .query(`
      IF EXISTS (SELECT 1 FROM dbo.ai_configs WHERE tenantId = @tenantId)
        UPDATE dbo.ai_configs
        SET isEnabled = @isEnabled, modelName = @modelName, systemPrompt = @systemPrompt,
            autoReplyEnabled = @autoReplyEnabled, escalationEnabled = @escalationEnabled,
            escalationKeywords = @escalationKeywords, monthlyTokenLimit = @monthlyTokenLimit,
            updatedAt = @updatedAt
        WHERE tenantId = @tenantId
      ELSE
        INSERT INTO dbo.ai_configs (id, tenantId, isEnabled, provider, modelName, systemPrompt,
            autoReplyEnabled, escalationEnabled, escalationKeywords, monthlyTokenLimit)
        VALUES (@id, @tenantId, @isEnabled, 'claude', @modelName, @systemPrompt,
            @autoReplyEnabled, @escalationEnabled, @escalationKeywords, @monthlyTokenLimit)
    `);
};

// ─── getMonthlyUsage ──────────────────────────────────────────────────────────

/**
 * Returns total tokens used by a tenant in the current calendar month.
 * @param {string} tenantId
 * @returns {Promise<number>}
 */
const getMonthlyUsage = async (tenantId) => {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .query(`
          SELECT COALESCE(SUM(tokensUsed), 0) AS total
          FROM dbo.ai_interactions
          WHERE tenantId = @tenantId
            AND MONTH(createdAt) = MONTH(SYSUTCDATETIME())
            AND YEAR(createdAt) = YEAR(SYSUTCDATETIME())
        `);
      return result.recordset[0]?.total || 0;
    } catch (err) {
      console.warn('aiService.getMonthlyUsage DB error, using memory:', err.message);
    }
  }

  const now = new Date();
  return aiInteractionsMemory
    .filter((i) => {
      if (i.tenantId !== tenantId) return false;
      const d = new Date(i.createdAt);
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    })
    .reduce((sum, i) => sum + (i.tokensUsed || 0), 0);
};

// ─── logInteraction ───────────────────────────────────────────────────────────

/**
 * Persists an AI interaction record for usage tracking and audit.
 * @param {object} data - { tenantId, conversationId, messageId, prompt, response, tokensUsed, modelUsed, latencyMs, wasEscalated }
 * @returns {Promise<void>}
 */
const logInteraction = async (data) => {
  const record = {
    id: uuidv4(),
    tenantId: data.tenantId || 'default',
    conversationId: data.conversationId,
    messageId: data.messageId || null,
    prompt: data.prompt || '',
    response: data.response || null,
    tokensUsed: data.tokensUsed || 0,
    modelUsed: data.modelUsed || DEFAULT_AI_MODEL,
    latencyMs: data.latencyMs || 0,
    wasEscalated: data.wasEscalated ? 1 : 0,
    createdAt: new Date().toISOString(),
  };

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await pool.request()
        .input('id', db.mssql.NVarChar(50), record.id)
        .input('tenantId', db.mssql.NVarChar(50), record.tenantId)
        .input('conversationId', db.mssql.NVarChar(50), record.conversationId)
        .input('messageId', db.mssql.NVarChar(50), record.messageId)
        .input('prompt', db.mssql.NVarChar(db.mssql.MAX), record.prompt)
        .input('response', db.mssql.NVarChar(db.mssql.MAX), record.response)
        .input('tokensUsed', db.mssql.Int, record.tokensUsed)
        .input('modelUsed', db.mssql.NVarChar(100), record.modelUsed)
        .input('latencyMs', db.mssql.Int, record.latencyMs)
        .input('wasEscalated', db.mssql.Bit, record.wasEscalated)
        .query(`
          INSERT INTO dbo.ai_interactions
            (id, tenantId, conversationId, messageId, prompt, response,
             tokensUsed, modelUsed, latencyMs, wasEscalated)
          VALUES
            (@id, @tenantId, @conversationId, @messageId, @prompt, @response,
             @tokensUsed, @modelUsed, @latencyMs, @wasEscalated)
        `);
      return;
    } catch (err) {
      console.warn('aiService.logInteraction DB error, using memory:', err.message);
    }
  }

  aiInteractionsMemory.push(record);
};

// ─── Helper: deserialize DB record ───────────────────────────────────────────

const deserializeAiConfig = (row) => ({
  id: row.id,
  tenantId: row.tenantId,
  isEnabled: Boolean(row.isEnabled),
  provider: row.provider,
  modelName: row.modelName,
  systemPrompt: row.systemPrompt,
  autoReplyEnabled: Boolean(row.autoReplyEnabled),
  escalationEnabled: Boolean(row.escalationEnabled),
  escalationKeywords: safeParseJson(row.escalationKeywords, []),
  monthlyTokenLimit: row.monthlyTokenLimit,
  createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
  updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : row.updatedAt,
});

const safeParseJson = (value, fallback) => {
  if (!value) return fallback;
  try { return JSON.parse(value); } catch { return fallback; }
};

// ─── Public API ───────────────────────────────────────────────────────────────

module.exports = {
  generateReply,
  getAiConfig,
  saveAiConfig,
  getMonthlyUsage,
  logInteraction,
  DEFAULT_AI_MODEL,
};
