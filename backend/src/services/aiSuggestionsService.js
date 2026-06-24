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

const MAX_HISTORY_MESSAGES = 5;
const MAX_KB_ARTICLES = 3;
const SUGGESTION_LOG_PREFIX = '[suggestion]';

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

// ─── buildSuggestionPrompt ────────────────────────────────────────────────────

/**
 * Assembles the full prompt sent to the AI model.
 * @param {string} historyLines
 * @param {Array} kbArticles
 * @param {string} currentDraft
 * @returns {string}
 */
const buildSuggestionPrompt = (historyLines, kbArticles, currentDraft) => {
  const kbBlock = kbArticles.length > 0
    ? kbArticles.map((a) => a.content).join('\n---\n')
    : '(no relevant articles found)';

  const draftBlock = currentDraft?.trim()
    ? currentDraft.trim()
    : '(the agent has not started typing yet)';

  return `You are a customer support assistant for an omnichannel platform.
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

    let kbArticles = [];
    try {
      kbArticles = await searchRelevant(tenantId, lastClientQuery, MAX_KB_ARTICLES);
    } catch (kbErr) {
      console.warn('aiSuggestionsService: KB search failed, continuing without context:', kbErr.message);
    }

    const historyLines = buildHistoryLines(messages);
    const prompt = buildSuggestionPrompt(historyLines, kbArticles || [], currentDraft);
    const tenantConfig = await getAiConfig(tenantId);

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
