const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');
const { emitToRoom, emitBroadcast } = require('../utils/webhookHelper');
const { DEFAULT_TENANT_ID } = require('../config/constants');
const { isWithinBusinessHours } = require('../utils/businessHoursHelper');
// Lazy require used below inside setAgentStatus to avoid circular dependency:
// notificationsItemService -> db -> (nothing), but if another future module
// imports assignmentService from notificationsItemService the cycle would form.
// Using require() at call-time breaks the cycle at module evaluation.
const notificationsItemService = require('./notificationsItemService');

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const ASSIGNABLE_ROLES = ['agent', 'admin', 'owner'];
const ONLINE_STATUS = 'online';
const BUSY_STATUS = 'busy';

// ---------------------------------------------------------------------------
// In-memory fallback stores
// ---------------------------------------------------------------------------
let agentCapacityMemory = [];

const assignmentConfigMemory = [
  {
    id: 'default-assign-cfg',
    tenantId: DEFAULT_TENANT_ID,
    assignmentMode: 'manual',
    defaultMaxConcurrent: 10,
    maxQueueSize: 50,
    queueTimeoutMinutes: 60,
    overflowMessage: null,
    afterHoursMessage: null,
    queueTimeoutMessage: null,
    businessHours: null,
    timezone: 'America/Bogota',
    // COMP-05 — routing strategy fields. 'load_based' preserves the original
    // least-busy-agent behaviour with no change in the default case.
    assignmentStrategy: 'load_based',
    roundRobinLastMemberId: null,
    newCustomerTeamMemberIds: [],
    returningCustomerTeamMemberIds: [],
  },
];

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function buildCapacityRecord(memberId, tenantId, overrides = {}) {
  return {
    id: uuidv4(),
    memberId,
    tenantId,
    currentStatus: 'offline',
    activeConversations: 0,
    maxConcurrentConversations: null,
    avgResponseTimeSeconds: null,
    lastAssignedAt: null,
    lastStatusChangeAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

async function getEligibleAgentsFromDb(pool, tenantId, excludeMemberIds, defaultMax) {
  const request = pool.request()
    .input('tenantId',     db.mssql.NVarChar(50), tenantId)
    .input('onlineStatus', db.mssql.NVarChar(20), ONLINE_STATUS)
    .input('defaultMax',   db.mssql.Int,          defaultMax);

  // Build parameterized NOT IN clause — never concatenate user-controlled values into SQL
  let excludeClause = '1=1';
  if (excludeMemberIds.length > 0) {
    const paramNames = excludeMemberIds.map((id, index) => {
      const paramName = `excl${index}`;
      request.input(paramName, db.mssql.NVarChar(50), id);
      return `@${paramName}`;
    });
    excludeClause = `ac.memberId NOT IN (${paramNames.join(', ')})`;
  }

  const result = await request.query(`
    SELECT
      ac.id, ac.memberId, ac.activeConversations,
      COALESCE(ac.maxConcurrentConversations, @defaultMax) AS effectiveMax,
      ac.lastAssignedAt, tm.joinedAt
    FROM dbo.agent_capacity ac
    JOIN dbo.tenant_members tm ON ac.memberId = tm.id
    WHERE
      ac.tenantId = @tenantId
      AND ac.currentStatus = @onlineStatus
      AND ac.activeConversations < COALESCE(ac.maxConcurrentConversations, @defaultMax)
      AND tm.role IN ('agent', 'admin', 'owner')
      AND ${excludeClause}
    ORDER BY ac.activeConversations ASC, ac.lastAssignedAt ASC
  `);
  return result.recordset;
}

// Returns eligible agents sorted least-busy-first (the 'load_based' ordering).
// Always returns an array (possibly empty) so strategy helpers can apply their
// own selection logic on top of the same base pool of eligible candidates.
function getEligibleAgentsFromMemory(tenantId, excludeMemberIds, defaultMax) {
  const candidates = agentCapacityMemory.filter(ac => {
    if (ac.tenantId !== tenantId) return false;
    if (ac.currentStatus !== ONLINE_STATUS) return false;
    if (excludeMemberIds.includes(ac.memberId)) return false;
    const limit = ac.maxConcurrentConversations ?? defaultMax;
    return ac.activeConversations < limit;
  });
  candidates.sort((a, b) => {
    if (a.activeConversations !== b.activeConversations) {
      return a.activeConversations - b.activeConversations;
    }
    const aLast = a.lastAssignedAt ? new Date(a.lastAssignedAt).getTime() : 0;
    const bLast = b.lastAssignedAt ? new Date(b.lastAssignedAt).getTime() : 0;
    return aLast - bLast;
  });
  return candidates;
}

// Best-effort JSON array parser used for languages / team-member-id lists
// stored as NVARCHAR(MAX) JSON blobs. Never throws — invalid or missing
// values degrade to an empty array so callers can always safely .filter()/.includes().
function safeParseJsonArray(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

// BUG FIX (found by QA while testing COMP-05 shift_based): businessHours is
// persisted as a JSON string (both in SQL Server NVARCHAR(MAX) and, historically,
// in the in-memory fallback — see businessHoursService.js on the frontend, which
// always sends JSON.stringify(businessHours)) but was never parsed back into an
// object before reaching isWithinBusinessHours(). Indexing a string by day name
// (businessHours['monday']) always yields undefined, so isWithinBusinessHours()
// silently returned false for every tenant with a real schedule configured —
// breaking both the pre-existing after-hours auto-reply (whatsapp/telegram/
// instagram/facebook controllers) and the new shift_based routing strategy.
// Never throws — invalid/missing/already-parsed values degrade to null (24/7 mode,
// the same safe default isWithinBusinessHours() already applies to null).
function safeParseBusinessHours(value) {
  if (!value) return null;
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch (err) {
    console.warn('assignmentService: invalid businessHours JSON, treating as null:', err.message);
    return null;
  }
}

// Inverse of safeParseBusinessHours — since getAssignmentConfig() now always
// returns businessHours as a parsed object (or null), and updateAssignmentConfig()
// merges that returned config with the caller's updates before writing it back
// (buildMergedAssignmentConfig), the DB write must re-serialize it to a JSON
// string for the NVARCHAR(MAX) column. Accepts a string too (a caller may pass
// an already-serialized value directly) so this is safe regardless of shape.
function serializeBusinessHoursForStorage(value) {
  if (value == null) return null;
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value);
  } catch (err) {
    console.warn('assignmentService: failed to serialize businessHours, storing null:', err.message);
    return null;
  }
}

// ---------------------------------------------------------------------------
// Private helpers — assignment config persistence
// ---------------------------------------------------------------------------

const buildMergedAssignmentConfig = (current, updates) => ({ ...current, ...updates });

const updateAssignmentConfigInDb = async (pool, tenantId, merged, now) => {
  await pool.request()
    .input('tenantId',             db.mssql.NVarChar(50),  tenantId)
    .input('assignmentMode',       db.mssql.NVarChar(20),  merged.assignmentMode)
    .input('defaultMaxConcurrent', db.mssql.Int,           merged.defaultMaxConcurrent)
    .input('maxQueueSize',         db.mssql.Int,           merged.maxQueueSize)
    .input('queueTimeoutMinutes',  db.mssql.Int,           merged.queueTimeoutMinutes)
    .input('overflowMessage',      db.mssql.NVarChar(500), merged.overflowMessage ?? null)
    .input('afterHoursMessage',    db.mssql.NVarChar(500), merged.afterHoursMessage ?? null)
    .input('queueTimeoutMessage',  db.mssql.NVarChar(500), merged.queueTimeoutMessage ?? null)
    .input('businessHours',        db.mssql.NVarChar(db.mssql.MAX), serializeBusinessHoursForStorage(merged.businessHours))
    .input('timezone',             db.mssql.NVarChar(100), merged.timezone)
    .input('updatedAt',            db.mssql.DateTime2,     new Date(now))
    .query(`
      UPDATE dbo.tenant_assignment_config
      SET
        assignmentMode       = @assignmentMode,
        defaultMaxConcurrent = @defaultMaxConcurrent,
        maxQueueSize         = @maxQueueSize,
        queueTimeoutMinutes  = @queueTimeoutMinutes,
        overflowMessage      = @overflowMessage,
        afterHoursMessage    = @afterHoursMessage,
        queueTimeoutMessage  = @queueTimeoutMessage,
        businessHours        = @businessHours,
        timezone             = @timezone,
        updatedAt            = @updatedAt
      WHERE tenantId = @tenantId
    `);
};

// COMP-05: persists only the 4 new routing-strategy columns via a direct UPDATE
// (never a full-config merge/rewrite) so this write cannot race with a concurrent
// updateAssignmentConfigInDb() call and clobber unrelated fields.
const updateAssignmentStrategyFieldsInDb = async (pool, tenantId, merged, now) => {
  await pool.request()
    .input('tenantId', db.mssql.NVarChar(50), tenantId)
    .input('assignmentStrategy', db.mssql.NVarChar(20), merged.assignmentStrategy)
    .input('roundRobinLastMemberId', db.mssql.NVarChar(50), merged.roundRobinLastMemberId ?? null)
    .input('newCustomerTeamMemberIds', db.mssql.NVarChar(db.mssql.MAX),
      JSON.stringify(merged.newCustomerTeamMemberIds || []))
    .input('returningCustomerTeamMemberIds', db.mssql.NVarChar(db.mssql.MAX),
      JSON.stringify(merged.returningCustomerTeamMemberIds || []))
    .input('updatedAt', db.mssql.DateTime2, new Date(now))
    .query(`
      UPDATE dbo.tenant_assignment_config
      SET
        assignmentStrategy = @assignmentStrategy,
        roundRobinLastMemberId = @roundRobinLastMemberId,
        newCustomerTeamMemberIds = @newCustomerTeamMemberIds,
        returningCustomerTeamMemberIds = @returningCustomerTeamMemberIds,
        updatedAt = @updatedAt
      WHERE tenantId = @tenantId
    `);
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Returns assignment config for a tenant (DB first, then memory fallback).
 */
async function getAssignmentConfig(tenantId) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const res = await pool.request()
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .query(`
          SELECT id, tenantId, assignmentMode, defaultMaxConcurrent, maxQueueSize,
                 queueTimeoutMinutes, overflowMessage, afterHoursMessage,
                 queueTimeoutMessage, businessHours, timezone,
                 assignmentStrategy, roundRobinLastMemberId,
                 newCustomerTeamMemberIds, returningCustomerTeamMemberIds,
                 createdAt, updatedAt
          FROM dbo.tenant_assignment_config
          WHERE tenantId = @tenantId
        `);
      if (res.recordset.length > 0) return deserializeAssignmentConfigRow(res.recordset[0]);
    } catch (err) {
      console.warn('DB getAssignmentConfig failed, falling back to memory:', err.message);
    }
  }
  // Memory fallback: businessHours may have been stored as the raw JSON string
  // the frontend sends (same shape as a DB row) — normalize it here too, on a
  // shallow copy so the stored record itself stays untouched (idempotent reads).
  const memoryConfig = assignmentConfigMemory.find(c => c.tenantId === tenantId)
    ?? assignmentConfigMemory[0];
  return { ...memoryConfig, businessHours: safeParseBusinessHours(memoryConfig.businessHours) };
}

