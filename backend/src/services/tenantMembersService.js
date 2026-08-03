const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');
const { DEFAULT_TENANT_ID } = require('../config/constants');

const INVITATION_EXPIRY_HOURS = 72; // invitations expire after 3 days
const VALID_ROLES = ['owner', 'admin', 'agent', 'viewer'];

// Fallback tenant catalog for in-memory mode — avoids importing from authController (circular dep).
const FALLBACK_TENANTS = [{ id: 'default', name: 'Default Tenant' }];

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

const fetchMemberByIdFromDb = async (pool, tenantId, memberId) => {
  const result = await pool.request()
    .input('id',       db.mssql.NVarChar(50), memberId)
    .input('tenantId', db.mssql.NVarChar(50), tenantId)
    .query(`
      SELECT id, tenantId, userId, role, isActive
      FROM dbo.tenant_members
      WHERE id = @id AND tenantId = @tenantId AND isActive = 1
    `);
  return result.recordset[0] || null;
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
    .input('createdBy', db.mssql.NVarChar(50),  invitation.invitedBy)
    .input('expiresAt', db.mssql.DateTime2,      new Date(invitation.expiresAt))
    .query(`
      INSERT INTO dbo.tenant_invitations (id, tenantId, email, role, token, createdBy, expiresAt)
      VALUES (@id, @tenantId, @email, @role, @token, @createdBy, @expiresAt)
    `);
};

