const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');

const DEFAULT_PAGE_SIZE = 20;

const inMemoryContacts = [
  { id: 'ct-1', name: 'María García',  email: 'maria@techsolutions.com',  phone: '+57 300 123 4567', company: 'Tech Solutions', notes: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { id: 'ct-2', name: 'Juan López',    email: 'juan@marketingpro.com',    phone: '+57 310 234 5678', company: 'Marketing Pro',  notes: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { id: 'ct-3', name: 'Ana Martínez',  email: 'ana@designstudio.com',     phone: '+57 320 345 6789', company: 'Design Studio',  notes: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
];

const contactMatchesSearch = (contact, term) => {
  const lower = term.toLowerCase();
  return (
    contact.name.toLowerCase().includes(lower) ||
    (contact.email   && contact.email.toLowerCase().includes(lower)) ||
    (contact.phone   && contact.phone.includes(term)) ||
    (contact.company && contact.company.toLowerCase().includes(lower))
  );
};

const buildContactRequest = (pool, { search }) => {
  const req = pool.request();
  let where = 'WHERE 1=1';
  if (search) {
    const pattern = `%${search}%`;
    req.input('search', db.mssql.NVarChar(200), pattern);
    where += ' AND (name LIKE @search OR email LIKE @search OR phone LIKE @search OR company LIKE @search)';
  }
  return { req, where };
};

module.exports = {
  async fetchContacts({ search, page = 0, pageSize = DEFAULT_PAGE_SIZE } = {}) {
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        const { req: countReq, where } = buildContactRequest(pool, { search });
        const countRes = await countReq.query(`SELECT COUNT(*) AS total FROM dbo.contacts ${where}`);
        const total = countRes.recordset[0]?.total || 0;

        const { req: dataReq } = buildContactRequest(pool, { search });
        dataReq.input('offset', db.mssql.Int, page * pageSize);
        dataReq.input('pageSize', db.mssql.Int, pageSize);
        const dataRes = await dataReq.query(
          `SELECT id, name, email, phone, company, notes, createdAt, updatedAt
           FROM dbo.contacts ${where}
           ORDER BY name ASC
           OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY`
        );
        return { total, items: dataRes.recordset, page, pageSize };
      } catch (err) {
        console.warn('DB fetchContacts failed, using in-memory:', err.message);
      }
    }
    const filtered = search ? inMemoryContacts.filter(c => contactMatchesSearch(c, search)) : inMemoryContacts;
    const offset = page * pageSize;
    return { total: filtered.length, items: filtered.slice(offset, offset + pageSize), page, pageSize };
  },

  async getContactById(id) {
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        const res = await pool.request()
          .input('id', db.mssql.NVarChar(50), id)
          .query('SELECT id, name, email, phone, company, notes, createdAt, updatedAt FROM dbo.contacts WHERE id = @id');
        return res.recordset[0] || null;
      } catch (err) {
        console.warn('DB getContactById failed, using in-memory:', err.message);
      }
    }
    return inMemoryContacts.find(c => c.id === id) || null;
  },

  async createContact({ name, email, phone, company, notes }) {
    const contact = {
      id: uuidv4(),
      name: name || '',
      email: email || null,
      phone: phone || null,
      company: company || null,
      notes: notes || null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        await pool.request()
          .input('id',      db.mssql.NVarChar(50),  contact.id)
          .input('name',    db.mssql.NVarChar(200), contact.name)
          .input('email',   db.mssql.NVarChar(100), contact.email)
          .input('phone',   db.mssql.NVarChar(50),  contact.phone)
          .input('company', db.mssql.NVarChar(200), contact.company)
          .input('notes',   db.mssql.NVarChar(db.mssql.MAX), contact.notes)
          .query('INSERT INTO dbo.contacts (id, name, email, phone, company, notes) VALUES (@id, @name, @email, @phone, @company, @notes)');
        return contact;
      } catch (err) {
        console.warn('DB createContact failed, using in-memory:', err.message);
      }
    }
    inMemoryContacts.unshift(contact);
    return contact;
  },

  async updateContact(id, patch) {
    const updatedAt = new Date().toISOString();
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        await pool.request()
          .input('id',      db.mssql.NVarChar(50),  id)
          .input('name',    db.mssql.NVarChar(200), patch.name    ?? null)
          .input('email',   db.mssql.NVarChar(100), patch.email   ?? null)
          .input('phone',   db.mssql.NVarChar(50),  patch.phone   ?? null)
          .input('company', db.mssql.NVarChar(200), patch.company ?? null)
          .input('notes',   db.mssql.NVarChar(db.mssql.MAX), patch.notes ?? null)
          .query('UPDATE dbo.contacts SET name=@name, email=@email, phone=@phone, company=@company, notes=@notes, updatedAt=SYSUTCDATETIME() WHERE id=@id');
        return { ...patch, id, updatedAt };
      } catch (err) {
        console.warn('DB updateContact failed, using in-memory:', err.message);
      }
    }
    const idx = inMemoryContacts.findIndex(c => c.id === id);
    if (idx === -1) return null;
    inMemoryContacts[idx] = { ...inMemoryContacts[idx], ...patch, updatedAt };
    return inMemoryContacts[idx];
  },
};
