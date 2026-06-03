/**
 * migrationRunner.js
 *
 * Versioned migration system for CONNEX.
 *
 * Convention:
 *   - Migration files live in backend/src/db/migrations/
 *   - Files are named NNN_description.sql (e.g. 001_initial_schema.sql)
 *   - Files are applied in ascending numeric order
 *   - Applied migrations are recorded in dbo.schema_migrations
 *   - Already-applied migrations are skipped (idempotent runs)
 *
 * Fallback behaviour:
 *   - If SQL Server is not available (db.isConfigured = false), the runner
 *     logs a warning and exits without error — in-memory mode does not need
 *     schema migrations.
 *   - If a migration SQL fails, the runner throws so initDb.js can surface
 *     the error and halt startup.
 *
 * Usage:
 *   Called automatically from initDb.js after the baseline tables are ready.
 *   Can also be run standalone: node src/db/migrationRunner.js
 */

const fs = require('fs');
const path = require('path');
const db = require('./sqlServer');

const MIGRATIONS_DIR = path.join(__dirname, 'migrations');
const MIGRATION_FILE_PATTERN = /^(\d{3})_.+\.sql$/;

// ---------------------------------------------------------------------------
// schema_migrations table
// ---------------------------------------------------------------------------

const createSchemaMigrationsTable = async (pool) => {
  await pool.request().query(`
    IF NOT EXISTS (
      SELECT * FROM sys.objects
      WHERE object_id = OBJECT_ID(N'[dbo].[schema_migrations]') AND type = N'U'
    )
    BEGIN
      CREATE TABLE [dbo].[schema_migrations] (
        id          INT           IDENTITY(1,1) PRIMARY KEY,
        version     NVARCHAR(10)  NOT NULL UNIQUE,
        description NVARCHAR(200) NOT NULL,
        appliedAt   DATETIME2     DEFAULT SYSUTCDATETIME()
      )
    END
  `);
};

// ---------------------------------------------------------------------------
// File helpers
// ---------------------------------------------------------------------------

/**
 * Returns all migration files sorted by version number ascending.
 * @returns {{ version: string, description: string, filePath: string }[]}
 */
const loadMigrationFiles = () => {
  if (!fs.existsSync(MIGRATIONS_DIR)) return [];

  return fs.readdirSync(MIGRATIONS_DIR)
    .filter(name => MIGRATION_FILE_PATTERN.test(name))
    .sort()
    .map(name => {
      const match = MIGRATION_FILE_PATTERN.exec(name);
      return {
        version: match[1],
        description: name.replace(/^\d{3}_/, '').replace(/\.sql$/, ''),
        filePath: path.join(MIGRATIONS_DIR, name),
      };
    });
};

// ---------------------------------------------------------------------------
// Applied-migrations tracking
// ---------------------------------------------------------------------------

/**
 * Returns the set of already-applied version strings.
 * @param {import('mssql').ConnectionPool} pool
 * @returns {Promise<Set<string>>}
 */
const fetchAppliedVersions = async (pool) => {
  const result = await pool.request().query(
    'SELECT version FROM dbo.schema_migrations'
  );
  return new Set(result.recordset.map(row => row.version));
};

/**
 * Records a successfully applied migration.
 * @param {import('mssql').ConnectionPool} pool
 * @param {string} version
 * @param {string} description
 */
const recordAppliedMigration = async (pool, version, description) => {
  await pool.request()
    .input('version',     db.mssql.NVarChar(10),  version)
    .input('description', db.mssql.NVarChar(200), description)
    .query(`
      IF NOT EXISTS (SELECT 1 FROM dbo.schema_migrations WHERE version = @version)
        INSERT INTO dbo.schema_migrations (version, description) VALUES (@version, @description)
    `);
};

// ---------------------------------------------------------------------------
// Migration execution
// ---------------------------------------------------------------------------

/**
 * Applies a single migration file against the pool.
 * Each SQL statement is split on GO (SQL Server batch separator).
 * @param {import('mssql').ConnectionPool} pool
 * @param {string} filePath
 */
const executeMigrationFile = async (pool, filePath) => {
  const sql = fs.readFileSync(filePath, 'utf8');

  // Split on GO (case-insensitive, on its own line) to support multi-batch files
  const batches = sql
    .split(/^\s*GO\s*$/im)
    .map(b => b.trim())
    .filter(b => b.length > 0);

  for (const batch of batches) {
    await pool.request().query(batch);
  }
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Runs all pending migrations in version order.
 * Safe to call on every server startup — already-applied migrations are skipped.
 *
 * @returns {Promise<{ applied: string[], skipped: string[] }>}
 */
const runMigrations = async () => {
  if (!db.isConfigured) {
    console.warn('migrationRunner: SQL Server not configured — skipping migrations (in-memory mode)');
    return { applied: [], skipped: [] };
  }

  const pool = await db.connect();
  await createSchemaMigrationsTable(pool);

  const migrationFiles = loadMigrationFiles();
  if (migrationFiles.length === 0) {
    return { applied: [], skipped: [] };
  }

  const appliedVersions = await fetchAppliedVersions(pool);
  const applied = [];
  const skipped = [];

  for (const migration of migrationFiles) {
    if (appliedVersions.has(migration.version)) {
      skipped.push(migration.version);
      continue;
    }

    await executeMigrationFile(pool, migration.filePath);
    await recordAppliedMigration(pool, migration.version, migration.description);
    applied.push(migration.version);
  }

  if (applied.length > 0) {
    console.warn(`migrationRunner: applied ${applied.length} migration(s): ${applied.join(', ')}`);
  }

  return { applied, skipped };
};

module.exports = { runMigrations };

// Allow standalone execution: node src/db/migrationRunner.js
if (require.main === module) {
  runMigrations()
    .then(({ applied, skipped }) => {
      console.warn(`Done. Applied: [${applied.join(', ')}]  Skipped: [${skipped.join(', ')}]`);
      process.exit(0);
    })
    .catch(err => {
      console.error('migrationRunner failed:', err.message || err);
      process.exit(1);
    });
}
