/**
 * Seed script — creates or updates initial users in SQL Server (or in-memory fallback).
 *
 * Usage:
 *   node backend/src/db/seed.js
 *
 * The script is idempotent with upsert semantics:
 *   - existing users get their password updated
 *   - new users are inserted
 * Works whether SQL Server is reachable or not.
 */

require('dotenv').config();
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const db = require('./sqlServer');

const BCRYPT_ROUNDS = 10;

// ---------------------------------------------------------------------------
// Seed definitions
// ---------------------------------------------------------------------------
const SEED_USERS = [
  {
    id: uuidv4(),
    name: 'Admin Principal',
    email: 'admin@connex.io',
    passwordEnvKey: 'SEED_ADMIN_PASSWORD',
    role: 'admin',
    purpose: 'Main administrator — full platform access',
  },
  {
    id: uuidv4(),
    name: 'Sub Admin',
    email: 'subadmin@connex.io',
    passwordEnvKey: 'SEED_SUBADMIN_PASSWORD',
    role: 'subadmin',
    purpose: 'Sub-administrator — manages agents and conversations',
  },
  {
    id: uuidv4(),
    name: 'Admin Backup',
    email: 'backup.admin@connex.io',
    passwordEnvKey: 'SEED_BACKUP_ADMIN_PASSWORD',
    role: 'admin',
    purpose: 'Backup administrator — emergency access',
  },
  {
    id: uuidv4(),
    name: 'Tester QA 1',
    email: 'tester1@connex.io',
    passwordEnvKey: 'SEED_TESTER1_PASSWORD',
    role: 'tester',
    purpose: 'QA tester — validates new features',
  },
  {
    id: uuidv4(),
    name: 'Tester QA 2',
    email: 'tester2@connex.io',
    passwordEnvKey: 'SEED_TESTER2_PASSWORD',
    role: 'tester',
    purpose: 'QA tester — validates new features',
  },
  {
    id: uuidv4(),
    name: 'Usuario Demo',
    email: 'demo@connex.io',
    passwordEnvKey: 'SEED_DEMO_PASSWORD',
    role: 'user',
    purpose: 'Regular demo user — for frontend testing',
  },
  {
    id: uuidv4(),
    name: 'Usuario Prueba',
    email: 'test.user@connex.io',
    passwordEnvKey: 'SEED_TEST_USER_PASSWORD',
    role: 'user',
    purpose: 'Regular test user — for integration testing',
  },
];

// ---------------------------------------------------------------------------
// SQL Server helpers
// ---------------------------------------------------------------------------

const checkEmailExistsInDb = async (pool, email) => {
  const result = await pool.request()
    .input('email', db.mssql.NVarChar(100), email)
    .query('SELECT id FROM dbo.users WHERE email = @email');
  return result.recordset.length > 0;
};

const insertSeedUserInDb = async (pool, user, passwordHash) => {
  await pool.request()
    .input('id', db.mssql.NVarChar(50), user.id)
    .input('username', db.mssql.NVarChar(100), user.name)
    .input('email', db.mssql.NVarChar(100), user.email)
    .input('passwordHash', db.mssql.NVarChar(200), passwordHash)
    .input('role', db.mssql.NVarChar(20), user.role)
    .query(`
      INSERT INTO dbo.users (id, username, email, passwordHash, role, createdAt)
      VALUES (@id, @username, @email, @passwordHash, @role, SYSUTCDATETIME())
    `);
};

const updatePasswordInDb = async (pool, email, passwordHash) => {
  await pool.request()
    .input('email', db.mssql.NVarChar(100), email)
    .input('passwordHash', db.mssql.NVarChar(200), passwordHash)
    .query('UPDATE dbo.users SET passwordHash = @passwordHash WHERE email = @email');
};

// ---------------------------------------------------------------------------
// In-memory helpers (for fallback mode)
// ---------------------------------------------------------------------------

// Shared in-memory store — imported from authController so the running server
// and the seed script see the same array when loaded in the same process.
let inMemoryUsersRef;
try {
  const authCtrl = require('../controllers/authController');
  inMemoryUsersRef = authCtrl.inMemoryUsers;
} catch (_err) {
  // Standalone execution without the full app loaded
  inMemoryUsersRef = [];
}

const findInMemoryIndex = (email) =>
  inMemoryUsersRef.findIndex(u => u.email === email);

