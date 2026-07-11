const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');
const { loadDevConfig, saveDevConfig } = require('../utils/devConfigStore');
const conversationSummaryService = require('./conversationSummaryService');
// AUDIT-DEAD-02: decrements agent_capacity.activeConversations when a conversation
// closes — no cycle here, assignmentService never requires chatService back.
const assignmentService = require('./assignmentService');
// AUDIT-DEAD-04: keeps the Meilisearch "conversations" index in sync — see
// indexConversationForSearch() below. No-op when MEILISEARCH_URL is unset.
const searchService = require('./searchService');

const { DEFAULT_TENANT_ID } = require('../config/constants');

const DEFAULT_STATUS = 'open';
const DEV_STORE_KEY = 'conversations';

// MT-09: In strict mode, every public function that receives tenantId must be called
// with a real tenant value. Only rejects a MISSING tenantId (controller forgot to pass
// request.tenantId) — it does NOT special-case 'default' anymore (AUDIT-MT-01). Once
// resolveTenant has verified an active membership for 'default', that tenantId is exactly
// as legitimate as any other and must not be rejected again here; resolveTenant is the
// single source of truth for whether 'default' is allowed through in strict mode.
// Read IS_STRICT at call time (not at module load) so tests can toggle the env var
// without restarting the process (MULTI_TENANT_STRICT=true is only set in production).
const validateStrictTenantId = (tenantId, context) => {
  if (process.env.MULTI_TENANT_STRICT === 'true' && !tenantId) {
    throw new Error(`[${context}] tenantId real requerido en modo strict. Recibido: ${tenantId}`);
  }
};

// Stable UUIDs for the demo conversation seeded in development mode.
// Using fixed values (not uuidv4() at runtime) so the dev-store survives
// server restarts without creating duplicate demo entries.
const DEMO_CONVERSATION_ID = 'a1b2c3d4-e5f6-4a7b-8c9d-000000000001';
const DEMO_MESSAGE_ID      = 'a1b2c3d4-e5f6-4a7b-8c9d-000000000002';

const DEMO_CONVERSATION = {
  id: DEMO_CONVERSATION_ID,
  tenantId: DEFAULT_TENANT_ID,
  name: 'Demo Conversation',
  participantId: 'demo1',
  channel: 'web',
  lastMessage: 'Hola desde CONNEX',
  status: DEFAULT_STATUS,
  assignedToMember: null,
  createdAt: new Date().toISOString(),
  messages: [
    {
      id: DEMO_MESSAGE_ID,
      conversationId: DEMO_CONVERSATION_ID,
      senderId: 'demo1',
      content: 'Hola, ¿en qué puedo ayudar?',
      createdAt: new Date().toISOString(),
    },
  ],
};

// In-memory fallback store for development when MSSQL is not configured.
// assignedToMember references members.id (tenant_members). assignedTo is kept
// for backward compatibility with the legacy agents table (DB-01 migration).
// On module load, restore persisted conversations from dev file store so they
// survive server restarts in dev mode (NODE_ENV !== 'production' && !db.isConfigured).
const loadInitialConversations = () => {
  const stored = loadDevConfig(DEV_STORE_KEY);
  if (stored && Array.isArray(stored) && stored.length > 0) return stored;
  return [{ ...DEMO_CONVERSATION }];
};

let conversations = loadInitialConversations();

// Writes the current in-memory conversations array to dev-store.json.
// No-op when db.isConfigured = true (SQL Server handles persistence)
// or in production (loadDevConfig/saveDevConfig are already no-ops there).
const persistConversationsToDevStore = () => {
  if (db.isConfigured) return;
  saveDevConfig(DEV_STORE_KEY, conversations);
};

const matchesSearch = (conv, term) => {
  const lower = term.toLowerCase();
  return (
    (conv.name && conv.name.toLowerCase().includes(lower)) ||
    (conv.participantId && conv.participantId.toLowerCase().includes(lower)) ||
    (conv.lastMessage && conv.lastMessage.toLowerCase().includes(lower))
  );
};

