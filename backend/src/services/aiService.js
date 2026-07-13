/**
 * aiService.js — Multi-provider AI integration for CONNEX.
 *
 * Supported providers: 'claude' (Anthropic), 'openai' (OpenAI),
 *                      'groq' (Groq), 'cloudflare' (Cloudflare Workers AI),
 *                      'gemini' (Google Gemini Flash).
 * Provider is configured per-tenant in ai_configs.provider.
 *
 * Unified interface: generateResponse(prompt, tenantConfig) → string | null
 * Legacy interface:  generateReply(history, systemPrompt, config, kbContext) — unchanged,
 *                    used by aiPipeline.js. Delegates to generateResponse internally.
 *
 * Fallback rules:
 *   - If a provider's API key/token is missing → returns null (demo mode).
 *   - If provider API call fails → logs error, returns null (never breaks the caller flow).
 *   - If SQL Server unavailable → in-memory fallback for config + interactions.
 */

const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');
const { AI_DEFAULTS_BY_PLAN } = require('../config/constants');
const { decryptApiKey } = require('../utils/cryptoUtils');

const DEFAULT_AI_MODEL_CLAUDE = process.env.AI_DEFAULT_MODEL || 'claude-sonnet-4-6';
const DEFAULT_AI_MODEL_OPENAI = 'gpt-4o-mini';
const DEFAULT_AI_MODEL_GROQ = 'llama-3.1-70b-versatile';
const DEFAULT_AI_MODEL_CLOUDFLARE = '@cf/meta/llama-3.1-8b-instruct';
const DEFAULT_AI_MODEL_GEMINI = 'gemini-1.5-flash';
const MAX_TOKENS_PER_REPLY = parseInt(process.env.AI_MAX_TOKENS_PER_REPLY, 10) || 500;
const DEFAULT_MONTHLY_TOKEN_LIMIT = 100000;
const AI_REQUEST_TIMEOUT_MS = 30_000;

const VALID_PROVIDERS = ['claude', 'openai', 'groq', 'cloudflare', 'gemini'];

// Races a provider promise against a hard timeout so a slow API never blocks a BullMQ worker.
const withAiTimeout = (promise) => {
  const timeout = new Promise((_, reject) =>
    setTimeout(() => reject(new Error(`AI request timed out after ${AI_REQUEST_TIMEOUT_MS}ms`)), AI_REQUEST_TIMEOUT_MS)
  );
  return Promise.race([promise, timeout]);
};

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
  customApiKey: null,
  aiPersona: null,
  allowGeneralKnowledge: true,
  useQuickRepliesAsSource: false,
};

// Map<tenantId, configObject>
const aiConfigMemory = new Map();
// Array of interaction records for usage tracking
const aiInteractionsMemory = [];

// ─── Lazy provider clients ────────────────────────────────────────────────────

let anthropicClient = null;
let openaiClient = null;
let groqClient = null;
let geminiClient = null;

const getAnthropicClient = () => {
  if (anthropicClient) return anthropicClient;
  if (!process.env.ANTHROPIC_API_KEY) return null;
  const Anthropic = require('@anthropic-ai/sdk');
  anthropicClient = new Anthropic.default({ apiKey: process.env.ANTHROPIC_API_KEY });
  return anthropicClient;
};

/**
 * Returns an Anthropic client using the tenant's custom (decrypted) API key when present.
 * Falls back to the global environment key if decryption fails or customApiKey is absent.
 * Never logs the key value — only logs the error message on failure.
 */
const resolveAnthropicClient = (customApiKey) => {
  if (customApiKey) {
    try {
      const decryptedKey = decryptApiKey(customApiKey);
      const Anthropic = require('@anthropic-ai/sdk');
      return new Anthropic.default({ apiKey: decryptedKey });
    } catch (err) {
      console.error('aiService.resolveAnthropicClient: decrypt failed, using global key:', err.message);
    }
  }
  return getAnthropicClient();
};

const getOpenAiClient = () => {
  if (openaiClient) return openaiClient;
  if (!process.env.OPENAI_API_KEY) return null;
  const { OpenAI } = require('openai');
  openaiClient = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  return openaiClient;
};

