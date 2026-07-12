/**
 * aiPipeline.js — Orchestrates the AI processing pipeline for incoming messages.
 *
 * Execution order for each incoming message:
 *   1. Load tenant AI config — if disabled, skip all steps and return early.
 *   2. F3-09: Evaluate workflows — if a workflow handles the message, skip AI reply.
 *   2b. COMP-01: Resolve the tenant's active AI Agent persona and, if it has at
 *       least one enabled structured action, decide + execute it. Runs even when
 *       autoReplyEnabled is false. Blocking actions (close_conversation,
 *       assign_to_agent) stop the turn here — no text reply is generated.
 *   3. F3-07: Search knowledge base — build RAG context for the AI reply.
 *   4. F3-05: Sentiment analysis — detect urgency before generating the reply.
 *   5. F3-05: Generate AI reply via Claude API (systemPrompt comes from the
 *      active agent when one exists, otherwise from ai_configs).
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
const aiAgentService = require('../services/aiAgentService');
const pipelineService = require('../services/pipelineService');
const tagsService = require('../services/tagsService');
const aiActionDecider = require('./aiActionDecider');
const aiActionExecutor = require('./aiActionExecutor');
const { emitToRoom, emitBroadcast } = require('./webhookHelper');
const { DEFAULT_TENANT_ID } = require('../config/constants');
const slackAlertService = require('../services/slackAlertService');

const ESCALATION_CONFIDENCE_THRESHOLD = 0.7;
const KB_MAX_CONTEXT_ARTICLES = 3;

// MT-09: Webhook callers are the only legitimate source of DEFAULT_TENANT_ID in this
// pipeline — they operate outside the JWT context and always pass the channel config's
// tenantId (which may be 'default' when no real tenant is configured).
// In strict mode we still allow the webhook path; what we prevent is code paths that
// accidentally omit tenantId entirely (undefined or empty string), which would silently
// expose the sentinel tenant's data to an unrelated tenant.
const validatePipelineTenantId = (tenantId) => {
  if (process.env.MULTI_TENANT_STRICT === 'true' && !tenantId) {
    throw new Error(
      '[aiPipeline.runPipeline] tenantId is required in strict multi-tenant mode. ' +
      'Webhook callers must pass the channel config tenantId (may be DEFAULT_TENANT_ID). ' +
      'Passing undefined or empty string is not allowed.'
    );
  }
};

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
  validatePipelineTenantId(tenantId);
  const config = await aiService.getAiConfig(tenantId);

  if (!config.isEnabled) return;

  const normalizedMessage = { text: message.content, channel: conversation.channel };

  // F3-09: Check workflows before calling Claude — a matching auto_reply workflow
  // means the customer already got an answer; no need to call the AI.
  const workflowResult = await workflowsService.evaluateWorkflows(tenantId, normalizedMessage, conversation);
  if (workflowResult.executedReply) {
    await handleWorkflowAutoReply(workflowResult, conversation, server, tenantId);
    return;
  }

  // COMP-01: resolve the tenant's active AI Agent persona. Cheap even when no
  // agent exists (single lookup) — the systemPrompt override below applies
  // whenever an agent is active, independently of autoReplyEnabled/actions.
  const activeAgent = await aiAgentService.getActiveAgent(tenantId);
  const actionOutcome = await runAgentActionStage({ activeAgent, conversation, message, server, tenantId, config });
  if (actionOutcome.blockingActionExecuted) return;

  if (!config.autoReplyEnabled) return;

  // F3-07: Search knowledge base to build RAG context
  const kbContext = await buildKbContext(tenantId, message.content);

  // F3-05a: Analyze sentiment to detect escalation need.
  // config is the full ai_configs record — passed as both aiConfig and tenantConfig
  // so the analyzer uses the tenant's configured provider (BILLING-IA-06).
  const sentimentResult = await sentimentAnalyzer.analyze(message.content, config, config);
  const shouldEscalate = detectEscalation(sentimentResult, message.content, config);

  if (shouldEscalate) {
    await emitEscalationEvent(server, conversation, message.content, sentimentResult, tenantId);
    return; // Let a human agent handle escalated conversations
  }

  // F3-05b: Generate AI reply
  const history = await buildConversationHistory(conversation.id, tenantId);
  const startTime = Date.now();
  // COMP-01: the active agent's systemPrompt fully REPLACES ai_configs.systemPrompt
  // (never concatenated) — falls back to config.systemPrompt when no agent is active.
  const effectiveSystemPrompt = activeAgent?.systemPrompt ?? config.systemPrompt;
  const aiResult = await aiService.generateReply(history, effectiveSystemPrompt, config, kbContext);

  if (!aiResult.content) return;

  const latencyMs = Date.now() - startTime;
  const aiMessage = await persistAiReply(conversation.id, aiResult.content, tenantId);

  emitAiMessage(server, conversation, aiMessage, tenantId);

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

const emitEscalationEvent = async (server, conversation, messageText, sentimentResult, tenantId) => {
  const reason = sentimentResult.sentiment === 'urgent'
    ? 'Mensaje urgente detectado por IA'
    : 'Palabra clave de escalado detectada';

  if (server?.io) {
    // Room name MUST include tenantId — clients join tenant:{tenantId}:conversation:{id}.
    emitToRoom(server, `tenant:${tenantId}:conversation:${conversation.id}`, 'conversationEscalated', {
      conversationId: conversation.id,
      reason,
      sentiment: sentimentResult.sentiment,
      confidence: sentimentResult.confidence,
    });

    emitBroadcast(server, 'conversationEscalated', {
      conversationId: conversation.id,
      reason,
    });
  }

  await slackAlertService.sendAlert(
    'Conversación escalada por IA',
    `Conversación ${conversation.id} del tenant ${tenantId} fue escalada. Motivo: ${reason}`,
    'warning'
  );
};

const buildConversationHistory = async (conversationId, tenantId) => {
  try {
    const conv = await chatService.getConversationById(conversationId, tenantId);
    return (conv?.messages || []).slice(-10); // Last 10 messages for context window
  } catch (_err) {
    return [];
  }
};

const persistAiReply = async (conversationId, content, tenantId) => {
  return chatService.addMessage(conversationId, {
    senderId: 'ai',
    content,
  }, tenantId);
};

const emitAiMessage = (server, conversation, aiMessage, tenantId) => {
  if (!server?.io || !aiMessage) return;
  // Room name MUST include tenantId — clients join tenant:{tenantId}:conversation:{id}.
  emitToRoom(server, `tenant:${tenantId}:conversation:${conversation.id}`, 'message', {
    conversationId: conversation.id,
    message: aiMessage,
  });
};

const handleWorkflowAutoReply = async (workflowResult, conversation, server, tenantId) => {
  const matchedWorkflow = workflowResult.matchedWorkflows?.find((w) => w.actionType === 'auto_reply');
  if (!matchedWorkflow?.actionValue) return;

  try {
    const savedMessage = await persistAiReply(conversation.id, matchedWorkflow.actionValue, tenantId);
    emitAiMessage(server, conversation, savedMessage, tenantId);
  } catch (_err) {
    // Non-critical — workflow reply failed, conversation continues without auto-reply
  }
};

// ─── COMP-01: AI Agent structured actions ─────────────────────────────────────

/**
 * Decides and executes a structured AI Agent action for this turn, when the
 * tenant has an active agent with at least one enabled action. Wrapped
 * end-to-end in try/catch — any failure here (LLM error, service error) must
 * never prevent the customer's message from being processed normally.
 *
 * @returns {Promise<{blockingActionExecuted: boolean}>}
 */
