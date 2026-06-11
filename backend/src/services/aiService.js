/**
 * aiService.js — Multi-provider AI integration for CONNEX.
 *
 * Supported providers: 'claude' (Anthropic) and 'openai' (OpenAI).
 * Provider is configured per-tenant in ai_configs.provider.
 *
 * Unified interface: generateResponse(prompt, tenantConfig) → string | null
 * Legacy interface:  generateReply(history, systemPrompt, config, kbContext) — unchanged,
 *                    used by aiPipeline.js. Delegates to generateResponse internally.
 *
 * Fallback rules:
 *   - If provider = 'claude' and ANTHROPIC_API_KEY is missing → returns null (demo mode).
 *   - If provider = 'openai' and OPENAI_API_KEY is missing → returns null (demo mode).
 *   - If provider API call fails → logs error, returns null (never breaks the caller flow).
 *   - If SQL Server unavailable → in-memory fallback for config + interactions.
 */

const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');

const DEFAULT_AI_MODEL_CLAUDE = process.env.AI_DEFAULT_MODEL || 'claude-sonnet-4-6';
const DEFAULT_AI_MODEL_OPENAI = 'gpt-4o-mini';
const MAX_TOKENS_PER_REPLY = parseInt(process.env.AI_MAX_TOKENS_PER_REPLY, 10) || 500;
const DEFAULT_MONTHLY_TOKEN_LIMIT = 100000;

const VALID_PROVIDERS = ['claude', 'openai'];

// ─── In-memory fallback stores ────────────────────────────────────────────────

const DEFAULT_AI_CONFIG = {
  id: 'ai-config-default',
  tenantId: 'default',
  isEnabled: false,
  provider: 'claude',
  modelName: DEFAULT_AI_MODEL_CLAUDE,
  systemPrompt: null,
  autoReplyEnabled: false,
  escalationEnabled: true,
  escalationKeywords: [],
  monthlyTokenLimit: DEFAULT_MONTHLY_TOKEN_LIMIT,
};

// Map<tenantId, configObject>
const aiConfigMemory = new Map();
// Array of interaction records for usage tracking
const aiInteractionsMemory = [];

// ─── Lazy provider clients ────────────────────────────────────────────────────

let anthropicClient = null;
let openaiClient = null;

const getAnthropicClient = () => {
  if (anthropicClient) return anthropicClient;
  if (!process.env.ANTHROPIC_API_KEY) return null;
  const Anthropic = require('@anthropic-ai/sdk');
  anthropicClient = new Anthropic.default({ apiKey: process.env.ANTHROPIC_API_KEY });
  return anthropicClient;
};

const getOpenAiClient = () => {
  if (openaiClient) return openaiClient;
  if (!process.env.OPENAI_API_KEY) return null;
  const { OpenAI } = require('openai');
  openaiClient = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  return openaiClient;
};

// ─── Provider call functions ──────────────────────────────────────────────────

/**
 * Calls Anthropic Claude API.
 * @param {Array<{role,content}>} messages
 * @param {string} systemPrompt
 * @param {string} modelName
 * @returns {Promise<{content: string|null, tokensUsed: number, model: string|null}>}
 */
const callClaude = async (messages, systemPrompt, modelName) => {
  const client = getAnthropicClient();
  if (!client) return { content: null, tokensUsed: 0, model: null };

  const systemBlocks = buildClaudeSystemBlocks(systemPrompt);

  const response = await client.messages.create({
    model: modelName || DEFAULT_AI_MODEL_CLAUDE,
    max_tokens: MAX_TOKENS_PER_REPLY,
    system: systemBlocks,
    messages,
  });

  const content = response.content[0]?.text || null;
  const tokensUsed = (response.usage?.input_tokens || 0) + (response.usage?.output_tokens || 0);
  return { content, tokensUsed, model: modelName || DEFAULT_AI_MODEL_CLAUDE };
};

/**
 * Calls OpenAI API (gpt-4o-mini by default).
 * @param {Array<{role,content}>} messages
 * @param {string} systemPrompt
 * @param {string} modelName
 * @returns {Promise<{content: string|null, tokensUsed: number, model: string|null}>}
 */