// Appends assignment filter predicate to WHERE clause based on the filter param.
// filter=mine    → only conversations assigned to currentUserId
// filter=unassigned → only conversations with no assignment
// any other value (or absent) → no additional predicate (backward-compatible)
const applyAssignmentFilter = (countReq, dataReq, whereClause, filter, currentUserId) => {
  if (filter === 'mine' && currentUserId) {
    countReq.input('currentUserId', db.mssql.NVarChar(50), currentUserId);
    dataReq.input('currentUserId', db.mssql.NVarChar(50), currentUserId);
    return whereClause + ' AND assignedToMember = @currentUserId';
  }
  if (filter === 'unassigned') {
    return whereClause + ' AND assignedToMember IS NULL';
  }
  return whereClause;
};

// In-memory equivalent of applyAssignmentFilter for the fallback store.
// Returns the filtered array unchanged when filter is absent or unrecognized.
const applyAssignmentFilterMemory = (convList, filter, currentUserId) => {
  if (filter === 'mine' && currentUserId) {
    return convList.filter(c => c.assignedToMember === currentUserId);
  }
  if (filter === 'unassigned') {
    return convList.filter(c => c.assignedToMember == null);
  }
  return convList;
};

// Builds two mssql request objects sharing the same WHERE parameters so we can
// run a COUNT and a paginated SELECT independently without parameter conflicts.
// tenantId is always the first condition to leverage the IX_Conversations_Tenant index.
const buildFilteredRequests = (pool, { tenantId, search, status, filter, currentUserId }) => {
  const countReq = pool.request();
  const dataReq = pool.request();

  countReq.input('tenantId', db.mssql.NVarChar(50), tenantId);
  dataReq.input('tenantId', db.mssql.NVarChar(50), tenantId);
  let whereClause = 'WHERE tenantId = @tenantId';

  if (search) {
    const pattern = `%${search}%`;
    countReq.input('searchPattern', db.mssql.NVarChar(200), pattern);
    dataReq.input('searchPattern', db.mssql.NVarChar(200), pattern);
    whereClause += ' AND (name LIKE @searchPattern OR participantId LIKE @searchPattern OR lastMessage LIKE @searchPattern)';
  }
  if (status) {
    countReq.input('status', db.mssql.NVarChar(20), status);
    dataReq.input('status', db.mssql.NVarChar(20), status);
    whereClause += ' AND status = @status';
  }

  whereClause = applyAssignmentFilter(countReq, dataReq, whereClause, filter, currentUserId);

  return { countReq, dataReq, whereClause };
};

// BACK-07: externalId is persisted alongside each message so the unique index
// UQ_Messages_ExternalId prevents duplicate rows when the same webhook fires twice.
// DATA-02: rawPayload stores the full provider payload (JSON string) for audit and
// media reconstruction. Both columns are nullable — messages from the CONNEX chat UI
// have no externalId or rawPayload.
const insertMessageRecord = async (pool, msg, tenantId) => {
  await pool.request()
    .input('id',             db.mssql.NVarChar(50),  msg.id)
    .input('conversationId', db.mssql.NVarChar(50),  msg.conversationId)
    .input('senderId',       db.mssql.NVarChar(100), msg.senderId)
    .input('content',        db.mssql.NVarChar(db.mssql.MAX), msg.content)
    .input('tenantId',       db.mssql.NVarChar(50),  tenantId)
    .input('externalId',     db.mssql.NVarChar(200), msg.externalId || null)
    .input('rawPayload',     db.mssql.NVarChar(db.mssql.MAX), msg.rawPayload || null)
    .query(`
      INSERT INTO dbo.messages
        (id, conversationId, senderId, content, tenantId, externalId, rawPayload, createdAt)
      VALUES
        (@id, @conversationId, @senderId, @content, @tenantId, @externalId, @rawPayload, SYSUTCDATETIME())
    `);
};

const updateLastMessage = async (pool, conversationId, content) => {
  await pool.request()
    .input('conversationId', db.mssql.NVarChar(50), conversationId)
    .input('lastMessage', db.mssql.NVarChar(db.mssql.MAX), content)
    .query('UPDATE dbo.conversations SET lastMessage = @lastMessage WHERE id = @conversationId');
};

