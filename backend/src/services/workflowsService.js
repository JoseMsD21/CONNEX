/**
 * workflowsService.js — CRUD + evaluation engine for automation workflows.
 *
 * Dual-mode: SQL Server when available, in-memory fallback otherwise.
 * Workflow cache per tenant with TTL of 60 seconds for pipeline performance.
 * Maximum 20 active workflows per tenant enforced at creation time.
 *
 * IA-03: action handlers for 'assign' and 'tag' action types now execute
 * real side effects via assignmentService and tagsService. Imports are lazy
 * (require inside the function) to prevent circular dependency issues.
 */

const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');

const { DEFAULT_TENANT_ID } = require('../config/constants');

const MAX_ACTIVE_WORKFLOWS_PER_TENANT = 20;
const WORKFLOW_CACHE_TTL_MS = 60_000;

// MT-09: In strict mode, every public function must receive a real tenantId.
// Only rejects a MISSING tenantId — does NOT special-case 'default' anymore (AUDIT-MT-01):
// resolveTenant is the single source of truth for whether 'default' is allowed through
// in strict mode (active membership required there).
// Read process.env at call time so tests can toggle the flag without restarts.
const validateStrictTenantId = (tenantId, context) => {
  if (process.env.MULTI_TENANT_STRICT === 'true' && !tenantId) {
    throw new Error(`[${context}] tenantId real requerido en modo strict. Recibido: ${tenantId}`);
  }
};

// Valid enum values — validated in service before persisting
const VALID_TRIGGER_TYPES = new Set(['keyword', 'channel', 'all']);
const VALID_ACTION_TYPES  = new Set(['auto_reply', 'assign', 'tag']);

// ─── Workflow cache (tenantId → { workflows: [], cachedAt: number }) ──────────
const workflowCache = new Map();

const invalidateCacheForTenant = (tenantId) => workflowCache.delete(tenantId);

// ─── In-memory store ──────────────────────────────────────────────────────────
const workflowsMemory = [];

// ─── Helper: serialize DB row ─────────────────────────────────────────────────
const serializeWorkflow = (row) => ({
  id: row.id,
  tenantId: row.tenantId,
  name: row.name,
  triggerType: row.triggerType,
  triggerValue: row.triggerValue,
  actionType: row.actionType,
  actionValue: row.actionValue,
  isActive: Boolean(row.isActive),
  // stepsMetadata may be NULL for workflows created before FlowBuilder
  stepsMetadata: row.stepsMetadata || null,
  createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
  updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : row.updatedAt,
});

// ─── listWorkflows ────────────────────────────────────────────────────────────

const listWorkflows = async (tenantId = DEFAULT_TENANT_ID) => {
  validateStrictTenantId(tenantId, 'workflowsService.listWorkflows');
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .query(`
          SELECT id, tenantId, name, triggerType, triggerValue, actionType, actionValue, isActive, stepsMetadata, createdAt, updatedAt
          FROM dbo.workflows
          WHERE tenantId = @tenantId
          ORDER BY createdAt ASC
        `);
      return result.recordset.map(serializeWorkflow);
    } catch (err) {
      console.warn('workflowsService.listWorkflows DB error, using memory:', err.message);
    }
  }
  return workflowsMemory.filter((w) => w.tenantId === tenantId);
};

// ─── getWorkflowById ──────────────────────────────────────────────────────────

const getWorkflowById = async (id, tenantId = DEFAULT_TENANT_ID) => {
  validateStrictTenantId(tenantId, 'workflowsService.getWorkflowById');
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('id', db.mssql.NVarChar(50), id)
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .query(`
          SELECT id, tenantId, name, triggerType, triggerValue, actionType, actionValue, isActive, stepsMetadata, createdAt, updatedAt
          FROM dbo.workflows
          WHERE id = @id AND tenantId = @tenantId
        `);
      if (result.recordset.length === 0) return null;
      return serializeWorkflow(result.recordset[0]);
    } catch (err) {
      console.warn('workflowsService.getWorkflowById DB error, using memory:', err.message);
    }
  }
  return workflowsMemory.find((w) => w.id === id && w.tenantId === tenantId) || null;
};

