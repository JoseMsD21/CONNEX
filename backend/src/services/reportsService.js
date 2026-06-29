const db = require('../db/sqlServer');
const { registerWorker } = require('../queues/jobQueue');

// Register placeholder worker for async report generation jobs.
// Real implementation goes here when async reporting is built out.
registerWorker('report:generate', async ({ tenantId }) => {
  await new Promise((resolve) => setTimeout(resolve, 100));
  return { generated: true, tenantId };
});

// AUDIT-MEDIO-12: RANGE_TO_DAYS and DEFAULT_RANGE_DAYS are now centralized in
// constants.js to avoid duplication with analyticsService.js.
const { DEFAULT_TENANT_ID, RANGE_TO_DAYS, DEFAULT_RANGE_DAYS } = require('../config/constants');

const STATIC_CHANNEL_FALLBACK = [
  { channel: 'WhatsApp', count: 6 },
  { channel: 'Telegram', count: 3 },
  { channel: 'web', count: 2 },
  { channel: 'Email', count: 1 },
];

const buildDayLabels = (daysBack) => {
  const labels = [];
  for (let i = daysBack - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    labels.push(d.toISOString().slice(0, 10));
  }
  return labels;
};

const addPercentages = (byChannel) => {
  const total = byChannel.reduce((sum, row) => sum + row.count, 0);
  return byChannel.map((row) => ({
    ...row,
    percentage: total > 0 ? Math.round((row.count / total) * 100) : 0,
  }));
};

// tenantId is accepted for interface parity with fetchStatsFromDb.
// No per-tenant in-memory store exists yet — filtering will go here when one is added.
const buildFallbackStats = (daysBack, _tenantId) => {
  const dayLabels = buildDayLabels(daysBack);
  return {
    totals: { conversations: 0, open: 0, resolved: 0, waiting: 0 },
    byChannel: addPercentages(STATIC_CHANNEL_FALLBACK),
    byDay: dayLabels.map((day) => ({ day, count: 0 })),
  };
};

const fetchStatsFromDb = async (pool, daysBack, tenantId) => {
  const totalsRes = await pool.request()
    .input('daysBack', db.mssql.Int, daysBack)
    .input('tenantId', db.mssql.NVarChar(50), tenantId)
    .query(`
      SELECT
        COUNT(*) AS conversations,
        SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS open,
        SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END) AS resolved,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS waiting
      FROM dbo.conversations
      WHERE tenantId = @tenantId AND createdAt >= DATEADD(day, -@daysBack, SYSUTCDATETIME())
    `);

  const channelRes = await pool.request()
    .input('daysBack', db.mssql.Int, daysBack)
    .input('tenantId', db.mssql.NVarChar(50), tenantId)
    .query(`
      SELECT channel, COUNT(*) AS count
      FROM dbo.conversations
      WHERE tenantId = @tenantId AND createdAt >= DATEADD(day, -@daysBack, SYSUTCDATETIME())
      GROUP BY channel
      ORDER BY count DESC
    `);

  const dayRes = await pool.request()
    .input('daysBack', db.mssql.Int, daysBack)
    .input('tenantId', db.mssql.NVarChar(50), tenantId)
    .query(`
      SELECT CAST(createdAt AS DATE) AS day, COUNT(*) AS count
      FROM dbo.conversations
      WHERE tenantId = @tenantId AND createdAt >= DATEADD(day, -@daysBack, SYSUTCDATETIME())
      GROUP BY CAST(createdAt AS DATE)
      ORDER BY day ASC
    `);

  const row = totalsRes.recordset[0] || {};
  const dayMap = Object.fromEntries(dayRes.recordset.map((r) => [r.day.toISOString().slice(0, 10), r.count]));
  const dayLabels = buildDayLabels(daysBack);

  return {
    totals: {
      conversations: row.conversations || 0,
      open: row.open || 0,
      resolved: row.resolved || 0,
      waiting: row.waiting || 0,
    },
    byChannel: addPercentages(channelRes.recordset.map((r) => ({ channel: r.channel, count: r.count }))),
    byDay: dayLabels.map((day) => ({ day, count: dayMap[day] || 0 })),
  };
};

// MT-09: In strict mode, getStats must be called with a real tenantId.
// Read process.env at call time so tests can toggle the flag without restarts.
const validateStrictTenantId = (tenantId, context) => {
  if (process.env.MULTI_TENANT_STRICT === 'true' && (!tenantId || tenantId === DEFAULT_TENANT_ID)) {
    throw new Error(`[${context}] tenantId real requerido en modo strict. Recibido: ${tenantId}`);
  }
};

module.exports = {
  getStats: async (tenantId = DEFAULT_TENANT_ID, range) => {
    validateStrictTenantId(tenantId, 'reportsService.getStats');
    const daysBack = RANGE_TO_DAYS[range] || DEFAULT_RANGE_DAYS;

    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        return await fetchStatsFromDb(pool, daysBack, tenantId);
      } catch (err) {
        console.warn('DB getStats failed, falling back to memory:', err.message || err);
      }
    }

    return buildFallbackStats(daysBack, tenantId);
  },
};
