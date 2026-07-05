/**
 * channelConfigBase.js
 *
 * Shared helpers for channel configuration management (save / get / validate).
 * Used by whatsappService and telegramService to eliminate ~120 lines of
 * duplicated pattern: queryDb → fallback memory → upsert → devStore.
 *
 * This module is DISTINCT from channelBase.js:
 *   - channelBase.js  → webhook processing, normalizeIncomingMessage, retryWithBackoff
 *   - channelConfigBase.js → config persistence (fetchSafe / getFull / persist / init)
 */

const db = require('../db/sqlServer');
const { loadDevConfig, saveDevConfig } = require('./devConfigStore');

/**
 * Reads the channel config row from SQL Server.
 * Delegates the actual query to the caller-supplied queryFn so each channel
 * can SELECT only its own columns without this module knowing the schema.
 *
 * @param {() => Promise<object|null>} queryFn - Async function that runs the SELECT
 * @returns {Promise<object|null>}
 */
const queryDbConfig = async (queryFn) => {
  const pool = await db.connect();
  return queryFn(pool);
};

/**
 * Returns the channel config with sensitive fields stripped out.
 * Safe to include in HTTP responses.
 *
 * @param {() => Promise<object|null>} queryFn  - Runs the DB SELECT
 * @param {string[]} sensitiveFields             - Field names to omit (e.g. ['accessToken'])
 * @param {object} memoryConfig                  - In-memory fallback object
 * @param {string} channelName                   - Used only in the warn message
 * @returns {Promise<object>}
 */
const fetchSafeConfig = async (queryFn, sensitiveFields, memoryConfig, channelName) => {
  if (db.isConfigured) {
    try {
      const row = await queryDbConfig(queryFn);
      if (row) {
        return omitFields(row, sensitiveFields);
      }
    } catch (err) {
      console.warn(`DB fetchSafeConfig (${channelName}) failed, using memory:`, err.message);
    }
  }
  return omitFields(memoryConfig, sensitiveFields);
};

/**
 * Returns the full channel config, including sensitive fields.
 * For internal use only — never serialize to HTTP responses.
 *
 * @param {() => Promise<object|null>} queryFn
 * @param {object} memoryConfig
 * @param {string} channelName
 * @returns {Promise<object>}
 */
const getFullConfig = async (queryFn, memoryConfig, channelName) => {
  if (db.isConfigured) {
    try {
      const row = await queryDbConfig(queryFn);
      if (row) return row;
    } catch (err) {
      console.warn(`DB getFullConfig (${channelName}) failed, using memory:`, err.message);
    }
  }
  return memoryConfig;
};

/**
 * Persists updated config to SQL Server and updates the in-memory object.
 * Falls back silently to memory-only when DB is unavailable.
 * In dev mode without DB, also writes to the devConfigStore file so config
 * survives server restarts.
 *
 * @param {object} updatedConfig              - Fully merged config ready to persist
 * @param {(pool: object, config: object) => Promise<void>} upsertFn - Runs the MERGE query
 * @param {(config: object) => void} setMemoryFn - Mutates the caller's in-memory variable
 * @param {string} devStoreKey                - Key for devConfigStore ('whatsapp' | 'telegram')
 * @param {string} channelName                - Used only in the warn message
 * @returns {Promise<object>} The persisted config
 */
const persistConfig = async (updatedConfig, upsertFn, setMemoryFn, devStoreKey, channelName) => {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await upsertFn(pool, updatedConfig);
    } catch (err) {
      console.warn(`DB persistConfig (${channelName}) failed, using memory:`, err.message);
    }
  }

  setMemoryFn(updatedConfig);

  // Persist to dev file store so config survives restarts when DB is not available
  if (!db.isConfigured) {
    saveDevConfig(devStoreKey, updatedConfig);
  }

  return updatedConfig;
};

/**
 * Loads the channel config from DB (or dev file store) into the in-memory
 * object at server startup. Call this once from index.js after initDb().
 *
 * @param {() => Promise<object|null>} queryFn
 * @param {(config: object) => void} setMemoryFn
 * @param {string} devStoreKey
 * @param {string} channelName
 */
const initializeConfigFromDb = async (queryFn, setMemoryFn, devStoreKey, channelName) => {
  if (db.isConfigured) {
    try {
      const row = await queryDbConfig(queryFn);
      if (row) {
        setMemoryFn(row);
        return;
      }
    } catch (err) {
      console.warn(`initializeConfigFromDb (${channelName}) DB read failed, trying dev store:`, err.message);
    }
  }

  // Fallback: restore from dev file store (dev mode only)
  const stored = loadDevConfig(devStoreKey);
  if (stored) {
    setMemoryFn(stored);
  }
};