/**
 * Returns an OpenAI-compatible client pointed at Groq's API base URL.
 * Groq exposes an OpenAI-compatible REST interface, so the openai package
 * works without modification — only the baseURL and apiKey differ.
 */
const getGroqClient = () => {
  if (groqClient) return groqClient;
  if (!process.env.GROQ_API_KEY) return null;
  const { OpenAI } = require('openai');
  groqClient = new OpenAI({
    apiKey: process.env.GROQ_API_KEY,
    baseURL: 'https://api.groq.com/openai/v1',
  });
  return groqClient;
};

/**
 * Returns a Google GenerativeAI client for the Gemini Flash model.
 */
const getGeminiClient = () => {
  if (geminiClient) return geminiClient;
  if (!process.env.GOOGLE_AI_KEY) return null;
  const { GoogleGenerativeAI } = require('@google/generative-ai');
  geminiClient = new GoogleGenerativeAI(process.env.GOOGLE_AI_KEY);
  return geminiClient;
};

// ─── Provider call functions ──────────────────────────────────────────────────

/**
 * Calls Anthropic Claude API.
 * @param {Array<{role,content}>} messages
 * @param {string} systemPrompt
 * @param {string} modelName
 * @returns {Promise<{content: string|null, tokensUsed: number, model: string|null}>}
 */
const callClaude = async (messages, systemPrompt, modelName, customApiKey = null) => {
  const client = resolveAnthropicClient(customApiKey);
  if (!client) return { content: null, tokensUsed: 0, model: null };

  const systemBlocks = buildClaudeSystemBlocks(systemPrompt);

  const response = await withAiTimeout(client.messages.create({
    model: modelName || DEFAULT_AI_MODEL_CLAUDE,
    max_tokens: MAX_TOKENS_PER_REPLY,
    system: systemBlocks,
    messages,
  }));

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

  const response = await withAiTimeout(client.chat.completions.create({
    model: effectiveModel,
    max_tokens: MAX_TOKENS_PER_REPLY,
    messages: allMessages,
  }));

  const content = response.choices[0]?.message?.content || null;
  const tokensUsed = (response.usage?.prompt_tokens || 0) + (response.usage?.completion_tokens || 0);
  return { content, tokensUsed, model: effectiveModel };
};

/**
 * Calls Groq API using an OpenAI-compatible client.
 * Groq supports the same chat.completions interface as OpenAI — only the
 * baseURL and API key differ (handled in getGroqClient).
 *
 * @param {Array<{role,content}>} messages
 * @param {string} systemPrompt
 * @param {string} modelName
 * @returns {Promise<{content: string|null, tokensUsed: number, model: string|null}>}
 */
const callGroq = async (messages, systemPrompt, modelName) => {
  const client = getGroqClient();
  if (!client) return { content: null, tokensUsed: 0, model: null };

  const effectiveModel = modelName || DEFAULT_AI_MODEL_GROQ;
  const systemMessage = { role: 'system', content: systemPrompt || 'You are a helpful customer support assistant.' };
  const allMessages = [systemMessage, ...messages];

  const response = await withAiTimeout(client.chat.completions.create({
    model: effectiveModel,
    max_tokens: MAX_TOKENS_PER_REPLY,
    messages: allMessages,
  }));

  const content = response.choices[0]?.message?.content || null;
  const tokensUsed = (response.usage?.prompt_tokens || 0) + (response.usage?.completion_tokens || 0);
  return { content, tokensUsed, model: effectiveModel };
};

/**
 * Calls Cloudflare Workers AI REST API directly (no SDK).
 * Requires CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_AI_TOKEN env vars.
 *
 * @param {Array<{role,content}>} messages
 * @param {string} systemPrompt
 * @param {string} modelName
 * @returns {Promise<{content: string|null, tokensUsed: number, model: string|null}>}
 */
