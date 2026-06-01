const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');

const DEFAULT_TENANT_ID = 'default';

const inMemoryMembers = [];

const fetchMembersFromDb = async (pool, tenantId) => {
  const result = await pool.request()
    .input('tenantId', db.mssql.NVarChar(50), tenantId)
    .query(`
      SELECT tm.id, tm.tenantId, tm.userId, tm.role, tm.permissions, tm.isActive,
             tm.joinedAt, tm.removedAt, u.username, u.email
      FROM dbo.tenant_members tm
      JOIN dbo.users u ON u.id = tm.userId
      WHERE tm.tenantId = @tenantId AND tm.isActive = 1
      ORDER BY tm.joinedAt DESC
    `);
  return result.recordset;
};

const insertMemberInDb = async (pool, member) => {
  await pool.request()
    .input('id',       db.mssql.NVarChar(50), member.id)
    .input('tenantId', db.mssql.NVarChar(50), member.tenantId)
    .input('userId',   db.mssql.NVarChar(50), member.userId)
    .input('role',     db.mssql.NVarChar(50), member.role)
    .query('INSERT INTO dbo.tenant_members (id, tenantId, userId, role) VALUES (@id, @tenantId, @userId, @role)');
};

const deactivateMemberInDb = async (pool, memberId) => {
  await pool.request()
    .input('id', db.mssql.NVarChar(50), memberId)
    .query('UPDATE dbo.tenant_members SET isActive = 0, removedAt = SYSUTCDATETIME() WHERE id = @id');
};

const tenantMembersService = {
  async getTenantMembers(tenantId = DEFAULT_TENANT_ID) {
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        return await fetchMembersFromDb(pool, tenantId);
      } catch (err) {
        console.warn('DB getTenantMembers failed, using in-memory:', err.message);
      }
    }
    return inMemoryMembers.filter(m => m.tenantId === tenantId && m.isActive);
  },

  async getMemberByUserId(tenantId, userId) {
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        const result = await pool.request()
          .input('tenantId', db.mssql.NVarChar(50), tenantId)
          .input('userId',   db.mssql.NVarChar(50), userId)
          .query('SELECT id, tenantId, userId, role, permissions, isActive, joinedAt FROM dbo.tenant_members WHERE tenantId = @tenantId AND userId = @userId AND isActive = 1');
        return result.recordset[0] || null;
      } catch (err) {
        console.warn('DB getMemberByUserId failed, using in-memory:', err.message);
      }
    }
    return inMemoryMembers.find(m => m.tenantId === tenantId && m.userId === userId && m.isActive) || null;
  },

  async addMember(tenantId, userId, role = 'agent') {
    const member = {
      id: uuidv4(),
      tenantId,
      userId,
      role,
      permissions: null,
      isActive: true,
      joinedAt: new Date().toISOString(),
      removedAt: null,
    };
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        await insertMemberInDb(pool, member);
        return member;
      } catch (err) {
        console.warn('DB addMember failed, using in-memory:', err.message);
      }
    }
    inMemoryMembers.push(member);
    return member;
  },

  async removeMember(memberId) {
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        await deactivateMemberInDb(pool, memberId);
        return true;
      } catch (err) {
        console.warn('DB removeMember failed, using in-memory:', err.message);
      }
    }
    const member = inMemoryMembers.find(m => m.id === memberId);
    if (member) {
      member.isActive = false;
      member.removedAt = new Date().toISOString();
    }
    return true;
  },
};

module.exports = tenantMembersService;