// ---------------------------------------------------------------------------
// Private helpers
// ---------------------------------------------------------------------------

/**
 * Returns a shallow copy of obj with the listed keys removed.
 * @param {object} obj
 * @param {string[]} fields
 * @returns {object}
 */
const omitFields = (obj, fields) => {
  const result = { ...obj };
  for (const field of fields) {
    delete result[field];
  }
  return result;
};

// ---------------------------------------------------------------------------
// Credential validation
// ---------------------------------------------------------------------------

/**
 * Returns true only if every required field in config is a non-empty string.
 * Used by channel services to derive isConnected instead of hardcoding true.
 *
 * @param {object} config
 * @param {string[]} requiredFields
 * @returns {boolean}
 */
const hasRealCredentials = (config, requiredFields) =>
  requiredFields.every(
    (field) => typeof config[field] === 'string' && config[field].trim() !== ''
  );

// ---------------------------------------------------------------------------
// Shared lastMessageAt updater — BUG-MEDIO-11
// ---------------------------------------------------------------------------

// Whitelist guards prevent accidental misuse when callers supply wrong values.
// tableName and lookupField are always hardcoded strings in the service layer,
// never derived from user input, so there is no SQL injection risk — the
// whitelist is an extra safety net for future maintenance.
const ALLOWED_CHANNEL_TABLES = new Set([
  'dbo.whatsapp_channels',
  'dbo.telegram_channels',
  'dbo.instagram_channels',
  'dbo.facebook_channels',
]);
const ALLOWED_LOOKUP_FIELDS = new Set(['id', 'tenantId']);

/**
 * Updates lastMessageAt and clears lastError for any channel table.
 * Abstracts the identical pattern duplicated across whatsapp/telegram/instagram services.
 *
 * @param {object} pool        - mssql connection pool
 * @param {string} tableName   - e.g. 'dbo.whatsapp_channels'
 * @param {string} lookupField - column name for the WHERE clause (e.g. 'id' or 'tenantId')
 * @param {string} lookupValue - value to match
 */
const updateLastMessageAtInDb = async (pool, tableName, lookupField, lookupValue) => {
  if (!ALLOWED_CHANNEL_TABLES.has(tableName)) {
    throw new Error(`updateLastMessageAtInDb: table not in whitelist: ${tableName}`);
  }
  if (!ALLOWED_LOOKUP_FIELDS.has(lookupField)) {
    throw new Error(`updateLastMessageAtInDb: field not in whitelist: ${lookupField}`);
  }
  await pool.request()
    .input('lookupValue',   db.mssql.NVarChar(50), lookupValue)
    .input('lastMessageAt', db.mssql.DateTime2,     new Date())
    .query(
      `UPDATE ${tableName} SET lastMessageAt = @lastMessageAt, lastError = NULL WHERE ${lookupField} = @lookupValue`
    );
};

// ---------------------------------------------------------------------------
// Shared config merger — BUG-MEDIO-13
// ---------------------------------------------------------------------------

/**
 * Merges an incoming partial config with the current in-memory config.
 * If incoming[field] !== undefined → use incoming value; else → keep memory value.
 * This avoids accidentally clearing fields not included in the PUT payload.
 *
 * @param {object}   incoming   - Partial config from the PUT request body
 * @param {object}   memory     - Current in-memory config object
 * @param {string[]} fieldNames - Fields to consider for merging
 * @returns {object} New merged object (does NOT mutate incoming or memory)
 */
const mergeChannelConfig = (incoming, memory, fieldNames) => {
  const merged = { ...memory };
  for (const field of fieldNames) {
    if (incoming[field] !== undefined) {
      merged[field] = incoming[field];
    }
  }
  return merged;
};

module.exports = {
  fetchSafeConfig,
  getFullConfig,
  persistConfig,
  initializeConfigFromDb,
  hasRealCredentials,
  updateLastMessageAtInDb,
  mergeChannelConfig,
  // SEC-AUDIT-03: exported so channel controllers can strip SENSITIVE_FIELDS
  // from a raw persisted config before sending it in an HTTP response, instead
  // of reimplementing the same destructuring by hand in every controller.
  omitFields,
};
