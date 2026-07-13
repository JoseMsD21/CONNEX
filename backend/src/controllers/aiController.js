/**
 * aiController.js — Handles AI configuration and usage endpoints.
 *
 * Routes:
 *   GET  /api/ai/config  — returns current tenant AI config (no API key exposed)
 *   PUT  /api/ai/config  — saves AI config for the tenant
 *   GET  /api/ai/usage   — returns token usage for the current month
 *
 * All endpoints require JWT auth + resolveTenant middleware (injected via aiRoutes.js).
 * request.tenantId is set by resolveTenant before any handler runs.
 */

const aiService = require('../services/aiService');
const aiSuggestionsService = require('../services/aiSuggestionsService');
const plansService = require('../services/plansService');
const { encryptApiKey } = require('../utils/cryptoUtils');
const { sendSuccess, sendError } = require('../utils/response');

const suggestionThrottleMap = new Map();
const SUGGESTION_THROTTLE_MS = 1500;

const MONTHLY_RESET_DAY = 1;

const ALLOWED_CONFIG_FIELDS = new Set([
  'isEnabled', 'autoReplyEnabled', 'escalationEnabled',
  'escalationKeywords', 'systemPrompt', 'monthlyTokenLimit',
  'aiPersona', 'allowGeneralKnowledge', 'useQuickRepliesAsSource',
]);

// ─── GET /api/ai/config ───────────────────────────────────────────────────────

exports.getConfig = async (request, reply) => {
  try {
    const tenantId = request.tenantId;
    const config = await aiService.getAiConfig(tenantId);
    const safeConfig = omitSensitiveFields(config);
    // Inform the frontend whether the API key is configured without exposing it
    safeConfig.apiKeyConfigured = Boolean(process.env.ANTHROPIC_API_KEY);
    sendSuccess(reply, { config: safeConfig });
  } catch (error) {
    request.log.error({ err: error }, 'aiController.getConfig error');
    sendError(reply, 'Error al obtener configuración de IA', 500);
  }
};

// Removes internal or sensitive fields before sending to the client.
// customApiKey is never returned — only a boolean presence indicator is exposed.
const omitSensitiveFields = (config) => ({
  id: config.id,
  tenantId: config.tenantId,
  isEnabled: config.isEnabled,
  provider: config.provider,
  modelName: config.modelName,
  systemPrompt: config.systemPrompt,
  autoReplyEnabled: config.autoReplyEnabled,
  escalationEnabled: config.escalationEnabled,
  escalationKeywords: config.escalationKeywords,
  monthlyTokenLimit: config.monthlyTokenLimit,
  hasCustomKey: Boolean(config.customApiKey),
  aiPersona: config.aiPersona,
  allowGeneralKnowledge: config.allowGeneralKnowledge,
  useQuickRepliesAsSource: config.useQuickRepliesAsSource,
  createdAt: config.createdAt,
  updatedAt: config.updatedAt,
});

// ─── PUT /api/ai/config ───────────────────────────────────────────────────────

exports.updateConfig = async (request, reply) => {
  try {
    const tenantId = request.tenantId;
    const body = request.body || {};

    const configData = extractAllowedFields(body);
    const resolvedConfigData = await applyCustomApiKey(body, configData, tenantId, reply);
    // applyCustomApiKey returns null when it has already sent an error response
    if (resolvedConfigData === null) return;

    if (Object.keys(resolvedConfigData).length === 0) {
      return sendError(reply, 'No se proporcionaron campos válidos para actualizar', 400);
    }

    const saved = await aiService.saveAiConfig(tenantId, resolvedConfigData);
    const safeConfig = omitSensitiveFields(saved);

    sendSuccess(reply, { config: safeConfig });
  } catch (error) {
    request.log.error({ err: error }, 'aiController.updateConfig error');
    sendError(reply, 'Error al guardar configuración de IA', 500);
  }
};

/**
 * Handles BYOK (Bring Your Own Key) logic for customApiKey in PUT /api/ai/config.
 * Returns the enriched configData, or null if a response was already sent (error path).
 *
 * Rules:
 *   - undefined in body → field not touched, pass through as-is
 *   - null or '' in body → delete the key (write null to DB)
 *   - non-empty string → validate enterprise plan, encrypt, persist
 */
const applyCustomApiKey = async (body, configData, tenantId, reply) => {
  if (body.customApiKey === undefined) return configData;

  const rawKey = body.customApiKey;

  if (rawKey === null || rawKey === '') {
    return { ...configData, customApiKey: null };
  }

  const { currentPlan } = await plansService.getPlansWithCurrentPlan(tenantId);
  if (currentPlan !== 'enterprise') {
    sendError(reply, 'Requiere plan Enterprise para usar una API key personalizada', 403);
    return null;
  }

  if (!process.env.ENCRYPTION_KEY) {
    sendError(reply, 'El servidor no tiene ENCRYPTION_KEY configurada para guardar la API key', 500);
    return null;
  }

  const encryptedKey = encryptApiKey(rawKey);
  return { ...configData, customApiKey: encryptedKey };
};

