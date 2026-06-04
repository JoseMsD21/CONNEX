/**
 * sentimentAnalyzer.js — Classifies incoming message sentiment using Claude API.
 *
 * When AI is enabled: calls Claude with a compact classification prompt.
 * When AI is disabled or ANTHROPIC_API_KEY is absent: returns neutral with 0 confidence.
 *
 * Used by the AI pipeline to decide whether to escalate a conversation
 * before generating an automatic reply.
 */

const SENTIMENT_PROMPT = `Classify the sentiment of the following customer message.
Reply with ONLY a JSON object — no explanation, no markdown:
{"sentiment":"positive"|"neutral"|"negative"|"urgent","confidence":0.0-1.0}

Rules:
- "urgent": medical emergency, angry threats, "I want to cancel immediately", "this is unacceptable"
- "negative": complaints, frustration, disappointment, repeated unanswered questions
- "positive": thanks, satisfaction, praise
- "neutral": information requests, factual questions

Message:`;

const DEMO_RESULT = { sentiment: 'neutral', confidence: 0 };

// ─── analyze ──────────────────────────────────────────────────────────────────

/**
 * Analyzes the sentiment of a text message.
 * Safe to call without ANTHROPIC_API_KEY — returns neutral in that case.
 *
 * @param {string} text — Message content to analyze
 * @param {object} aiConfig — Tenant AI config ({ isEnabled, escalationEnabled })
 * @returns {Promise<{ sentiment: string, confidence: number }>}
 */
const analyze = async (text, aiConfig) => {
  if (!shouldAnalyze(text, aiConfig)) return DEMO_RESULT;

  const client = getAnthropicClient();
  if (!client) return DEMO_RESULT;

  try {
    return await callClaudeForSentiment(client, text);
  } catch (err) {
    console.error('sentimentAnalyzer.analyze error:', err.message);
    return DEMO_RESULT;
  }
};

const shouldAnalyze = (text, aiConfig) =>
  Boolean(text) &&
  aiConfig?.isEnabled &&
  aiConfig?.escalationEnabled;

// ─── Private helpers ──────────────────────────────────────────────────────────

let cachedClient = null;

const getAnthropicClient = () => {
  if (cachedClient) return cachedClient;
  if (!process.env.ANTHROPIC_API_KEY) return null;

  const Anthropic = require('@anthropic-ai/sdk');
  cachedClient = new Anthropic.default({ apiKey: process.env.ANTHROPIC_API_KEY });
  return cachedClient;
};

const callClaudeForSentiment = async (client, text) => {
  const safeText = text.slice(0, 500); // Limit context to reduce token cost

  const response = await client.messages.create({
    model: process.env.AI_DEFAULT_MODEL || 'claude-sonnet-4-6',
    max_tokens: 60,
    messages: [{ role: 'user', content: `${SENTIMENT_PROMPT}\n${safeText}` }],
  });

  const raw = response.content[0]?.text?.trim() || '';
  return parseSentimentJson(raw);
};

const parseSentimentJson = (raw) => {
  try {
    const parsed = JSON.parse(raw);
    const validSentiments = new Set(['positive', 'neutral', 'negative', 'urgent']);
    if (!validSentiments.has(parsed.sentiment)) return DEMO_RESULT;
    return {
      sentiment: parsed.sentiment,
      confidence: typeof parsed.confidence === 'number' ? Math.min(1, Math.max(0, parsed.confidence)) : 0,
    };
  } catch {
    return DEMO_RESULT;
  }
};

module.exports = { analyze };