// ─── createWorkflow ───────────────────────────────────────────────────────────

const createWorkflow = async (tenantId = DEFAULT_TENANT_ID, data) => {
  validateStrictTenantId(tenantId, 'workflowsService.createWorkflow');
  const { name, triggerType, triggerValue, actionType, actionValue, isActive = true, stepsMetadata } = data;

  if (!VALID_TRIGGER_TYPES.has(triggerType)) {
    throw new Error(`triggerType inválido: ${triggerType}. Valores: ${[...VALID_TRIGGER_TYPES].join(', ')}`);
  }
  if (!VALID_ACTION_TYPES.has(actionType)) {
    throw new Error(`actionType inválido: ${actionType}. Valores: ${[...VALID_ACTION_TYPES].join(', ')}`);
  }

  await enforceWorkflowLimit(tenantId, isActive);

  const workflow = {
    id: uuidv4(),
    tenantId,
    name,
    triggerType,
    triggerValue:  triggerValue  || null,
    actionType,
    actionValue:   actionValue   || null,
    isActive:      Boolean(isActive),
    stepsMetadata: stepsMetadata || null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await pool.request()
        .input('id',            db.mssql.NVarChar(50),           workflow.id)
        .input('tenantId',      db.mssql.NVarChar(50),           workflow.tenantId)
        .input('name',          db.mssql.NVarChar(200),          workflow.name)
        .input('triggerType',   db.mssql.NVarChar(50),           workflow.triggerType)
        .input('triggerValue',  db.mssql.NVarChar(db.mssql.MAX), workflow.triggerValue)
        .input('actionType',    db.mssql.NVarChar(50),           workflow.actionType)
        .input('actionValue',   db.mssql.NVarChar(db.mssql.MAX), workflow.actionValue)
        .input('isActive',      db.mssql.Bit,                    workflow.isActive ? 1 : 0)
        .input('stepsMetadata', db.mssql.NVarChar(db.mssql.MAX), workflow.stepsMetadata)
        .query(`
          INSERT INTO dbo.workflows
            (id, tenantId, name, triggerType, triggerValue, actionType, actionValue, isActive, stepsMetadata)
          VALUES
            (@id, @tenantId, @name, @triggerType, @triggerValue, @actionType, @actionValue, @isActive, @stepsMetadata)
        `);
      invalidateCacheForTenant(tenantId);
      return workflow;
    } catch (err) {
      console.warn('workflowsService.createWorkflow DB error, using memory:', err.message);
    }
  }

  workflowsMemory.push(workflow);
  invalidateCacheForTenant(tenantId);
  return workflow;
};

// Throws if tenant already has MAX_ACTIVE_WORKFLOWS_PER_TENANT active workflows
const enforceWorkflowLimit = async (tenantId, isActive) => {
  if (!isActive) return;
  const all = await listWorkflows(tenantId);
  const activeCount = all.filter((w) => w.isActive).length;
  if (activeCount >= MAX_ACTIVE_WORKFLOWS_PER_TENANT) {
    throw new Error(`Límite de ${MAX_ACTIVE_WORKFLOWS_PER_TENANT} workflows activos por tenant alcanzado`);
  }
};

// ─── updateWorkflow ───────────────────────────────────────────────────────────