const runAgentActionStage = async ({ activeAgent, conversation, message, server, tenantId, config }) => {
  if (!activeAgent) return { blockingActionExecuted: false };

  try {
    const enabledActions = await getEnabledAgentActions(tenantId, activeAgent.id);
    if (!enabledActions.length) return { blockingActionExecuted: false };

    const decision = await decideAgentAction({ config, message, conversation, tenantId, enabledActions });
    if (!decision) return { blockingActionExecuted: false };

    return await applyAgentActionDecision({ decision, conversation, message, tenantId, server });
  } catch (err) {
    console.error('aiPipeline.runAgentActionStage error (non-fatal):', err.message);
    return { blockingActionExecuted: false };
  }
};

const getEnabledAgentActions = async (tenantId, agentId) => {
  const actions = await aiAgentService.getAgentActions(tenantId, agentId);
  return actions.filter((a) => a.isEnabled);
};

const decideAgentAction = async ({ config, message, conversation, tenantId, enabledActions }) => {
  const history = await buildConversationHistory(conversation.id, tenantId);
  const { availableStageNames, availableTagNames } = await resolveActionTargetLists(tenantId, enabledActions);
  return aiActionDecider.decideAction({
    tenantConfig: config,
    messageText: message.content,
    history,
    enabledActions,
    availableStageNames,
    availableTagNames,
  });
};

