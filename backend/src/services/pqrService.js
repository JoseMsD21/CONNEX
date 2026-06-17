/**
 * PQR Service — Peticiones, Quejas y Reclamos (Colombian regulation).
 * Generates a unique radicado, computes SLA deadlines, and manages
 * ticket lifecycle. Dual DB/memory pattern required (fallback always present).
 */
const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const PQR_TYPES = new Set(['peticion', 'queja', 'reclamo']);
const PQR_STATUSES = new Set(['recibido', 'en_proceso', 'resuelto', 'cerrado']);

// SLA in business days per Colombian regulation
const SLA_DAYS_BY_TYPE = {
  peticion: 30,
  queja:    15,
  reclamo:  10,
};

const { DEFAULT_TENANT_ID } = require('../config/constants');

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

// In-memory fallback — used when SQL Server is not configured
let inMemoryPqrTickets = [];
let inMemoryPqrNotes   = [];

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * Generates a sequential counter for the radicado suffix.
 * In DB mode we use a COUNT query. In memory we count existing tickets.
 */
async function getNextSequential(pool, tenantId) {
  const res = await pool.request()
    .input('tenantId', db.mssql.NVarChar(50), tenantId)
    .query('SELECT COUNT(*) AS total FROM dbo.pqr_tickets WHERE tenantId = @tenantId');
  return (res.recordset[0]?.total ?? 0) + 1;
}

/**
 * Builds the radicado string: PQR-{YYYY}-{companyId[:4]}-{seq:05d}
 * Example: PQR-2026-defa-00001
 */
function buildRadicado(tenantId, sequential, year) {
  const tenantPrefix = tenantId.slice(0, 4).toLowerCase();
  const seq = String(sequential).padStart(5, '0');
  return `PQR-${year}-${tenantPrefix}-${seq}`;
}

/**
 * Calculates SLA deadline by adding business days to the creation date.
 * Skips weekends (Sat=6, Sun=0). Does not account for Colombian holidays.
 */
function calculateSlaDeadline(createdAt, businessDays) {
  const result = new Date(createdAt);
  let remaining = businessDays;
  while (remaining > 0) {
    result.setDate(result.getDate() + 1);
    const dayOfWeek = result.getDay();
    if (dayOfWeek !== 0 && dayOfWeek !== 6) remaining--;
  }
  return result.toISOString();
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Creates a new PQR ticket, generates radicado and computes SLA deadline.
 */
async function createPqrTicket(tenantId, { type, subject, description, contactId, channel }) {
  if (!PQR_TYPES.has(type)) {
    throw new Error(`Tipo inválido. Valores permitidos: ${[...PQR_TYPES].join(', ')}`);
  }
  if (!subject || !description) {
    throw new Error('Los campos subject y description son obligatorios');
  }

  const now = new Date().toISOString();
  const year = new Date().getFullYear();
  const slaDays = SLA_DAYS_BY_TYPE[type];
  const slaDeadline = calculateSlaDeadline(now, slaDays);

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const sequential = await getNextSequential(pool, tenantId);
      const radicado = buildRadicado(tenantId, sequential, year);
      const id = uuidv4();

      await pool.request()
        .input('id',          db.mssql.NVarChar(50),           id)
        .input('radicado',    db.mssql.NVarChar(30),           radicado)
        .input('tenantId',    db.mssql.NVarChar(50),           tenantId)
        .input('contactId',   db.mssql.NVarChar(50),           contactId ?? null)
        .input('type',        db.mssql.NVarChar(20),           type)
        .input('subject',     db.mssql.NVarChar(500),          subject)
        .input('description', db.mssql.NVarChar(db.mssql.MAX), description)
        .input('channel',     db.mssql.NVarChar(50),           channel ?? null)
        .input('slaDeadline', db.mssql.DateTime2,              new Date(slaDeadline))
        .query(`
          INSERT INTO dbo.pqr_tickets
            (id, radicado, tenantId, contactId, type, subject, description, channel, slaDeadline)
          VALUES
            (@id, @radicado, @tenantId, @contactId, @type, @subject, @description, @channel, @slaDeadline)
        `);

      return fetchTicketById(id, tenantId);
    } catch (err) {
      console.warn('DB createPqrTicket failed, falling back to memory:', err.message);
    }
  }

  const sequential = inMemoryPqrTickets.filter(t => t.tenantId === tenantId).length + 1;
  const radicado = buildRadicado(tenantId, sequential, year);
  const ticket = {
    id: uuidv4(), radicado, tenantId,
    contactId: contactId ?? null, type, subject, description,
    status: 'recibido', priority: 'media',
    channel: channel ?? null, assignedTo: null,
    resolvedAt: null, closedAt: null,
    slaDeadline, slaBreached: false, resolution: null,
    createdAt: now, updatedAt: now,
  };
  inMemoryPqrTickets.push(ticket);
  return ticket;
}

