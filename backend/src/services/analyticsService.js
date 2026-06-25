// Analytics service — dual DB/memory pattern.
// All functions accept tenantId to enforce tenant isolation (MT-03 pattern).
// Fallback arrays provide non-zero demo data so the frontend renders charts
// even when SQL Server is not available.

const db = require('../db/sqlServer');

// AUDIT-MEDIO-12: RANGE_TO_DAYS and DEFAULT_RANGE_DAYS centralized in constants.js.
const { RANGE_TO_DAYS, DEFAULT_RANGE_DAYS } = require('../config/constants');

const MINUTES_PER_HOUR = 60;
const SECONDS_PER_MINUTE = 60;

// AUDIT-MEDIO-14: Replace magic number 86400000 with a named constant.
// Composition from existing per-unit constants avoids introducing a new magic number.
const MS_PER_SECOND = 1000;
const HOURS_PER_DAY = 24;
const MS_PER_DAY = HOURS_PER_DAY * MINUTES_PER_HOUR * SECONDS_PER_MINUTE * MS_PER_SECOND;

// BE-BAJO-03: Fixed demo agent IDs replace inline uuidv4() calls.
// Stable IDs prevent React key churn when the frontend re-renders
// fallback data (e.g. on route change while DB is unavailable).
const DEMO_AGENT_ANA_ID    = '00000000-0000-0000-0000-000000000001';
const DEMO_AGENT_CARLOS_ID = '00000000-0000-0000-0000-000000000002';
const DEMO_AGENT_MARIA_ID  = '00000000-0000-0000-0000-000000000003';

// ---------------------------------------------------------------------------
// Fallback data — realistic demo figures shown when DB is unavailable
// ---------------------------------------------------------------------------

// Fixed demo values per day-slot (index 0 = oldest, repeating cycle of 7).
// Using constants avoids Math.random() so the chart does not flicker between
// renders when the DB is unavailable.
const DEMO_WHATSAPP = [5, 8, 6, 9, 7, 4, 6];
const DEMO_TELEGRAM = [2, 3, 2, 4, 3, 2, 3];
const DEMO_WEB      = [1, 2, 1, 2, 2, 1, 2];

const buildFallbackVolume = (daysBack) => {
  const channels = ['WhatsApp', 'Telegram', 'web'];
  const now = Date.now();

  const byDay = Array.from({ length: daysBack }, (_, i) => {
    const d = new Date(now - (daysBack - 1 - i) * MS_PER_DAY);
    const slot = i % DEMO_WHATSAPP.length;
    const whatsapp = DEMO_WHATSAPP[slot];
    const telegram = DEMO_TELEGRAM[slot];
    const web      = DEMO_WEB[slot];
    return {
      day: d.toISOString().slice(0, 10),
      whatsapp,
      telegram,
      web,
      total: whatsapp + telegram + web,
    };
  });

  const byChannel = channels.map((channel) => ({
    channel,
    count: byDay.reduce((sum, d) => sum + (d[channel.toLowerCase()] || 0), 0),
  }));

  return { byDay, byChannel };
};

const buildFallbackResponseTime = () => ({
  overallAvgMinutes: 8.4,
  byAgent: [
    { agentName: 'Ana García',    agentId: DEMO_AGENT_ANA_ID,    avgMinutes: 5.2,  conversationsHandled: 23 },
    { agentName: 'Carlos López',  agentId: DEMO_AGENT_CARLOS_ID, avgMinutes: 9.7,  conversationsHandled: 18 },
    { agentName: 'María Torres',  agentId: DEMO_AGENT_MARIA_ID,  avgMinutes: 11.3, conversationsHandled: 14 },
  ],
});

const buildFallbackAgentPerf = () => ({
  agents: [
    {
      agentName: 'Ana García', agentId: DEMO_AGENT_ANA_ID,
      assigned: 28, resolved: 23, pending: 5,
      resolutionRate: 82,
    },
    {
      agentName: 'Carlos López', agentId: DEMO_AGENT_CARLOS_ID,
      assigned: 21, resolved: 18, pending: 3,
      resolutionRate: 86,
    },
    {
      agentName: 'María Torres', agentId: DEMO_AGENT_MARIA_ID,
      assigned: 17, resolved: 14, pending: 3,
      resolutionRate: 82,
    },
  ],
});

