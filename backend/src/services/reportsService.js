const db                = require('../db/sqlServer');
const os                = require('os');
const fs                = require('fs');
const path              = require('path');
const { registerWorker } = require('../queues/jobQueue');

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

  const row      = totalsRes.recordset[0] || {};
  const dayMap   = Object.fromEntries(dayRes.recordset.map((r) => [r.day.toISOString().slice(0, 10), r.count]));
  const dayLabels = buildDayLabels(daysBack);

  return {
    totals: {
      conversations: row.conversations || 0,
      open:          row.open          || 0,
      resolved:      row.resolved      || 0,
      waiting:       row.waiting       || 0,
    },
    byChannel: addPercentages(channelRes.recordset.map((r) => ({ channel: r.channel, count: r.count }))),
    byDay: dayLabels.map((day) => ({ day, count: dayMap[day] || 0 })),
  };
};

// MT-09: In strict mode, getStats must be called with a real tenantId.
// Only rejects a MISSING tenantId — does NOT special-case 'default' anymore (AUDIT-MT-01):
// resolveTenant is the single source of truth for whether 'default' is allowed through
// in strict mode (active membership required there).
// Read process.env at call time so tests can toggle the flag without restarts.
const validateStrictTenantId = (tenantId, context) => {
  if (process.env.MULTI_TENANT_STRICT === 'true' && !tenantId) {
    throw new Error(`[${context}] tenantId real requerido en modo strict. Recibido: ${tenantId}`);
  }
};

// Writes the report payload to a temp file and returns its local file path.
// In production with S3/GCS this would be replaced by an upload and signed URL.
const saveReportToTempFile = (reportPayload) => {
  const fileName = `connex-report-${Date.now()}.json`;
  const filePath = path.join(os.tmpdir(), fileName);
  fs.writeFileSync(filePath, JSON.stringify(reportPayload, null, 2), 'utf-8');
  return filePath;
};

// Assembles the final report result object returned by the job worker.
const buildReportResult = (tenantId, range, stats) => {
  const generatedAt   = new Date().toISOString();
  const reportPayload = { tenantId, range, generatedAt, stats };
  const filePath      = saveReportToTempFile(reportPayload);
  return { reportUrl: filePath, generatedAt, tenantId, range, stats };
};

// Generates a real JSON report and saves it to a temp file.
// Returns { reportUrl, generatedAt, tenantId, range, stats }.
// Registered after all helper functions are defined so they are in scope at execution time.
registerWorker('report:generate', async ({ tenantId, range = 'month' }) => {
  const daysBack          = RANGE_TO_DAYS[range] || DEFAULT_RANGE_DAYS;
  const effectiveTenantId = tenantId || DEFAULT_TENANT_ID;

  let stats;
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      stats = await fetchStatsFromDb(pool, daysBack, effectiveTenantId);
    } catch (err) {
      console.warn('report:generate worker: DB failed, using fallback stats:', err.message);
      stats = buildFallbackStats(daysBack, effectiveTenantId);
    }
  } else {
    stats = buildFallbackStats(daysBack, effectiveTenantId);
  }

  return buildReportResult(effectiveTenantId, range, stats);
});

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