// COMP-05: the two team-member-id lists are stored as JSON text in SQL Server
// (NVARCHAR(MAX), same pattern as ai_configs.escalationKeywords in aiService.js)
// but every caller in this module expects real arrays — parse them here so
// DB rows and in-memory config objects always have the same shape.
function deserializeAssignmentConfigRow(row) {
  return {
    ...row,
    businessHours: safeParseBusinessHours(row.businessHours),
    newCustomerTeamMemberIds: safeParseJsonArray(row.newCustomerTeamMemberIds),
    returningCustomerTeamMemberIds: safeParseJsonArray(row.returningCustomerTeamMemberIds),
  };
}

/**
 * Updates assignment config for a tenant.
 */
async function updateAssignmentConfig(tenantId, updates) {
  const now = new Date().toISOString();
  const allowedFields = [
    'assignmentMode', 'defaultMaxConcurrent', 'maxQueueSize',
    'queueTimeoutMinutes', 'overflowMessage', 'afterHoursMessage',
    'queueTimeoutMessage', 'businessHours', 'timezone',
    // COMP-05 — routing strategy fields (see migrateTenantAssignmentConfigStrategy in initDb.js)
    'assignmentStrategy', 'roundRobinLastMemberId',
    'newCustomerTeamMemberIds', 'returningCustomerTeamMemberIds',
  ];

  if (db.isConfigured) {
    try {
      const pool    = await db.connect();
      const current = await getAssignmentConfig(tenantId);
      const merged  = buildMergedAssignmentConfig(current, updates);
      await updateAssignmentConfigInDb(pool, tenantId, merged, now);
      await updateAssignmentStrategyFieldsInDb(pool, tenantId, merged, now);
      return await getAssignmentConfig(tenantId);
    } catch (err) {
      console.warn('DB updateAssignmentConfig failed, falling back to memory:', err.message);
    }
  }

  const idx    = assignmentConfigMemory.findIndex(c => c.tenantId === tenantId);
  const target = idx !== -1 ? assignmentConfigMemory[idx] : assignmentConfigMemory[0];
  for (const key of allowedFields) {
    if (updates[key] !== undefined) target[key] = updates[key];
  }
  target.updatedAt = now;
  return target;
}

