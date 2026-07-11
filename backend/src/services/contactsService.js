const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');
const crmContactsService = require('./crmContactsService');

const { DEFAULT_TENANT_ID } = require('../config/constants');

const DEFAULT_PAGE_SIZE = 20;

// MT-09: In strict mode, every public function that receives tenantId must be called
// with a real tenant value. Only rejects a MISSING tenantId — does NOT special-case
// 'default' anymore (AUDIT-MT-01): resolveTenant is the single source of truth for
// whether 'default' is allowed through in strict mode (active membership required there).
// Read IS_STRICT at call time so tests can toggle the env var without restarting the process.
const validateStrictTenantId = (tenantId, context) => {
  if (process.env.MULTI_TENANT_STRICT === 'true' && !tenantId) {
    throw new Error(`[${context}] tenantId real requerido en modo strict. Recibido: ${tenantId}`);
  }
};

// Stable UUID v4 constants for in-memory demo contacts.
// Using hardcoded UUIDs (not uuidv4() at runtime) so IDs remain consistent
// across server restarts in memory-only mode. All IDs comply with the project
// rule: "IDs must always be UUID v4 — never incremental."
const DEMO_CONTACT_MARIA_ID  = '61e4625e-1513-427a-a2b0-228db41b00a5';
const DEMO_CONTACT_JUAN_ID   = 'c88ae37e-ea57-44f4-9aa0-760526751d47';
const DEMO_CONTACT_ANA_ID    = '3713e707-aa65-4b2f-8715-4c68f300cbf4';

const CONTACT_FIELDS = `
  id, tenantId, name, email, phone, whatsappPhone, telegramId, webIdentifier,
  company, notes, tags, customFields, lastInteractionAt, status, createdAt, updatedAt
`;

const inMemoryContacts = [
  {
    id: DEMO_CONTACT_MARIA_ID, tenantId: DEFAULT_TENANT_ID,
    name: 'María García',  email: 'maria@techsolutions.com',  phone: '+57 300 123 4567',
    whatsappPhone: null, telegramId: null, webIdentifier: null,
    company: 'Tech Solutions', notes: '', tags: null, customFields: null,
    lastInteractionAt: null, status: 'lead', deletedAt: null,
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  },
  {
    id: DEMO_CONTACT_JUAN_ID, tenantId: DEFAULT_TENANT_ID,
    name: 'Juan López',    email: 'juan@marketingpro.com',    phone: '+57 310 234 5678',
    whatsappPhone: null, telegramId: null, webIdentifier: null,
    company: 'Marketing Pro', notes: '', tags: null, customFields: null,
    lastInteractionAt: null, status: 'lead', deletedAt: null,
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  },
  {
    id: DEMO_CONTACT_ANA_ID, tenantId: DEFAULT_TENANT_ID,
    name: 'Ana Martínez',  email: 'ana@designstudio.com',     phone: '+57 320 345 6789',
    whatsappPhone: null, telegramId: null, webIdentifier: null,
    company: 'Design Studio', notes: '', tags: null, customFields: null,
    lastInteractionAt: null, status: 'lead', deletedAt: null,
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  },
];

const contactMatchesSearch = (contact, term) => {
  const lower = term.toLowerCase();
  return (
    contact.name.toLowerCase().includes(lower) ||
    (contact.email        && contact.email.toLowerCase().includes(lower)) ||
    (contact.phone        && contact.phone.includes(term)) ||
    (contact.company      && contact.company.toLowerCase().includes(lower)) ||
    (contact.whatsappPhone && contact.whatsappPhone.includes(term))
  );
};

// MT-03: builds a parameterized request filtered by tenantId (mandatory) and optional search term.
// tenantId is always the first WHERE condition to leverage the IX_Contacts_Tenant index.
// AUDIT-ALTO-03: deletedAt IS NULL excludes soft-deleted contacts — a deleted contact
// must disappear from listings the same way a hard-deleted one used to.
const buildSearchRequest = (pool, { tenantId, search }) => {
  const req = pool.request();
  req.input('tenantId', db.mssql.NVarChar(50), tenantId);
  let where = 'WHERE tenantId = @tenantId AND deletedAt IS NULL';
  if (search) {
    const pattern = `%${search}%`;
    req.input('search', db.mssql.NVarChar(200), pattern);
    where += ' AND (name LIKE @search OR email LIKE @search OR phone LIKE @search OR company LIKE @search OR whatsappPhone LIKE @search)';
  }
  return { req, where };
};

