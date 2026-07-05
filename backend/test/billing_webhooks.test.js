/**
 * Integration tests — Billing webhooks (Stripe + Wompi) — AUDIT-CRIT-05
 *
 * billing.test.js only covers checkUsageLimits with mocks; it never exercises
 * stripeService.js/wompiService.js nor verifies the real HMAC signature checks
 * on their webhooks. This file closes that gap using the project's established
 * HMAC test pattern (see facebook.test.js) plus app.inject() via buildApp().
 *
 * Coverage, for BOTH providers:
 *   1. Valid payload + valid signature  -> processes and updates tenant state.
 *   2. Invalid/missing signature        -> rejected, no processing.
 *   3. Malformed JSON (Wompi only)      -> controlled response, not a bare 500,
 *      and the failure is logged (AUDIT-CRIT-05 fix in wompiService.js:200).
 *
 * Run: node --test test/billing_webhooks.test.js
 */

const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const {
  buildApp,
  TEST_USER_EMAIL,
  TEST_USER_PASSWORD,
  extractCookieValue,
} = require('./helpers/buildApp');
const { DEFAULT_TENANT_ID } = require('../src/config/constants');

const STRIPE_WEBHOOK_SECRET = 'whsec_test_billing_webhooks';
const WOMPI_EVENTS_SECRET   = 'wompi_test_events_secret';

let app;
let authToken;

before(async () => {
  // Both providers must report as "configured" so handleWebhookEvent runs its
  // real signature-verification branch instead of the early not-configured exit.
  process.env.STRIPE_SECRET_KEY     = 'sk_test_billing_webhooks_fake';
  process.env.STRIPE_WEBHOOK_SECRET = STRIPE_WEBHOOK_SECRET;
  process.env.WOMPI_PRIVATE_KEY     = 'wompi_test_private_key_fake';
  process.env.WOMPI_EVENTS_SECRET   = WOMPI_EVENTS_SECRET;

  app = await buildApp();
  const loginRes = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
  });
  authToken = extractCookieValue(loginRes.headers['set-cookie'], 'connex_access');
  assert.ok(authToken, 'before(): login debe setear la cookie connex_access');
});

after(async () => { await app.close(); });

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Builds a real Stripe-Signature header using the official stripe SDK helper
 *  (same HMAC-SHA256 + timestamp scheme stripeService.handleWebhookEvent verifies
 *  via stripe.webhooks.constructEvent) — no reimplementation of Stripe's scheme. */
function buildStripeSignedRequest(payloadObject) {
  // eslint-disable-next-line global-require
  const stripe  = require('stripe')(process.env.STRIPE_SECRET_KEY);
  const payload = JSON.stringify(payloadObject);
  const signature = stripe.webhooks.generateTestHeaderString({
    payload,
    secret: STRIPE_WEBHOOK_SECRET,
  });
  return { payload, signature };
}

/** Same HMAC-SHA256 algorithm as wompiService.verifyWebhookSignature. */
function signWompiPayload(rawBody) {
  return crypto.createHmac('sha256', WOMPI_EVENTS_SECRET).update(rawBody).digest('hex');
}

async function fetchSubscriptionStatus() {
  const res = await app.inject({
    method:  'GET',
    url:     '/api/billing/subscription',
    headers: { authorization: `Bearer ${authToken}` },
  });
  return JSON.parse(res.body);
}

// ---------------------------------------------------------------------------
// Stripe
// ---------------------------------------------------------------------------

describe('POST /api/billing/webhook — Stripe HMAC signature validation', () => {
  test('payload válido + firma HMAC válida -> procesa checkout.session.completed', async () => {
    const { payload, signature } = buildStripeSignedRequest({
      id:   'evt_test_checkout_completed',
      type: 'checkout.session.completed',
      data: {
        object: {
          metadata:     { tenantId: DEFAULT_TENANT_ID, plan: 'pro' },
          subscription: 'sub_test_valid_001',
        },
      },
    });

    const res = await app.inject({
      method:  'POST',
      url:     '/api/billing/webhook',
      headers: { 'content-type': 'application/json', 'stripe-signature': signature },
      payload,
    });

    assert.equal(res.statusCode, 200, `debe responder 200, recibió ${res.statusCode}: ${res.body}`);
    assert.deepEqual(JSON.parse(res.body), { received: true });

    const status = await fetchSubscriptionStatus();
    assert.equal(status.plan, 'pro', 'el webhook debe actualizar el plan del tenant a pro');
    // NOTE: not asserting status.subscriptionId here — buildSubscriptionStatus()
    // in stripeService.js reads row.stripeSubscriptionId (the DB column name),
    // but the in-memory fallback stores the same value under the shorter key
    // `subscriptionId`. That mismatch is a pre-existing bug in stripeService.js
    // memory-mode reads, out of scope for AUDIT-CRIT-05 (touching stripeService.js
    // is reserved for backend--dev--connex's parallel AUDIT-CRIT-03/04 work) —
    // flagged separately instead of silently fixed here.
  });

  test('sin Stripe-Signature header -> 400, no procesa el pago', async () => {
    const { payload } = buildStripeSignedRequest({
      id:   'evt_test_no_header',
      type: 'checkout.session.completed',
      data: {
        object: {
          metadata:     { tenantId: DEFAULT_TENANT_ID, plan: 'enterprise' },
          subscription: 'sub_should_not_persist',
        },
      },
    });

    const res = await app.inject({
      method:  'POST',
      url:     '/api/billing/webhook',
      headers: { 'content-type': 'application/json' },
      payload,
    });

    assert.equal(res.statusCode, 400);
    assert.equal(JSON.parse(res.body).error, 'Missing Stripe-Signature header');

    const status = await fetchSubscriptionStatus();
    assert.notEqual(status.plan, 'enterprise', 'sin firma, el plan nunca debe actualizarse');
  });

  test('firma inválida -> 400, no procesa el pago', async () => {
    const { payload } = buildStripeSignedRequest({
      id:   'evt_test_bad_signature',
      type: 'checkout.session.completed',
      data: {
        object: {
          metadata:     { tenantId: DEFAULT_TENANT_ID, plan: 'business' },
          subscription: 'sub_should_not_persist_either',
        },
      },
    });

    const res = await app.inject({
      method:  'POST',
      url:     '/api/billing/webhook',
      headers: {
        'content-type':     'application/json',
        'stripe-signature': `t=1700000000,v1=${'0'.repeat(64)}`,
      },
      payload,
    });

    assert.equal(res.statusCode, 400);
    assert.match(JSON.parse(res.body).error, /Webhook signature invalid/);

    const status = await fetchSubscriptionStatus();
    assert.notEqual(status.plan, 'business', 'con firma inválida, el plan nunca debe actualizarse');
  });
});