/**
 * Returns current load snapshot for all agents of a tenant.
 */
async function getTeamLoadSnapshot(tenantId) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const config = await getAssignmentConfig(tenantId);
      const result = await pool.request()
        .input('tenantId',    db.mssql.NVarChar(50), tenantId)
        .input('defaultMax',  db.mssql.Int,          config.defaultMaxConcurrent)
        .query(`
          SELECT
            ac.memberId, u.username AS memberName,
            ac.currentStatus, ac.activeConversations,
            COALESCE(ac.maxConcurrentConversations, @defaultMax) AS maxConcurrent,
            ac.lastAssignedAt, ac.avgResponseTimeSeconds
          FROM dbo.agent_capacity ac
          JOIN dbo.tenant_members tm ON ac.memberId = tm.id
          JOIN dbo.users u ON tm.userId = u.id
          WHERE ac.tenantId = @tenantId
          ORDER BY ac.activeConversations DESC
        `);
      return result.recordset.map(row => ({
        ...row,
        utilizationPercent: Math.round((row.activeConversations / row.maxConcurrent) * 100),
      }));
    } catch (err) {
      console.warn('DB getTeamLoadSnapshot failed, falling back to memory:', err.message);
    }
  }
  return agentCapacityMemory
    .filter(ac => ac.tenantId === tenantId)
    .map(ac => ({ ...ac, utilizationPercent: 0 }));
}