const buildFallbackMessageMetrics = () => ({
  totalSent: 284,
  totalReceived: 312,
  byChannel: [
    { channel: 'WhatsApp', sent: 148, received: 162 },
    { channel: 'Telegram', sent: 92,  received: 101 },
    { channel: 'web',      sent: 44,  received: 49  },
  ],
});

// ---------------------------------------------------------------------------
// DB helpers — each returns a clean object ready for the response
// ---------------------------------------------------------------------------

const fetchVolumeFromDb = async (pool, daysBack, tenantId) => {
  const byDayRes = await pool.request()
    .input('daysBack', db.mssql.Int, daysBack)
    .input('tenantId', db.mssql.NVarChar(50), tenantId)
    .query(`
      SELECT
        CAST(createdAt AS DATE) AS day,
        channel,
        COUNT(*) AS count
      FROM dbo.conversations
      WHERE tenantId = @tenantId
        AND createdAt >= DATEADD(day, -@daysBack, SYSUTCDATETIME())
      GROUP BY CAST(createdAt AS DATE), channel
      ORDER BY day ASC, channel
    `);

  // Pivot rows into { day, whatsapp, telegram, web, total }
  const dayMap = {};
  for (const row of byDayRes.recordset) {
    const dayKey = row.day.toISOString().slice(0, 10);
    if (!dayMap[dayKey]) dayMap[dayKey] = { day: dayKey, whatsapp: 0, telegram: 0, web: 0, total: 0 };
    const ch = row.channel?.toLowerCase() || 'web';
    dayMap[dayKey][ch] = (dayMap[dayKey][ch] || 0) + row.count;
    dayMap[dayKey].total += row.count;
  }

  // Fill gaps so chart always has a point per day
  const byDay = [];
  for (let i = daysBack - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    byDay.push(dayMap[key] || { day: key, whatsapp: 0, telegram: 0, web: 0, total: 0 });
  }

  // Aggregate totals per channel
  const channelTotals = {};
  for (const row of byDay) {
    for (const ch of ['whatsapp', 'telegram', 'web']) {
      channelTotals[ch] = (channelTotals[ch] || 0) + row[ch];
    }
  }
  const byChannel = Object.entries(channelTotals)
    .map(([channel, count]) => ({ channel, count }))
    .sort((a, b) => b.count - a.count);

  return { byDay, byChannel };
};

const fetchResponseTimeFromDb = async (pool, daysBack, tenantId) => {
  // First response time = timestamp of first agent message minus createdAt of the conversation.
  // Approximated using the first message sent by a non-participant (agentId is stored in senderId).
  // BUG-MEDIO-07: LEFT JOIN dbo.users resolves the UUID to a human-readable name.
  const res = await pool.request()
    .input('daysBack', db.mssql.Int, daysBack)
    .input('tenantId', db.mssql.NVarChar(50), tenantId)
    .query(`
      SELECT
        c.assignedToMember AS agentId,
        ISNULL(u.username, c.assignedToMember) AS agentName,
        AVG(DATEDIFF(second, c.createdAt, m.createdAt)) AS avgSeconds,
        COUNT(DISTINCT c.id) AS conversationsHandled
      FROM dbo.conversations c
      INNER JOIN dbo.messages m ON m.conversationId = c.id
      LEFT JOIN dbo.users u ON u.id = c.assignedToMember
      WHERE c.tenantId = @tenantId
        AND c.createdAt >= DATEADD(day, -@daysBack, SYSUTCDATETIME())
        AND c.assignedToMember IS NOT NULL
        AND m.senderId = c.assignedToMember
      GROUP BY c.assignedToMember, u.username
      ORDER BY avgSeconds ASC
    `);

  const byAgent = res.recordset.map((row) => ({
    agentId: row.agentId,
    agentName: row.agentName,
    avgMinutes: row.avgSeconds
      ? Math.round((row.avgSeconds / SECONDS_PER_MINUTE) * 10) / 10
      : 0,
    conversationsHandled: row.conversationsHandled || 0,
  }));

  const overallAvgSeconds = byAgent.length
    ? byAgent.reduce((sum, a) => sum + a.avgMinutes * SECONDS_PER_MINUTE, 0) / byAgent.length
    : 0;

  return {
    overallAvgMinutes: Math.round((overallAvgSeconds / SECONDS_PER_MINUTE) * 10) / 10,
    byAgent,
  };
};