const callOpenAi = async (messages, systemPrompt, modelName) => {
  const client = getOpenAiClient();
  if (!client) return { content: null, tokensUsed: 0, model: null };

  const effectiveModel = modelName || DEFAULT_AI_MODEL_OPENAI;

  const systemMessage = { role: 'system', content: systemPrompt || 'You are a helpful customer support assistant.' };
  const allMessages = [systemMessage, ...messages];

  const response = await client.chat.completions.create({
    model: effectiveModel,
    max_tokens: MAX_TOKENS_PER_REPLY,
    messages: allMessages,
  });

  const content = response.choices[0]?.message?.content || null;
  const tokensUsed = (response.usage?.prompt_tokens || 0) + (response.usage?.completion_tokens || 0);
  return { content, tokensUsed, model: effectiveModel };
};

// ─── Unified interface ────────────────────────────────────────────────────────

/**
 * Unified AI response generator. Routes to the correct provider based on tenantConfig.
 * Fallback: if provider fails, logs error and returns null — never throws.
 *
 * @param {string} prompt - Single-turn prompt string
 * @param {object} tenantConfig - ai_configs record ({ provider, modelName, ... })
 * @returns {Promise<string|null>}
 */
const generateResponse = async (prompt, tenantConfig) => {
  const provider = tenantConfig?.provider || 'claude';
  const modelName = tenantConfig?.modelName || null;
  const messages = [{ role: 'user', content: prompt }];
  const systemPrompt = tenantConfig?.systemPrompt || null;

  try {
    const result = await dispatchToProvider(provider, messages, systemPrompt, modelName);
    return result.content;
  } catch (err) {
    console.error(`aiService.generateResponse [${provider}] error:`, err.message);
    return null;
  }
};

/**
 * Routes a call to the correct provider. Extracted to keep generateResponse under 30 lines.
 * @param {string} provider
 * @param {Array} messages
 * @param {string|null} systemPrompt
 * @param {string|null} modelName
 * @returns {Promise<{content, tokensUsed, model}>}
 */
const dispatchToProvider = (provider, messages, systemPrompt, modelName) => {
  if (provider === 'openai') return callOpenAi(messages, systemPrompt, modelName);
  return callClaude(messages, systemPrompt, modelName);
};

// ─── generateReply (legacy — used by aiPipeline.js) ──────────────────────────

/**
 * Multi-turn reply generator — used by aiPipeline.js.
 * Routes to the configured provider; preserves existing call signature.
 *
 * @param {Array<{role,content}>} conversationHistory
 * @param {string|null} systemPrompt
 * @param {object} config - ai_configs record
 * @param {string} [kbContext]
 * @returns {Promise<{content: string|null, tokensUsed: number, model: string|null}>}
 */
const generateReply = async (conversationHistory, systemPrompt, config, kbContext = '') => {
  const provider = config?.provider || 'claude';
  const modelName = config?.modelName || null;
  const effectivePrompt = buildEffectiveSystemPrompt(systemPrompt, kbContext);
  const messages = conversationHistory.map(normalizeHistoryMessage);

  try {
    return await dispatchToProvider(provider, messages, effectivePrompt, modelName);
  } catch (err) {
    console.error(`aiService.generateReply [${provider}] error:`, err.message);
    return { content: null, tokensUsed: 0, model: null };
  }
};

// ─── Helper builders ──────────────────────────────────────────────────────────

const buildEffectiveSystemPrompt = (systemPrompt, kbContext) => {
  const base = systemPrompt || 'You are a helpful customer support assistant. Be concise and friendly.';
  if (!kbContext) return base;
  return `${base}\n\nUse the following knowledge base context when relevant:\n${kbContext}`;
};

