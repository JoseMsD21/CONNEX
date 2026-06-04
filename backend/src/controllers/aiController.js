/**
 * aiController.js — Handles AI configuration and usage endpoints.
 *
 * Routes:
 *   GET  /api/ai/config  — returns current tenant AI config (no API key exposed)
 *   PUT  /api/ai/config  — saves AI config for the tenant
 *   GET  /api/ai/usage   — returns token usage for the current month
 *
 * All endpoints require JWT auth (enforced in aiRoutes.js).
 */

const aiService = require('../services/aiService');
const { sendSuccess, sendError } = require('../utils/response');

const DEFAULT_TENANT_ID = 'default';
const MONTHLY_RESET_DAY = 1;

const resolveTenantId = (request) => request.user?.tenantId || DEFAULT_TENANT_ID;

// ─── GET /api/ai/config ───────────────────────────────────────────────────────

exports.getConfig = async (request, reply) => {
  try {
    const tenantId = resolveTenantId(request);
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

// Removes internal or sensitive fields before sending to the client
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
  createdAt: config.createdAt,
  updatedAt: config.updatedAt,
});

// ─── PUT /api/ai/config ───────────────────────────────────────────────────────

const ALLOWED_CONFIG_FIELDS = new Set([
  'isEnabled', 'autoReplyEnabled', 'escalationEnabled',
  'escalationKeywords', 'systemPrompt', 'monthlyTokenLimit',
]);

exports.updateConfig = async (request, reply) => {
  try {
    const tenantId = resolveTenantId(request);
    const body = request.body || {};

    const configData = extractAllowedFields(body);
    if (Object.keys(configData).length === 0) {
      return sendError(reply, 'No se proporcionaron campos válidos para actualizar', 400);
    }

    const saved = await aiService.saveAiConfig(tenantId, configData);
    const safeConfig = omitSensitiveFields(saved);

    sendSuccess(reply, { config: safeConfig });
  } catch (error) {
    request.log.error({ err: error }, 'aiController.updateConfig error');
    sendError(reply, 'Error al guardar configuración de IA', 500);
  }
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
    const tenantId = resolveTenantId(request);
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
 */
