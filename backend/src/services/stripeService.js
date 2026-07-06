/**
 * stripeService.js — Stripe billing integration for CONNEX.
 *
 * Handles Stripe Checkout sessions, webhook event processing, and
 * subscription status queries. All functions degrade gracefully when
 * STRIPE_SECRET_KEY is not configured (no errors thrown to callers).
 *
 * Dual DB/memory pattern: subscription state is persisted to dbo.tenants
 * when SQL Server is available; falls back to an in-memory Map otherwise.
 */

'use strict';

const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');

// Map plan name → Stripe Price ID from environment variables.
// Keys must match the plan keys in AI_DEFAULTS_BY_PLAN (constants.js).
const PLAN_TO_PRICE = {
  free:       process.env.STRIPE_PRICE_FREE,
  pro:        process.env.STRIPE_PRICE_PRO,
  business:   process.env.STRIPE_PRICE_BUSINESS,
  enterprise: process.env.STRIPE_PRICE_ENTERPRISE,
};

const VALID_PLANS = new Set(Object.keys(PLAN_TO_PRICE));

// In-memory fallback: tenantId → { plan, customerId, subscriptionId }
const subscriptionMemory = new Map();

// ---------------------------------------------------------------------------
// Private helpers
// ---------------------------------------------------------------------------

/**
 * Returns a configured Stripe client or null when the secret key is absent.
 * Lazy singleton — the require() call is deferred so the server boots without
 * STRIPE_SECRET_KEY and degrades to no-op mode.
 */
const getStripeClient = () => {
  if (!process.env.STRIPE_SECRET_KEY) {
    console.warn('stripeService: STRIPE_SECRET_KEY not configured — Stripe is disabled');
    return null;
  }
  // eslint-disable-next-line global-require
  return require('stripe')(process.env.STRIPE_SECRET_KEY);
};

const buildNotConfiguredResponse = () => ({ error: 'Stripe not configured' });

const isStripeConfigured = () => Boolean(process.env.STRIPE_SECRET_KEY);

// ---------------------------------------------------------------------------
// DB helpers
// ---------------------------------------------------------------------------

const fetchTenantStripeRowFromDb = async (pool, tenantId) => {
  const result = await pool.request()
    .input('tenantId', db.mssql.NVarChar(50), tenantId)
    .query(`
      SELECT [plan], stripeCustomerId, stripeSubscriptionId
      FROM dbo.tenants
      WHERE id = @tenantId
    `);
  return result.recordset[0] || null;
};

const fetchTenantEmailFromDb = async (pool, tenantId) => {
  const result = await pool.request()
    .input('tenantId', db.mssql.NVarChar(50), tenantId)
    .query(`
      SELECT TOP 1 u.email
      FROM dbo.tenant_members tm
      JOIN dbo.users u ON u.id = tm.userId
      WHERE tm.tenantId = @tenantId AND tm.role = 'owner' AND tm.isActive = 1
    `);
  return result.recordset[0]?.email || null;
};

const persistStripeDataToDb = async (pool, tenantId, fields) => {
  const setClauses = [];
  const request = pool.request().input('tenantId', db.mssql.NVarChar(50), tenantId);

  if (fields.customerId !== undefined) {
    setClauses.push('stripeCustomerId = @customerId');
    request.input('customerId', db.mssql.NVarChar(200), fields.customerId);
  }
  if (fields.subscriptionId !== undefined) {
    setClauses.push('stripeSubscriptionId = @subscriptionId');
    request.input('subscriptionId', db.mssql.NVarChar(200), fields.subscriptionId);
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

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Returns an existing Stripe customer ID for the tenant or creates one.
 * The customerId is persisted to dbo.tenants for future lookups.
 */
async function getOrCreateCustomer(tenantId, email) {
  if (!isStripeConfigured()) return buildNotConfiguredResponse();

  const stripe = getStripeClient();

  // Try to fetch the existing customerId from DB first
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const row  = await fetchTenantStripeRowFromDb(pool, tenantId);
      if (row?.stripeCustomerId) return { customerId: row.stripeCustomerId };
    } catch (err) {
      console.warn('stripeService.getOrCreateCustomer: DB read failed:', err.message);
    }
  }

  const memEntry = subscriptionMemory.get(tenantId);
  if (memEntry?.customerId) return { customerId: memEntry.customerId };

  // No existing customer — create one in Stripe
  const customer = await stripe.customers.create({
    email,
    metadata: { tenantId },
  });

  await persistCustomerId(tenantId, customer.id);
  return { customerId: customer.id };
}

const persistCustomerId = async (tenantId, customerId) => {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await persistStripeDataToDb(pool, tenantId, { customerId });
      return;
    } catch (err) {
      console.warn('stripeService.persistCustomerId: DB write failed, using memory:', err.message);
    }
  }
  const existing = subscriptionMemory.get(tenantId) || {};
  subscriptionMemory.set(tenantId, { ...existing, customerId });
};

/**
 * Creates a Stripe Checkout session for upgrading to the given plan.
 * Returns { url } on success or { error } when Stripe is not configured
 * or the plan is not recognised.
 */
async function createCheckoutSession(tenantId, email, plan, successUrl, cancelUrl) {
  if (!isStripeConfigured()) return buildNotConfiguredResponse();
  if (!VALID_PLANS.has(plan)) return { error: `Unknown plan: ${plan}` };

  const priceId = PLAN_TO_PRICE[plan];
  if (!priceId) return { error: `No Stripe price configured for plan: ${plan}` };

  const stripe      = getStripeClient();
  const { customerId } = await getOrCreateCustomer(tenantId, email);

  const session = await stripe.checkout.sessions.create({
    mode:                'subscription',
    customer:            customerId,
    line_items:          [{ price: priceId, quantity: 1 }],
    success_url:         successUrl,
    cancel_url:          cancelUrl,
    metadata:            { tenantId, plan },
    subscription_data:   { metadata: { tenantId, plan } },
  });

  return { url: session.url, sessionId: session.id };
}