// Shared memory fallback for assignment operations — used by both
// assignConversationToAgent and assignConversationToMember to keep
// tenant-validation behavior identical across both paths (AUDIT-ALTO-08).
const applyAssignmentToConversation = (conversationId, assigneeId, tenantId) => {
  const conv = conversations.find(c => c.id === conversationId && c.tenantId === tenantId);
  if (!conv) return null;
  conv.assignedToMember = assigneeId;
  conv.assignedAt = new Date().toISOString();
  persistConversationsToDevStore();
  return conv;
};

// AUDIT-DEAD-04: fire-and-forget write into the Meilisearch "conversations" index.
// Only searchable, non-sensitive fields are sent — never assignedToMember or raw
// message payloads. indexDocument uses a Meilisearch PUT (merge, not replace), so
// passing an object with some fields left undefined (JSON.stringify drops them)
// performs a partial update without wiping out fields set by an earlier call —
// this lets addMessage reindex just lastMessage without re-sending the rest.
const indexConversationForSearch = (conversation) => {
  if (!conversation?.id) return;
  const { id, tenantId, participantId, channel, lastMessage, status } = conversation;
  searchService.indexDocument('conversations', id, { tenantId, participantId, channel, lastMessage, status })
    .catch(err => console.warn('searchService.indexDocument failed:', err.message));
};