const callCloudflare = async (messages, systemPrompt, modelName) => {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const token = process.env.CLOUDFLARE_AI_TOKEN;
  if (!accountId || !token) return { content: null, tokensUsed: 0, model: null };

  const effectiveModel = modelName || DEFAULT_AI_MODEL_CLOUDFLARE;
  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${effectiveModel}`;

  const systemMessage = { role: 'system', content: systemPrompt || 'You are a helpful customer support assistant.' };
  const response = await withAiTimeout(fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ messages: [systemMessage, ...messages], max_tokens: MAX_TOKENS_PER_REPLY }),
  }));

  if (!response.ok) {
    console.warn(`aiService.callCloudflare: API returned ${response.status}`);
    return { content: null, tokensUsed: 0, model: null };
  }

  const json = await response.json();
  const content = json?.result?.response || null;
  // Cloudflare Workers AI does not return token counts in the standard response
  return { content, tokensUsed: 0, model: effectiveModel };
};

/**
 * Calls Google Gemini Flash via the @google/generative-ai SDK.
 * Converts the standard message array to Gemini's "parts" format.
 * The system prompt is injected as the first user turn since the SDK's
 * systemInstruction field requires a specific Content object structure.
 *
 * @param {Array<{role,content}>} messages
 * @param {string} systemPrompt
 * @param {string} modelName
 * @returns {Promise<{content: string|null, tokensUsed: number, model: string|null}>}
 */
const callGemini = async (messages, systemPrompt, modelName) => {
  const genAI = getGeminiClient();
  if (!genAI) return { content: null, tokensUsed: 0, model: null };

  const effectiveModel = modelName || DEFAULT_AI_MODEL_GEMINI;
  const model = genAI.getGenerativeModel({ model: effectiveModel });

  const geminiHistory = buildGeminiHistory(messages);
  const lastUserContent = extractLastUserContent(messages);
  const chat = model.startChat({ history: geminiHistory, systemInstruction: systemPrompt || undefined });

  const result = await withAiTimeout(chat.sendMessage(lastUserContent));
  const content = result.response?.text() || null;
  const tokensUsed = (result.response?.usageMetadata?.totalTokenCount) || 0;
  return { content, tokensUsed, model: effectiveModel };
};

// ─── Gemini format helpers ────────────────────────────────────────────────────

/**
 * Converts the standard message array to Gemini history format.
 * Excludes the last user message (sent separately via chat.sendMessage).
 * Gemini uses 'user' and 'model' roles (not 'assistant').
 */
const buildGeminiHistory = (messages) => {
  const historyMessages = messages.slice(0, -1);
  return historyMessages.map((msg) => ({
    role: msg.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: msg.content || '' }],
  }));
};

/**
 * Returns the content of the last user message to send via chat.sendMessage.
 */
const extractLastUserContent = (messages) => {
  const last = messages[messages.length - 1];
  return last?.content || '';
};

// ─── Unified interface ────────────────────────────────────────────────────────

/**
 * Checks whether a tenant has exceeded its monthly token budget.
 * Skips the check for 'default' and null tenants (dev/test compatibility).
 *
 * @param {string|null} tenantId
 * @param {object|null} config - ai_configs record with optional monthlyTokenLimit
 * @returns {Promise<{exceeded: boolean, used: number, limit: number}>}
 */
const checkAiTokenBudget = async (tenantId, config) => {
  if (!tenantId || tenantId === 'default') return { exceeded: false, used: 0, limit: 0 };
  const used = await getMonthlyUsage(tenantId);
  // 0 means "no limit" per the tenant schema convention (docs/DATABASE.md).
  // Use ?? so that an explicit null/undefined falls back to the default,
  // but 0 is preserved as "unlimited" and bypasses the block check.
  const limit = config?.monthlyTokenLimit ?? DEFAULT_MONTHLY_TOKEN_LIMIT;
  if (limit === 0) return { exceeded: false, used, limit: 0 };
  return { exceeded: used >= limit, used, limit };
};

/**
 * Routes a call to the correct provider. Enforces monthly token budget before
 * calling any external API. Returns a null-content result when budget exceeded.
 *
 * @param {string} provider
 * @param {Array} messages
 * @param {string|null} systemPrompt
 * @param {string|null} modelName
 * @param {string|null} tenantId
 * @param {object|null} config - ai_configs record (used for monthlyTokenLimit)
 * @returns {Promise<{content, tokensUsed, model}>}
 */
const dispatchToProvider = async (provider, messages, systemPrompt, modelName, tenantId = null, config = null) => {
  const budget = await checkAiTokenBudget(tenantId, config);
  if (budget.exceeded) {
    console.warn(`aiService.dispatchToProvider: token budget exceeded for tenant ${tenantId} (${budget.used}/${budget.limit})`);
    return { content: null, tokensUsed: 0, model: null };
  }

  if (provider === 'openai') return callOpenAi(messages, systemPrompt, modelName);
  if (provider === 'groq') return callGroq(messages, systemPrompt, modelName);
  if (provider === 'cloudflare') return callCloudflare(messages, systemPrompt, modelName);
  if (provider === 'gemini') return callGemini(messages, systemPrompt, modelName);
  return callClaude(messages, systemPrompt, modelName, config?.customApiKey || null);
};

/**
 * Unified AI response generator. Routes to the correct provider based on tenantConfig.
 * Fallback: if provider fails, logs error and returns null — never throws.
 *
 * @param {string} prompt - Single-turn prompt string
 * @param {object} tenantConfig - ai_configs record ({ provider, modelName, tenantId, ... })
 * @returns {Promise<string|null>}
 */
const generateResponse = async (prompt, tenantConfig) => {
  const provider = tenantConfig?.provider || 'claude';
  const modelName = tenantConfig?.modelName || null;
  const tenantId = tenantConfig?.tenantId || null;
  const messages = [{ role: 'user', content: prompt }];
  const systemPrompt = tenantConfig?.systemPrompt || null;

  try {
    const result = await dispatchToProvider(provider, messages, systemPrompt, modelName, tenantId, tenantConfig);
    return result.content;
  } catch (err) {
    console.error(`aiService.generateResponse [${provider}] error:`, err.message);
    return null;
  }
};

// ─── transformDraftText ───────────────────────────────────────────────────────

/**
 * Transformation prompt templates keyed by transformType. Each instructs the LLM
 * to return only the transformed text, without explanations or quotes, so the
 * response can be used directly as the new draft in the chat composer.
 */
const TRANSFORM_PROMPTS = {
  change_tone: 'Reescribe el siguiente texto con un tono más profesional y cordial, sin cambiar su significado ni agregar información nueva. Responde SOLO con el texto reescrito, sin explicaciones ni comillas.',
  translate: 'Traduce el siguiente texto al inglés si está en español, o al español si está en otro idioma. Responde SOLO con la traducción, sin explicaciones ni comillas.',
  fix_grammar: 'Corrige la ortografía y gramática del siguiente texto sin cambiar su significado ni tono. Responde SOLO con el texto corregido, sin explicaciones ni comillas.',
  simplify: 'Simplifica el siguiente texto para que sea más breve y fácil de entender, sin perder la información esencial. Responde SOLO con el texto simplificado, sin explicaciones ni comillas.',
};

/**
 * Applies an AI transformation (tone, translation, grammar, simplification) to a
 * chat composer draft. Reuses generateResponse — the unified multi-provider
 * interface — so it inherits provider fallback, timeout, and budget checks.
 * Never throws: returns null when the transformType is unknown or when
 * generateResponse itself resolves to null (provider unavailable/demo mode/error).
 *
 * @param {string} text - Draft text from the chat composer
 * @param {string} transformType - One of TRANSFORM_PROMPTS keys
 * @param {object} tenantConfig - ai_configs record ({ provider, modelName, tenantId, ... })
 * @returns {Promise<string|null>}
 */
const transformDraftText = async (text, transformType, tenantConfig) => {
  const template = TRANSFORM_PROMPTS[transformType];
  if (!template) return null;

  const prompt = `${template}\n\nTexto:\n${text}`;
  return generateResponse(prompt, tenantConfig);
};

// ─── generateReply (legacy — used by aiPipeline.js) ──────────────────────────

/**
 * Multi-turn reply generator — used by aiPipeline.js.
 * Routes to the configured provider; preserves existing call signature.
 *
 * Before dispatching to the LLM, enriches the system prompt with relevant
 * document chunks from the trainable KB (Phase 6B) when tenantId is real.
 * Falls back silently if the KB lookup fails — never blocks the reply.
 *
 * @param {Array<{role,content}>} conversationHistory
 * @param {string|null} systemPrompt
 * @param {object} config - ai_configs record (must include tenantId for budget check)
 * @param {string} [kbContext] - context already provided by the caller (KB articles)
 * @returns {Promise<{content: string|null, tokensUsed: number, model: string|null}>}
 */
const generateReply = async (conversationHistory, systemPrompt, config, kbContext = '') => {
  const provider = config?.provider || 'claude';
  const modelName = config?.modelName || null;
  const tenantId = config?.tenantId || null;

  // Phase 6B: enrich with document-chunk context when tenant is real
  const enrichedKbContext = await appendDocumentChunkContext(tenantId, conversationHistory, kbContext);

  const effectivePrompt = buildEffectiveSystemPrompt(systemPrompt, enrichedKbContext);
  const messages = conversationHistory.map(normalizeHistoryMessage);

  try {
    return await dispatchToProvider(provider, messages, effectivePrompt, modelName, tenantId, config);
  } catch (err) {
    console.error(`aiService.generateReply [${provider}] error:`, err.message);
    return { content: null, tokensUsed: 0, model: null };
  }
};

/**
 * Looks up relevant document chunks for the last user message and appends
 * them to the existing KB context string.
 * Returns the original kbContext unchanged when tenantId is absent or 'default'.
 *
 * @param {string|null} tenantId
 * @param {Array<{role,content}>} history
 * @param {string} existingKbContext
 * @returns {Promise<string>}
 */
const appendDocumentChunkContext = async (tenantId, history, existingKbContext) => {
  if (!tenantId || tenantId === 'default') return existingKbContext;

  try {
    const lastUserMessage = findLastUserMessage(history);
    if (!lastUserMessage) return existingKbContext;

    const { buildKnowledgeContext } = require('./knowledgeBaseDocumentService');
    const chunkContext = await buildKnowledgeContext(tenantId, lastUserMessage);
    if (!chunkContext) return existingKbContext;

    return existingKbContext
      ? `${existingKbContext}\n\nCONTEXTO DE BASE DE CONOCIMIENTO:\n${chunkContext}`
      : `CONTEXTO DE BASE DE CONOCIMIENTO:\n${chunkContext}`;
  } catch (err) {
    console.warn('aiService.appendDocumentChunkContext: KB lookup failed (non-fatal):', err.message);
    return existingKbContext;
  }
};

/**
 * Returns the content of the last user-role message in the history array.
 * Used to derive the search query for document-chunk retrieval.
 *
 * @param {Array<{role,content}>} history
 * @returns {string|null}
 */
const findLastUserMessage = (history) => {
  if (!Array.isArray(history) || history.length === 0) return null;
  for (let i = history.length - 1; i >= 0; i--) {
    const msg = history[i];
    const role = msg.role || (msg.senderId === 'ai' ? 'assistant' : 'user');
    if (role === 'user') return msg.content || msg.text || null;
  }
  return null;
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

/**
 * Returns the default model name for a given provider.
 */
const resolveDefaultModel = (provider) => {
  const defaults = {
    openai: DEFAULT_AI_MODEL_OPENAI,
    groq: DEFAULT_AI_MODEL_GROQ,
    cloudflare: DEFAULT_AI_MODEL_CLOUDFLARE,
    gemini: DEFAULT_AI_MODEL_GEMINI,
  };
  return defaults[provider] || DEFAULT_AI_MODEL_CLAUDE;
};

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
                 monthlyTokenLimit, customApiKey, aiPersona, allowGeneralKnowledge,
                 useQuickRepliesAsSource, createdAt, updatedAt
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

  const resolvedModel = data.modelName || resolveDefaultModel(resolvedProvider);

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
    customApiKey: data.customApiKey !== undefined ? data.customApiKey : existing.customApiKey,
    aiPersona: data.aiPersona !== undefined ? data.aiPersona : existing.aiPersona,
    allowGeneralKnowledge: data.allowGeneralKnowledge !== undefined ? Boolean(data.allowGeneralKnowledge) : existing.allowGeneralKnowledge,
    useQuickRepliesAsSource: data.useQuickRepliesAsSource !== undefined ? Boolean(data.useQuickRepliesAsSource) : existing.useQuickRepliesAsSource,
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
    .input('customApiKey', db.mssql.NVarChar(500), config.customApiKey || null)
    .input('aiPersona', db.mssql.NVarChar(2000), config.aiPersona || null)
    .input('allowGeneralKnowledge', db.mssql.Bit, config.allowGeneralKnowledge ? 1 : 0)
    .input('useQuickRepliesAsSource', db.mssql.Bit, config.useQuickRepliesAsSource ? 1 : 0)
    .input('updatedAt', db.mssql.DateTime2, new Date())
    .query(`
      IF EXISTS (SELECT 1 FROM dbo.ai_configs WHERE tenantId = @tenantId)
        UPDATE dbo.ai_configs
        SET isEnabled = @isEnabled, provider = @provider, modelName = @modelName,
            systemPrompt = @systemPrompt, autoReplyEnabled = @autoReplyEnabled,
            escalationEnabled = @escalationEnabled, escalationKeywords = @escalationKeywords,
            monthlyTokenLimit = @monthlyTokenLimit, customApiKey = @customApiKey,
            aiPersona = @aiPersona, allowGeneralKnowledge = @allowGeneralKnowledge,
            useQuickRepliesAsSource = @useQuickRepliesAsSource,
            updatedAt = @updatedAt
        WHERE tenantId = @tenantId
      ELSE
        INSERT INTO dbo.ai_configs (id, tenantId, isEnabled, provider, modelName, systemPrompt,
            autoReplyEnabled, escalationEnabled, escalationKeywords, monthlyTokenLimit, customApiKey,
            aiPersona, allowGeneralKnowledge, useQuickRepliesAsSource)
        VALUES (@id, @tenantId, @isEnabled, @provider, @modelName, @systemPrompt,
            @autoReplyEnabled, @escalationEnabled, @escalationKeywords, @monthlyTokenLimit, @customApiKey,
            @aiPersona, @allowGeneralKnowledge, @useQuickRepliesAsSource)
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
  customApiKey: row.customApiKey || null,
  aiPersona: row.aiPersona || null,
  allowGeneralKnowledge: Boolean(row.allowGeneralKnowledge),
  useQuickRepliesAsSource: Boolean(row.useQuickRepliesAsSource),
  createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
  updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : row.updatedAt,
});