/**
 * Returns the current status of a single agent.
 * Defaults to 'online' when no capacity record exists yet.
 */
async function getAgentStatus(memberId, tenantId) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const res = await pool.request()
        .input('memberId', db.mssql.NVarChar(50), memberId)
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .query(`
          SELECT memberId, tenantId, currentStatus AS status, updatedAt
          FROM dbo.agent_capacity
          WHERE memberId = @memberId AND tenantId = @tenantId
        `);
      if (res.recordset.length > 0) return res.recordset[0];
    } catch (err) {
      console.warn('DB getAgentStatus failed, falling back to memory:', err.message);
    }
  }
  const record = agentCapacityMemory.find(
    ac => ac.memberId === memberId && ac.tenantId === tenantId,
  );
  if (record) {
    return { memberId, tenantId, status: record.currentStatus, updatedAt: record.updatedAt };
  }
  // No record means the agent has never connected — treat as online by default
  return { memberId, tenantId, status: 'online', updatedAt: null };
}

/**
 * Upserts the agent_capacity row. Falls back to in-memory store on DB failure.
 */
async function persistAgentStatus(memberId, tenantId, newStatus, now) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await pool.request()
        .input('id',       db.mssql.NVarChar(50), uuidv4())
        .input('memberId', db.mssql.NVarChar(50), memberId)
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .input('status',   db.mssql.NVarChar(20), newStatus)
        .input('now',      db.mssql.DateTime2,    new Date(now))
        .query(`
          MERGE dbo.agent_capacity AS target
          USING (VALUES (@memberId, @tenantId)) AS src(memberId, tenantId)
            ON target.memberId = src.memberId
          WHEN MATCHED THEN
            UPDATE SET currentStatus = @status, lastStatusChangeAt = @now, updatedAt = @now
          WHEN NOT MATCHED THEN
            INSERT (id, memberId, tenantId, currentStatus, lastStatusChangeAt)
            VALUES (@id, @memberId, @tenantId, @status, @now);
        `);
      return;
    } catch (err) {
      console.warn('DB setAgentStatus failed, falling back to memory:', err.message);
    }
  }
  updateMemoryStatus(memberId, tenantId, newStatus, now);
}

/**
 * Fires a notificationReceived Socket.IO broadcast when an agent goes offline.
 */
async function emitOfflineNotification(server, memberId, tenantId, now) {
  const notification = await notificationsItemService.createNotification(
    tenantId,
    memberId,
    'status_change',
    'Agente desconectado',
    `El agente ${memberId} cambió su estado a offline`,
    { memberId, tenantId, newStatus: 'offline', changedAt: now },
  );
  emitBroadcast(server, 'notificationReceived', { tenantId, notification });
}