// Applies prompt caching to the system prompt block (reduces costs 50-80% for Claude)
const buildClaudeSystemBlocks = (promptText) => [
  {
    type: 'text',
    text: promptText || 'You are a helpful customer support assistant. Be concise and friendly.',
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
 * Validates provider before persisting — rejects unknown providers.
 *
 * @param {string} tenantId
 * @param {object} configData
 * @returns {Promise<object>} Saved config
 */
const saveAiConfig = async (tenantId, configData) => {
  const existing = await getAiConfig(tenantId);
  // isNew is true only when the config is still the sentinel default (no real record exists yet).
  // The sentinel id 'ai-config-default' is never written to DB — a real UUID is always used on insert.
  // We also check that memory doesn't already have a real config to avoid re-generating the UUID
  // in the event that DB was temporarily unavailable during a previous save.
  const hasRealId = existing.id !== DEFAULT_AI_CONFIG.id;
  const isNew = !hasRealId && !aiConfigMemory.has(tenantId);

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

const buildMergedConfig = (existing, data, tenantId, isNew) => {
  const incomingProvider = data.provider;
  const resolvedProvider = VALID_PROVIDERS.includes(incomingProvider)
    ? incomingProvider
    : existing.provider;

  const resolvedModel = data.modelName
    || (resolvedProvider === 'openai' ? DEFAULT_AI_MODEL_OPENAI : DEFAULT_AI_MODEL_CLAUDE);

  return {
    id: isNew ? uuidv4() : existing.id,
    tenantId,
    isEnabled: data.isEnabled !== undefined ? Boolean(data.isEnabled) : existing.isEnabled,
    provider: resolvedProvider,
    modelName: resolvedModel,
    systemPrompt: data.systemPrompt !== undefined ? data.systemPrompt : existing.systemPrompt,
    autoReplyEnabled: data.autoReplyEnabled !== undefined ? Boolean(data.autoReplyEnabled) : existing.autoReplyEnabled,
    escalationEnabled: data.escalationEnabled !== undefined ? Boolean(data.escalationEnabled) : existing.escalationEnabled,
    escalationKeywords: data.escalationKeywords !== undefined ? data.escalationKeywords : existing.escalationKeywords,
    monthlyTokenLimit: data.monthlyTokenLimit !== undefined ? Number(data.monthlyTokenLimit) : existing.monthlyTokenLimit,
    createdAt: existing.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
};

const upsertAiConfigInDb = async (pool, config) => {
  const keywordsJson = JSON.stringify(config.escalationKeywords || []);
  await pool.request()
    .input('id', db.mssql.NVarChar(50), config.id)
    .input('tenantId', db.mssql.NVarChar(50), config.tenantId)
    .input('isEnabled', db.mssql.Bit, config.isEnabled ? 1 : 0)
    .input('provider', db.mssql.NVarChar(50), config.provider)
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
        SET isEnabled = @isEnabled, provider = @provider, modelName = @modelName,
            systemPrompt = @systemPrompt, autoReplyEnabled = @autoReplyEnabled,
            escalationEnabled = @escalationEnabled, escalationKeywords = @escalationKeywords,
            monthlyTokenLimit = @monthlyTokenLimit, updatedAt = @updatedAt
        WHERE tenantId = @tenantId
      ELSE
        INSERT INTO dbo.ai_configs (id, tenantId, isEnabled, provider, modelName, systemPrompt,
            autoReplyEnabled, escalationEnabled, escalationKeywords, monthlyTokenLimit)
        VALUES (@id, @tenantId, @isEnabled, @provider, @modelName, @systemPrompt,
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
    modelUsed: data.modelUsed || DEFAULT_AI_MODEL_CLAUDE,
    latencyMs: data.latencyMs || 0,
    wasEscalated: data.wasEscalated ? 1 : 0,
    createdAt: new Date().toISOString(),
  };

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await persistInteractionInDb(pool, record);
      return;
    } catch (err) {
      console.warn('aiService.logInteraction DB error, using memory:', err.message);
    }
  }

  aiInteractionsMemory.push(record);
};

const persistInteractionInDb = async (pool, record) => {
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
};

// ─── Deserialization ──────────────────────────────────────────────────────────

const deserializeAiConfig = (row) => ({
  id: row.id,
  tenantId: row.tenantId,
  isEnabled: Boolean(row.isEnabled),
  provider: row.provider || 'claude',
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
  generateResponse,
  generateReply,
  getAiConfig,
  saveAiConfig,
  getMonthlyUsage,
  logInteraction,
  DEFAULT_AI_MODEL: DEFAULT_AI_MODEL_CLAUDE,
  VALID_PROVIDERS,
};
