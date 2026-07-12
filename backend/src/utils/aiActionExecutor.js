/**
 * aiActionExecutor.js — COMP-01: executes a structured action already decided
 * by aiActionDecider.js.
 *
 * This module never talks to SQL Server directly and never invents an ID —
 * every handler delegates to an existing, already dual-mode-safe service
 * (chatService, assignmentService, pipelineService, tagsService,
 * commentsService). update_lifecycle / update_tags resolve `targetName`
 * against the tenant's real, closed list of stage/tag names via
 * findByNameCaseInsensitive — if there is no match, the action is a
 * non-blocking no-op (never creates a new stage or tag).
 *
 * close_conversation and assign_to_agent are BLOCKING: aiPipeline.js must
 * stop the turn immediately (no text reply) when either executes. The other
 * three are non-blocking: the pipeline continues toward escalation detection
 * and normal reply generation.
 */

const chatService = require('../services/chatService');
const assignmentService = require('../services/assignmentService');
const pipelineService = require('../services/pipelineService');
const tagsService = require('../services/tagsService');
const commentsService = require('../services/commentsService');
const { findByNameCaseInsensitive } = require('./textMatchHelper');

// Same sentinel chatService.addMessage already uses for senderId on AI-authored
// content — reused here so ai_interactions / comments never grow a second sentinel.
const AI_AUTHOR_ID = 'ai';

const CLOSED_STATUS = 'closed';

/**
 * Executes one structured action.
 *
 * @param {object} params
 * @param {string} params.actionType - one of ACTION_TYPES (already validated by the decider)
 * @param {string|null} params.targetName - stage/tag name chosen by the LLM (ignored by other actions)
 * @param {string} params.reasoning - short reasoning from the decider (used as the internal comment body)
 * @param {object} params.conversation - persisted conversation record ({ id, ... })
 * @param {string} params.tenantId
 * @param {object} params.server - Fastify server instance (Socket.IO), forwarded to the underlying services
 * @returns {Promise<{executed: boolean, blocking: boolean}>}
 */
const executeAction = async ({ actionType, targetName, reasoning, conversation, tenantId, server }) => {
  const handler = ACTION_HANDLERS[actionType];
  if (!handler) return { executed: false, blocking: false };
  return handler({ targetName, reasoning, conversation, tenantId, server });
};

const executeCloseConversation = async ({ conversation, tenantId, server }) => {
  await chatService.updateConversationStatus(conversation.id, CLOSED_STATUS, tenantId, server);
  return { executed: true, blocking: true };
};

const executeAssignToAgent = async ({ conversation, tenantId, server }) => {
  // autoAssignConversation already resolves the real candidate via load balancing —
  // an LLM must never be trusted to invent a memberId directly.
  await assignmentService.autoAssignConversation(conversation.id, tenantId, server);
  return { executed: true, blocking: true };
};

const executeUpdateLifecycle = async ({ targetName, conversation, tenantId }) => {
  const stages = await pipelineService.listStagesByTenant(tenantId);
  const stage = findByNameCaseInsensitive(stages, targetName);
  if (!stage) {
    console.warn(`aiActionExecutor.executeUpdateLifecycle: no stage matched "${targetName}" for tenant ${tenantId}`);
    return { executed: false, blocking: false };
  }

  // Same two-call pattern the manual "move stage" endpoint uses
  // (pipelineController.assignStage) — keeps the DB row and the in-memory
  // fallback conversation record in sync.
  await pipelineService.assignConversationToStage(conversation.id, stage.id, tenantId);
  await chatService.updateConversationPipelineStageId(conversation.id, stage.id, tenantId);
  return { executed: true, blocking: false };
};

const executeUpdateTags = async ({ targetName, conversation, tenantId }) => {
  const tags = await tagsService.getTags(tenantId);
  const tag = findByNameCaseInsensitive(tags, targetName);
  if (!tag) {
    console.warn(`aiActionExecutor.executeUpdateTags: no tag matched "${targetName}" for tenant ${tenantId}`);
    return { executed: false, blocking: false };
  }

  await tagsService.addTagToConversation(conversation.id, tag.id, tenantId);
  return { executed: true, blocking: false };
};

const executeAddInternalComment = async ({ reasoning, conversation, tenantId }) => {
  const contentText = `🤖 Nota automática: ${reasoning}`;
  await commentsService.addComment(tenantId, conversation.id, AI_AUTHOR_ID, contentText, []);
  return { executed: true, blocking: false };
};

const ACTION_HANDLERS = {
  close_conversation: executeCloseConversation,
  assign_to_agent: executeAssignToAgent,
  update_lifecycle: executeUpdateLifecycle,
  update_tags: executeUpdateTags,
  add_internal_comment: executeAddInternalComment,
};

module.exports = { executeAction };