const updateWorkflow = async (id, tenantId = DEFAULT_TENANT_ID, updates) => {
  validateStrictTenantId(tenantId, 'workflowsService.updateWorkflow');
  const existing = await getWorkflowById(id, tenantId);
  if (!existing) return null;

  const updated = {
    ...existing,
    name:          updates.name          !== undefined ? updates.name                  : existing.name,
    triggerType:   updates.triggerType   !== undefined ? updates.triggerType           : existing.triggerType,
    triggerValue:  updates.triggerValue  !== undefined ? updates.triggerValue          : existing.triggerValue,
    actionType:    updates.actionType    !== undefined ? updates.actionType            : existing.actionType,
    actionValue:   updates.actionValue   !== undefined ? updates.actionValue           : existing.actionValue,
    isActive:      updates.isActive      !== undefined ? Boolean(updates.isActive)     : existing.isActive,
    stepsMetadata: updates.stepsMetadata !== undefined ? updates.stepsMetadata         : existing.stepsMetadata,
    updatedAt: new Date().toISOString(),
  };

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await pool.request()
        .input('id', db.mssql.NVarChar(50), id)
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .input('name', db.mssql.NVarChar(200), updated.name)
        .input('triggerType', db.mssql.NVarChar(50), updated.triggerType)
        .input('triggerValue', db.mssql.NVarChar(db.mssql.MAX), updated.triggerValue)
        .input('actionType', db.mssql.NVarChar(50), updated.actionType)
        .input('actionValue', db.mssql.NVarChar(db.mssql.MAX), updated.actionValue)
        .input('isActive',      db.mssql.Bit,                    updated.isActive ? 1 : 0)
        .input('stepsMetadata', db.mssql.NVarChar(db.mssql.MAX), updated.stepsMetadata || null)
        .input('updatedAt',     db.mssql.DateTime2,              new Date())
        .query(`
          UPDATE dbo.workflows
          SET name = @name, triggerType = @triggerType, triggerValue = @triggerValue,
              actionType = @actionType, actionValue = @actionValue, isActive = @isActive,
              stepsMetadata = @stepsMetadata, updatedAt = @updatedAt
          WHERE id = @id AND tenantId = @tenantId
        `);
      invalidateCacheForTenant(tenantId);
      return updated;
    } catch (err) {
      console.warn('workflowsService.updateWorkflow DB error, using memory:', err.message);
    }
  }

  const idx = workflowsMemory.findIndex((w) => w.id === id && w.tenantId === tenantId);
  if (idx !== -1) workflowsMemory[idx] = updated;
  invalidateCacheForTenant(tenantId);
  return updated;
};

// ─── deleteWorkflow ───────────────────────────────────────────────────────────

const deleteWorkflow = async (id, tenantId = DEFAULT_TENANT_ID) => {
  validateStrictTenantId(tenantId, 'workflowsService.deleteWorkflow');
  const existing = await getWorkflowById(id, tenantId);
  if (!existing) return false;

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await pool.request()
        .input('id', db.mssql.NVarChar(50), id)
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .query(`DELETE FROM dbo.workflows WHERE id = @id AND tenantId = @tenantId`);
      invalidateCacheForTenant(tenantId);
      return true;
    } catch (err) {
      console.warn('workflowsService.deleteWorkflow DB error, using memory:', err.message);
    }
  }

  const idx = workflowsMemory.findIndex((w) => w.id === id && w.tenantId === tenantId);
  if (idx !== -1) workflowsMemory.splice(idx, 1);
  invalidateCacheForTenant(tenantId);
  return true;
};

// ─── toggleWorkflow ───────────────────────────────────────────────────────────

const toggleWorkflow = async (id, tenantId = DEFAULT_TENANT_ID) => {
  validateStrictTenantId(tenantId, 'workflowsService.toggleWorkflow');
  const existing = await getWorkflowById(id, tenantId);
  if (!existing) return null;
  return updateWorkflow(id, tenantId, { isActive: !existing.isActive });
};

// ─── evaluateWorkflows (AI pipeline) ─────────────────────────────────────────

/**
 * Evaluates active workflows for a tenant against an incoming message.
 * Uses a per-tenant in-memory cache with 60s TTL to avoid repeated DB reads.
 *
 * IA-03: actionType='assign' and actionType='tag' now execute real side effects.
 * Lazy requires prevent circular dependency issues (workflowsService ← assignmentService
 * ← chatService; never ← workflowsService).
 *
 * @param {string} tenantId
 * @param {{ text: string, channel: string }} message
 * @param {object} conversation
 * @returns {Promise<{ executedReply: boolean, executedActions: Array<{type,result}> }>}
 *   executedReply: true if any auto_reply workflow ran (AI should skip its reply)
 *   executedActions: list of executed action records with type and result
 */
