/**
 * wompiService.js — Wompi payment gateway integration for CONNEX.
 *
 * Wompi is the primary payment gateway for Colombian tenants (COP).
 * All functions use Node's native fetch (Node 18+) — no external HTTP client required.
 * Degrades gracefully when WOMPI_PRIVATE_KEY is not configured.
 *
 * Dual DB/memory pattern: payment state is persisted to dbo.tenants when SQL Server
 * is available; falls back to an in-memory Map otherwise.
 */

'use strict';

const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const db     = require('../db/sqlServer');

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const WOMPI_SANDBOX_BASE_URL    = 'https://sandbox.wompi.co/v1';
const WOMPI_PRODUCTION_BASE_URL = 'https://production.wompi.co/v1';

const getBaseUrl = () =>
  process.env.WOMPI_ENV === 'production'
    ? WOMPI_PRODUCTION_BASE_URL
    : WOMPI_SANDBOX_BASE_URL;

// In-memory fallback: tenantId → { plan, reference, transactionId }
const wompiMemory = new Map();

// ---------------------------------------------------------------------------
// Private helpers
// ---------------------------------------------------------------------------

const isWompiConfigured = () => Boolean(process.env.WOMPI_PRIVATE_KEY);

const buildNotConfiguredResponse = () => ({ error: 'Wompi not configured' });

/** Performs an authenticated request to the Wompi API. */
const wompiRequest = async (path, method, body) => {
  const url      = `${getBaseUrl()}${path}`;
  const headers  = {
    'Authorization': `Bearer ${process.env.WOMPI_PRIVATE_KEY}`,
    'Content-Type': 'application/json',
  };
  const response = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await response.json();
  if (!response.ok) {
    const errMsg = json?.error?.messages?.join(', ') || response.statusText;
    throw new Error(`Wompi API error ${response.status}: ${errMsg}`);
  }
  return json;
};

// ---------------------------------------------------------------------------
// DB helpers
// ---------------------------------------------------------------------------

const persistWompiDataToDb = async (pool, tenantId, fields) => {
  const setClauses = [];
  const request    = pool.request().input('tenantId', db.mssql.NVarChar(50), tenantId);

  if (fields.wompiReference !== undefined) {
    setClauses.push('wompiReference = @wompiReference');
    request.input('wompiReference', db.mssql.NVarChar(200), fields.wompiReference);
  }
  if (fields.wompiTransactionId !== undefined) {
    setClauses.push('wompiTransactionId = @wompiTransactionId');
    request.input('wompiTransactionId', db.mssql.NVarChar(200), fields.wompiTransactionId);
  }
  if (fields.plan !== undefined) {
    setClauses.push('[plan] = @plan');
    request.input('plan', db.mssql.NVarChar(50), fields.plan);
  }

  if (setClauses.length === 0) return;

  await request.query(`
    UPDATE dbo.tenants
    SET ${setClauses.join(', ')}
    WHERE id = @tenantId
  `);
};

const fetchTenantByWompiReference = async (pool, reference) => {
  const result = await pool.request()
    .input('reference', db.mssql.NVarChar(200), reference)
    .query(`
      SELECT id, [plan], wompiReference, wompiTransactionId
      FROM dbo.tenants
      WHERE wompiReference = @reference
    `);
  return result.recordset[0] || null;
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Creates a Wompi payment link for the given tenant.
 * amount must be in COP cents (e.g. 50000 COP = 5000000 centavos).
 * Returns { url, reference } on success or { error } on failure.
 */
async function createPaymentLink(tenantId, email, amountInCents, currency, plan) {
  if (!isWompiConfigured()) {
    console.warn('wompiService: WOMPI_PRIVATE_KEY not configured — Wompi is disabled');
    return buildNotConfiguredResponse();
  }

  // Generate a unique reference tied to the tenant and plan
  const reference = `CONNEX-${tenantId.slice(0, 8)}-${plan}-${Date.now()}`;

  const linkPayload = {
    name:     `CONNEX ${plan} plan`,
    description: `Suscripción plan ${plan} para tenant ${tenantId}`,
    single_use: true,
    collect_shipping: false,
    currency,
    amount_in_cents: amountInCents,
    redirect_url: process.env.APP_URL ? `${process.env.APP_URL}/billing/success` : undefined,
    customer_data: {
      customer_user_legal_id_type: 'CC',
      customer_email: email,
    },
    payment_method_config: {
      card: { enabled: true },
      nequi: { enabled: true },
      bancolombia_transfer: { enabled: true },
      pse: { enabled: true },
    },
  };

  const data = await wompiRequest('/payment_links', 'POST', linkPayload);
  const url  = data?.data?.url || data?.url;

  if (!url) throw new Error('Wompi did not return a payment link URL');

  await persistWompiReference(tenantId, reference, plan);
  return { url, reference };
}

const persistWompiReference = async (tenantId, reference, plan) => {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await persistWompiDataToDb(pool, tenantId, { wompiReference: reference, plan });
      return;
    } catch (err) {
      console.warn('wompiService.persistWompiReference: DB write failed, using memory:', err.message);
    }
  }
  const existing = wompiMemory.get(tenantId) || {};
  wompiMemory.set(tenantId, { ...existing, reference, plan });
};

