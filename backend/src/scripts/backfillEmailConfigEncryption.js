/**
 * backfillEmailConfigEncryption.js
 *
 * AUDIT-MEDIO (2026-07-04): dbo.email_configs.smtpPass / imapPass used to be
 * stored in plaintext. emailService.js now encrypts both fields at rest with
 * cryptoUtils.encryptApiKey() (AES-256-CBC), but that only applies to rows
 * written *after* the fix — existing rows are still plaintext and must be
 * migrated once, manually, by this script.
 *
 * Idempotent: a row whose smtpPass/imapPass already matches the ciphertext
 * format produced by encryptApiKey() (see cryptoUtils.isEncryptedValue) is
 * left untouched. Running this script twice never double-encrypts a value.
 *
 * ⚠️ NOT invoked automatically from index.js or any other startup path.
 * ⚠️ NOT executed as part of this change — running it against development or
 *    production data requires explicit, separate approval from the business
 *    owner (see the report that shipped alongside this file). Until it runs,
 *    any pre-existing plaintext row will fail to decrypt once the new
 *    decrypt-before-connect code path in emailService.js reads it.
 *
 * Usage (manual, after approval):
 *   node backend/src/scripts/backfillEmailConfigEncryption.js
 */

'use strict';

require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });

const db = require('../db/sqlServer');
const { encryptApiKey, isEncryptedValue } = require('../utils/cryptoUtils');

const SECRET_FIELDS = ['smtpPass', 'imapPass'];

// ---------------------------------------------------------------------------
// Core logic — pure, no I/O. Safe to unit test against an in-memory array of
// rows without ever touching a real database.
// ---------------------------------------------------------------------------

/**
 * Encrypts any plaintext secret field on a single email_configs row.
 * Fields already in ciphertext format are left untouched (idempotency).
 * Never logs the plaintext or ciphertext value.
 *
 * @param {{ id: string, smtpPass?: string|null, imapPass?: string|null }} row
 * @returns {{ row: object, changed: boolean }}
 */
function encryptRowIfNeeded(row) {
  const nextRow = { ...row };
  let changed = false;

  for (const field of SECRET_FIELDS) {
    const value = row[field];
    if (!value || isEncryptedValue(value)) continue;
    nextRow[field] = encryptApiKey(value);
    changed = true;
  }

  return { row: nextRow, changed };
}

// ---------------------------------------------------------------------------
// DB I/O — only reachable via runBackfill(), which only runs when this file
// is executed directly with `node` (see the require.main guard at the bottom).
// ---------------------------------------------------------------------------

async function fetchAllRows(pool) {
  const result = await pool.request().query(
    'SELECT id, smtpPass, imapPass FROM dbo.email_configs'
  );
  return result.recordset;
}

async function updateRowSecrets(pool, id, row) {
  await pool.request()
    .input('id',       db.mssql.NVarChar(36),           id)
    .input('smtpPass', db.mssql.NVarChar(db.mssql.MAX), row.smtpPass || null)
    .input('imapPass', db.mssql.NVarChar(db.mssql.MAX), row.imapPass || null)
    .query('UPDATE dbo.email_configs SET smtpPass = @smtpPass, imapPass = @imapPass WHERE id = @id');
}

function printSummary(total, encryptedCount, alreadyEncryptedCount) {
  console.log('backfillEmailConfigEncryption — resumen:');
  console.log(`  Filas totales:               ${total}`);
  console.log(`  Cifradas en esta corrida:    ${encryptedCount}`);
  console.log(`  Ya estaban cifradas:         ${alreadyEncryptedCount}`);
}

/**
 * Reads every dbo.email_configs row, encrypts any plaintext smtpPass/imapPass,
 * and prints a summary. Requires SQL Server to be configured — aborts
 * otherwise (this script never touches the in-memory fallback, since that
 * store is process-local and is already encrypted by emailService.js on write).
 */
async function runBackfill() {
  if (!db.isConfigured) {
    console.error('backfillEmailConfigEncryption: SQL Server no está configurado. Abortando.');
    return;
  }

  const pool = await db.connect();
  const rows = await fetchAllRows(pool);
  let encryptedCount = 0;
  let alreadyEncryptedCount = 0;

  for (const row of rows) {
    const { row: nextRow, changed } = encryptRowIfNeeded(row);
    if (changed) {
      await updateRowSecrets(pool, row.id, nextRow);
      encryptedCount += 1;
    } else {
      alreadyEncryptedCount += 1;
    }
  }

  printSummary(rows.length, encryptedCount, alreadyEncryptedCount);
}

// Only executes when this file is run directly (`node backfillEmailConfigEncryption.js`).
// Never triggered by require() — safe to import encryptRowIfNeeded from a test
// or from any other module without side effects against a real database.
if (require.main === module) {
  runBackfill()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('backfillEmailConfigEncryption falló:', err.message);
      process.exit(1);
    });
}

module.exports = { encryptRowIfNeeded, runBackfill };
