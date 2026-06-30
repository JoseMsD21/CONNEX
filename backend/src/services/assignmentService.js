const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');
const { emitToRoom, emitBroadcast } = require('../utils/webhookHelper');
const { DEFAULT_TENANT_ID } = require('../config/constants');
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

function selectBestAgentFromMemory(tenantId, excludeMemberIds, defaultMax) {
  const candidates = agentCapacityMemory.filter(ac => {
    if (ac.tenantId !== tenantId) return false;
    if (ac.currentStatus !== ONLINE_STATUS) return false;
    if (excludeMemberIds.includes(ac.memberId)) return false;
    const limit = ac.maxConcurrentConversations ?? defaultMax;
    return ac.activeConversations < limit;
  });
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => {
    if (a.activeConversations !== b.activeConversations) {
      return a.activeConversations - b.activeConversations;
    }
    const aLast = a.lastAssignedAt ? new Date(a.lastAssignedAt).getTime() : 0;
    const bLast = b.lastAssignedAt ? new Date(b.lastAssignedAt).getTime() : 0;
    return aLast - bLast;
  });
  return candidates[0];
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
    .input('businessHours',        db.mssql.NVarChar(db.mssql.MAX), merged.businessHours ?? null)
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
                 queueTimeoutMessage, businessHours, timezone, createdAt, updatedAt
          FROM dbo.tenant_assignment_config
          WHERE tenantId = @tenantId
        `);
      if (res.recordset.length > 0) return res.recordset[0];
    } catch (err) {
      console.warn('DB getAssignmentConfig failed, falling back to memory:', err.message);
    }
  }
  return assignmentConfigMemory.find(c => c.tenantId === tenantId)
    ?? assignmentConfigMemory[0];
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
  ];

  if (db.isConfigured) {
    try {
      const pool    = await db.connect();
      const current = await getAssignmentConfig(tenantId);
      const merged  = buildMergedAssignmentConfig(current, updates);
      await updateAssignmentConfigInDb(pool, tenantId, merged, now);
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

/**
 * Core auto-assignment algorithm: least-loaded with round-robin tiebreak.
 * Returns the assigned memberId or null if the conversation went to the overflow queue.
 */
async function autoAssignConversation(conversationId, tenantId, server) {
  const config = await getAssignmentConfig(tenantId);
  if (config.assignmentMode !== 'automatic') return null;

  const excludeMemberIds = [];

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const candidates = await getEligibleAgentsFromDb(
        pool, tenantId, excludeMemberIds, config.defaultMaxConcurrent,
      );

      if (candidates.length === 0) {
        await handleOverflow(conversationId, tenantId, config, pool, server);
        return null;
      }

      const best = candidates[0];
      await performAssignment(pool, conversationId, best.memberId, tenantId, config, server);
      return best.memberId;
    } catch (err) {
      console.warn('DB autoAssignConversation failed, falling back to memory:', err.message);
    }
  }

  const best = selectBestAgentFromMemory(tenantId, excludeMemberIds, config.defaultMaxConcurrent);
  if (!best) return null;
  updateMemoryAfterAssignment(best.memberId, config);
  if (server?.io) {
    emitBroadcast(server, 'conversationAutoAssigned', {
      conversationId, memberId: best.memberId, assignedAt: new Date().toISOString(),
    });
  }
  return best.memberId;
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