const fetchAgentPerfFromDb = async (pool, daysBack, tenantId) => {
  // BUG-MEDIO-07: LEFT JOIN dbo.users resolves the UUID to a human-readable name.
  const res = await pool.request()
    .input('daysBack', db.mssql.Int, daysBack)
    .input('tenantId', db.mssql.NVarChar(50), tenantId)
    .query(`
      SELECT
        c.assignedToMember AS agentId,
        ISNULL(u.username, c.assignedToMember) AS agentName,
        COUNT(*) AS assigned,
        SUM(CASE WHEN c.status = 'resolved' THEN 1 ELSE 0 END) AS resolved,
        SUM(CASE WHEN c.status IN ('open','waiting') THEN 1 ELSE 0 END) AS pending
      FROM dbo.conversations c
      LEFT JOIN dbo.users u ON u.id = c.assignedToMember
      WHERE c.tenantId = @tenantId
        AND c.createdAt >= DATEADD(day, -@daysBack, SYSUTCDATETIME())
        AND c.assignedToMember IS NOT NULL
      GROUP BY c.assignedToMember, u.username
      ORDER BY resolved DESC
    `);

  const agents = res.recordset.map((row) => {
    const assigned = row.assigned || 0;
    const resolved = row.resolved || 0;
    return {
      agentId: row.agentId,
      agentName: row.agentName,
      assigned,
      resolved,
      pending: row.pending || 0,
      resolutionRate: assigned > 0 ? Math.round((resolved / assigned) * 100) : 0,
    };
  });

  return { agents };
};

const fetchMessageMetricsFromDb = async (pool, daysBack, tenantId) => {
  const res = await pool.request()
    .input('daysBack', db.mssql.Int, daysBack)
    .input('tenantId', db.mssql.NVarChar(50), tenantId)
    .query(`
      SELECT
        c.channel,
        SUM(CASE WHEN m.senderId = c.assignedToMember THEN 1 ELSE 0 END) AS sent,
        SUM(CASE WHEN m.senderId != c.assignedToMember OR c.assignedToMember IS NULL THEN 1 ELSE 0 END) AS received
      FROM dbo.messages m
      INNER JOIN dbo.conversations c ON c.id = m.conversationId
      WHERE m.tenantId = @tenantId
        AND m.createdAt >= DATEADD(day, -@daysBack, SYSUTCDATETIME())
      GROUP BY c.channel
    `);

  const byChannel = res.recordset.map((row) => ({
    channel: row.channel || 'web',
    sent: row.sent || 0,
    received: row.received || 0,
  }));

  const totalSent = byChannel.reduce((s, r) => s + r.sent, 0);
  const totalReceived = byChannel.reduce((s, r) => s + r.received, 0);

  return { totalSent, totalReceived, byChannel };
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

const resolveDaysBack = (range) => RANGE_TO_DAYS[range] || DEFAULT_RANGE_DAYS;

module.exports = {
  /**
   * Returns conversation volume per day and per channel for the given range.
   */
  async getVolume(tenantId, range) {
    const daysBack = resolveDaysBack(range);

    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        return await fetchVolumeFromDb(pool, daysBack, tenantId);
      } catch (err) {
        console.warn('DB getVolume failed, falling back to memory:', err.message);
      }
    }

    return buildFallbackVolume(daysBack);
  },

  /**
   * Returns average first-response time overall and per agent.
   */
  async getResponseTime(tenantId, range) {
    const daysBack = resolveDaysBack(range);

    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        return await fetchResponseTimeFromDb(pool, daysBack, tenantId);
      } catch (err) {
        console.warn('DB getResponseTime failed, falling back to memory:', err.message);
      }
    }

    return buildFallbackResponseTime();
  },

  /**
   * Returns per-agent performance: assigned, resolved, pending, resolutionRate.
   */
  async getAgentPerf(tenantId, range) {
    const daysBack = resolveDaysBack(range);

    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        return await fetchAgentPerfFromDb(pool, daysBack, tenantId);
      } catch (err) {
        console.warn('DB getAgentPerf failed, falling back to memory:', err.message);
      }
    }

    return buildFallbackAgentPerf();
  },

  /**
   * Returns total messages sent/received and breakdown by channel.
   */
  async getMessageMetrics(tenantId, range) {
    const daysBack = resolveDaysBack(range);

    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        return await fetchMessageMetricsFromDb(pool, daysBack, tenantId);
      } catch (err) {
        console.warn('DB getMessageMetrics failed, falling back to memory:', err.message);
      }
    }

    return buildFallbackMessageMetrics();
  },
};
