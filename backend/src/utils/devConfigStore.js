const fs = require('fs');
const path = require('path');

// Dev-only persistence layer for channel configs.
// Stores configs in backend/data/dev-config.json so they survive server restarts
// without requiring SQL Server. This file is .gitignored because it may contain
// real bot tokens used during local development.

const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const CONFIG_FILE_PATH = path.join(DATA_DIR, 'dev-config.json');

const ensureDataDirectoryExists = () => {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
};

const readConfigFile = () => {
  try {
    const raw = fs.readFileSync(CONFIG_FILE_PATH, 'utf8');
    return JSON.parse(raw);
  } catch (_err) {
    // File does not exist yet or is malformed — start with empty object
    return {};
  }
};

const writeConfigFile = (contents) => {
  ensureDataDirectoryExists();
  fs.writeFileSync(CONFIG_FILE_PATH, JSON.stringify(contents, null, 2), 'utf8');
};

/**
 * Loads a persisted dev config value by key.
 * Returns null if running in production, if the file does not exist,
 * or if the key has no stored value.
 *
 * @param {string} key - Channel identifier, e.g. 'telegram' or 'whatsapp'
 * @returns {object|null}
 */
const loadDevConfig = (key) => {
  if (IS_PRODUCTION) return null;

  try {
    const contents = readConfigFile();
    return contents[key] || null;
  } catch (err) {
    console.warn(`devConfigStore.loadDevConfig(${key}) failed:`, err.message);
    return null;
  }
};

/**
 * Persists a dev config value by key.
 * No-op in production so accidental calls in shared code paths are safe.
 *
 * @param {string} key - Channel identifier, e.g. 'telegram' or 'whatsapp'
 * @param {object} value - Config object to persist
 */
const saveDevConfig = (key, value) => {
  if (IS_PRODUCTION) return;

  try {
    const contents = readConfigFile();
    contents[key] = value;
    writeConfigFile(contents);
  } catch (err) {
    console.warn(`devConfigStore.saveDevConfig(${key}) failed:`, err.message);
  }
};

module.exports = { loadDevConfig, saveDevConfig };
