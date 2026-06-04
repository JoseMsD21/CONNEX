/**
 * aiPipeline.js — Orchestrates the AI processing pipeline for incoming messages.
 *
 * Execution order for each incoming message:
 *   1. Load tenant AI config — if disabled, skip all steps and return early.
 *   2. F3-09: Evaluate workflows — if a workflow handles the message, skip AI reply.
 *   3. F3-07: Search knowledge base — build RAG context for the AI reply.
 *   4. F3-05: Sentiment analysis — detect urgency before generating the reply.
 *   5. F3-05: Generate AI reply via Claude API.
 *   6. If escalation needed: emit conversationEscalated Socket.IO event.
 *   7. Log the interaction for usage tracking.
 *
 * All steps are safe to call without ANTHROPIC_API_KEY or SQL Server configured.
 * When AI is disabled or the API key is missing the function returns early
 * without making any external calls.
 */

const aiService = require('../services/aiService');
const workflowsService = require('../services/workflowsService');
const knowledgeBaseService = require('../services/knowledgeBaseService');
const sentimentAnalyzer = require('./sentimentAnalyzer');
const chatService = require('../services/chatService');
const { emitToRoom, emitBroadcast } = require('./webhookHelper');

const DEFAULT_TENANT_ID = 'default';
const ESCALATION_CONFIDENCE_THRESHOLD = 0.7;
const KB_MAX_CONTEXT_ARTICLES = 3;

/**
 * Runs the full AI pipeline for a single incoming message.
 *
 * @param {object} params
 * @param {object} params.conversation   - Persisted conversation record
 * @param {object} params.message        - Persisted message record
 * @param {object} params.server         - Fastify server instance (for Socket.IO)
 * @param {string} [params.tenantId]     - Tenant identifier (defaults to 'default')
 * @returns {Promise<void>}
 */
const runPipeline = async ({ conversation, message, server, tenantId = DEFAULT_TENANT_ID }) => {
  const config = await aiService.getAiConfig(tenantId);

  if (!config.isEnabled) return;

  const normalizedMessage = { text: message.content, channel: conversation.channel };

  // F3-09: Check workflows before calling Claude — a matching auto_reply workflow
  // means the customer already got an answer; no need to call the AI.
  const workflowResult = await workflowsService.evaluateWorkflows(tenantId, normalizedMessage, conversation);
  if (workflowResult.executedReply) {
    await handleWorkflowAutoReply(workflowResult, conversation, server);
    return;
  }

  if (!config.autoReplyEnabled) return;

  // F3-07: Search knowledge base to build RAG context
  const kbContext = await buildKbContext(tenantId, message.content);

  // F3-05a: Analyze sentiment to detect escalation need
  const sentimentResult = await sentimentAnalyzer.analyze(message.content, config);
  const shouldEscalate = detectEscalation(sentimentResult, message.content, config);

  if (shouldEscalate) {
    await emitEscalationEvent(server, conversation, message.content, sentimentResult);
    return; // Let a human agent handle escalated conversations
  }

  // F3-05b: Generate AI reply
  const history = await buildConversationHistory(conversation.id);
  const startTime = Date.now();
  const aiResult = await aiService.generateReply(history, config.systemPrompt, config, kbContext);

  if (!aiResult.content) return;

  const latencyMs = Date.now() - startTime;
  const aiMessage = await persistAiReply(conversation.id, aiResult.content);

  emitAiMessage(server, conversation, aiMessage);

  await aiService.logInteraction({
    tenantId,
    conversationId: conversation.id,
    messageId: message.id,
    prompt: message.content,
    response: aiResult.content,
    tokensUsed: aiResult.tokensUsed,
    modelUsed: aiResult.model,
    latencyMs,
    wasEscalated: false,
  });
};

// ─── Private helpers ──────────────────────────────────────────────────────────

const buildKbContext = async (tenantId, messageText) => {
  try {
    const articles = await knowledgeBaseService.searchRelevant(tenantId, messageText, KB_MAX_CONTEXT_ARTICLES);
    if (!articles.length) return '';
    return articles.map((a) => `[${a.title}]\n${a.content}`).join('\n\n');
  } catch (_err) {
    return '';
  }
};

const detectEscalation = (sentimentResult, messageText, config) => {
  if (!config.escalationEnabled) return false;

  if (sentimentResult.sentiment === 'urgent' && sentimentResult.confidence >= ESCALATION_CONFIDENCE_THRESHOLD) {
    return true;
  }

  if (!config.escalationKeywords?.length) return false;
  const lower = messageText.toLowerCase();
  return config.escalationKeywords.some((kw) => lower.includes(kw.toLowerCase()));
};

const emitEscalationEvent = async (server, conversation, messageText, sentimentResult) => {
  const reason = sentimentResult.sentiment === 'urgent'
    ? 'Mensaje urgente detectado por IA'
    : 'Palabra clave de escalado detectada';

  if (!server?.io) return;

  emitToRoom(server, `conversation:${conversation.id}`, 'conversationEscalated', {
    conversationId: conversation.id,
    reason,
    sentiment: sentimentResult.sentiment,
    confidence: sentimentResult.confidence,
  });

  emitBroadcast(server, 'conversationEscalated', {
    conversationId: conversation.id,
    reason,
  });
};

const buildConversationHistory = async (conversationId) => {
  try {
    const conv = await chatService.getConversationById(conversationId);
    return (conv?.messages || []).slice(-10); // Last 10 messages for context window
  } catch (_err) {
    return [];
  }
};

const persistAiReply = async (conversationId, content) => {
  return chatService.addMessage(conversationId, {
    senderId: 'ai',
    content,
  });
};

const emitAiMessage = (server, conversation, aiMessage) => {
  if (!server?.io || !aiMessage) return;
  emitToRoom(server, `conversation:${conversation.id}`, 'message', {
    conversationId: conversation.id,
    message: aiMessage,
  });
};

const handleWorkflowAutoReply = async (workflowResult, conversation, server) => {
  const matchedWorkflow = workflowResult.matchedWorkflows?.find((w) => w.actionType === 'auto_reply');
  if (!matchedWorkflow?.actionValue) return;

  try {
    const savedMessage = await persistAiReply(conversation.id, matchedWorkflow.actionValue);
    emitAiMessage(server, conversation, savedMessage);
  } catch (_err) {
    // Non-critical — workflow reply failed, conversation continues without auto-reply
  }
};

module.exports = { runPipeline };