/**
 * Updates agent operational status. Only 'online', 'away', 'offline' are valid manual values.
 * 'busy' is calculated automatically — it cannot be set manually.
 */
async function setAgentStatus(memberId, tenantId, newStatus, server) {
  const MANUAL_STATUSES = new Set(['online', 'away', 'offline']);
  if (!MANUAL_STATUSES.has(newStatus)) {
    throw new Error(`Status inválido. Valores permitidos: online, away, offline`);
  }
  const now = new Date().toISOString();

  await persistAgentStatus(memberId, tenantId, newStatus, now);

  if (newStatus === 'offline' && server?.io) {
    await emitOfflineNotification(server, memberId, tenantId, now);
  }
  if (server?.io) {
    emitBroadcast(server, 'agentStatusChanged', { memberId, tenantId, newStatus, changedAt: now });
  }
  return { memberId, tenantId, status: newStatus, updatedAt: now };
}

function updateMemoryStatus(memberId, tenantId, newStatus, now) {
  const existing = agentCapacityMemory.find(ac => ac.memberId === memberId);
  if (existing) {
    existing.currentStatus = newStatus;
    existing.lastStatusChangeAt = now;
    existing.updatedAt = now;
  } else {
    agentCapacityMemory.push(buildCapacityRecord(memberId, tenantId, { currentStatus: newStatus }));
  }
}

// ---------------------------------------------------------------------------
// COMP-05 — routing strategy selection
//
// All strategies operate on the same base pool of `candidates`: agents already
// filtered as online + with free capacity (getEligibleAgentsFromDb /
// getEligibleAgentsFromMemory), pre-sorted least-busy-first. 'load_based'
// (default) just takes candidates[0] — i.e. the original, unchanged algorithm.
//
// 'customer_type' and 'language_based' need SQL joins / conversation-history
// lookups that only make sense against real tables. In memory mode (no SQL
// Server — dev-only fallback) there is no contact/conversation-history data
// to inspect, so both strategies deliberately degrade to 'load_based' when
// `ctx.pool` is null. This is documented, intentional, and safe: it never
// leaves a conversation unassigned, it simply loses the extra targeting.
// ---------------------------------------------------------------------------

async function selectAgentByStrategy(strategy, candidates, ctx) {
  if (candidates.length === 0) return null;
  switch (strategy) {
    case 'round_robin':    return selectRoundRobinAgent(candidates, ctx);
    case 'shift_based':    return selectShiftBasedAgent(candidates, ctx);
    case 'customer_type':  return await selectCustomerTypeAgent(candidates, ctx);
    case 'language_based': return await selectLanguageBasedAgent(candidates, ctx);
    case 'load_based':
    default:               return candidates[0];
  }
}

// Ignores load entirely and rotates through candidates ordered alphabetically
// by memberId (deterministic tiebreak), continuing from roundRobinLastMemberId.
function selectRoundRobinAgent(candidates, ctx) {
  const sortedByMemberId = [...candidates].sort((a, b) => a.memberId.localeCompare(b.memberId));
  const lastIndex = sortedByMemberId.findIndex(c => c.memberId === ctx.config.roundRobinLastMemberId);
  const nextIndex = lastIndex === -1 ? 0 : (lastIndex + 1) % sortedByMemberId.length;
  return sortedByMemberId[nextIndex];
}

// Outside business hours the conversation is treated as having zero eligible
// agents (goes to the overflow queue) even if agents are online. Within hours
// (or businessHours=null, i.e. 24/7) it behaves exactly like 'load_based'.
function selectShiftBasedAgent(candidates, ctx) {
  const { businessHours, timezone } = ctx.config;
  if (!isWithinBusinessHours(businessHours, timezone)) return null;
  return candidates[0];
}

// Fallback is deliberate: an incomplete config (empty/no-match team lists)
// must not leave a conversation unassigned — degrade to load_based over all candidates.
async function selectCustomerTypeAgent(candidates, ctx) {
  if (!ctx.pool) return candidates[0]; // memory mode — see module header note above
  const isNew = await isNewContact(ctx.pool, ctx.tenantId, ctx.conversationId);
  const configuredIds = isNew
    ? ctx.config.newCustomerTeamMemberIds
    : ctx.config.returningCustomerTeamMemberIds;
  const filtered = filterCandidatesByIds(candidates, configuredIds);
  return filtered.length > 0 ? filtered[0] : candidates[0];
}

