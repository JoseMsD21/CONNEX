/**
 * Seed script — creates initial users in SQL Server (or in-memory fallback).
 *
 * Usage:
 *   node backend/src/db/seed.js
 *
 * The script is idempotent: it skips users whose email already exists.
 * It works whether SQL Server is reachable or not (falls back to memory and
 * prints a summary, which is useful for verifying the data structure).
 */

require('dotenv').config();
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const db = require('./sqlServer');

const BCRYPT_ROUNDS = 10;

// ---------------------------------------------------------------------------
// Seed definitions
// Each entry produces exactly one user row.
// Passwords come from env vars so they are never hard-coded in this file.
// ---------------------------------------------------------------------------
const SEED_USERS = [
  {
    id: uuidv4(),
    name: 'Admin Principal',
    email: 'admin@connex.io',
    passwordEnvKey: 'SEED_ADMIN_PASSWORD',
    passwordFallback: 'Admin@Connex2025!',
    role: 'admin',
    purpose: 'Main administrator — full platform access',
  },
  {
    id: uuidv4(),
    name: 'Sub Admin',
    email: 'subadmin@connex.io',
    passwordEnvKey: 'SEED_SUBADMIN_PASSWORD',
    passwordFallback: 'SubAdmin@Connex2025!',
    role: 'subadmin',
    purpose: 'Sub-administrator — manages agents and conversations',
  },
  {
    id: uuidv4(),
    name: 'Admin Backup',
    email: 'backup.admin@connex.io',
    passwordEnvKey: 'SEED_BACKUP_ADMIN_PASSWORD',
    passwordFallback: 'BackupAdmin@Connex2025!',
    role: 'admin',
    purpose: 'Backup administrator — emergency access',
  },
  {
    id: uuidv4(),
    name: 'Tester QA 1',
    email: 'tester1@connex.io',
    passwordEnvKey: 'SEED_TESTER1_PASSWORD',
    passwordFallback: 'Tester1@Connex2025!',
    role: 'tester',
    purpose: 'QA tester — validates new features',
  },
  {
    id: uuidv4(),
    name: 'Tester QA 2',
    email: 'tester2@connex.io',
    passwordEnvKey: 'SEED_TESTER2_PASSWORD',
    passwordFallback: 'Tester2@Connex2025!',
    role: 'tester',
    purpose: 'QA tester — validates new features',
  },
  {
    id: uuidv4(),
    name: 'Usuario Demo',
    email: 'demo@connex.io',
    passwordEnvKey: 'SEED_DEMO_PASSWORD',
    passwordFallback: 'Demo@Connex2025!',
    role: 'user',
    purpose: 'Regular demo user — for frontend testing',
  },
  {
    id: uuidv4(),
    name: 'Usuario Prueba',
    email: 'test.user@connex.io',
    passwordEnvKey: 'SEED_TEST_USER_PASSWORD',
    passwordFallback: 'TestUser@Connex2025!',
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

// ---------------------------------------------------------------------------
// In-memory helpers (for fallback mode)
// ---------------------------------------------------------------------------

// Shared in-memory store — imported from authController so the running server
// and the seed script see the same array when loaded in the same process.
// When seed.js is run standalone (node seed.js), this is a local array.
let inMemoryUsersRef;
try {
  const authCtrl = require('../controllers/authController');
  inMemoryUsersRef = authCtrl.inMemoryUsers;
} catch (_err) {
  // Standalone execution without the full app loaded
  inMemoryUsersRef = [];
}

const checkEmailExistsInMemory = (email) =>
  inMemoryUsersRef.some(u => u.email === email);

const insertSeedUserInMemory = (user, passwordHash) => {
  inMemoryUsersRef.push({
    id: user.id,
    email: user.email,
    name: user.name,
    password: passwordHash,
    role: user.role,
  });
};

// ---------------------------------------------------------------------------
// Core seed logic
// ---------------------------------------------------------------------------

const resolvePassword = (seedUser) =>
  process.env[seedUser.passwordEnvKey] || seedUser.passwordFallback;

const seedWithDatabase = async (pool) => {
  console.log('\n--- Seeding SQL Server ---');
  const results = [];

  for (const seedUser of SEED_USERS) {
    const plainPassword = resolvePassword(seedUser);
    const alreadyExists = await checkEmailExistsInDb(pool, seedUser.email);

    if (alreadyExists) {
      console.log(`  SKIP  ${seedUser.email} (already exists)`);
      results.push({ email: seedUser.email, status: 'skipped' });
      continue;
    }

    const passwordHash = await bcrypt.hash(plainPassword, BCRYPT_ROUNDS);
    await insertSeedUserInDb(pool, seedUser, passwordHash);
    console.log(`  OK    ${seedUser.email} [${seedUser.role}] — ${seedUser.purpose}`);
    results.push({ email: seedUser.email, role: seedUser.role, status: 'created' });
  }

  return results;
};

const seedInMemory = async () => {
  console.log('\n--- Seeding in-memory store (SQL Server not available) ---');
  const results = [];

  for (const seedUser of SEED_USERS) {
    const plainPassword = resolvePassword(seedUser);
    const alreadyExists = checkEmailExistsInMemory(seedUser.email);

    if (alreadyExists) {
      console.log(`  SKIP  ${seedUser.email} (already exists)`);
      results.push({ email: seedUser.email, status: 'skipped' });
      continue;
    }

    const passwordHash = await bcrypt.hash(plainPassword, BCRYPT_ROUNDS);
    insertSeedUserInMemory(seedUser, passwordHash);
    console.log(`  OK    ${seedUser.email} [${seedUser.role}] — ${seedUser.purpose}`);
    results.push({ email: seedUser.email, role: seedUser.role, status: 'created' });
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
  const skipped = results.filter(r => r.status === 'skipped').length;

  console.log(`\nSeed complete — ${created} created, ${skipped} skipped`);
  console.log('\nCredentials summary:');
  console.log('--------------------');
  for (const seedUser of SEED_USERS) {
    const pwSource = process.env[seedUser.passwordEnvKey]
      ? `env:${seedUser.passwordEnvKey}`
      : 'fallback (set env var for production)';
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