// The requestSource parameter accepts either a pool or a transaction — both expose .request().
const fetchInvitationByTokenFromDb = async (requestSource, token) => {
  const result = await requestSource.request()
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

// Inserts a tenant_member record using an existing transaction object.
// Avoids opening a second connection when called inside acceptInvitation's transaction.
const insertMemberInTransaction = async (transaction, member) => {
  await transaction.request()
    .input('id',       db.mssql.NVarChar(50), member.id)
    .input('tenantId', db.mssql.NVarChar(50), member.tenantId)
    .input('userId',   db.mssql.NVarChar(50), member.userId)
    .input('role',     db.mssql.NVarChar(50), member.role)
    .query('INSERT INTO dbo.tenant_members (id, tenantId, userId, role) VALUES (@id, @tenantId, @userId, @role)');
};

// Builds a new member record object with generated ID and timestamps.
// Extracted to avoid duplication between the DB and memory paths.
const buildMemberRecord = (tenantId, userId, role) => ({
  id: uuidv4(), tenantId, userId, role,
  permissions: null, isActive: true,
  joinedAt: new Date().toISOString(), removedAt: null,
});

// MT-09/AUDIT-MT-01: In strict mode, functions that EXPAND membership on the
// 'default' tenant (addMember, updateMemberRole, inviteMember) must be called
// with a real tenantId. Read-only lookups (getTenantMembers, getMemberByUserId)
// do NOT use this guard — they must keep working for users already seeded into
// 'default' during the migration window, and resolveTenant depends on
// getMemberByUserId succeeding for 'default' to even evaluate strict mode.
// Read process.env at call time so tests can toggle the flag without restarts.
const validateStrictTenantId = (tenantId, context) => {
  if (process.env.MULTI_TENANT_STRICT === 'true' && (!tenantId || tenantId === DEFAULT_TENANT_ID)) {
    throw new Error(`[${context}] tenantId real requerido en modo strict. Recibido: ${tenantId}`);
  }
};

// --- Service object ----------------------------------------------------

const tenantMembersService = {
  // AUDIT-MT-01: no validateStrictTenantId guard — this is a read reached via
  // GET /api/tenants/:tenantId/members, which already passed resolveTenant.
  // Rejecting 'default' here would block legacy-tenant members from listing
  // their own tenant even in the migration window.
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

  // AUDIT-MT-01: no validateStrictTenantId guard — resolveTenant calls this
  // (via getMembership) to verify membership BEFORE strict mode can even be
  // evaluated for the request. Auto-rejecting 'default' here would be a
  // chicken-and-egg problem that locks out every legacy-tenant user in strict mode.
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

  // Resolves a memberId (tenant_members.id) to its userId — used by
  // chatController to notify the actual assigned user (Notification Center
  // gap: assignedToMember stores a memberId, but notifications.userId must be
  // a real dbo.users.id for the recipient to ever retrieve it via GET /api/notifications).
  async getMemberById(tenantId, memberId) {
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        return await fetchMemberByIdFromDb(pool, tenantId, memberId);
      } catch (err) {
        console.warn('DB getMemberById failed, using in-memory:', err.message);
      }
    }
    return inMemoryMembers.find(m => m.id === memberId && m.tenantId === tenantId && m.isActive) || null;
  },

  // AUDIT-MT-01: guard kept — this EXPANDS membership on the tenant (adds a new
  // member), which strict mode discourages for 'default' to push adoption of real tenants.
  async addMember(tenantId, userId, role = 'agent') {
    validateStrictTenantId(tenantId, 'tenantMembersService.addMember');
    const member = buildMemberRecord(tenantId, userId, role);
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
  // AUDIT-MT-01: guard kept — this EXPANDS privileges within the tenant (role
  // promotion), which strict mode discourages for 'default'.
  async updateMemberRole(tenantId, memberId, role) {
    validateStrictTenantId(tenantId, 'tenantMembersService.updateMemberRole');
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
  // AUDIT-MT-01: guard kept — this EXPANDS the tenant (creates a pending new
  // member invitation), which strict mode discourages for 'default'.
  async inviteMember(tenantId, email, role = 'agent', invitedBy = null) {
    validateStrictTenantId(tenantId, 'tenantMembersService.inviteMember');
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

  // MT-07: getUserMemberships — returns all active tenants for a given user.
  // Used by GET /api/auth/tenants to populate the TenantSwitcher dropdown.
  async getUserMemberships(userId) {
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        const result = await pool.request()
          .input('userId', db.mssql.NVarChar(50), userId)
          .query(`
            SELECT tm.id, tm.tenantId, tm.role, t.name AS tenantName
            FROM dbo.tenant_members tm
            INNER JOIN dbo.tenants t ON t.id = tm.tenantId
            WHERE tm.userId = @userId AND tm.isActive = 1
            ORDER BY tm.joinedAt ASC
          `);
        return result.recordset;
      } catch (err) {
        console.warn('DB getUserMemberships failed, using in-memory:', err.message);
      }
    }
    return inMemoryMembers
      .filter(m => m.userId === userId && m.isActive)
      .map(m => {
        const tenant = FALLBACK_TENANTS.find(t => t.id === m.tenantId);
        return { id: m.id, tenantId: m.tenantId, tenantName: tenant?.name || m.tenantId, role: m.role };
      });
  },

  // MT-06: acceptInvitation — validates the token and creates a membership for the user.
  // DB path: both operations (mark invitation accepted + insert member) run inside a
  // single SQL Server transaction. If the INSERT fails, the UPDATE is rolled back,
  // preventing the "burned token with no access" inconsistency (DB-ALTO-01).
  async acceptInvitation(token, userId) {
    if (db.isConfigured) {
      const pool = await db.connect();
      const transaction = pool.transaction();
      try {
        await transaction.begin();

        const invitation = await fetchInvitationByTokenFromDb(transaction, token);
        if (!invitation) {
          await transaction.rollback();
          return null;
        }

        const member = buildMemberRecord(invitation.tenantId, userId, invitation.role);
        await markInvitationAcceptedInDb(transaction, invitation.id);
        await insertMemberInTransaction(transaction, member);

        await transaction.commit();
        return member;
      } catch (err) {
        try { await transaction.rollback(); } catch (_rollbackErr) { /* already rolled back */ }
        console.warn('DB acceptInvitation transaction failed, using in-memory:', err.message);
      }
    }

    // Memory fallback: no real transactions — validate + update + insert sequentially.
    const invitation = inMemoryInvitations.find(
      inv => inv.token === token && !inv.acceptedAt && new Date(inv.expiresAt) > new Date()
    );
    if (!invitation) return null;
    invitation.acceptedAt = new Date().toISOString();
    const member = buildMemberRecord(invitation.tenantId, userId, invitation.role);
    inMemoryMembers.push(member);
    return member;
  },
};

// Exposed for test fixtures only (e.g. buildApp.js seeding a 'default' tenant
// membership). Direct access bypasses the strict-mode guard on addMember(),
// which is correct here — seeding a pre-existing membership row is not the
// same as an API call that expands the 'default' tenant.
tenantMembersService.inMemoryMembers = inMemoryMembers;
tenantMembersService.buildMemberRecord = buildMemberRecord;

// SEC-AUDIT-04: exposed so the route schema (tenantMembersRoutes.js) can build
// its enum validator from the same source of truth instead of duplicating the
// role whitelist as a hardcoded literal.
tenantMembersService.VALID_ROLES = VALID_ROLES;

module.exports = tenantMembersService;