const evaluateWorkflows = async (tenantId, message, conversation) => {
  const activeWorkflows = await getActiveWorkflowsCached(tenantId);
  const executedActions = [];
  let executedReply = false;

  for (const workflow of activeWorkflows) {
    if (!matchesTrigger(workflow, message)) continue;

    if (workflow.actionType === 'auto_reply' && !executedReply) {
      console.warn('[CONNEX] auto_reply workflow action is not yet implemented — no message will be sent');
      executedReply = true;
      executedActions.push({ type: 'auto_reply', result: 'not_implemented' });
      continue;
    }

    const actionResult = await executeAction(workflow, conversation, tenantId);
    executedActions.push({ type: workflow.actionType, result: actionResult });
  }

  return {
    executedReply,
    executedActions,
    matchedWorkflows: activeWorkflows.filter((w) => matchesTrigger(w, message)),
  };
};

/**
 * Executes a non-auto_reply workflow action against the conversation.
 * Returns a string describing the outcome for logging purposes.
 *
 * @param {object} workflow
 * @param {object} conversation
 * @param {string} tenantId
 * @returns {Promise<string>}
 */
const executeAction = async (workflow, conversation, tenantId) => {
  const conversationId = conversation?.id;
  if (!conversationId) return 'skipped:no-conversation-id';

  if (workflow.actionType === 'assign') {
    return executeAssignAction(conversationId, tenantId);
  }

  if (workflow.actionType === 'tag') {
    return executeTagAction(conversationId, workflow.actionValue, tenantId);
  }

  return 'skipped:unknown-action-type';
};

const executeAssignAction = async (conversationId, tenantId) => {
  try {
    // Lazy require prevents circular dependency: workflowsService → assignmentService → chatService
    const assignmentService = require('./assignmentService');
    const result = await assignmentService.autoAssignConversation(conversationId, tenantId, null);
    return result ? `assigned:${result.memberId || 'ok'}` : 'assign:no-agent-available';
  } catch (err) {
    console.warn('workflowsService: assign action failed:', err.message);
    return `assign:error:${err.message}`;
  }
};

const executeTagAction = async (conversationId, actionValue, tenantId) => {
  try {
    const parsedValue = typeof actionValue === 'string' ? JSON.parse(actionValue) : actionValue;
    const tagId = parsedValue?.tagId;
    if (!tagId) return 'tag:skipped:no-tagId-in-actionValue';
    // Lazy require prevents any potential circular chain
    const tagsService = require('./tagsService');
    await tagsService.addTagToConversation(conversationId, tagId, tenantId);
    return `tagged:${tagId}`;
  } catch (err) {
    console.warn('workflowsService: tag action failed:', err.message);
    return `tag:error:${err.message}`;
  }
};

const getActiveWorkflowsCached = async (tenantId) => {
  const cached = workflowCache.get(tenantId);
  const now = Date.now();

  if (cached && (now - cached.cachedAt) < WORKFLOW_CACHE_TTL_MS) {
    return cached.workflows;
  }

  const all = await listWorkflows(tenantId);
  const active = all.filter((w) => w.isActive);
  workflowCache.set(tenantId, { workflows: active, cachedAt: now });
  return active;
};

const matchesTrigger = (workflow, message) => {
  if (workflow.triggerType === 'all') return true;
  if (workflow.triggerType === 'channel') return message.channel === workflow.triggerValue;
  if (workflow.triggerType === 'keyword') {
    const text = (message.text || '').toLowerCase();
    const keyword = (workflow.triggerValue || '').toLowerCase();
    return keyword.length > 0 && text.includes(keyword);
  }
  return false;
};

// ─── validateWorkflowSteps ────────────────────────────────────────────────────