// Fallback is deliberate: no detected contact language or no agent match
// must not leave a conversation unassigned — degrade to load_based over all candidates.
async function selectLanguageBasedAgent(candidates, ctx) {
  if (!ctx.pool) return candidates[0]; // memory mode — see module header note above
  const language = await getContactLanguage(ctx.pool, ctx.tenantId, ctx.conversationId);
  if (!language) return candidates[0];
  const filtered = await filterCandidatesByLanguage(ctx.pool, ctx.tenantId, candidates, language);
  return filtered.length > 0 ? filtered[0] : candidates[0];
}

function filterCandidatesByIds(candidates, ids) {
  if (!Array.isArray(ids) || ids.length === 0) return [];
  const idSet = new Set(ids);
  return candidates.filter(c => idSet.has(c.memberId));
}

// Shared by isNewContact/getContactLanguage — both need to walk
// conversationId -> conversations.primaryContactId first (Phase 4 column).
async function getConversationPrimaryContactId(pool, tenantId, conversationId) {
  const res = await pool.request()
    .input('conversationId', db.mssql.NVarChar(50), conversationId)
    .input('tenantId',       db.mssql.NVarChar(50), tenantId)
    .query('SELECT primaryContactId FROM dbo.conversations WHERE id = @conversationId AND tenantId = @tenantId');
  return res.recordset[0]?.primaryContactId ?? null;
}

// "New" = no primaryContactId, or the contact has no other conversation on record.
async function isNewContact(pool, tenantId, conversationId) {
  const contactId = await getConversationPrimaryContactId(pool, tenantId, conversationId);
  if (!contactId) return true;
  const countRes = await pool.request()
    .input('contactId',      db.mssql.NVarChar(50), contactId)
    .input('tenantId',       db.mssql.NVarChar(50), tenantId)
    .input('conversationId', db.mssql.NVarChar(50), conversationId)
    .query(`
      SELECT COUNT(*) AS priorCount FROM dbo.conversations
      WHERE primaryContactId = @contactId AND tenantId = @tenantId AND id != @conversationId
    `);
  return (countRes.recordset[0]?.priorCount ?? 0) === 0;
}

async function getContactLanguage(pool, tenantId, conversationId) {
  const contactId = await getConversationPrimaryContactId(pool, tenantId, conversationId);
  if (!contactId) return null;
  const res = await pool.request()
    .input('contactId', db.mssql.NVarChar(50), contactId)
    .input('tenantId',  db.mssql.NVarChar(50), tenantId)
    .query('SELECT language FROM dbo.contacts WHERE id = @contactId AND tenantId = @tenantId');
  return res.recordset[0]?.language ?? null;
}

// Looks up tenant_members.languages for each candidate and keeps only the
// ones whose language list includes the contact's language.
async function filterCandidatesByLanguage(pool, tenantId, candidates, language) {
  const request = pool.request()
    .input('tenantId', db.mssql.NVarChar(50), tenantId)
    .input('language', db.mssql.NVarChar(10), language);
  const memberIdParams = candidates.map((candidate, index) => {
    const paramName = `member${index}`;
    request.input(paramName, db.mssql.NVarChar(50), candidate.memberId);
    return `@${paramName}`;
  });
  const result = await request.query(`
    SELECT id, languages FROM dbo.tenant_members
    WHERE tenantId = @tenantId AND id IN (${memberIdParams.join(', ')})
  `);
  const matchingIds = new Set(
    result.recordset
      .filter(row => safeParseJsonArray(row.languages).includes(language))
      .map(row => row.id),
  );
  return candidates.filter(c => matchingIds.has(c.memberId));
}

// Direct single-column UPDATE (not a config merge) so the round-robin pointer
// write can never race with a concurrent full-config save and clobber it.
async function persistRoundRobinPointer(tenantId, memberId) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await pool.request()
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .input('memberId', db.mssql.NVarChar(50), memberId)
        .query(`
          UPDATE dbo.tenant_assignment_config
          SET roundRobinLastMemberId = @memberId
          WHERE tenantId = @tenantId
        `);
      return;
    } catch (err) {
      console.warn('DB persistRoundRobinPointer failed, falling back to memory:', err.message);
    }
  }
  const target = assignmentConfigMemory.find(c => c.tenantId === tenantId) ?? assignmentConfigMemory[0];
  target.roundRobinLastMemberId = memberId;
}