const buildUpdateRequest = (pool, id, patch) => {
  return pool.request()
    .input('id',               db.mssql.NVarChar(50),           id)
    .input('name',             db.mssql.NVarChar(200),          patch.name          ?? null)
    .input('email',            db.mssql.NVarChar(100),          patch.email         ?? null)
    .input('phone',            db.mssql.NVarChar(50),           patch.phone         ?? null)
    .input('whatsappPhone',    db.mssql.NVarChar(20),           patch.whatsappPhone ?? null)
    .input('telegramId',       db.mssql.NVarChar(50),           patch.telegramId    ?? null)
    .input('webIdentifier',    db.mssql.NVarChar(100),          patch.webIdentifier ?? null)
    .input('company',          db.mssql.NVarChar(200),          patch.company       ?? null)
    .input('notes',            db.mssql.NVarChar(db.mssql.MAX), patch.notes         ?? null)
    .input('tags',             db.mssql.NVarChar(db.mssql.MAX), patch.tags          ?? null)
    .input('customFields',     db.mssql.NVarChar(db.mssql.MAX), patch.customFields  ?? null)
    .input('status',           db.mssql.NVarChar(50),           patch.status        ?? null);
};

// AUDIT-ARCH-01 (architect review of BUG-FALLBACK-CONTACTS-01): canonical
// contact shape shared by createContact() and registerContactInMemoryStore()
// so every contact in inMemoryContacts is structurally identical regardless
// of which flow created it — never contains the legacy channel/channelUserId
// columns (DB-BALA-01 retired those from the schema).
const buildContactRecord = ({
  id, tenantId, name, email, phone, whatsappPhone, telegramId, webIdentifier,
  company, notes, tags, customFields, status, sourceChannel,
}) => {
  const now = new Date().toISOString();
  return {
    id, tenantId,
    name: name || '',
    email: email || null,
    phone: phone || null,
    whatsappPhone: whatsappPhone || null,
    telegramId: telegramId || null,
    webIdentifier: webIdentifier || null,
    company: company || null,
    notes: notes || null,
    tags: tags || null,
    customFields: customFields || null,
    lastInteractionAt: null,
    status: status || 'lead',
    sourceChannel: sourceChannel || null,
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
  };
};

// AUDIT-ALTO-03: in-memory counterpart of crmContactsService.softDeleteContact.
// Lives here (not in crmContactsService) because inMemoryContacts is private to
// this module — mirrors the same "already deleted / not found → false" semantics.
const softDeleteInMemoryContact = (id, tenantId) => {
  const contact = inMemoryContacts.find(c => c.id === id && c.tenantId === tenantId && !c.deletedAt);
  if (!contact) return false;
  contact.deletedAt = new Date().toISOString();
  contact.updatedAt = contact.deletedAt;
  return true;
};