/**
 * Verifies the HMAC-SHA256 signature of a Wompi webhook event.
 * signature is the value from the X-Event-Checksum header.
 * body must be the raw JSON string (not parsed).
 * Returns true if valid, false otherwise.
 */
function verifyWebhookSignature(body, signature) {
  const secret = process.env.WOMPI_EVENTS_SECRET;
  if (!secret) {
    console.warn('wompiService: WOMPI_EVENTS_SECRET not set — skipping signature verification');
    return false;
  }
  const expectedBuf  = Buffer.from(
    crypto.createHmac('sha256', secret).update(body).digest('hex'),
  );
  const signatureBuf = Buffer.from(signature);
  // timingSafeEqual requires equal-length buffers — different lengths mean no match
  if (expectedBuf.length !== signatureBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, signatureBuf);
}

/**
 * Processes a Wompi webhook event.
 * Handles transaction.updated events with status APPROVED, updating the tenant plan.
 * Returns { received: true } on success or { error } on failure.
 */
async function handleWebhookEvent(body, signature) {
  if (!isWompiConfigured()) {
    console.warn('wompiService: WOMPI_PRIVATE_KEY not configured — Wompi is disabled');
    return buildNotConfiguredResponse();
  }

  const rawBody = typeof body === 'string' ? body : JSON.stringify(body);
  if (signature && !verifyWebhookSignature(rawBody, signature)) {
    console.error('wompiService.handleWebhookEvent: signature verification failed');
    return { error: 'Webhook signature invalid' };
  }

  let event;
  try {
    event = typeof body === 'string' ? JSON.parse(body) : body;
  } catch (err) {
    console.error('wompiService.handleWebhookEvent: malformed JSON payload:', err.message);
    return { error: `Malformed webhook payload: ${err.message}` };
  }

  if (event?.event === 'transaction.updated' && event?.data?.transaction?.status === 'APPROVED') {
    await handleTransactionApproved(event.data.transaction);
  }

  return { received: true, event: event?.event };
}

const handleTransactionApproved = async (transaction) => {
  const reference     = transaction?.reference;
  const transactionId = transaction?.id;

  if (!reference) {
    console.warn('wompiService.handleTransactionApproved: missing reference in transaction');
    return;
  }

  if (db.isConfigured) {
    try {
      const pool   = await db.connect();
      // Read-only lookup — runs outside the transaction, no write to roll back.
      const tenant = await fetchTenantByWompiReference(pool, reference);
      if (!tenant) {
        console.warn(`wompiService: no tenant found for reference ${reference}`);
        return;
      }

      // AUDIT-CRIT-03: wrap the wompiTransactionId UPDATE and the billing_events
      // INSERT in a single transaction so a partial failure never leaves the
      // approved payment recorded on the tenant without an auditable
      // payment_approved event (or vice versa).
      const tx = pool.transaction();
      await tx.begin();
      try {
        await persistWompiDataToDb(tx, tenant.id, { wompiTransactionId: transactionId });
        await tx.request()
          .input('id', db.mssql.NVarChar(50), uuidv4())
          .input('tenantId', db.mssql.NVarChar(50), tenant.id)
          .input('eventType', db.mssql.NVarChar(50), 'payment_approved')
          .input('metadata', db.mssql.NVarChar(db.mssql.MAX), JSON.stringify({ provider: 'wompi', plan: tenant.plan, transactionId, reference }))
          .query(`
            INSERT INTO dbo.billing_events (id, tenantId, eventType, metadata)
            VALUES (@id, @tenantId, @eventType, @metadata)
          `);
        await tx.commit();
      } catch (txErr) {
        try { await tx.rollback(); } catch (_) { /* already rolled back */ }
        throw txErr;
      }
      return;
    } catch (err) {
      console.warn('wompiService.handleTransactionApproved: DB write failed, using memory:', err.message);
    }
  }

  // billing_events is DB-only by design (same precedent as checkUsageLimits.js,
  // which explicitly skips billing audit events in memory mode) — the in-memory
  // fallback below only preserves transactionId, not the payment_approved audit trail.
  for (const [tenantId, entry] of wompiMemory.entries()) {
    if (entry.reference === reference) {
      wompiMemory.set(tenantId, { ...entry, transactionId });
      break;
    }
  }
};

/**
 * Queries the status of a Wompi transaction by its ID.
 * Returns the raw Wompi transaction object or { error } on failure.
 */
async function getTransactionStatus(transactionId) {
  if (!isWompiConfigured()) {
    console.warn('wompiService: WOMPI_PRIVATE_KEY not configured — Wompi is disabled');
    return buildNotConfiguredResponse();
  }

  const data = await wompiRequest(`/transactions/${transactionId}`, 'GET');
  return data?.data || data;
}

module.exports = {
  createPaymentLink,
  verifyWebhookSignature,
  handleWebhookEvent,
  getTransactionStatus,
};