// Per-strategy side effects that must run only after the assignment succeeded.
async function applyPostAssignmentStrategyEffects(strategy, tenantId, memberId) {
  if (strategy === 'round_robin') {
    await persistRoundRobinPointer(tenantId, memberId);
  }
}

/**
 * Core auto-assignment algorithm. Strategy is picked per config.assignmentStrategy
 * (default 'load_based' — least-loaded agent, unchanged from the original algorithm).
 * Returns the assigned memberId or null if the conversation went to the overflow queue.
 */
async function autoAssignConversation(conversationId, tenantId, server) {
  const config = await getAssignmentConfig(tenantId);
  if (config.assignmentMode !== 'automatic') return null;

  const excludeMemberIds = [];
  const strategy = config.assignmentStrategy || 'load_based';

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const candidates = await getEligibleAgentsFromDb(
        pool, tenantId, excludeMemberIds, config.defaultMaxConcurrent,
      );

      const selected = await selectAgentByStrategy(strategy, candidates, { tenantId, config, conversationId, pool });
      if (!selected) {
        await handleOverflow(conversationId, tenantId, config, pool, server);
        return null;
      }

      await performAssignment(pool, conversationId, selected.memberId, tenantId, config, server);
      await applyPostAssignmentStrategyEffects(strategy, tenantId, selected.memberId);
      return selected.memberId;
    } catch (err) {
      console.warn('DB autoAssignConversation failed, falling back to memory:', err.message);
    }
  }

  return autoAssignFromMemory(conversationId, tenantId, server, config, strategy, excludeMemberIds);
}

// Memory-mode counterpart of the DB branch above — same strategy dispatch,
// same post-assignment hook, same broadcast event.
async function autoAssignFromMemory(conversationId, tenantId, server, config, strategy, excludeMemberIds) {
  const candidates = getEligibleAgentsFromMemory(tenantId, excludeMemberIds, config.defaultMaxConcurrent);
  const selected = await selectAgentByStrategy(strategy, candidates, { tenantId, config, conversationId, pool: null });
  if (!selected) return null;

  updateMemoryAfterAssignment(selected.memberId, config);
  await applyPostAssignmentStrategyEffects(strategy, tenantId, selected.memberId);
  if (server?.io) {
    emitBroadcast(server, 'conversationAutoAssigned', {
      conversationId, memberId: selected.memberId, assignedAt: new Date().toISOString(),
    });
  }
  return selected.memberId;
}

async function performAssignment(pool, conversationId, memberId, tenantId, config, server) {
  const now = new Date().toISOString();

  // RLS: include tenantId in WHERE so a misrouted conversationId from another
  // tenant cannot be silently reassigned (defense-in-depth after autoAssign validates).
  await pool.request()
    .input('conversationId', db.mssql.NVarChar(50), conversationId)
    .input('memberId',       db.mssql.NVarChar(50), memberId)
    .input('tenantId',       db.mssql.NVarChar(50), tenantId)
    .query(`
      UPDATE dbo.conversations
      SET assignedToMember = @memberId
      WHERE id = @conversationId AND tenantId = @tenantId
    `);

  // Increment counter and set busy if at limit
  const res = await pool.request()
    .input('memberId', db.mssql.NVarChar(50), memberId)
    .input('now',      db.mssql.DateTime2,    new Date(now))
    .input('defaultMax', db.mssql.Int,        config.defaultMaxConcurrent)
    .query(`
      UPDATE dbo.agent_capacity
      SET
        activeConversations = activeConversations + 1,
        lastAssignedAt = @now,
        updatedAt = @now,
        currentStatus = CASE
          WHEN activeConversations + 1 >= COALESCE(maxConcurrentConversations, @defaultMax)
          THEN 'busy'
          ELSE currentStatus
        END
      WHERE memberId = @memberId
    `);

  if (server?.io) {
    emitBroadcast(server, 'conversationAutoAssigned', {
      conversationId, memberId, assignedAt: now, tenantId,
    });
  }
}

