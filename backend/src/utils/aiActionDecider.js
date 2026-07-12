/**
 * aiActionDecider.js — COMP-01: decides whether an AI Agent should trigger a
 * structured action for the current turn of a conversation.
 *
 * Consumed by aiPipeline.js ONLY when the tenant has an active agent
 * (aiAgentService.getActiveAgent) with at least one enabled action — that
 * gate lives in aiPipeline.js so this module is never invoked, and no LLM
 * call is ever made, for the vast majority of tenants that have no AI Agent
 * configured (cost control, COMP-01 regla 3).
 *
 * Calls EXCLUSIVELY aiService.generateResponse(prompt, tenantConfig) — the
 * unified provider interface that already resolves the tenant's configured
 * provider/API key and enforces checkAiTokenBudget. Creating a separate
 * provider client here would bypass the tenant's monthly token budget, so
 * that is explicitly prohibited.
 *
 * Defensive by design: malformed JSON, a disallowed action, low confidence,
 * or a provider/network failure must all resolve to `null`. This module must
 * never throw — a failure here can never cost the customer their message.
 */

const aiService = require('../services/aiService');

// Below this confidence the decision is discarded and treated as "none" —
// a wrong autonomous action (e.g. closing a conversation) is far costlier
// than missing one, so the bar is deliberately conservative.
const ACTION_CONFIDENCE_THRESHOLD = 0.6;

const NONE_ACTION = 'none';

/**
 * @param {object} params
 * @param {object} params.tenantConfig - ai_configs record (provider, modelName, tenantId, monthlyTokenLimit, ...)
 * @param {string} params.messageText - incoming customer message
 * @param {Array<{role?: string, senderId?: string, content?: string, text?: string}>} params.history - recent turns
 * @param {Array<{actionType: string, instructions: string|null}>} params.enabledActions - only isEnabled=true entries
 * @param {string[]} [params.availableStageNames] - closed list, required only when update_lifecycle is enabled
 * @param {string[]} [params.availableTagNames] - closed list, required only when update_tags is enabled
 * @returns {Promise<{action: string, reasoning: string, targetName: string|null, confidence: number}|null>}
 */
const decideAction = async ({
  tenantConfig,
  messageText,
  history,
  enabledActions,
  availableStageNames = [],
  availableTagNames = [],
}) => {
  if (!enabledActions?.length) return null;

  try {
    const prompt = buildDecisionPrompt({ messageText, history, enabledActions, availableStageNames, availableTagNames });
    const rawResponse = await aiService.generateResponse(prompt, tenantConfig);
    return parseDecision(rawResponse, enabledActions);
  } catch (err) {
    console.error('aiActionDecider.decideAction error (non-fatal):', err.message);
    return null;
  }
};

// ─── Prompt construction ────────────────────────────────────────────────────

const buildDecisionPrompt = ({ messageText, history, enabledActions, availableStageNames, availableTagNames }) => {
  const sections = [
    'Eres el motor de decisión de acciones de un AI Agent de atención al cliente.',
    'Analiza el mensaje del cliente y decide si corresponde ejecutar UNA acción estructurada.',
    `\nHistorial reciente de la conversación:\n${formatHistory(history)}`,
    `\nMensaje del cliente:\n${messageText}`,
    `\nAcciones habilitadas para este agente (usa exactamente uno de estos actionType, o "none"):\n${formatEnabledActions(enabledActions)}`,
    buildTargetListSection('update_lifecycle', 'etapas de pipeline', availableStageNames, enabledActions),
    buildTargetListSection('update_tags', 'etiquetas', availableTagNames, enabledActions),
    buildResponseInstructions(),
  ];
  return sections.filter(Boolean).join('\n');
};

const formatHistory = (history) => {
  const turns = (history || []).map((msg) => {
    const speaker = msg.role === 'assistant' || msg.senderId === 'ai' ? 'Agente' : 'Cliente';
    return `${speaker}: ${msg.content || msg.text || ''}`;
  });
  return turns.length ? turns.join('\n') : '(sin historial previo)';
};

const formatEnabledActions = (enabledActions) => enabledActions
  .map((a) => `- ${a.actionType}: ${a.instructions || '(sin instrucciones específicas del tenant)'}`)
  .join('\n');

// Only included when the corresponding action is enabled — forces the LLM to
// choose targetName from a closed list instead of inventing free text.
const buildTargetListSection = (actionType, label, names, enabledActions) => {
  const isEnabled = enabledActions.some((a) => a.actionType === actionType);
  if (!isEnabled || !names.length) return '';
  return `\nLista cerrada de ${label} disponibles (elige "targetName" EXACTAMENTE de esta lista si aplica ${actionType}): ${names.join(', ')}`;
};

const buildResponseInstructions = () => [
  '\nResponde EXCLUSIVAMENTE con un objeto JSON, sin texto adicional ni bloques de código, con este shape exacto:',
  '{"action": "close_conversation" | "assign_to_agent" | "update_lifecycle" | "update_tags" | "add_internal_comment" | "none", "reasoning": "string breve, nunca se muestra al cliente", "targetName": "string | null", "confidence": 0.0}',
  'Usa "action": "none" cuando ninguna acción habilitada aplique a este mensaje.',
].join('\n');

// ─── Response parsing / validation ──────────────────────────────────────────

/**
 * Parses and validates the LLM's raw response against COMP-01's rules.
 * Any violation collapses to `null` — never throws.
 */
const parseDecision = (rawResponse, enabledActions) => {
  if (!rawResponse) return null;

  const parsed = safeParseJson(rawResponse);
  if (!parsed || typeof parsed !== 'object') return null;
  if (!parsed.action || parsed.action === NONE_ACTION) return null;

  const enabledActionTypes = new Set(enabledActions.map((a) => a.actionType));
  if (!enabledActionTypes.has(parsed.action)) return null;

  const confidence = Number(parsed.confidence);
  if (!Number.isFinite(confidence) || confidence < ACTION_CONFIDENCE_THRESHOLD) return null;

  return {
    action: parsed.action,
    reasoning: typeof parsed.reasoning === 'string' ? parsed.reasoning : '',
    targetName: typeof parsed.targetName === 'string' ? parsed.targetName : null,
    confidence,
  };
};

// Providers occasionally wrap JSON in prose or a markdown code fence despite
// instructions — fall back to extracting the first {...} block before giving up.
const safeParseJson = (rawResponse) => {
  try {
    return JSON.parse(rawResponse);
  } catch {
    const match = typeof rawResponse === 'string' ? rawResponse.match(/\{[\s\S]*\}/) : null;
    if (!match) return null;
    try {
      return JSON.parse(match[0]);
    } catch {
      return null;
    }
  }
};

module.exports = { decideAction, ACTION_CONFIDENCE_THRESHOLD };