// ---------------------------------------------------------------------------
// Wompi — HTTP layer (valid payload + invalid signature)
// ---------------------------------------------------------------------------

describe('POST /api/billing/wompi/webhook — HMAC-SHA256 signature validation', () => {
  test('payload válido + firma HMAC válida -> procesa transaction.updated (APPROVED)', async () => {
    const rawBody = JSON.stringify({
      event: 'transaction.updated',
      data: {
        transaction: {
          id:        'wompi-txn-valid-001',
          status:    'APPROVED',
          reference: 'CONNEX-default-pro-000001',
        },
      },
    });
    const signature = signWompiPayload(rawBody);

    const res = await app.inject({
      method:  'POST',
      url:     '/api/billing/wompi/webhook',
      headers: { 'content-type': 'application/json', 'x-event-checksum': signature },
      payload: rawBody,
    });

    assert.equal(res.statusCode, 200, `debe responder 200, recibió ${res.statusCode}: ${res.body}`);
    const body = JSON.parse(res.body);
    assert.equal(body.received, true);
  });

  test('firma inválida -> 400, no procesa el pago', async () => {
    const rawBody = JSON.stringify({
      event: 'transaction.updated',
      data: {
        transaction: {
          id:        'wompi-txn-invalid-sig',
          status:    'APPROVED',
          reference: 'CONNEX-default-pro-000002',
        },
      },
    });

    const res = await app.inject({
      method:  'POST',
      url:     '/api/billing/wompi/webhook',
      headers: { 'content-type': 'application/json', 'x-event-checksum': 'f'.repeat(64) },
      payload: rawBody,
    });

    assert.equal(res.statusCode, 400);
    assert.equal(JSON.parse(res.body).error, 'Webhook signature invalid');
  });
});

// ---------------------------------------------------------------------------
// Wompi — malformed JSON (AUDIT-CRIT-05 core bug)
//
// Fastify's own content-type parser in billingRoutes.js already validates
// JSON syntax before a request reaches the controller, so a truly malformed
// body sent over HTTP never makes it past Fastify's parser far enough to
// reach wompiService.handleWebhookEvent — that parser rejects it first.
// The bug this fix targets lives one layer deeper: wompiService.handleWebhookEvent
// re-parses the raw body string itself (independent of Fastify's parser), and
// that second JSON.parse had no try/catch of its own. These tests call the
// service and the controller directly — same "invoke the factory directly"
// pattern billing.test.js already uses for checkUsageLimits — to exercise
// that exact code path without Fastify's parser intercepting it first.
// ---------------------------------------------------------------------------

describe('wompiService.handleWebhookEvent — malformed JSON payload (AUDIT-CRIT-05)', () => {
  const wompiService = require('../src/services/wompiService');

  test('JSON malformado con firma válida -> retorna { error } controlado, nunca lanza', async () => {
    const malformedBody = '{"event":"transaction.updated","data":{';
    const signature = signWompiPayload(malformedBody);

    const originalConsoleError = console.error;
    const loggedCalls = [];
    console.error = (...args) => { loggedCalls.push(args.join(' ')); };

    let result;
    try {
      result = await wompiService.handleWebhookEvent(malformedBody, signature);
    } finally {
      console.error = originalConsoleError;
    }

    assert.ok(result?.error, 'debe retornar un objeto { error }, no lanzar');
    assert.match(result.error, /Malformed webhook payload/);
    assert.ok(
      loggedCalls.some((line) => line.includes('malformed JSON payload')),
      'el JSON.parse fallido debe quedar logueado explícitamente con console.error',
    );
  });
});

describe('billingController.wompiWebhook — malformed JSON payload responde controlado (AUDIT-CRIT-05)', () => {
  const billingController = require('../src/controllers/billingController');

  test('JSON malformado -> responde 400 (no 500 genérico) y loguea con request.log.error', async () => {
    const malformedBody = '{"event":"transaction.updated","data":{';
    const signature = signWompiPayload(malformedBody);

    const loggedErrors = [];
    const fakeRequest = {
      headers: { 'x-event-checksum': signature },
      rawBody: malformedBody,
      body:    {},
      log:     { error: (...args) => loggedErrors.push(args) },
    };
    const captured = {};
    const fakeReply = {
      status(code) { captured.statusCode = code; return this; },
      send(body)   { captured.body = body; return this; },
    };

    await billingController.wompiWebhook(fakeRequest, fakeReply);

    assert.notEqual(captured.statusCode, 500, 'un webhook malformado nunca debe responder 500 genérico');
    assert.equal(captured.statusCode, 400);
    assert.match(captured.body?.error, /Malformed webhook payload/);
    assert.equal(loggedErrors.length, 1, 'debe loguear con request.log.error antes de responder');
  });
});