async function handleOverflow(conversationId, tenantId, config, pool, server) {
  // RLS: include tenantId so overflow cannot affect a conversation in a different tenant.
  await pool.request()
    .input('conversationId', db.mssql.NVarChar(50), conversationId)
    .input('tenantId',       db.mssql.NVarChar(50), tenantId)
    .query(`
      UPDATE dbo.conversations SET status = 'waiting'
      WHERE id = @conversationId AND tenantId = @tenantId
    `);
  if (server?.io) {
    emitBroadcast(server, 'conversationQueued', { conversationId, tenantId });
  }
}

function updateMemoryAfterAssignment(memberId, config) {
  const existing = agentCapacityMemory.find(ac => ac.memberId === memberId);
  if (!existing) return;
  existing.activeConversations += 1;
  existing.lastAssignedAt = new Date().toISOString();
  const limit = existing.maxConcurrentConversations ?? config.defaultMaxConcurrent;
  if (existing.activeConversations >= limit) {
    existing.currentStatus = BUSY_STATUS;
  }
}

/**
 * Decrements activeConversations when a conversation is resolved/closed.
 * Drains the waiting queue for this tenant if any conversation is waiting.
 */
async function onConversationResolved(conversationId, tenantId, server) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      // Find which agent was assigned to this conversation — tenant-scoped to prevent cross-tenant reads
      const convRes = await pool.request()
        .input('id',       db.mssql.NVarChar(50), conversationId)
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .query('SELECT assignedToMember FROM dbo.conversations WHERE id = @id AND tenantId = @tenantId');
      const memberId = convRes.recordset[0]?.assignedToMember;
      if (memberId) await decrementAgentLoad(pool, memberId, tenantId, server);
      await drainWaitingQueue(pool, tenantId, server);
    } catch (err) {
      console.warn('DB onConversationResolved failed, falling back to memory:', err.message);
    }
  }
}

async function decrementAgentLoad(pool, memberId, tenantId, server) {
  const config = await getAssignmentConfig(tenantId);
  const now = new Date().toISOString();
  await pool.request()
    .input('memberId',   db.mssql.NVarChar(50), memberId)
    .input('now',        db.mssql.DateTime2,    new Date(now))
    .input('defaultMax', db.mssql.Int,          config.defaultMaxConcurrent)
    .query(`
      UPDATE dbo.agent_capacity
      SET
        activeConversations = CASE
          WHEN activeConversations > 0 THEN activeConversations - 1
          ELSE 0
        END,
        updatedAt = @now,
        currentStatus = CASE
          WHEN currentStatus = 'busy'
            AND activeConversations - 1 < COALESCE(maxConcurrentConversations, @defaultMax)
          THEN 'online'
          ELSE currentStatus
        END
      WHERE memberId = @memberId
    `);
  if (server?.io) {
    emitBroadcast(server, 'agentLoadUpdated', { memberId, tenantId, updatedAt: now });
  }
}

async function drainWaitingQueue(pool, tenantId, server) {
  // Pick the oldest waiting conversation without an assigned agent
  const waitingRes = await pool.request()
    .input('tenantId', db.mssql.NVarChar(50), tenantId)
    .query(`
      SELECT TOP 1 id FROM dbo.conversations
      WHERE tenantId = @tenantId
        AND status = 'waiting'
        AND (assignedToMember IS NULL OR assignedToMember = '')
      ORDER BY createdAt ASC
    `);
  if (waitingRes.recordset.length === 0) return;
  const nextConvId = waitingRes.recordset[0].id;
  await autoAssignConversation(nextConvId, tenantId, server);
}

/**
 * Recalculates activeConversations from the conversations table.
 * Call on server startup or to correct counter drift.
 */
async function recalculateAgentLoad(tenantId) {
  if (!db.isConfigured) return;
  try {
    const pool = await db.connect();
    await pool.request()
      .input('tenantId', db.mssql.NVarChar(50), tenantId)
      .query(`
        UPDATE dbo.agent_capacity
        SET activeConversations = (
          SELECT COUNT(*)
          FROM dbo.conversations c
          WHERE c.assignedToMember = dbo.agent_capacity.memberId
            AND c.tenantId = @tenantId
            AND c.status IN ('open', 'waiting')
        )
        WHERE tenantId = @tenantId
      `);
  } catch (err) {
    console.warn('DB recalculateAgentLoad failed:', err.message);
  }
}

module.exports = {
  getAssignmentConfig,
  updateAssignmentConfig,
  getTeamLoadSnapshot,
  getAgentStatus,
  setAgentStatus,
  autoAssignConversation,
  onConversationResolved,
  recalculateAgentLoad,
};