/**
 * Fetches a single PQR ticket by its internal id, scoped to the tenant.
 */
async function fetchTicketById(id, tenantId) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const res = await pool.request()
        .input('id',       db.mssql.NVarChar(50), id)
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .query(`
          SELECT id, radicado, tenantId, contactId, type, subject, description,
                 status, priority, channel, assignedTo,
                 resolvedAt, closedAt, slaDeadline, slaBreached, resolution,
                 createdAt, updatedAt
          FROM dbo.pqr_tickets WHERE id = @id AND tenantId = @tenantId
        `);
      return res.recordset[0] ?? null;
    } catch (err) {
      console.warn('DB fetchTicketById failed, falling back to memory:', err.message);
    }
  }
  return inMemoryPqrTickets.find(t => t.id === id && t.tenantId === tenantId) ?? null;
}

/**
 * Public lookup by radicado — no authentication required.
 */
async function getTicketByRadicado(radicado) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const res = await pool.request()
        .input('radicado', db.mssql.NVarChar(30), radicado)
        .query(`
          SELECT id, radicado, type, subject, status,
                 slaDeadline, slaBreached, resolvedAt, createdAt, updatedAt
          FROM dbo.pqr_tickets WHERE radicado = @radicado
        `);
      return res.recordset[0] ?? null;
    } catch (err) {
      console.warn('DB getTicketByRadicado failed, falling back to memory:', err.message);
    }
  }
  return inMemoryPqrTickets.find(t => t.radicado === radicado) ?? null;
}

/**
 * Lists PQR tickets for a tenant with optional status filter and pagination.
 * page is base-0 (the controller converts from base-1 before calling here).
 */
async function listTickets(tenantId, { status, page = 0, pageSize = DEFAULT_PAGE_SIZE } = {}) {
  const safePage     = Math.max(0, page);
  const safePageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, pageSize));

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const countReq = pool.request().input('tenantId', db.mssql.NVarChar(50), tenantId);
      const dataReq  = pool.request().input('tenantId', db.mssql.NVarChar(50), tenantId);
      let where = 'WHERE tenantId = @tenantId';
      if (status) {
        countReq.input('status', db.mssql.NVarChar(30), status);
        dataReq.input('status',  db.mssql.NVarChar(30), status);
        where += ' AND status = @status';
      }
      const countRes = await countReq.query(
        `SELECT COUNT(*) AS total FROM dbo.pqr_tickets ${where}`,
      );
      const total = countRes.recordset[0]?.total ?? 0;

      dataReq
        .input('offset',   db.mssql.Int, safePage * safePageSize)
        .input('pageSize', db.mssql.Int, safePageSize);
      const dataRes = await dataReq.query(`
        SELECT id, radicado, type, subject, description, resolution,
               status, priority, channel, assignedTo,
               slaDeadline, slaBreached, resolvedAt, closedAt, createdAt, updatedAt
        FROM dbo.pqr_tickets ${where}
        ORDER BY createdAt DESC
        OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY
      `);
      return { total, items: dataRes.recordset, page: safePage, pageSize: safePageSize };
    } catch (err) {
      console.warn('DB listTickets failed, falling back to memory:', err.message);
    }
  }

  let items = inMemoryPqrTickets.filter(t => t.tenantId === tenantId);
  if (status) items = items.filter(t => t.status === status);
  const offset = safePage * safePageSize;
  return {
    total: items.length,
    items: items.slice(offset, offset + safePageSize),
    page: safePage,
    pageSize: safePageSize,
  };
}

/**
 * Updates the status of a PQR ticket (and sets resolvedAt/closedAt when appropriate).
 */