const extractAllowedFields = (body) => {
  const result = {};
  for (const key of ALLOWED_CONFIG_FIELDS) {
    if (body[key] !== undefined) result[key] = body[key];
  }
  return result;
};

// ─── GET /api/ai/usage ────────────────────────────────────────────────────────

exports.getUsage = async (request, reply) => {
  try {
    const tenantId = request.tenantId;
    const config = await aiService.getAiConfig(tenantId);
    const tokensUsed = await aiService.getMonthlyUsage(tenantId);

    const limit = config.monthlyTokenLimit;
    const percentage = limit > 0 ? Math.min(100, Math.round((tokensUsed / limit) * 100)) : 0;
    const resetDate = buildMonthResetDate();

    sendSuccess(reply, { tokensUsed, limit, percentage, resetDate });
  } catch (error) {
    request.log.error({ err: error }, 'aiController.getUsage error');
    sendError(reply, 'Error al obtener uso de tokens', 500);
  }
};

const buildMonthResetDate = () => {
  const now = new Date();
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, MONTHLY_RESET_DAY);
  return nextMonth.toISOString();
};

/*
 * curl examples:
 *
 * GET config:
 *   curl -s -b "connex_access=<token>" http://localhost:4000/api/ai/config
 *
 * PUT config:
 *   curl -s -X PUT -b "connex_access=<token>" \
 *     -H "Content-Type: application/json" \
 *     -d '{"isEnabled":true,"autoReplyEnabled":true,"systemPrompt":"Eres un asistente de soporte."}' \
 *     http://localhost:4000/api/ai/config
 *
 * GET usage:
 *   curl -s -b "connex_access=<token>" http://localhost:4000/api/ai/usage
 *
 * POST suggest-reply:
 *   curl -s -X POST -b "connex_access=<token>" \
 *     -H "Content-Type: application/json" \
 *     -d '{"conversationId":"<id>","currentDraft":"Hola"}' \
 *     http://localhost:4000/api/ai/suggest-reply
 *
 * POST transform-draft:
 *   curl -s -X POST -b "connex_access=<token>" \
 *     -H "Content-Type: application/json" \
 *     -d '{"text":"q tal como stas","transformType":"fix_grammar"}' \
 *     http://localhost:4000/api/ai/transform-draft
 */

// ─── POST /api/ai/suggest-reply ───────────────────────────────────────────────

exports.suggestReply = async (request, reply) => {
  try {
    const { conversationId, currentDraft = '' } = request.body || {};

    if (!conversationId) {
      return sendError(reply, 'conversationId es requerido', 400);
    }

    const throttleKey = `${request.tenantId}:${request.user.sub}`;
    const lastCallTime = suggestionThrottleMap.get(throttleKey) || 0;
    const now = Date.now();
    if (now - lastCallTime < SUGGESTION_THROTTLE_MS) {
      return sendSuccess(reply, { suggestions: [] });
    }
    suggestionThrottleMap.set(throttleKey, now);

    const suggestions = await aiSuggestionsService.generateSuggestions(
      conversationId,
      request.tenantId,
      currentDraft
    );

    return sendSuccess(reply, { suggestions });
  } catch (error) {
    request.log.error({ err: error }, 'aiController.suggestReply error');
    return sendError(reply, 'Error al generar sugerencias', 500);
  }
};

// ─── POST /api/ai/transform-draft ─────────────────────────────────────────────

const TRANSFORM_TYPES = ['change_tone', 'translate', 'fix_grammar', 'simplify'];
// Dedicated throttle map (separate from suggestionThrottleMap) so a burst of
// transform-draft calls never consumes/collides with the suggest-reply throttle
// window for the same agent, and vice versa. Same 1500ms window as suggest-reply
// since both are direct, costly LLM calls (SUGGESTION_THROTTLE_MS reused on purpose).
const transformThrottleMap = new Map();

exports.transformDraft = async (request, reply) => {
  try {
    const { text, transformType } = request.body || {};

    if (!text || !transformType) {
      return sendError(reply, 'text y transformType son requeridos', 400);
    }
    if (!TRANSFORM_TYPES.includes(transformType)) {
      return sendError(reply, 'transformType inválido', 400);
    }

    const throttleKey = `transform:${request.tenantId}:${request.user.sub}`;
    const lastCallTime = transformThrottleMap.get(throttleKey) || 0;
    const now = Date.now();
    if (now - lastCallTime < SUGGESTION_THROTTLE_MS) {
      return sendSuccess(reply, { transformedText: null, throttled: true });
    }
    transformThrottleMap.set(throttleKey, now);

    const tenantConfig = await aiService.getAiConfig(request.tenantId);
    const transformedText = await aiService.transformDraftText(text, transformType, tenantConfig);

    return sendSuccess(reply, { transformedText });
  } catch (error) {
    request.log.error({ err: error }, 'aiController.transformDraft error');
    return sendError(reply, 'Error al transformar el borrador', 500);
  }
};
