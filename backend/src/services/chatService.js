const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');
const { loadDevConfig, saveDevConfig } = require('../utils/devConfigStore');

const DEFAULT_STATUS = 'open';
const DEV_STORE_KEY = 'conversations';

// Stable UUIDs for the demo conversation seeded in development mode.
// Using fixed values (not uuidv4() at runtime) so the dev-store survives
// server restarts without creating duplicate demo entries.
const DEMO_CONVERSATION_ID = 'a1b2c3d4-e5f6-4a7b-8c9d-000000000001';
const DEMO_MESSAGE_ID      = 'a1b2c3d4-e5f6-4a7b-8c9d-000000000002';

const DEMO_CONVERSATION = {
  id: DEMO_CONVERSATION_ID,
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

// Builds two mssql request objects sharing the same WHERE parameters so we can
// run a COUNT and a paginated SELECT independently without parameter conflicts.
const buildFilteredRequests = (pool, { search, status }) => {
  const countReq = pool.request();
  const dataReq = pool.request();
  let whereClause = 'WHERE 1=1';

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

  return { countReq, dataReq, whereClause };
};

module.exports = {
  fetchConversations: async ({ search, status, page = 0, pageSize = 20 } = {}) => {
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        const { countReq, dataReq, whereClause } = buildFilteredRequests(pool, { search, status });

        const countRes = await countReq.query(
          `SELECT COUNT(*) AS total FROM dbo.conversations ${whereClause}`
        );
        const total = countRes.recordset[0]?.total || 0;

        dataReq.input('offset', db.mssql.Int, page * pageSize);
        dataReq.input('pageSize', db.mssql.Int, pageSize);
        const dataRes = await dataReq.query(
          `SELECT id, name, participantId, channel, lastMessage, status, assignedToMember, createdAt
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

    let filtered = conversations;
    if (search) {
      filtered = filtered.filter(c => matchesSearch(c, search));
    }
    if (status) {
      filtered = filtered.filter(c => c.status === status);
    }
    const total = filtered.length;
    const offset = page * pageSize;
    const items = filtered.slice(offset, offset + pageSize);
    return { total, items, page, pageSize };
  },

  getConversationById: async (id) => {
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        const convRes = await pool.request()
          .input('id', db.mssql.NVarChar(50), id)
          .query('SELECT id, name, participantId, channel, lastMessage, status, assignedToMember, createdAt FROM dbo.conversations WHERE id = @id');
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
    return conversations.find(c => c.id === id) || null;
  },

  createConversation: async (payload) => {
    const newConv = {
      id: uuidv4(),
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
          .input('name', db.mssql.NVarChar(200), newConv.name)
          .input('participantId', db.mssql.NVarChar(100), newConv.participantId)
          .input('channel', db.mssql.NVarChar(50), newConv.channel)
          .input('status', db.mssql.NVarChar(20), newConv.status)
          .query('INSERT INTO dbo.conversations (id, name, participantId, channel, status, createdAt) VALUES (@id, @name, @participantId, @channel, @status, SYSUTCDATETIME())');
        return newConv;
      } catch (err) {
        console.warn('DB createConversation failed, falling back to memory:', err.message || err);
      }
    }

    conversations.unshift(newConv);
    persistConversationsToDevStore();
    return newConv;
  },

  addMessage: async (conversationId, message) => {
    const newMsg = {
      id: uuidv4(),
      conversationId,
      senderId: message.senderId || 'system',
      content: message.content || '',
      createdAt: new Date().toISOString(),
    };

    if (db.isConfigured) {
      try {
        const pool = await db.connect();

        // Verify the conversation exists before inserting — mirrors the in-memory
        // branch behaviour and avoids silently falling through to memory on FK failure.
        const existsRes = await pool.request()
          .input('id', db.mssql.NVarChar(50), conversationId)
          .query('SELECT 1 AS found FROM dbo.conversations WHERE id = @id');
        if (!existsRes.recordset.length) return null;

        await pool.request()
          .input('id', db.mssql.NVarChar(50), newMsg.id)
          .input('conversationId', db.mssql.NVarChar(50), newMsg.conversationId)
          .input('senderId', db.mssql.NVarChar(100), newMsg.senderId)
          .input('content', db.mssql.NVarChar(db.mssql.MAX), newMsg.content)
          .query('INSERT INTO dbo.messages (id, conversationId, senderId, content, createdAt) VALUES (@id, @conversationId, @senderId, @content, SYSUTCDATETIME())');
        await pool.request()
          .input('conversationId', db.mssql.NVarChar(50), conversationId)
          .input('lastMessage', db.mssql.NVarChar(db.mssql.MAX), newMsg.content)
          .query('UPDATE dbo.conversations SET lastMessage = @lastMessage WHERE id = @conversationId');
        return newMsg;
      } catch (err) {
        console.warn('DB addMessage failed, falling back to memory:', err.message || err);
      }
    }

    // Return null when conversation does not exist so the controller sends 404
    const conv = conversations.find(c => c.id === conversationId);
    if (!conv) return null;
    conv.messages.push(newMsg);
    conv.lastMessage = newMsg.content;
    persistConversationsToDevStore();
    return newMsg;
  },

  assignConversationToAgent: async (conversationId, agentId, agentService) => {
    const conv = await module.exports.getConversationById(conversationId);
    if (!conv) return null;

    const agent = await agentService.getAgentById(agentId);
    if (!agent) return null;

    const assignedAt = new Date().toISOString();

    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        // Use assignedToMember (members.id) as the canonical assignment field (DB-01 migration).
        // The legacy assignedTo column (agents.id) is left untouched for backward compatibility.
        await pool.request()
          .input('conversationId', db.mssql.NVarChar(50), conversationId)
          .input('memberId', db.mssql.NVarChar(50), agentId)
          .query('UPDATE dbo.conversations SET assignedToMember = @memberId WHERE id = @conversationId');
        return { ...conv, assignedToMember: agentId, assignedAt };
      } catch (err) {
        console.warn('DB assignConversationToAgent failed, falling back to memory:', err.message || err);
      }
    }

    const convInMemory = conversations.find(c => c.id === conversationId);
    if (convInMemory) {
      convInMemory.assignedToMember = agentId;
      convInMemory.assignedAt = assignedAt;
      persistConversationsToDevStore();
      return convInMemory;
    }
    return null;
  },

  // Assigns a conversation to a tenant member (assignedToMember column — DB-01 canonical field).
  // Unlike assignConversationToAgent, this method does not validate against the legacy agents table,
  // allowing memberId to reference dbo.tenant_members directly without a foreign key constraint.
  assignConversationToMember: async (conversationId, memberId) => {
    const conv = await module.exports.getConversationById(conversationId);
    if (!conv) return null;

    const assignedAt = new Date().toISOString();

    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        await pool.request()
          .input('conversationId', db.mssql.NVarChar(50), conversationId)
          .input('memberId', db.mssql.NVarChar(50), memberId)
          .query('UPDATE dbo.conversations SET assignedToMember = @memberId WHERE id = @conversationId');
        return { ...conv, assignedToMember: memberId, assignedAt };
      } catch (err) {
        console.warn('DB assignConversationToMember failed, falling back to memory:', err.message || err);
      }
    }

    const convInMemory = conversations.find(c => c.id === conversationId);
    if (convInMemory) {
      convInMemory.assignedToMember = memberId;
      convInMemory.assignedAt = assignedAt;
      persistConversationsToDevStore();
      return convInMemory;
    }
    return null;
  },

  // Returns all conversations matching optional filters — used by the CSV export endpoint.
  // No pagination — caller is responsible for limiting scope via date/channel/status filters.
  fetchConversationsForExport: async ({ from, to, channel, status } = {}) => {
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        const req = pool.request();
        let where = 'WHERE 1=1';

        if (from) {
          req.input('from', db.mssql.DateTime2, new Date(from));
          where += ' AND createdAt >= @from';
        }
        if (to) {
          req.input('to', db.mssql.DateTime2, new Date(to));
          where += ' AND createdAt <= @to';
        }
        if (channel) {
          req.input('channel', db.mssql.NVarChar(50), channel);
          where += ' AND channel = @channel';
        }
        if (status) {
          req.input('status', db.mssql.NVarChar(20), status);
          where += ' AND status = @status';
        }

        const res = await req.query(
          `SELECT id, channel, name, participantId, status, assignedToMember,
                  lastMessage, createdAt, updatedAt,
                  (SELECT COUNT(*) FROM dbo.messages WHERE conversationId = c.id) AS messageCount
           FROM dbo.conversations c ${where} ORDER BY c.createdAt DESC`
        );
        return res.recordset;
      } catch (err) {
        console.warn('DB fetchConversationsForExport failed, falling back to memory:', err.message);
      }
    }

    let filtered = conversations;
    if (from)    filtered = filtered.filter(c => new Date(c.createdAt) >= new Date(from));
    if (to)      filtered = filtered.filter(c => new Date(c.createdAt) <= new Date(to));
    if (channel) filtered = filtered.filter(c => c.channel === channel);
    if (status)  filtered = filtered.filter(c => c.status === status);
    // Mirror the SQL subquery: attach message count per conversation
    return filtered.map(conv => ({
      ...conv,
      messageCount: Array.isArray(conv.messages) ? conv.messages.length : 0,
    }));
  },

  // Finds the most recent open conversation for a given participant on a channel.
  // Avoids the pagination limit of fetchConversations: queries DB directly by
  // participantId and channel without OFFSET/FETCH, so duplicates are never
  // created even when a participant has more than 20 historical conversations.
  findOpenConversationByParticipant: async (participantId, channel) => {
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        const result = await pool.request()
          .input('participantId', db.mssql.NVarChar(100), participantId)
          .input('channel', db.mssql.NVarChar(50), channel)
          .query(
            `SELECT TOP 1 id, name, participantId, channel, lastMessage, status, assignedToMember, createdAt
             FROM dbo.conversations
             WHERE participantId = @participantId AND channel = @channel AND status != 'closed'
             ORDER BY createdAt DESC`
          );
        return result.recordset[0] || null;
      } catch (err) {
        console.warn('DB findOpenConversationByParticipant failed, falling back to memory:', err.message || err);
      }
    }
    return conversations.find(
      (c) => c.participantId === participantId && c.channel === channel && c.status !== 'closed'
    ) || null;
  },

  updateConversationStatus: async (conversationId, status) => {
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        await pool.request()
          .input('conversationId', db.mssql.NVarChar(50), conversationId)
          .input('status', db.mssql.NVarChar(20), status)
          .query('UPDATE dbo.conversations SET status = @status WHERE id = @conversationId');
        return { success: true };
      } catch (err) {
        console.error('Error updating conversation status:', err);
        return { success: false, error: err.message };
      }
    }

    const conv = conversations.find(c => c.id === conversationId);
    if (conv) {
      conv.status = status;
      persistConversationsToDevStore();
      return { success: true };
    }
    return { success: false, error: 'Conversation not found' };
  },
};
