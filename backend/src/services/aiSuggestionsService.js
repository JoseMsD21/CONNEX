/**
 * aiSuggestionsService.js — Generates real-time reply suggestions for agents.
 *
 * Uses the last client message as the search query for KB articles,
 * builds a structured prompt, calls the AI provider, and parses
 * exactly 3 suggestions from the JSON response.
 *
 * Never throws to the caller — all errors produce an empty suggestions array.
 */

const { generateResponse, logInteraction, getAiConfig } = require('./aiService');
const { searchRelevant } = require('./knowledgeBaseService');
const chatService = require('./chatService');
const quickRepliesService = require('./quickRepliesService');

const MAX_HISTORY_MESSAGES = 5;
const MAX_KB_ARTICLES = 3;
const SUGGESTION_LOG_PREFIX = '[suggestion]';

// COMP-03: fixed reply returned when allowGeneralKnowledge=false and no KB article matched —
// the LLM is never called in this case, avoiding a confident-sounding but unfounded answer.
const NO_KNOWLEDGE_FALLBACK_MESSAGE =
  'No tengo información suficiente en la base de conocimiento para responder esto con precisión. ' +
  'Te recomiendo derivar la consulta a un agente humano.';

// ─── extractLastClientQuery ───────────────────────────────────────────────────

/**
 * Iterates messages in reverse to find the most recent non-agent message.
 * @param {Array} messages
 * @returns {string|null}
 */
const extractLastClientQuery = (messages) => {
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (msg.senderId !== 'agent' && msg.senderId !== 'ai') {
      return msg.content || null;
    }
  }
  return null;
};

// ─── buildHistoryLines ────────────────────────────────────────────────────────

/**
 * Formats the last MAX_HISTORY_MESSAGES as a readable conversation transcript.
 * @param {Array} messages
 * @returns {string}
 */
const buildHistoryLines = (messages) => {
  const recentMessages = messages.slice(-MAX_HISTORY_MESSAGES);
  return recentMessages
    .map((msg) => {
      const isAgentSide = msg.senderId === 'agent' || msg.senderId === 'ai';
      const label = isAgentSide ? '[agent]' : '[customer]';
      return `${label}: ${msg.content}`;
    })
    .join('\n');
};

// ─── buildPersonaBlock ─────────────────────────────────────────────────────────

/**
 * Returns a brand-persona preamble to prepend to the prompt.
 * Returns '' when no persona is configured, so the prompt stays byte-identical
 * to the pre-COMP-03 behavior — no regression for tenants that never set it.
 * @param {string|null} aiPersona
 * @returns {string}
 */
const buildPersonaBlock = (aiPersona) => {
  if (!aiPersona || !aiPersona.trim()) return '';
  return `Tu identidad de marca: ${aiPersona.trim()}\n\n`;
};

// ─── buildQuickRepliesBlock ────────────────────────────────────────────────────

/**
 * Formats the tenant's quick replies as an additional context block.
 * Returns '' when the list is empty (toggle off or no quick replies saved)
 * so the prompt shape does not change — no regression for the default case.
 * @param {Array<{shortcut:string, content:string}>} quickReplies
 * @returns {string}
 */
const buildQuickRepliesBlock = (quickReplies) => {
  if (!quickReplies || quickReplies.length === 0) return '';
  const lines = quickReplies.map((qr) => `${qr.shortcut}: ${qr.content}`).join('\n---\n');
  return `
Company quick replies (use as tone/content reference when relevant):
<QUICK_REPLIES>
${lines}
</QUICK_REPLIES>
`;
};

// ─── buildSuggestionPrompt ────────────────────────────────────────────────────

/**
 * Assembles the full prompt sent to the AI model.
 * @param {string} historyLines
 * @param {Array} kbArticles
 * @param {string} currentDraft
 * @param {string|null} [aiPersona] - tenant brand voice, prepended when present
 * @param {Array} [quickReplies] - tenant quick replies, appended as extra context when present
 * @returns {string}
 */
const buildSuggestionPrompt = (historyLines, kbArticles, currentDraft, aiPersona = null, quickReplies = []) => {
  const kbBlock = kbArticles.length > 0
    ? kbArticles.map((a) => a.content).join('\n---\n')
    : '(no relevant articles found)';

  const draftBlock = currentDraft?.trim()
    ? currentDraft.trim()
    : '(the agent has not started typing yet)';

  const personaBlock = buildPersonaBlock(aiPersona);
  const quickRepliesBlock = buildQuickRepliesBlock(quickReplies);

  return `${personaBlock}You are a customer support assistant for an omnichannel platform.
Your task is to generate exactly 3 short reply suggestions for a support agent.

Rules:
- Reply in the SAME LANGUAGE as the customer's last message.
- Each suggestion must be 1-2 sentences maximum. No more.
- Suggestions must be appropriate for WhatsApp, Telegram, or web chat.
- Do NOT use markdown, bullet points, asterisks, or emojis.
- Do NOT include any text outside the JSON object.
- Output ONLY valid JSON with this exact structure:
{"suggestions": ["text1", "text2", "text3"]}

Conversation history (oldest to newest):
<HISTORY>
${historyLines}
</HISTORY>

Relevant knowledge base context (use if applicable, ignore if not relevant):
<KB>
${kbBlock}
</KB>
${quickRepliesBlock}
Agent's current draft (the agent has started typing this reply — use it as direction):
<DRAFT>
${draftBlock}
</DRAFT>

Generate the 3 suggestions now:`;
};

