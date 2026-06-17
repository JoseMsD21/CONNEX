/**
 * cleanTestConversations.js
 *
 * One-off script to remove test/QA conversations from the database.
 * These were created by integration test suites that did not clean up after themselves.
 *
 * Safe to run multiple times — only deletes rows matching the known test name patterns.
 *
 * Usage:
 *   node backend/src/scripts/cleanTestConversations.js
 *   node backend/src/scripts/cleanTestConversations.js --dry-run
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });

const db = require('../db/sqlServer');

// Patterns that unambiguously identify test-generated conversations.
// These come from QA suites (chat.test.js, multitenant.test.js, tags tests, etc.).
const TEST_NAME_PATTERNS = [
  'Conv QA',
  'Conv Tenant',
  'Conversacion para tags',
  'Conversación E2E',
  'Conversación de prueba',
  'Test SEC-',
  'test-conv-',
  'QA conv',
  'aislamiento',
];

const isDryRun = process.argv.includes('--dry-run');

const buildWhereClause = (req) => {
  const conditions = TEST_NAME_PATTERNS.map((pattern, i) => {
    req.input(`p${i}`, db.mssql.NVarChar(200), `%${pattern}%`);
    return `name LIKE @p${i}`;
  });
  return conditions.join(' OR ');
};

const listTestConversations = async (pool) => {
  const req = pool.request();
  const where = buildWhereClause(req);
  const result = await req.query(
    `SELECT id, name, channel, status, createdAt FROM dbo.conversations WHERE ${where} ORDER BY createdAt DESC`
  );
  return result.recordset;
};

const deleteMessagesForIds = async (pool, ids) => {
  const req = pool.request();
  const placeholders = ids.map((id, i) => {
    req.input(`id${i}`, db.mssql.NVarChar(50), id);
    return `@id${i}`;
  });
  const result = await req.query(
    `DELETE FROM dbo.messages WHERE conversationId IN (${placeholders.join(', ')})`
  );
  return result.rowsAffected[0] ?? 0;
};

const deleteConversationsByIds = async (pool, ids) => {
  const req = pool.request();
  const placeholders = ids.map((id, i) => {
    req.input(`id${i}`, db.mssql.NVarChar(50), id);
    return `@id${i}`;
  });
  const result = await req.query(
    `DELETE FROM dbo.conversations WHERE id IN (${placeholders.join(', ')})`
  );
  return result.rowsAffected[0] ?? 0;
};

const run = async () => {
  if (!db.isConfigured) {
    console.error('SQL Server no está configurado. Verifica las variables MSSQL_* en backend/.env');
    process.exit(1);
  }

  console.log('Conectando a SQL Server...');
  const pool = await db.connect();
  console.log('Conexión establecida.\n');

  const found = await listTestConversations(pool);

  if (found.length === 0) {
    console.log('No se encontraron conversaciones de prueba. Nada que limpiar.');
    process.exit(0);
  }

  console.log(`Conversaciones de prueba encontradas (${found.length}):\n`);
  found.forEach(c => {
    console.log(`  [${c.id}] "${c.name}" — canal: ${c.channel}, estado: ${c.status}, creada: ${c.createdAt}`);
  });

  if (isDryRun) {
    console.log('\n-- DRY RUN: ninguna fila fue eliminada. Ejecuta sin --dry-run para aplicar.');
    process.exit(0);
  }

  const ids = found.map(c => c.id);
  const deletedMessages = await deleteMessagesForIds(pool, ids);
  const deletedConversations = await deleteConversationsByIds(pool, ids);

  console.log(`\nEliminados: ${deletedConversations} conversaciones, ${deletedMessages} mensajes.`);
  process.exit(0);
};

run().catch(err => {
  console.error('Error durante la limpieza:', err.message || err);
  process.exit(1);
});