async function updateTicketStatus(ticketId, tenantId, { status, resolution }) {
  if (!PQR_STATUSES.has(status)) {
    throw new Error(`Estado inválido. Valores permitidos: ${[...PQR_STATUSES].join(', ')}`);
  }
  const now = new Date().toISOString();
  const resolvedAt = status === 'resuelto' ? now : null;
  const closedAt   = status === 'cerrado'  ? now : null;

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const res = await pool.request()
        .input('id',         db.mssql.NVarChar(50),           ticketId)
        .input('tenantId',   db.mssql.NVarChar(50),           tenantId)
        .input('status',     db.mssql.NVarChar(30),           status)
        .input('resolution', db.mssql.NVarChar(db.mssql.MAX), resolution ?? null)
        .input('resolvedAt', db.mssql.DateTime2,              resolvedAt ? new Date(resolvedAt) : null)
        .input('closedAt',   db.mssql.DateTime2,              closedAt   ? new Date(closedAt)   : null)
        .query(`
          UPDATE dbo.pqr_tickets
          SET status     = @status,
              resolution = COALESCE(@resolution, resolution),
              resolvedAt = CASE WHEN @resolvedAt IS NOT NULL THEN @resolvedAt ELSE resolvedAt END,
              closedAt   = CASE WHEN @closedAt   IS NOT NULL THEN @closedAt   ELSE closedAt   END,
              updatedAt  = SYSUTCDATETIME()
          WHERE id = @id AND tenantId = @tenantId
        `);
      if ((res.rowsAffected[0] ?? 0) === 0) return null;
      return fetchTicketById(ticketId, tenantId);
    } catch (err) {
      console.warn('DB updateTicketStatus failed, falling back to memory:', err.message);
    }
  }

  const idx = inMemoryPqrTickets.findIndex(
    t => t.id === ticketId && t.tenantId === tenantId,
  );
  if (idx === -1) return null;
  inMemoryPqrTickets[idx] = {
    ...inMemoryPqrTickets[idx],
    status, updatedAt: now,
    resolution: resolution ?? inMemoryPqrTickets[idx].resolution,
    resolvedAt: resolvedAt ?? inMemoryPqrTickets[idx].resolvedAt,
    closedAt:   closedAt   ?? inMemoryPqrTickets[idx].closedAt,
  };
  return inMemoryPqrTickets[idx];
}

// ---------------------------------------------------------------------------
// Notes / internal comments
// ---------------------------------------------------------------------------

/**
 * Adds an internal note to a PQR ticket.
 * Returns null if the ticket does not exist or does not belong to the tenant.
 */
async function addNote(ticketId, tenantId, { authorId, authorName, content, isInternal = true }) {
  if (!content?.trim()) throw new Error('El contenido de la nota es obligatorio');
  const now = new Date().toISOString();
  const id  = uuidv4();

  if (db.isConfigured) {
    try {
      const pool  = await db.connect();
      const check = await pool.request()
        .input('ticketId', db.mssql.NVarChar(50), ticketId)
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .query('SELECT id FROM dbo.pqr_tickets WHERE id = @ticketId AND tenantId = @tenantId');
      if (!check.recordset[0]) return null;

      await pool.request()
        .input('id',         db.mssql.NVarChar(50),           id)
        .input('ticketId',   db.mssql.NVarChar(50),           ticketId)
        .input('tenantId',   db.mssql.NVarChar(50),           tenantId)
        .input('authorId',   db.mssql.NVarChar(50),           authorId)
        .input('authorName', db.mssql.NVarChar(200),          authorName)
        .input('content',    db.mssql.NVarChar(db.mssql.MAX), content.trim())
        .input('isInternal', db.mssql.Bit,                    isInternal ? 1 : 0)
        .query(`
          INSERT INTO dbo.pqr_notes (id, ticketId, tenantId, authorId, authorName, content, isInternal)
          VALUES (@id, @ticketId, @tenantId, @authorId, @authorName, @content, @isInternal)
        `);
      return { id, ticketId, tenantId, authorId, authorName, content: content.trim(), isInternal, createdAt: now };
    } catch (err) {
      console.warn('DB addNote failed, falling back to memory:', err.message);
    }
  }

  // Verify ticket exists in memory before inserting the note
  const ticketExists = inMemoryPqrTickets.some(
    t => t.id === ticketId && t.tenantId === tenantId,
  );
  if (!ticketExists) return null;

  const note = { id, ticketId, tenantId, authorId, authorName, content: content.trim(), isInternal, createdAt: now };
  inMemoryPqrNotes.push(note);
  return note;
}

/**
 * Returns all notes for a ticket, ordered by creation date ascending.
 * Always scoped to tenantId to prevent cross-tenant data leakage.
 */
async function listNotes(ticketId, tenantId) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const res  = await pool.request()
        .input('ticketId', db.mssql.NVarChar(50), ticketId)
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .query(`
          SELECT id, ticketId, authorId, authorName, content, isInternal, createdAt
          FROM dbo.pqr_notes
          WHERE ticketId = @ticketId AND tenantId = @tenantId
          ORDER BY createdAt ASC
        `);
      return res.recordset;
    } catch (err) {
      console.warn('DB listNotes failed, falling back to memory:', err.message);
    }
  }
  return inMemoryPqrNotes.filter(n => n.ticketId === ticketId && n.tenantId === tenantId);
}

module.exports = {
  createPqrTicket,
  getTicketByRadicado,
  listTickets,
  updateTicketStatus,
  fetchTicketById,
  addNote,
  listNotes,
  PQR_TYPES,
  SLA_DAYS_BY_TYPE,
};
