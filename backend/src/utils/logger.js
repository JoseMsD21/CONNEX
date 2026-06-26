// Structured logger with Axiom ingestion support.
// When AXIOM_TOKEN is defined, each log entry is also sent to Axiom as a
// fire-and-forget POST request. If AXIOM_TOKEN is absent the module behaves
// as a pure structured-JSON console logger — no errors, no external calls.
//
// Usage:
//   const logger = require('./utils/logger');
//   logger.info('request', { method: 'GET', url: '/api/health', statusCode: 200 });
//   logger.warn('redis unavailable', { fallback: 'in-memory' });
//   logger.error('db query failed', { query: 'SELECT...', err: err.message });

const AXIOM_TOKEN = process.env.AXIOM_TOKEN;
const AXIOM_DATASET = process.env.AXIOM_DATASET || 'connex-logs';
const AXIOM_INGEST_URL = `https://api.axiom.co/v1/datasets/${AXIOM_DATASET}/ingest`;

// Sends a batch of log entries to Axiom.
// Fire-and-forget: errors are swallowed so logging never crashes the app.
const sendToAxiom = async (entries) => {
  if (!AXIOM_TOKEN) return;
  try {
    await fetch(AXIOM_INGEST_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${AXIOM_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(entries),
    });
  } catch (_err) {
    // Intentionally silent — logging must never crash or block the application.
  }
};

// Builds a structured log entry and writes it to stdout + Axiom.
const log = (level, message, data = {}) => {
  const entry = {
    _time: new Date().toISOString(),
    level,
    message,
    ...data,
  };

  // Write to stdout as structured JSON so Docker log drivers, Railway, and
  // any log aggregator can parse the output without a custom parser.
  if (level === 'error') {
    console.error(JSON.stringify(entry));
  } else {
    console.log(JSON.stringify(entry));
  }

  // Non-blocking remote ingestion — intentionally not awaited.
  sendToAxiom([entry]);
};

module.exports = {
  info:  (message, data) => log('info',  message, data),
  warn:  (message, data) => log('warn',  message, data),
  error: (message, data) => log('error', message, data),
};