/**
 * Validate a steps array from the FlowBuilder before persisting.
 * Rules:
 *   - Must have at least one step with type 'trigger'
 *   - Must have at least one step with type 'action'
 *   - Every step must have a non-empty type and a config field
 *
 * @param {Array<{ type: string, config: string }>} steps
 * @returns {{ valid: boolean, errors: string[] }}
 */
const validateWorkflowSteps = (steps) => {
  const errors = [];

  if (!Array.isArray(steps) || steps.length === 0) {
    return { valid: false, errors: ['steps debe ser un array con al menos un elemento'] };
  }

  const hasTrigger = steps.some((s) => s.type === 'trigger');
  const hasAction  = steps.some((s) => s.type === 'action');

  if (!hasTrigger) errors.push('Se requiere al menos un paso de tipo trigger');
  if (!hasAction)  errors.push('Se requiere al menos un paso de tipo action');

  steps.forEach((step, i) => {
    if (!step.type) errors.push(`El paso ${i + 1} no tiene type`);
    if (!step.config && step.config !== 0) errors.push(`El paso ${i + 1} no tiene config`);
  });

  return { valid: errors.length === 0, errors };
};

// ─── executeWorkflowSteps ─────────────────────────────────────────────────────

/**
 * Execute the steps of a workflow programmatically against a context payload.
 * Designed for manual testing via POST /api/workflows/:id/execute.
 *
 * Only 'action' steps are executed against the context — 'trigger' steps are
 * validated but don't produce side effects in the test execution path.
 *
 * @param {string} tenantId
 * @param {string} workflowId
 * @param {object} context  — payload supplied by the caller for testing
 * @returns {Promise<{ executed: boolean, workflowId: string, actionsRun: Array }>}
 */
const executeWorkflowSteps = async (tenantId, workflowId, context) => {
  validateStrictTenantId(tenantId, 'workflowsService.executeWorkflowSteps');

  const workflow = await getWorkflowById(workflowId, tenantId);
  if (!workflow) throw new Error(`Workflow ${workflowId} no encontrado`);

  const steps = parseStepsMetadata(workflow.stepsMetadata);

  if (steps.length === 0) {
    // No FlowBuilder steps — fall back to the classic single-action execution
    const result = await executeClassicWorkflow(workflow, context, tenantId);
    return { executed: true, workflowId, actionsRun: [result] };
  }

  const actionsRun = await executeStepsList(steps, workflow, context, tenantId);
  return { executed: true, workflowId, actionsRun };
};

const parseStepsMetadata = (stepsMetadata) => {
  if (!stepsMetadata) return [];
  try {
    const parsed = JSON.parse(stepsMetadata);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_err) {
    return [];
  }
};

const executeClassicWorkflow = async (workflow, context, tenantId) => {
  const fakeConversation = context?.conversation || { id: context?.conversationId };
  const result = await executeAction(workflow, fakeConversation, tenantId);
  return { stepType: 'action', actionType: workflow.actionType, result };
};

const executeStepsList = async (steps, workflow, context, tenantId) => {
  const actionsRun = [];
  const fakeConversation = context?.conversation || { id: context?.conversationId };

  for (const step of steps) {
    if (step.type !== 'action') continue;
    const fakeWorkflow = {
      ...workflow,
      actionType:  step.config  || workflow.actionType,
      actionValue: step.detail  || workflow.actionValue,
    };
    const result = await executeAction(fakeWorkflow, fakeConversation, tenantId);
    actionsRun.push({ stepType: 'action', config: step.config, result });
  }

  return actionsRun;
};

module.exports = {
  listWorkflows,
  getWorkflowById,
  createWorkflow,
  updateWorkflow,
  deleteWorkflow,
  toggleWorkflow,
  evaluateWorkflows,
  invalidateCacheForTenant,
  validateWorkflowSteps,
  executeWorkflowSteps,
  // Exported for unit testing of individual action handlers
  executeAction,
};