// Only fetched when the corresponding action is actually enabled — avoids
// unnecessary lookups for agents that only use, say, add_internal_comment.
const resolveActionTargetLists = async (tenantId, enabledActions) => {
  const actionTypes = new Set(enabledActions.map((a) => a.actionType));

  const availableStageNames = actionTypes.has('update_lifecycle')
    ? (await pipelineService.listStagesByTenant(tenantId)).map((s) => s.name)
    : [];
  const availableTagNames = actionTypes.has('update_tags')
    ? (await tagsService.getTags(tenantId)).map((t) => t.name)
    : [];

  return { availableStageNames, availableTagNames };
};

const applyAgentActionDecision = async ({ decision, conversation, message, tenantId, server }) => {
  const result = await aiActionExecutor.executeAction({
    actionType: decision.action,
    targetName: decision.targetName,
    reasoning: decision.reasoning,
    conversation,
    tenantId,
    server,
  });

  if (!result.executed) return { blockingActionExecuted: false };

  emitAgentActionExecuted(server, conversation, decision, tenantId);

  if (result.blocking) {
    await handleBlockingAgentAction(conversation, message, decision, tenantId);
    return { blockingActionExecuted: true };
  }

  return { blockingActionExecuted: false };
};

const emitAgentActionExecuted = (server, conversation, decision, tenantId) => {
  if (!server?.io) return;
  const payload = { conversationId: conversation.id, actionType: decision.action, reasoning: decision.reasoning };
  // Room name MUST include tenantId — clients join tenant:{tenantId}:conversation:{id}.
  emitToRoom(server, `tenant:${tenantId}:conversation:${conversation.id}`, 'aiActionExecuted', payload);
  emitBroadcast(server, 'aiActionExecuted', payload);
};

// Blocking actions (close_conversation, assign_to_agent) are treated like a
// heuristic escalation: a human gets alerted and the interaction is logged
// with wasEscalated=true, mirroring emitEscalationEvent's existing pattern.
const handleBlockingAgentAction = async (conversation, message, decision, tenantId) => {
  await slackAlertService.sendAlert(
    'AI Agent ejecutó una acción autónoma',
    `Conversación ${conversation.id} del tenant ${tenantId}: acción "${decision.action}" ejecutada. Motivo: ${decision.reasoning}`,
    'warning'
  );

  await aiService.logInteraction({
    tenantId,
    conversationId: conversation.id,
    messageId: message.id,
    prompt: decision.action,
    response: decision.reasoning,
    tokensUsed: 0,
    modelUsed: null,
    latencyMs: 0,
    wasEscalated: true,
  });
};

module.exports = { runPipeline };