module.exports = {
  // MT-03: tenantId is now a required parameter. The fallback also filters by tenantId
  // so memory mode never leaks contacts across tenants.
  async fetchContacts({ tenantId = DEFAULT_TENANT_ID, search, page = 0, pageSize = DEFAULT_PAGE_SIZE } = {}) {
    validateStrictTenantId(tenantId, 'contactsService.fetchContacts');
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        const { req: countReq, where } = buildSearchRequest(pool, { tenantId, search });
        const countRes = await countReq.query(`SELECT COUNT(*) AS total FROM dbo.contacts ${where}`);
        const total = countRes.recordset[0]?.total || 0;

        const { req: dataReq } = buildSearchRequest(pool, { tenantId, search });
        dataReq.input('offset', db.mssql.Int, page * pageSize);
        dataReq.input('pageSize', db.mssql.Int, pageSize);
        const dataRes = await dataReq.query(
          `SELECT ${CONTACT_FIELDS} FROM dbo.contacts ${where}
           ORDER BY name ASC OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY`
        );
        return { total, items: dataRes.recordset, page, pageSize };
      } catch (err) {
        console.warn('DB fetchContacts failed, using in-memory:', err.message);
      }
    }
    // Fallback: always filter by tenantId — never leak contacts across tenants.
    // AUDIT-ALTO-03: also excludes soft-deleted contacts, mirroring the SQL WHERE above.
    let filtered = inMemoryContacts.filter(c => c.tenantId === tenantId && !c.deletedAt);
    if (search) filtered = filtered.filter(c => contactMatchesSearch(c, search));
    const offset = page * pageSize;
    return { total: filtered.length, items: filtered.slice(offset, offset + pageSize), page, pageSize };
  },

  // MT-03: tenantId added to scope the lookup within the correct tenant boundary.
  async getContactById(id, tenantId = DEFAULT_TENANT_ID) {
    validateStrictTenantId(tenantId, 'contactsService.getContactById');
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        const res = await pool.request()
          .input('id',       db.mssql.NVarChar(50), id)
          .input('tenantId', db.mssql.NVarChar(50), tenantId)
          .query(`SELECT ${CONTACT_FIELDS} FROM dbo.contacts WHERE id = @id AND tenantId = @tenantId AND deletedAt IS NULL`);
        return res.recordset[0] || null;
      } catch (err) {
        console.warn('DB getContactById failed, using in-memory:', err.message);
      }
    }
    // AUDIT-ALTO-03: a soft-deleted contact must 404 here, same as before it hard-deleted.
    return inMemoryContacts.find(c => c.id === id && c.tenantId === tenantId && !c.deletedAt) || null;
  },

  // AUDIT-ARCH-01: registers a contact created by another module's flow (e.g.
  // crmContactsService's channel-identity lookup) into this module's in-memory
  // store, so it shows up in fetchContacts/getContactById like any other
  // contact. Never trusts the caller's raw object — builds the canonical shape
  // itself via buildContactRecord and applies the same strict-tenant guard as
  // createContact(). Callers only pass minimal identity fields, never the
  // legacy channel/channelUserId columns (DB-BALA-01 retired those).
  registerContactInMemoryStore({ id, tenantId, name, status, sourceChannel }) {
    if (!id || !tenantId) return null;
    if (process.env.MULTI_TENANT_STRICT === 'true' && tenantId === DEFAULT_TENANT_ID) {
      throw new Error(
        `[contactsService.registerContactInMemoryStore] tenantId real requerido en modo strict. Recibido: ${tenantId}`
      );
    }
    const contact = buildContactRecord({ id, tenantId, name, status, sourceChannel });
    inMemoryContacts.unshift(contact);
    return contact;
  },

  async createContact({ name, email, phone, whatsappPhone, telegramId, webIdentifier, company, notes, tags, customFields, status, tenantId }) {
    // Validate tenantId before building the contact object.
    // In strict mode, both an empty tenantId and the sentinel DEFAULT_TENANT_ID are bugs
    // in the caller — fail fast instead of persisting under the wrong tenant.
    if (process.env.MULTI_TENANT_STRICT === 'true' && (!tenantId || tenantId === DEFAULT_TENANT_ID)) {
      throw new Error(
        `[contactsService.createContact] tenantId real requerido en modo strict. Recibido: ${tenantId}`
      );
    }
    const safeTenantId = tenantId || DEFAULT_TENANT_ID;
    const contact = buildContactRecord({
      id: uuidv4(), tenantId: safeTenantId, name, email, phone, whatsappPhone,
      telegramId, webIdentifier, company, notes, tags, customFields, status,
    });
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        await pool.request()
          .input('id',            db.mssql.NVarChar(50),           contact.id)
          .input('tenantId',      db.mssql.NVarChar(50),           contact.tenantId)
          .input('name',          db.mssql.NVarChar(200),          contact.name)
          .input('email',         db.mssql.NVarChar(100),          contact.email)
          .input('phone',         db.mssql.NVarChar(50),           contact.phone)
          .input('whatsappPhone', db.mssql.NVarChar(20),           contact.whatsappPhone)
          .input('telegramId',    db.mssql.NVarChar(50),           contact.telegramId)
          .input('webIdentifier', db.mssql.NVarChar(100),          contact.webIdentifier)
          .input('company',       db.mssql.NVarChar(200),          contact.company)
          .input('notes',         db.mssql.NVarChar(db.mssql.MAX), contact.notes)
          .input('tags',          db.mssql.NVarChar(db.mssql.MAX), contact.tags)
          .input('customFields',  db.mssql.NVarChar(db.mssql.MAX), contact.customFields)
          .input('status',        db.mssql.NVarChar(50),           contact.status)
          .query(`INSERT INTO dbo.contacts
            (id, tenantId, name, email, phone, whatsappPhone, telegramId, webIdentifier, company, notes, tags, customFields, status)
            VALUES (@id, @tenantId, @name, @email, @phone, @whatsappPhone, @telegramId, @webIdentifier, @company, @notes, @tags, @customFields, @status)`);
        return contact;
      } catch (err) {
        console.warn('DB createContact failed, using in-memory:', err.message);
      }
    }
    inMemoryContacts.unshift(contact);
    return contact;
  },

  // AUDIT-ALTO-03: this used to be a hard DELETE. That broke in two ways: (1) it
  // violated FK_ContactChannels_Contacts / FK_ContactPipeline_Contacts whenever the
  // contact had linked channels or pipeline rows (no ON DELETE CASCADE on either),
  // silently falling through to the in-memory branch below and reporting success
  // when SQL Server actually kept the row intact; (2) when there were no linked
  // rows, the DELETE succeeded but left conversations.primaryContactId pointing at
  // a contact that no longer existed (that column has no FK constraint at all).
  // Soft-deleting via the existing contacts.deletedAt column (already indexed by
  // IX_Contacts_Tenant_Status_Created) avoids both: the row is never physically
  // removed, so related tables stay valid and the 360° conversation history
  // survives — reversible by design, which is the safer default when in doubt.
  async deleteContact(id, tenantId = DEFAULT_TENANT_ID) {
    validateStrictTenantId(tenantId, 'contactsService.deleteContact');
    if (db.isConfigured) {
      try {
        return await crmContactsService.softDeleteContact(id, tenantId);
      } catch (err) {
        console.warn('DB deleteContact failed, using in-memory:', err.message);
      }
    }
    return softDeleteInMemoryContact(id, tenantId);
  },

  // MT-03: tenantId added to scope the update within the correct tenant boundary.
  async updateContact(id, patch, tenantId = DEFAULT_TENANT_ID) {
    validateStrictTenantId(tenantId, 'contactsService.updateContact');
    const updatedAt = new Date().toISOString();
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        const req = buildUpdateRequest(pool, id, patch);
        req.input('tenantId', db.mssql.NVarChar(50), tenantId);
        // AUDIT-ALTO-03: deletedAt IS NULL — a soft-deleted contact behaves as
        // "not found" for updates too, consistent with GET and DELETE.
        await req.query(`
          UPDATE dbo.contacts
          SET name=@name, email=@email, phone=@phone, whatsappPhone=@whatsappPhone,
              telegramId=@telegramId, webIdentifier=@webIdentifier, company=@company,
              notes=@notes, tags=@tags, customFields=@customFields, status=@status,
              updatedAt=SYSUTCDATETIME()
          WHERE id=@id AND tenantId=@tenantId AND deletedAt IS NULL
        `);
        // SELECT the full record so the response contains all fields, not only
        // the patched subset. Avoids the UI losing unedited fields (BUG-M06).
        const selectRes = await pool.request()
          .input('id',       db.mssql.NVarChar(50), id)
          .input('tenantId', db.mssql.NVarChar(50), tenantId)
          .query(`SELECT ${CONTACT_FIELDS} FROM dbo.contacts WHERE id = @id AND tenantId = @tenantId AND deletedAt IS NULL`);
        return selectRes.recordset[0] || null;
      } catch (err) {
        console.warn('DB updateContact failed, using in-memory:', err.message);
      }
    }
    const idx = inMemoryContacts.findIndex(c => c.id === id && c.tenantId === tenantId && !c.deletedAt);
    if (idx === -1) return null;
    inMemoryContacts[idx] = { ...inMemoryContacts[idx], ...patch, updatedAt };
    return inMemoryContacts[idx];
  },
};