module.exports = {
  fetchConversations: async ({ tenantId = DEFAULT_TENANT_ID, search, status, filter, currentUserId, page = 0, pageSize = 20 } = {}) => {
    validateStrictTenantId(tenantId, 'chatService.fetchConversations');
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        const { countReq, dataReq, whereClause } = buildFilteredRequests(pool, { tenantId, search, status, filter, currentUserId });

        const countRes = await countReq.query(
          `SELECT COUNT(*) AS total FROM dbo.conversations ${whereClause}`
        );
        const total = countRes.recordset[0]?.total || 0;

        dataReq.input('offset', db.mssql.Int, page * pageSize);
        dataReq.input('pageSize', db.mssql.Int, pageSize);
        // AUD-09: include Phase 6 columns so the Inbox renders priority, statusId, pipelineStageId, etc.
        const dataRes = await dataReq.query(
          `SELECT id, name, participantId, channel, lastMessage, status, assignedToMember,
                  priority, statusId, pipelineStageId, slaDeadline, closedAt, closedBy, createdAt
           FROM dbo.conversations
           ${whereClause}
           ORDER BY createdAt DESC
           OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY`
        );
        return { total, items: dataRes.recordset, page, pageSize };
      } catch (err) {
        console.warn('DB fetchConversations failed, falling back to memory:', err.message || err);
      }
    }

    let filtered = conversations.filter(c => c.tenantId === tenantId);
    if (search) filtered = filtered.filter(c => matchesSearch(c, search));
    if (status) filtered = filtered.filter(c => c.status === status);
    filtered = applyAssignmentFilterMemory(filtered, filter, currentUserId);
    // Mirror DB ORDER BY createdAt DESC — conversations with recent activity appear first
    filtered = filtered.slice().sort((a, b) => {
      const dateA = a.lastMessageAt || a.createdAt || '';
      const dateB = b.lastMessageAt || b.createdAt || '';
      return dateB.localeCompare(dateA);
    });
    const total = filtered.length;
    const items = filtered.slice(page * pageSize, page * pageSize + pageSize);
    return { total, items, page, pageSize };
  },

  getConversationById: async (id, tenantId = DEFAULT_TENANT_ID) => {
    validateStrictTenantId(tenantId, 'chatService.getConversationById');
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        const convRes = await pool.request()
          .input('id', db.mssql.NVarChar(50), id)
          .input('tenantId', db.mssql.NVarChar(50), tenantId)
          .query(
            `SELECT id, name, participantId, channel, lastMessage, status, assignedToMember, createdAt
             FROM dbo.conversations WHERE id = @id AND tenantId = @tenantId`
          );
        if (convRes.recordset.length === 0) return null;
        const conv = convRes.recordset[0];
        const msgRes = await pool.request()
          .input('convId', db.mssql.NVarChar(50), id)
          .query('SELECT id, conversationId, senderId, content, createdAt FROM dbo.messages WHERE conversationId = @convId ORDER BY createdAt ASC');
        conv.messages = msgRes.recordset || [];
        return conv;
      } catch (err) {
        console.warn('DB getConversationById failed, falling back to memory:', err.message || err);
      }
    }
    return conversations.find(c => c.id === id && c.tenantId === tenantId) || null;
  },

  createConversation: async (payload, tenantId = DEFAULT_TENANT_ID) => {
    validateStrictTenantId(tenantId, 'chatService.createConversation');
    const newConv = {
      id: uuidv4(),
      tenantId,
      name: payload.name || null,
      participantId: payload.participantId || null,
      channel: payload.channel || 'web',
      lastMessage: null,
      status: DEFAULT_STATUS,
      assignedToMember: null,
      createdAt: new Date().toISOString(),
      messages: [],
    };

    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        await pool.request()
          .input('id', db.mssql.NVarChar(50), newConv.id)
          .input('tenantId', db.mssql.NVarChar(50), tenantId)
          .input('name', db.mssql.NVarChar(200), newConv.name)
          .input('participantId', db.mssql.NVarChar(100), newConv.participantId)
          .input('channel', db.mssql.NVarChar(50), newConv.channel)
          .input('status', db.mssql.NVarChar(20), newConv.status)
          .query('INSERT INTO dbo.conversations (id, tenantId, name, participantId, channel, status, createdAt) VALUES (@id, @tenantId, @name, @participantId, @channel, @status, SYSUTCDATETIME())');
        indexConversationForSearch(newConv);
        return newConv;
      } catch (err) {
        console.warn('DB createConversation failed, falling back to memory:', err.message || err);
      }
    }

    conversations.unshift(newConv);
    persistConversationsToDevStore();
    indexConversationForSearch(newConv);
    return newConv;
  },

  addMessage: async (conversationId, message, tenantId = DEFAULT_TENANT_ID) => {
    validateStrictTenantId(tenantId, 'chatService.addMessage');
    const newMsg = {
      id: uuidv4(),
      conversationId,
      senderId: message.senderId || 'system',
      content: message.content || '',
      // BACK-07: externalId is the provider-assigned message ID (WA, TG, IG).
      // Undefined/null when the message originates from the CONNEX chat UI.
      externalId: message.externalId || null,
      // DATA-02: rawPayload stores the full JSON payload from the channel provider.
      // Enables audit trails and reconstruction of media/rich messages.
      // Undefined/null for messages originating from the CONNEX chat UI.
      rawPayload: message.rawPayload || null,
      createdAt: new Date().toISOString(),
    };

    if (db.isConfigured) {
      try {
        const pool = await db.connect();

        // Verify the conversation exists within the tenant before inserting.
        const existsRes = await pool.request()
          .input('id', db.mssql.NVarChar(50), conversationId)
          .input('tenantId', db.mssql.NVarChar(50), tenantId)
          .query('SELECT 1 AS found FROM dbo.conversations WHERE id = @id AND tenantId = @tenantId');
        if (!existsRes.recordset.length) return null;

        // AUD-10: wrap INSERT + UPDATE in a transaction to prevent orphan message rows.
        const msgTx = pool.transaction();
        await msgTx.begin();
        try {
          await insertMessageRecord(msgTx, newMsg, tenantId);
          await updateLastMessage(msgTx, conversationId, newMsg.content);
          await msgTx.commit();
        } catch (txErr) {
          try { await msgTx.rollback(); } catch (_) { /* already rolled back */ }
          throw txErr;
        }
        // AUDIT-DEAD-04: partial reindex — only lastMessage changed, the rest of
        // the conversation document (channel, status, participantId) is untouched.
        indexConversationForSearch({ id: conversationId, tenantId, lastMessage: newMsg.content });
        return newMsg;
      } catch (err) {
        console.warn('DB addMessage failed, falling back to memory:', err.message || err);
      }
    }

    const conv = conversations.find(c => c.id === conversationId && c.tenantId === tenantId);
    if (!conv) return null;
    conv.messages.push(newMsg);
    conv.lastMessage = newMsg.content;
    conv.lastMessageAt = newMsg.createdAt;
    persistConversationsToDevStore();
    indexConversationForSearch(conv);
    return newMsg;
  },

  assignConversationToAgent: async (conversationId, agentId, agentService, tenantId = DEFAULT_TENANT_ID) => {
    validateStrictTenantId(tenantId, 'chatService.assignConversationToAgent');
    const conv = await module.exports.getConversationById(conversationId, tenantId);
    if (!conv) return null;

    const agent = await agentService.getAgentById(agentId);
    if (!agent) return null;

    const assignedAt = new Date().toISOString();

    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        await pool.request()
          .input('conversationId', db.mssql.NVarChar(50), conversationId)
          .input('memberId', db.mssql.NVarChar(50), agentId)
          .input('tenantId', db.mssql.NVarChar(50), tenantId)
          .query('UPDATE dbo.conversations SET assignedToMember = @memberId WHERE id = @conversationId AND tenantId = @tenantId');
        return { ...conv, assignedToMember: agentId, assignedAt };
      } catch (err) {
        console.warn('DB assignConversationToAgent failed, falling back to memory:', err.message || err);
      }
    }

    return applyAssignmentToConversation(conversationId, agentId, tenantId);
  },

  // Assigns a conversation to a tenant member (assignedToMember column — DB-01 canonical field).
  // Unlike assignConversationToAgent, this method does not validate against the legacy agents table,
  // allowing memberId to reference dbo.tenant_members directly without a foreign key constraint.
  assignConversationToMember: async (conversationId, memberId, tenantId = DEFAULT_TENANT_ID) => {
    validateStrictTenantId(tenantId, 'chatService.assignConversationToMember');
    const conv = await module.exports.getConversationById(conversationId, tenantId);
    if (!conv) return null;

    const assignedAt = new Date().toISOString();

    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        await pool.request()
          .input('conversationId', db.mssql.NVarChar(50), conversationId)
          .input('memberId', db.mssql.NVarChar(50), memberId)
          .input('tenantId', db.mssql.NVarChar(50), tenantId)
          .query('UPDATE dbo.conversations SET assignedToMember = @memberId WHERE id = @conversationId AND tenantId = @tenantId');
        return { ...conv, assignedToMember: memberId, assignedAt };
      } catch (err) {
        console.warn('DB assignConversationToMember failed, falling back to memory:', err.message || err);
      }
    }

    return applyAssignmentToConversation(conversationId, memberId, tenantId);
  },

  // Returns conversations matching optional filters — used by the CSV export endpoint.
  // limit caps the result set to prevent OOM on large tenants; defaults to no cap when omitted.
  fetchConversationsForExport: async ({ tenantId = DEFAULT_TENANT_ID, from, to, channel, status, limit } = {}) => {
    validateStrictTenantId(tenantId, 'chatService.fetchConversationsForExport');
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        const req = pool.request();
        req.input('tenantId', db.mssql.NVarChar(50), tenantId);
        // All filter predicates use the 'c' alias required by the LEFT JOIN below.
        let where = 'WHERE c.tenantId = @tenantId';

        if (from)    { req.input('from',    db.mssql.DateTime2,   new Date(from)); where += ' AND c.createdAt >= @from'; }
        if (to)      { req.input('to',      db.mssql.DateTime2,   new Date(to));   where += ' AND c.createdAt <= @to'; }
        if (channel) { req.input('channel', db.mssql.NVarChar(50), channel);        where += ' AND c.channel = @channel'; }
        if (status)  { req.input('status',  db.mssql.NVarChar(20), status);         where += ' AND c.status = @status'; }

        // TOP (@limit) prevents OOM when a tenant has hundreds of thousands of conversations.
        // When limit is not provided the full result set is returned (no TOP clause).
        const topClause = limit ? 'TOP (@limit)' : '';
        if (limit) req.input('limit', db.mssql.Int, limit);

        // LEFT JOIN + GROUP BY replaces the correlated subquery to avoid an N+1
        // scan: one pass over dbo.messages instead of one per conversation row.
        const res = await req.query(
          `SELECT ${topClause} c.id, c.channel, c.name, c.participantId, c.status, c.assignedToMember,
                  c.lastMessage, c.createdAt, c.updatedAt,
                  COUNT(m.id) AS messageCount
           FROM dbo.conversations c
           LEFT JOIN dbo.messages m ON m.conversationId = c.id
           ${where}
           GROUP BY c.id, c.channel, c.name, c.participantId, c.status, c.assignedToMember,
                    c.lastMessage, c.createdAt, c.updatedAt
           ORDER BY c.createdAt DESC`
        );
        return res.recordset;
      } catch (err) {
        console.warn('DB fetchConversationsForExport failed, falling back to memory:', err.message);
      }
    }

    let filtered = conversations.filter(c => c.tenantId === tenantId);
    if (from)    filtered = filtered.filter(c => new Date(c.createdAt) >= new Date(from));
    if (to)      filtered = filtered.filter(c => new Date(c.createdAt) <= new Date(to));
    if (channel) filtered = filtered.filter(c => c.channel === channel);
    if (status)  filtered = filtered.filter(c => c.status === status);
    const result = filtered.map(conv => ({
      ...conv,
      messageCount: Array.isArray(conv.messages) ? conv.messages.length : 0,
    }));
    return limit ? result.slice(0, limit) : result;
  },

  // Finds the most recent open conversation for a given participant on a channel.
  // Avoids the pagination limit of fetchConversations: queries DB directly by
  // participantId and channel without OFFSET/FETCH, so duplicates are never
  // created even when a participant has more than 20 historical conversations.
  findOpenConversationByParticipant: async (participantId, channel, tenantId = DEFAULT_TENANT_ID) => {
    validateStrictTenantId(tenantId, 'chatService.findOpenConversationByParticipant');
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        const result = await pool.request()
          .input('participantId', db.mssql.NVarChar(100), participantId)
          .input('channel', db.mssql.NVarChar(50), channel)
          .input('tenantId', db.mssql.NVarChar(50), tenantId)
          .query(
            `SELECT TOP 1 id, name, participantId, channel, lastMessage, status, assignedToMember, createdAt
             FROM dbo.conversations
             WHERE participantId = @participantId AND channel = @channel AND status != 'closed' AND tenantId = @tenantId
             ORDER BY createdAt DESC`
          );
        return result.recordset[0] || null;
      } catch (err) {
        console.warn('DB findOpenConversationByParticipant failed, falling back to memory:', err.message || err);
      }
    }
    return conversations.find(
      c => c.participantId === participantId && c.channel === channel && c.status !== 'closed' && c.tenantId === tenantId
    ) || null;
  },

  // Permanently removes a conversation and all its messages from the store.
  // Enforces tenant isolation: only deletes when tenantId matches.
  // Both DELETEs run inside a single transaction so that orphan messages can
  // never accumulate if the second statement fails (AUDIT-ALTO-01).
  // Returns true if a row was deleted, false if the conversation was not found.
  deleteConversation: async (conversationId, tenantId = DEFAULT_TENANT_ID) => {
    validateStrictTenantId(tenantId, 'chatService.deleteConversation');
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        const transaction = pool.transaction();
        await transaction.begin();
        try {
          await transaction.request()
            .input('conversationId', db.mssql.NVarChar(50), conversationId)
            .query('DELETE FROM dbo.messages WHERE conversationId = @conversationId');
          const result = await transaction.request()
            .input('conversationId', db.mssql.NVarChar(50), conversationId)
            .input('tenantId',       db.mssql.NVarChar(50), tenantId)
            .query('DELETE FROM dbo.conversations WHERE id = @conversationId AND tenantId = @tenantId');
          await transaction.commit();
          return (result.rowsAffected[0] ?? 0) > 0;
        } catch (txErr) {
          try { await transaction.rollback(); } catch (_rollbackErr) { /* already rolled back */ }
          throw txErr;
        }
      } catch (err) {
        console.warn('DB deleteConversation failed, falling back to memory:', err.message || err);
      }
    }

    const index = conversations.findIndex(c => c.id === conversationId && c.tenantId === tenantId);
    if (index === -1) return false;
    conversations.splice(index, 1);
    persistConversationsToDevStore();
    return true;
  },

  updateConversationStatus: async (conversationId, status, tenantId = DEFAULT_TENANT_ID, server = null) => {
    validateStrictTenantId(tenantId, 'chatService.updateConversationStatus');
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        await pool.request()
          .input('conversationId', db.mssql.NVarChar(50), conversationId)
          .input('status', db.mssql.NVarChar(20), status)
          .input('tenantId', db.mssql.NVarChar(50), tenantId)
          .query('UPDATE dbo.conversations SET status = @status WHERE id = @conversationId AND tenantId = @tenantId');

        // Fire-and-forget: generate AI summary when a conversation is closed.
        // Does not await — must not block the status update response.
        if (status === 'closed') {
          conversationSummaryService.generateAndSaveSummary(conversationId, tenantId, null)
            .catch(err => console.warn('Summary generation failed (DB path):', err.message));
          // AUDIT-DEAD-02: free up the assigned agent's slot and drain the
          // overflow queue now that this conversation is closed. server may be
          // null (e.g. tests calling the service directly) — onConversationResolved
          // tolerates that and simply skips the Socket.IO emit.
          assignmentService.onConversationResolved(conversationId, tenantId, server)
            .catch(err => console.warn('onConversationResolved failed:', err.message));
        }

        return { success: true };
      } catch (err) {
        console.warn('DB updateConversationStatus failed, falling back to memory:', err.message);
        return { success: false, error: err.message };
      }
    }

    const conv = conversations.find(c => c.id === conversationId && c.tenantId === tenantId);
    if (conv) {
      conv.status = status;
      persistConversationsToDevStore();

      // Fire-and-forget: generate AI summary when a conversation is closed (memory path).
      // Does not await — must not block the status update response.
      if (status === 'closed') {
        conversationSummaryService.generateAndSaveSummary(conversationId, tenantId, null)
          .catch(err => console.warn('Summary generation failed (memory path):', err.message));
        // AUDIT-DEAD-02: same decrement call for the in-memory fallback path —
        // onConversationResolved is DB-backed internally and no-ops when
        // db.isConfigured is false, but keeping the call symmetric avoids
        // silently diverging behavior between the two branches.
        assignmentService.onConversationResolved(conversationId, tenantId, server)
          .catch(err => console.warn('onConversationResolved failed:', err.message));
      }

      return { success: true };
    }
    return { success: false, error: 'Conversation not found' };
  },

  // Updates the custom statusId FK field (references conversation_statuses.id).
  // Distinct from updateConversationStatus which manages the built-in open/pending/closed enum.
  // statusId may be null to clear the custom status.
  updateConversationStatusId: async (conversationId, statusId, tenantId = DEFAULT_TENANT_ID) => {
    validateStrictTenantId(tenantId, 'chatService.updateConversationStatusId');
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        await pool.request()
          .input('conversationId', db.mssql.NVarChar(50), conversationId)
          .input('statusId',       db.mssql.NVarChar(50), statusId ?? null)
          .input('tenantId',       db.mssql.NVarChar(50), tenantId)
          .query('UPDATE dbo.conversations SET statusId = @statusId WHERE id = @conversationId AND tenantId = @tenantId');
        return { success: true };
      } catch (err) {
        console.warn('DB updateConversationStatusId failed, falling back to memory:', err.message);
        return { success: false, error: err.message };
      }
    }

    const conv = conversations.find(c => c.id === conversationId && c.tenantId === tenantId);
    if (conv) {
      conv.statusId = statusId ?? null;
      persistConversationsToDevStore();
      return { success: true };
    }
    return { success: false, error: 'Conversation not found' };
  },

  // Updates the pipelineStageId FK field (references pipeline_stages.id).
  // stageId may be null to remove the conversation from the pipeline.
  updateConversationPipelineStageId: async (conversationId, stageId, tenantId = DEFAULT_TENANT_ID) => {
    validateStrictTenantId(tenantId, 'chatService.updateConversationPipelineStageId');
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        await pool.request()
          .input('conversationId', db.mssql.NVarChar(50), conversationId)
          .input('stageId',        db.mssql.NVarChar(50), stageId ?? null)
          .input('tenantId',       db.mssql.NVarChar(50), tenantId)
          .query('UPDATE dbo.conversations SET pipelineStageId = @stageId WHERE id = @conversationId AND tenantId = @tenantId');
        return { success: true };
      } catch (err) {
        console.warn('DB updateConversationPipelineStageId failed, falling back to memory:', err.message);
        return { success: false, error: err.message };
      }
    }

    const conv = conversations.find(c => c.id === conversationId && c.tenantId === tenantId);
    if (conv) {
      conv.pipelineStageId = stageId ?? null;
      persistConversationsToDevStore();
      return { success: true };
    }
    return { success: false, error: 'Conversation not found' };
  },
};
