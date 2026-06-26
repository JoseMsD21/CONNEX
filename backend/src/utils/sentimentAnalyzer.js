/**
 * sentimentAnalyzer.js — Classifies incoming message sentiment using the tenant's
 * configured AI provider via aiService.generateResponse.
 *
 * Provider-agnostic: respects the tenant's provider (Claude, OpenAI, Groq, Gemini,
 * Cloudflare) configured in ai_configs. Falls back to Claude defaults when no
 * tenantConfig is supplied (safe for internal callers that don't have tenant context).
 *
 * When AI is disabled or the API key is absent: returns neutral with 0 confidence.
 * Used by the AI pipeline to decide whether to escalate a conversation before
 * generating an automatic reply.
 */

const aiService = require('../services/aiService');

const SENTIMENT_PROMPT = `Classify the sentiment of the following customer message.
Reply with ONLY a JSON object — no explanation, no markdown:
{"sentiment":"positive"|"neutral"|"negative"|"urgent","confidence":0.0-1.0}

Rules:
- "urgent": medical emergency, angry threats, "I want to cancel immediately", "this is unacceptable"
- "negative": complaints, frustration, disappointment, repeated unanswered questions
- "positive": thanks, satisfaction, praise
- "neutral": information requests, factual questions

Message:`;

// Returned when AI is disabled, the key is missing, or parsing fails
const FALLBACK_RESULT = { sentiment: 'neutral', confidence: 0 };

// Maximum characters sent to the LLM — keeps token cost low for classification
const MAX_TEXT_CHARS = 500;

// Default config used when the caller does not supply a tenantConfig.
// Mirrors the Claude provider behaviour that existed before this refactor,
// so callers without tenant context see no observable behaviour change.
const DEFAULT_SENTIMENT_CONFIG = {
  provider: 'claude',
  modelName: process.env.AI_DEFAULT_MODEL || 'claude-sonnet-4-6',
  systemPrompt: null,
};

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Analyzes the sentiment of a text message using the tenant's configured provider.
 * Safe to call without any API key — returns neutral in that case.
 *
 * @param {string} text           - Message content to analyze
 * @param {object} aiConfig       - Tenant AI config ({ isEnabled, escalationEnabled, ... })
 * @param {object} [tenantConfig] - Full ai_configs record ({ provider, modelName, ... }).
 *                                  When omitted, falls back to Claude with the env-default model.
 * @returns {Promise<{ sentiment: string, confidence: number }>}
 */
const analyze = async (text, aiConfig, tenantConfig) => {
  if (!shouldAnalyze(text, aiConfig)) return FALLBACK_RESULT;

  const resolvedConfig = buildResolvedConfig(tenantConfig);
  const prompt = buildSentimentPrompt(text);

  try {
    const raw = await aiService.generateResponse(prompt, resolvedConfig);
    if (!raw) return FALLBACK_RESULT;
    return parseSentimentJson(raw.trim());
  } catch (err) {
    console.error('sentimentAnalyzer.analyze error:', err.message);
    return FALLBACK_RESULT;
  }
};

// ─── Private helpers ──────────────────────────────────────────────────────────

const shouldAnalyze = (text, aiConfig) =>
  Boolean(text) &&
  aiConfig?.isEnabled &&
  aiConfig?.escalationEnabled;

/**
 * Builds the effective provider config for the sentiment call.
 * If tenantConfig is supplied and has a provider, use it.
 * Otherwise fall back to the Claude default so existing callers are unaffected.
 */
const buildResolvedConfig = (tenantConfig) => {
  if (tenantConfig?.provider) return tenantConfig;
  return DEFAULT_SENTIMENT_CONFIG;
};

const buildSentimentPrompt = (text) =>
  `${SENTIMENT_PROMPT}\n${text.slice(0, MAX_TEXT_CHARS)}`;

const parseSentimentJson = (raw) => {
  try {
    const parsed = JSON.parse(raw);
    const validSentiments = new Set(['positive', 'neutral', 'negative', 'urgent']);
    if (!validSentiments.has(parsed.sentiment)) return FALLBACK_RESULT;
    return {
      sentiment: parsed.sentiment,
      confidence: typeof parsed.confidence === 'number'
        ? Math.min(1, Math.max(0, parsed.confidence))
        : 0,
    };
  } catch {
    return FALLBACK_RESULT;
  }
};

module.exports = { analyze };