const insertSeedUserInMemory = (user, passwordHash) => {
  inMemoryUsersRef.push({
    id: user.id,
    email: user.email,
    name: user.name,
    password: passwordHash,
    role: user.role,
  });
};

const updatePasswordInMemory = (index, passwordHash) => {
  inMemoryUsersRef[index].password = passwordHash;
};

// ---------------------------------------------------------------------------
// Core seed logic
// ---------------------------------------------------------------------------

// Suffix appended to the env key name to form the dev fallback password.
// Not a memorable string — requires knowing both the key name and this suffix.
const DEV_PASSWORD_SUFFIX = 'localDev!#2025';
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const resolvePassword = (seedUser) => {
  const envPassword = process.env[seedUser.passwordEnvKey];
  if (envPassword) return envPassword;

  if (IS_PRODUCTION) {
    throw new Error(
      `Missing required env var: ${seedUser.passwordEnvKey}. ` +
      'All seed passwords must be set via environment variables in production.'
    );
  }

  // Development fallback — derived from the env key name, not a hardcoded memorable string
  return `${seedUser.passwordEnvKey}_${DEV_PASSWORD_SUFFIX}`;
};

const seedWithDatabase = async (pool) => {
  console.log('\n--- Seeding SQL Server ---');
  const results = [];

  for (const seedUser of SEED_USERS) {
    const plainPassword = resolvePassword(seedUser);
    const passwordHash = await bcrypt.hash(plainPassword, BCRYPT_ROUNDS);
    const alreadyExists = await checkEmailExistsInDb(pool, seedUser.email);

    if (alreadyExists) {
      await updatePasswordInDb(pool, seedUser.email, passwordHash);
      console.log(`  UPDATE ${seedUser.email} — password refreshed`);
      results.push({ email: seedUser.email, status: 'updated' });
    } else {
      await insertSeedUserInDb(pool, seedUser, passwordHash);
      console.log(`  OK    ${seedUser.email} [${seedUser.role}] — ${seedUser.purpose}`);
      results.push({ email: seedUser.email, role: seedUser.role, status: 'created' });
    }
  }

  return results;
};

const seedInMemory = async () => {
  console.log('\n--- Seeding in-memory store (SQL Server not available) ---');
  const results = [];

  for (const seedUser of SEED_USERS) {
    const plainPassword = resolvePassword(seedUser);
    const passwordHash = await bcrypt.hash(plainPassword, BCRYPT_ROUNDS);
    const existingIndex = findInMemoryIndex(seedUser.email);

    if (existingIndex >= 0) {
      updatePasswordInMemory(existingIndex, passwordHash);
      console.log(`  UPDATE ${seedUser.email} — password refreshed`);
      results.push({ email: seedUser.email, status: 'updated' });
    } else {
      insertSeedUserInMemory(seedUser, passwordHash);
      console.log(`  OK    ${seedUser.email} [${seedUser.role}] — ${seedUser.purpose}`);
      results.push({ email: seedUser.email, role: seedUser.role, status: 'created' });
    }
  }

  return results;
};

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

const runSeed = async () => {
  console.log('CONNEX — Database Seed');
  console.log('======================');

  let results;

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      results = await seedWithDatabase(pool);
    } catch (connectErr) {
      console.warn(
        `\nSQL Server connection failed (${connectErr.message}). Using in-memory fallback.`
      );
      results = await seedInMemory();
    }
  } else {
    console.warn('\nSQL Server not configured. Using in-memory fallback.');
    results = await seedInMemory();
  }

  const created = results.filter(r => r.status === 'created').length;
  const updated = results.filter(r => r.status === 'updated').length;

  console.log(`\nSeed complete — ${created} created, ${updated} updated`);
  console.log('\nCredentials summary:');
  console.log('--------------------');
  for (const seedUser of SEED_USERS) {
    const pwSource = process.env[seedUser.passwordEnvKey]
      ? `env:${seedUser.passwordEnvKey}`
      : 'fallback';
    console.log(`  ${seedUser.email.padEnd(30)} role=${seedUser.role.padEnd(10)} pw-source=${pwSource}`);
  }

  return results;
};

// When run directly: node backend/src/db/seed.js
if (require.main === module) {
  runSeed()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}

module.exports = { runSeed, SEED_USERS };
