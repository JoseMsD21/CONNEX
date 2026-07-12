/**
 * constants.js — Project-wide shared constants for CONNEX backend.
 *
 * All values that appear in multiple files are defined here once.
 * Import from this module instead of declaring local copies.
 *
 * WHY: DEFAULT_TENANT_ID was duplicated in ~20 files. A single definition
 * means a rename or value change in Fase 5 only requires touching one file.
 */

// Sentinel tenant used in single-tenant mode (Fases 1–4) and as the in-memory
// fallback when SQL Server is unavailable. Replaced by a real UUID once
// MULTI_TENANT_STRICT=true is activated in Fase 5 (MT-03).
const DEFAULT_TENANT_ID = 'default';

// AUDIT-MEDIO-12: RANGE_TO_DAYS and DEFAULT_RANGE_DAYS were duplicated in
// reportsService.js and analyticsService.js. Single definition here ensures
// any future range extension (e.g. 'quarter') only needs one change.
const RANGE_TO_DAYS = { day: 1, week: 7, month: 30, year: 365 };
const DEFAULT_RANGE_DAYS = 7;

// BILLING-IA-04: Default AI configuration per billing plan.
// Provider 'claude' maps to Anthropic's Claude API (see aiService.js VALID_PROVIDERS).
// When a tenant registers or changes plan, upsertAiConfigForPlan() reads this table
// and writes the corresponding config to ai_configs so the tenant gets the right
// AI provider from day one without manual configuration.
const AI_DEFAULTS_BY_PLAN = {
  trial:      { provider: 'groq',    modelName: 'llama-3.1-8b-instant',    monthlyTokenLimit: 50000,    isEnabled: true },
  free:       { provider: 'groq',    modelName: 'llama-3.1-70b-versatile', monthlyTokenLimit: 100000,   isEnabled: true },
  basic:      { provider: 'groq',    modelName: 'llama-3.1-70b-versatile', monthlyTokenLimit: 200000,   isEnabled: true },
  pro:        { provider: 'gemini',  modelName: 'gemini-1.5-flash',        monthlyTokenLimit: 500000,   isEnabled: true },
  business:   { provider: 'openai',  modelName: 'gpt-4o-mini',             monthlyTokenLimit: 2000000,  isEnabled: true },
  enterprise: { provider: 'claude',  modelName: 'claude-sonnet-4-6',       monthlyTokenLimit: 10000000, isEnabled: true },
};

// COMP-01: AI Agent structured actions — the fixed set of autonomous actions
// an AI agent persona can be configured to trigger during a conversation.
// Shared between aiAgentService.js (persistence + defaults) and
// kbRoutes.js/knowledgeBaseDocumentController.js (validation) so the enum
// only needs to change in one place. See backend/src/db/migrations/008_ai_agent_actions.sql.
const ACTION_TYPES = ['close_conversation', 'assign_to_agent', 'update_lifecycle', 'update_tags', 'add_internal_comment'];

// COMP-01: Max length for the free-text `instructions` field on an agent action.
// Shared because both the route schema and the controller enforce this limit.
const MAX_ACTION_INSTRUCTIONS_LENGTH = 2000;

module.exports = {
  DEFAULT_TENANT_ID,
  RANGE_TO_DAYS,
  DEFAULT_RANGE_DAYS,
  AI_DEFAULTS_BY_PLAN,
  ACTION_TYPES,
  MAX_ACTION_INSTRUCTIONS_LENGTH,
};
