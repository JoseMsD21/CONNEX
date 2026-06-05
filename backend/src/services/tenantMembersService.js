const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');

const DEFAULT_TENANT_ID = 'default';
const INVITATION_EXPIRY_HOURS = 72; // invitations expire after 3 days
const VALID_ROLES = ['owner', 'admin', 'agent', 'viewer'];

const inMemoryMembers = [];
const inMemoryInvitations = [];

// --- SQL helpers -------------------------------------------------------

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

const updateMemberRoleInDb = async (pool, memberId, role) => {
  await pool.request()
    .input('id',   db.mssql.NVarChar(50), memberId)
    .input('role', db.mssql.NVarChar(50), role)
    .query('UPDATE dbo.tenant_members SET role = @role WHERE id = @id AND isActive = 1');
};

const insertInvitationInDb = async (pool, invitation) => {
  await pool.request()
    .input('id',        db.mssql.NVarChar(50),  invitation.id)
    .input('tenantId',  db.mssql.NVarChar(50),  invitation.tenantId)
    .input('email',     db.mssql.NVarChar(100), invitation.email)
    .input('role',      db.mssql.NVarChar(50),  invitation.role)
    .input('token',     db.mssql.NVarChar(200), invitation.token)
    .input('invitedBy', db.mssql.NVarChar(50),  invitation.invitedBy)
    .input('expiresAt', db.mssql.DateTime2,      new Date(invitation.expiresAt))
    .query(`
      INSERT INTO dbo.tenant_invitations (id, tenantId, email, role, token, invitedBy, expiresAt)
      VALUES (@id, @tenantId, @email, @role, @token, @invitedBy, @expiresAt)
    `);
};

const fetchInvitationByTokenFromDb = async (pool, token) => {
  const result = await pool.request()
    .input('token', db.mssql.NVarChar(200), token)
    .query(`
      SELECT id, tenantId, email, role, token, invitedBy, acceptedAt, expiresAt
      FROM dbo.tenant_invitations
      WHERE token = @token AND acceptedAt IS NULL AND expiresAt > SYSUTCDATETIME()
    `);
  return result.recordset[0] || null;
};

const markInvitationAcceptedInDb = async (pool, invitationId) => {
  await pool.request()
    .input('id', db.mssql.NVarChar(50), invitationId)
    .query('UPDATE dbo.tenant_invitations SET acceptedAt = SYSUTCDATETIME() WHERE id = @id');
};

// --- Service object ----------------------------------------------------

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

  // MT-01/MT-02: getMembership is an alias of getMemberByUserId used by resolveTenant.
  async getMembership(tenantId, userId) {
    return this.getMemberByUserId(tenantId, userId);
  },

  async getMemberByUserId(tenantId, userId) {
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        const result = await pool.request()
          .input('tenantId', db.mssql.NVarChar(50), tenantId)
          .input('userId',   db.mssql.NVarChar(50), userId)
          .query(`
            SELECT id, tenantId, userId, role, permissions, isActive, joinedAt
            FROM dbo.tenant_members
            WHERE tenantId = @tenantId AND userId = @userId AND isActive = 1
          `);
        return result.recordset[0] || null;
      } catch (err) {
        console.warn('DB getMemberByUserId failed, using in-memory:', err.message);
      }
    }
    return inMemoryMembers.find(m => m.tenantId === tenantId && m.userId === userId && m.isActive) || null;
  },

  async addMember(tenantId, userId, role = 'agent') {
    const member = {
      id: uuidv4(), tenantId, userId, role,
      permissions: null, isActive: true,
      joinedAt: new Date().toISOString(), removedAt: null,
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

  // MT-06: updateMemberRole — changes the role of an active member within a tenant.
  async updateMemberRole(tenantId, memberId, role) {
    if (!VALID_ROLES.includes(role)) {
      throw new Error(`Invalid role: ${role}. Valid roles: ${VALID_ROLES.join(', ')}`);
    }
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        await updateMemberRoleInDb(pool, memberId, role);
        return true;
      } catch (err) {
        console.warn('DB updateMemberRole failed, using in-memory:', err.message);
      }
    }
    const member = inMemoryMembers.find(m => m.id === memberId && m.tenantId === tenantId && m.isActive);
    if (member) member.role = role;
    return true;
  },

  // MT-06: inviteMember — creates a pending invitation record with a one-time token.
  // The raw token is returned once and must be sent via email to the invitee.
  async inviteMember(tenantId, email, role = 'agent', invitedBy = null) {
    if (!VALID_ROLES.includes(role)) {
      throw new Error(`Invalid role: ${role}. Valid roles: ${VALID_ROLES.join(', ')}`);
    }
    const expiresAt = new Date(Date.now() + INVITATION_EXPIRY_HOURS * 60 * 60 * 1000).toISOString();
    const invitation = {
      id: uuidv4(), tenantId, email, role,
      token: uuidv4(), // one-time UUID token sent to invitee
      invitedBy, acceptedAt: null, expiresAt,
      createdAt: new Date().toISOString(),
    };
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        await insertInvitationInDb(pool, invitation);
        return invitation;
      } catch (err) {
        console.warn('DB inviteMember failed, using in-memory:', err.message);
      }
    }
    inMemoryInvitations.push(invitation);
    return invitation;
  },

  // MT-06: acceptInvitation — validates the token and creates a membership for the user.
  async acceptInvitation(token, userId) {
    let invitation = null;
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        invitation = await fetchInvitationByTokenFromDb(pool, token);
        if (!invitation) return null;
        await markInvitationAcceptedInDb(pool, invitation.id);
      } catch (err) {
        console.warn('DB acceptInvitation failed, using in-memory:', err.message);
      }
    }
    if (!invitation) {
      invitation = inMemoryInvitations.find(
        inv => inv.token === token && !inv.acceptedAt && new Date(inv.expiresAt) > new Date()
      );
      if (!invitation) return null;
      invitation.acceptedAt = new Date().toISOString();
    }
    return this.addMember(invitation.tenantId, userId, invitation.role);
  },
};

module.exports = tenantMembersService;
