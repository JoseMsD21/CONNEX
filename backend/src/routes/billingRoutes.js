/**
 * billingRoutes.js — Routes for billing and subscription endpoints.
 *
 * Protected routes (Stripe checkout + subscription + Wompi link) require
 * auth + resolveTenant so request.tenantId is always populated before the
 * controller reads it.
 *
 * Webhook routes (Stripe + Wompi) are intentionally PUBLIC — they receive
 * events from external services that cannot authenticate with a session cookie.
 * Signature verification happens inside the service layer instead.
 *
 * Raw body parser:
 *   Stripe requires the raw body Buffer to verify the webhook signature.
 *   We add a custom content-type parser for the webhook route so Fastify
 *   stores the raw bytes in request.rawBody instead of parsing them as JSON.
 *   This parser is scoped to this plugin instance only and does not affect
 *   any other route.
 */

'use strict';

const billingController = require('../controllers/billingController');
const auth          = require('../middleware/auth');
const resolveTenant = require('../middleware/resolveTenant');

module.exports = async (fastify) => {

  // ---------------------------------------------------------------------------
  // Raw body parser — required for Stripe and Wompi webhook signature verification.
  // Fastify 5.x: addContentTypeParser can be called inside a plugin to scope it
  // to that plugin only (does not affect other routes).
  // ---------------------------------------------------------------------------
  fastify.addContentTypeParser(
    'application/json',
    { parseAs: 'buffer' },
    (req, body, done) => {
      try {
        req.rawBody = body.toString('utf8');
        done(null, JSON.parse(req.rawBody));
      } catch (err) {
        done(err);
      }
    },
  );

  // ---------------------------------------------------------------------------
  // Trial
  // ---------------------------------------------------------------------------

  fastify.get(
    '/trial-status',
    { preHandler: [auth, resolveTenant] },
    billingController.getTrialStatus,
  );

  // ---------------------------------------------------------------------------
  // Stripe
  // ---------------------------------------------------------------------------

  const checkoutSchema = {
    body: {
      type: 'object',
      required: ['plan', 'successUrl', 'cancelUrl'],
      additionalProperties: false,
      properties: {
        plan:       { type: 'string', maxLength: 30 },
        successUrl: { type: 'string', maxLength: 500 },
        cancelUrl:  { type: 'string', maxLength: 500 },
      },
    },
  };

  /**
   * POST /api/billing/checkout
   * Creates a Stripe Checkout session and returns the hosted payment page URL.
   * Body: { plan, successUrl, cancelUrl }
   */
  fastify.post(
    '/checkout',
    { preHandler: [auth, resolveTenant], schema: checkoutSchema },
    billingController.createCheckoutSession,
  );

  /**
   * GET /api/billing/subscription
   * Returns the current Stripe subscription state for the authenticated tenant.
   */
  fastify.get(
    '/subscription',
    { preHandler: [auth, resolveTenant] },
    billingController.getSubscriptionStatus,
  );

  /**
   * POST /api/billing/webhook
   * Public — receives Stripe webhook events.
   * Stripe-Signature header is verified inside stripeService.handleWebhookEvent().
   * High rate limit: Stripe may send bursts of events during payment processing.
   */
  fastify.post(
    '/webhook',
    { config: { rateLimit: { max: 1000, timeWindow: '1 minute' } } },
    billingController.stripeWebhook,
  );

  // ---------------------------------------------------------------------------
  // Wompi
  // ---------------------------------------------------------------------------

  const wompiLinkSchema = {
    body: {
      type: 'object',
      required: ['plan', 'amountInCents'],
      additionalProperties: false,
      properties: {
        plan:          { type: 'string', maxLength: 30 },
        amountInCents: { type: 'number', minimum: 1 },
        currency:      { type: 'string', maxLength: 10 },
      },
    },
  };

  /**
   * POST /api/billing/wompi/link
   * Creates a Wompi payment link and returns the URL + reference.
   * Body: { plan, amountInCents, currency }
   */
  fastify.post(
    '/wompi/link',
    { preHandler: [auth, resolveTenant], schema: wompiLinkSchema },
    billingController.createWompiLink,
  );

  /**
   * POST /api/billing/wompi/webhook
   * Public — receives Wompi webhook events (transaction.updated).
   * X-Event-Checksum header is verified inside wompiService.handleWebhookEvent().
   * High rate limit: Wompi may send multiple events per transaction.
   */
  fastify.post(
    '/wompi/webhook',
    { config: { rateLimit: { max: 1000, timeWindow: '1 minute' } } },
    billingController.wompiWebhook,
  );

  // ---------------------------------------------------------------------------
  // Plans portal (BILLING-PAGOS-03)
  // ---------------------------------------------------------------------------

  /**
   * GET /api/billing/plans
   * Returns the full plan catalogue and the current plan key for the tenant.
   */
  fastify.get(
    '/plans',
    { preHandler: [auth, resolveTenant] },
    billingController.getPlans,
  );

  /**
   * POST /api/billing/cancel
   * Cancels the active Stripe subscription for the authenticated tenant.
   */
  fastify.post(
    '/cancel',
    { preHandler: [auth, resolveTenant] },
    billingController.cancelSubscription,
  );
};