const safeParseJson = (value, fallback) => {
  if (!value) return fallback;
  try { return JSON.parse(value); } catch { return fallback; }
};

// ─── upsertAiConfigForPlan ────────────────────────────────────────────────────

/**
 * Applies the billing-plan default AI configuration to a tenant.
 * Called automatically after tenant creation (BILLING-IA-04) so every new
 * tenant starts with the correct provider, model, and token budget for its plan
 * without requiring manual configuration.
 *
 * Falls back to 'free' when the plan name is not found in AI_DEFAULTS_BY_PLAN.
 * DB errors propagate to saveAiConfig, which already has its own memory fallback.
 *
 * @param {string} tenantId - UUID of the tenant to configure
 * @param {string} plan     - Billing plan key ('trial'|'free'|'pro'|'business'|'enterprise')
 * @returns {Promise<object>} The saved AI config object
 */
const upsertAiConfigForPlan = async (tenantId, plan) => {
  const knownPlan = AI_DEFAULTS_BY_PLAN[plan];
  if (!knownPlan) {
    console.warn(`aiService.upsertAiConfigForPlan: unknown plan '${plan}', falling back to 'free'`);
  }
  const defaults = knownPlan || AI_DEFAULTS_BY_PLAN['free'];
  return saveAiConfig(tenantId, defaults);
};

// ─── Public API ───────────────────────────────────────────────────────────────

module.exports = {
  generateResponse,
  generateReply,
  transformDraftText,
  getAiConfig,
  saveAiConfig,
  upsertAiConfigForPlan,
  getMonthlyUsage,
  logInteraction,
  checkAiTokenBudget,
  DEFAULT_AI_MODEL: DEFAULT_AI_MODEL_CLAUDE,
  VALID_PROVIDERS,
};
