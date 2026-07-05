/**
 * Unit tests — stripeService.buildSubscriptionStatus (AUDIT-COLATERAL-01)
 *
 * Bug: in memory mode, subscriptionMemory stores fields as `customerId` /
 * `subscriptionId` (see persistCustomerId and handleCheckoutCompleted), but
 * buildSubscriptionStatus only read `stripeCustomerId` / `stripeSubscriptionId`
 * (the DB column names). Result: getSubscriptionStatus() always reported
 * customerId: null, subscriptionId: null, isActive: false in memory mode,
 * even when that data existed.
 *
 * This file calls stripeService directly (no HTTP/buildApp) since the bug is
 * pure field-mapping logic — same "invoke the service directly" pattern
 * billing.test.js already uses for checkUsageLimits.
 *
 * Run: node --test test/stripe_service.test.js
 */

const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const { v4: uuidv4 } = require('uuid');

const db = require('../src/db/sqlServer');
const stripeService = require('../src/services/stripeService');

const originalStripeSecretKey = process.env.STRIPE_SECRET_KEY;
const originalDbIsConfigured  = db.isConfigured;
const originalDbConnect       = db.connect;

before(() => {
  // getSubscriptionStatus() short-circuits to { error: 'Stripe not configured' }
  // when STRIPE_SECRET_KEY is absent, before it ever reaches buildSubscriptionStatus.
  process.env.STRIPE_SECRET_KEY = 'sk_test_stripe_service_fake';
});

after(() => {
  if (originalStripeSecretKey === undefined) {
    delete process.env.STRIPE_SECRET_KEY;
  } else {
    process.env.STRIPE_SECRET_KEY = originalStripeSecretKey;
  }
  db.isConfigured = originalDbIsConfigured;
  db.connect      = originalDbConnect;
});

// ---------------------------------------------------------------------------
// Memory path — reproduces AUDIT-COLATERAL-01 and confirms the fix
// ---------------------------------------------------------------------------

describe('getSubscriptionStatus — memory fallback (db.isConfigured = false)', () => {
  test('devuelve customerId/subscriptionId/isActive correctos con datos guardados en memoria', async () => {
    db.isConfigured = false;

    const tenantId       = `tenant-mem-${uuidv4()}`;
    const customerId     = 'cus_test123';
    const subscriptionId = 'sub_test456';

    // Mirrors what getOrCreateCustomer/persistCustomerId and
    // handleWebhookEvent/handleCheckoutCompleted write to subscriptionMemory,
    // without needing network calls to the real Stripe SDK.
    await stripeService._test.persistCustomerId(tenantId, customerId);
    await stripeService._test.handleCheckoutCompleted({
      metadata:     { tenantId, plan: 'pro' },
      subscription: subscriptionId,
    });

    const status = await stripeService.getSubscriptionStatus(tenantId);

    assert.deepEqual(status, {
      plan: 'pro',
      customerId,
      subscriptionId,
      isActive: true,
    });
  });

  test('devuelve valores por defecto cuando el tenant no tiene datos en memoria', async () => {
    db.isConfigured = false;

    const status = await stripeService.getSubscriptionStatus(`tenant-empty-${uuidv4()}`);

    assert.deepEqual(status, {
      plan: 'trial',
      customerId: null,
      subscriptionId: null,
      isActive: false,
    });
  });
});

// ---------------------------------------------------------------------------
// DB path — must behave exactly as before the fix (no regression)
// ---------------------------------------------------------------------------

function makeMockPoolWithRow(row) {
  return {
    request() {
      return {
        input() { return this; },
        async query() { return { recordset: [row] }; },
      };
    },
  };
}

describe('getSubscriptionStatus — DB path (mock pool)', () => {
  test('lee stripeCustomerId/stripeSubscriptionId del row de DB sin cambios', async () => {
    const row = {
      plan:                 'business',
      stripeCustomerId:     'cus_db_001',
      stripeSubscriptionId: 'sub_db_001',
    };
    db.isConfigured = true;
    db.connect = async () => makeMockPoolWithRow(row);

    const status = await stripeService.getSubscriptionStatus('tenant-db-path');

    assert.deepEqual(status, {
      plan: 'business',
      customerId: 'cus_db_001',
      subscriptionId: 'sub_db_001',
      isActive: true,
    });
  });

  test('row de DB sin suscripción activa -> isActive false', async () => {
    const row = { plan: 'free', stripeCustomerId: 'cus_db_002', stripeSubscriptionId: null };
    db.isConfigured = true;
    db.connect = async () => makeMockPoolWithRow(row);

    const status = await stripeService.getSubscriptionStatus('tenant-db-path-2');

    assert.equal(status.isActive, false);
    assert.equal(status.subscriptionId, null);
  });
});