/**
 * Verifies the Stripe webhook signature and dispatches the event to
 * the appropriate handler. Currently handles checkout.session.completed.
 * Returns { received: true } on success or { error } on failure.
 */
async function handleWebhookEvent(rawBody, signature) {
  if (!isStripeConfigured()) return buildNotConfiguredResponse();

  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    console.warn('stripeService.handleWebhookEvent: STRIPE_WEBHOOK_SECRET not set — skipping signature verification');
    return { error: 'Webhook secret not configured' };
  }

  const stripe = getStripeClient();
  let event;

  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    console.error('stripeService.handleWebhookEvent: signature verification failed:', err.message);
    return { error: `Webhook signature invalid: ${err.message}` };
  }

  if (event.type === 'checkout.session.completed') {
    await handleCheckoutCompleted(event.data.object);
  }

  return { received: true, type: event.type };
}

const handleCheckoutCompleted = async (session) => {
  const tenantId       = session.metadata?.tenantId;
  const plan           = session.metadata?.plan;
  const subscriptionId = session.subscription;

  if (!tenantId || !plan) {
    console.warn('stripeService.handleCheckoutCompleted: missing tenantId or plan in session metadata');
    return;
  }

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      // AUDIT-CRIT-03: wrap the plan/subscription UPDATE and the billing_events
      // INSERT in a single transaction so a partial failure never leaves the
      // tenant upgraded without an auditable payment_approved record.
      const tx = pool.transaction();
      await tx.begin();
      try {
        await persistStripeDataToDb(tx, tenantId, { plan, subscriptionId });
        await tx.request()
          .input('id', db.mssql.NVarChar(50), uuidv4())
          .input('tenantId', db.mssql.NVarChar(50), tenantId)
          .input('eventType', db.mssql.NVarChar(50), 'payment_approved')
          .input('metadata', db.mssql.NVarChar(db.mssql.MAX), JSON.stringify({ provider: 'stripe', plan, subscriptionId }))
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
      console.warn('stripeService.handleCheckoutCompleted: DB write failed, using memory:', err.message);
    }
  }

  // billing_events is DB-only by design (same precedent as checkUsageLimits.js,
  // which explicitly skips billing audit events in memory mode) — the in-memory
  // fallback below only preserves plan/subscriptionId, not the payment_approved audit trail.
  const existing = subscriptionMemory.get(tenantId) || {};
  subscriptionMemory.set(tenantId, { ...existing, plan, subscriptionId });
};

/**
 * Returns the current Stripe subscription state for a tenant:
 * { plan, customerId, subscriptionId, isActive }.
 * Falls back to memory if DB is unavailable.
 */
async function getSubscriptionStatus(tenantId) {
  if (!isStripeConfigured()) return buildNotConfiguredResponse();

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const row  = await fetchTenantStripeRowFromDb(pool, tenantId);
      if (row) return buildSubscriptionStatus(row);
    } catch (err) {
      console.warn('stripeService.getSubscriptionStatus: DB failed, using memory:', err.message);
    }
  }

  const mem = subscriptionMemory.get(tenantId);
  return buildSubscriptionStatus(mem || {});
}

// Accepts both DB-shaped rows (stripeCustomerId/stripeSubscriptionId, from
// fetchTenantStripeRowFromDb) and memory-shaped rows (customerId/subscriptionId,
// from subscriptionMemory) — the two fallback paths persist under different
// field names and this is the single place that reconciles them.
const buildSubscriptionStatus = (row) => ({
  plan:           row.plan           || 'trial',
  customerId:     row.stripeCustomerId     || row.customerId     || null,
  subscriptionId: row.stripeSubscriptionId || row.subscriptionId || null,
  isActive:       Boolean(row.stripeSubscriptionId || row.subscriptionId),
});

/**
 * Cancels the active Stripe subscription for the tenant and downgrades the plan to 'free'.
 * Returns { cancelled: true, subscriptionId } on success or { error } when Stripe is
 * not configured or the tenant has no active subscription to cancel.
 */
async function cancelSubscription(tenantId) {
  if (!isStripeConfigured()) return buildNotConfiguredResponse();

  const subscriptionStatus = await getSubscriptionStatus(tenantId);
  if (!subscriptionStatus.subscriptionId) {
    return { error: 'No active subscription found for this tenant' };
  }

  const stripe = getStripeClient();
  const subscriptionId = subscriptionStatus.subscriptionId;

  await stripe.subscriptions.cancel(subscriptionId);
  await persistCancelledState(tenantId);

  return { cancelled: true, subscriptionId };
}

const persistCancelledState = async (tenantId) => {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await persistStripeDataToDb(pool, tenantId, { plan: 'free', subscriptionId: null });
      return;
    } catch (err) {
      console.warn('stripeService.persistCancelledState: DB write failed, using memory:', err.message);
    }
  }
  const existing = subscriptionMemory.get(tenantId) || {};
  subscriptionMemory.set(tenantId, { ...existing, plan: 'free', subscriptionId: null });
};

module.exports = {
  getOrCreateCustomer,
  createCheckoutSession,
  handleWebhookEvent,
  getSubscriptionStatus,
  cancelSubscription,
};

// Test-only: expose the internal memory-path writers so unit tests can drive
// the in-memory fallback (subscriptionMemory) directly, without mocking the
// Stripe SDK network calls that getOrCreateCustomer/handleWebhookEvent would
// otherwise require. Not used by any production code path.
module.exports._test = { persistCustomerId, handleCheckoutCompleted };