// ─── parseSuggestionsFromResponse ─────────────────────────────────────────────

/**
 * Extracts the suggestions array from the raw AI JSON response.
 * Returns [] on any parsing failure — never throws.
 * @param {string|null} rawResponse
 * @returns {string[]}
 */
const parseSuggestionsFromResponse = (rawResponse) => {
  if (!rawResponse) return [];
  try {
    const parsed = JSON.parse(rawResponse.trim());
    if (Array.isArray(parsed.suggestions) && parsed.suggestions.length >= 1) {
      return parsed.suggestions.slice(0, 3);
    }
    return [];
  } catch {
    console.warn('aiSuggestionsService: JSON parse failed on Claude response');
    return [];
  }
};

// ─── resolveQuickRepliesContext ────────────────────────────────────────────────

/**
 * Fetches the tenant's quick replies for use as extra prompt context, only when
 * useQuickRepliesAsSource is enabled. Never throws — a lookup failure just means
 * no quick-replies context is added, the suggestion flow always continues.
 * @param {object} tenantConfig
 * @param {string} tenantId
 * @returns {Promise<Array>}
 */
const resolveQuickRepliesContext = async (tenantConfig, tenantId) => {
  if (!tenantConfig.useQuickRepliesAsSource) return [];
  try {
    return await quickRepliesService.listQuickReplies(tenantId);
  } catch (err) {
    console.warn('aiSuggestionsService: quick replies lookup failed, continuing without them:', err.message);
    return [];
  }
};

// ─── returnNoKnowledgeFallback ─────────────────────────────────────────────────

/**
 * Handles allowGeneralKnowledge=false with zero KB matches: skips the LLM call
 * entirely (never guess without a knowledge-base source) but still logs the
 * interaction so it stays visible in analytics, matching every other path.
 * @param {string} tenantId
 * @param {string} conversationId
 * @returns {Promise<string[]>}
 */
const returnNoKnowledgeFallback = async (tenantId, conversationId) => {
  await logInteraction({
    tenantId,
    conversationId,
    messageId: null,
    prompt: `${SUGGESTION_LOG_PREFIX} (skipped — allowGeneralKnowledge=false, no KB match)`,
    response: NO_KNOWLEDGE_FALLBACK_MESSAGE,
    tokensUsed: 0,
    modelUsed: null,
    latencyMs: 0,
    wasEscalated: false,
  });
  return [NO_KNOWLEDGE_FALLBACK_MESSAGE];
};

// ─── generateSuggestions ──────────────────────────────────────────────────────

/**
 * Main entry point. Fetches conversation context, builds the prompt,
 * calls the AI provider, and returns up to 3 suggestion strings.
 * Always returns an array — empty on any error or missing prerequisite.
 *
 * @param {string} conversationId
 * @param {string} tenantId
 * @param {string} [currentDraft='']
 * @returns {Promise<string[]>}
 */
const generateSuggestions = async (conversationId, tenantId, currentDraft = '') => {
  try {
    const conversation = await chatService.getConversationById(conversationId, tenantId);
    if (!conversation) return [];

    const messages = conversation.messages || [];
    const lastClientQuery = extractLastClientQuery(messages);
    if (!lastClientQuery) return [];

    const tenantConfig = await getAiConfig(tenantId);

    let kbArticles = [];
    try {
      kbArticles = await searchRelevant(tenantId, lastClientQuery, MAX_KB_ARTICLES);
    } catch (kbErr) {
      console.warn('aiSuggestionsService: KB search failed, continuing without context:', kbErr.message);
    }
    kbArticles = kbArticles || [];

    if (!tenantConfig.allowGeneralKnowledge && kbArticles.length === 0) {
      return returnNoKnowledgeFallback(tenantId, conversationId);
    }

    const quickReplies = await resolveQuickRepliesContext(tenantConfig, tenantId);
    const historyLines = buildHistoryLines(messages);
    const prompt = buildSuggestionPrompt(historyLines, kbArticles, currentDraft, tenantConfig.aiPersona, quickReplies);

    const startTime = Date.now();
    const rawResponse = await generateResponse(prompt, tenantConfig);
    const latencyMs = Date.now() - startTime;

    const suggestions = parseSuggestionsFromResponse(rawResponse);

    await logInteraction({
      tenantId,
      conversationId,
      messageId: null,
      prompt: `${SUGGESTION_LOG_PREFIX} ${prompt}`,
      response: rawResponse || '',
      tokensUsed: 0,
      modelUsed: tenantConfig?.modelName || null,
      latencyMs,
      wasEscalated: false,
    });

    return suggestions;
  } catch (err) {
    console.warn('aiSuggestionsService.generateSuggestions error:', err.message);
    return [];
  }
};

module.exports = { generateSuggestions, parseSuggestionsFromResponse };
