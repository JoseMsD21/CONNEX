require('dotenv').config();

let mssql = null;
let hasMssql = false;
try {
  mssql = require('mssql');
  hasMssql = true;
} catch (err) {
  hasMssql = false;
}

// Support both "HOST\INSTANCE" in MSSQL_SERVER and a separate MSSQL_INSTANCE variable.
// Named instances use dynamic ports discovered via SQL Browser (UDP 1434), so port must
// NOT be set when instanceName is present — otherwise the connection is refused.
const rawServer = process.env.MSSQL_SERVER || 'localhost';
const explicitInstance = process.env.MSSQL_INSTANCE;

let serverHost = rawServer;
let instanceName = explicitInstance || undefined;

if (rawServer.includes('\\') && !explicitInstance) {
  const parts = rawServer.split('\\');
  serverHost = parts[0];
  instanceName = parts[1];
}

// When MSSQL_TRUSTED_CONNECTION=true, use Windows Authentication (no user/password needed).
// This uses the Windows account running the Node.js process, eliminating the need
// to create a SQL Server login or store credentials in .env.
const trustedConnection = process.env.MSSQL_TRUSTED_CONNECTION === 'true';

const config = {
  ...(trustedConnection ? {} : { user: process.env.MSSQL_USER || 'sa' }),
  ...(trustedConnection ? {} : { password: process.env.MSSQL_PASSWORD || '' }),
  server: serverHost,
  database: process.env.MSSQL_DATABASE || 'connex_dev',
  options: {
    // Encrypt the connection with TLS in production; skip it in dev for convenience.
    // Consistent with trustServerCertificate: both are env-driven, not hardcoded.
    encrypt: process.env.NODE_ENV === 'production',
    // In production the SQL Server TLS certificate must be valid.
    // In development, self-signed or missing certs are accepted for convenience.
    trustServerCertificate: process.env.NODE_ENV !== 'production',
    ...(instanceName ? { instanceName } : {}),
    ...(trustedConnection ? { trustedConnection: true } : {}),
  },
  pool: {
    max: parseInt(process.env.MSSQL_POOL_MAX || '10', 10),
    min: 0,
    idleTimeoutMillis: 30000,
  },
};

// Port is only added for default instances. Named instances resolve their port
// dynamically through SQL Server Browser, so adding a port would break the lookup.
if (!instanceName && process.env.MSSQL_PORT) {
  config.port = parseInt(process.env.MSSQL_PORT, 10);
}

let pool = null;
const isConfigured = hasMssql && !!(
  process.env.MSSQL_SERVER ||
  process.env.MSSQL_DATABASE ||
  process.env.MSSQL_USER ||
  trustedConnection
);

async function connect() {
  if (!hasMssql) {
    throw new Error('mssql package not installed');
  }
  if (pool) return pool;
  try {
    pool = await mssql.connect(config);
    return pool;
  } catch (err) {
    pool = null;
    throw err;
  }
}

module.exports = {
  mssql,
  config,
  connect,
  getPool: () => pool,
  isConfigured,
  _hasMssql: hasMssql,
};
