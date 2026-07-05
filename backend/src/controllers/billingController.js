/**
 * billingController.js — HTTP handlers for billing-related endpoints.
 *
 * Exposes:
 *   GET  /api/billing/trial-status      — trial period state for the current tenant
 *   POST /api/billing/checkout           — create a Stripe Checkout session
 *   GET  /api/billing/subscription       — current Stripe subscription state
 *   POST /api/billing/webhook            — Stripe webhook (public, raw body required)
 *   POST /api/billing/wompi/link         — create a Wompi payment link
 *   POST /api/billing/wompi/webhook      — Wompi webhook (public)
 *   GET  /api/billing/plans              — available plans + current plan for the tenant
 *   POST /api/billing/cancel             — cancel the active Stripe subscription
 */

'use strict';

const { sendSuccess, sendError } = require('../utils/response');
const trialService  = require('../services/trialService');
const stripeService = require('../services/stripeService');
const wompiService  = require('../services/wompiService');
const plansService  = require('../services/plansService');

// ---------------------------------------------------------------------------
// Trial
// ---------------------------------------------------------------------------

/**
 * GET /api/billing/trial-status
 * Returns the trial period status for the authenticated user's active tenant.
 *
 * Response: { active, daysRemaining, expired, trialEndsAt }
 */
exports.getTrialStatus = async (request, reply) => {
  try {
    const tenantId = request.tenantId;
    const status   = await trialService.getTrialStatus(tenantId);
    return sendSuccess(reply, status, 200);
  } catch (error) {
    request.log.error({ err: error }, 'Failed to fetch trial status');
    return sendError(reply, error.message, 500);
  }
};

// ---------------------------------------------------------------------------
// Stripe
// ---------------------------------------------------------------------------

/**
 * POST /api/billing/checkout
 * Creates a Stripe Checkout session for the authenticated tenant.
 *
 * Body: { plan, successUrl, cancelUrl }
 * Response: { url, sessionId }
 *
 * curl -X POST http://localhost:4000/api/billing/checkout \
 *   --cookie "connex_access=TOKEN" \
 *   -H "Content-Type: application/json" \
 *   -d '{"plan":"pro","successUrl":"http://localhost:5173/billing/success","cancelUrl":"http://localhost:5173/billing"}'
 */
exports.createCheckoutSession = async (request, reply) => {
  try {
    const { plan, successUrl, cancelUrl } = request.body || {};
    if (!plan)       return sendError(reply, 'plan es requerido', 400);
    if (!successUrl) return sendError(reply, 'successUrl es requerido', 400);
    if (!cancelUrl)  return sendError(reply, 'cancelUrl es requerido', 400);

    const tenantId = request.tenantId;
    const email    = request.user?.email || '';

    const result = await stripeService.createCheckoutSession(
      tenantId, email, plan, successUrl, cancelUrl,
    );

    if (result?.error) return sendError(reply, result.error, 400);
    return sendSuccess(reply, result, 200);
  } catch (error) {
    request.log.error({ err: error }, 'Failed to create Stripe checkout session');
    return sendError(reply, error.message, 500);
  }
};

/**
 * GET /api/billing/subscription
 * Returns the current Stripe subscription state for the authenticated tenant.
 *
 * Response: { plan, customerId, subscriptionId, isActive }
 *
 * curl -X GET http://localhost:4000/api/billing/subscription \
 *   --cookie "connex_access=TOKEN"
 */
exports.getSubscriptionStatus = async (request, reply) => {
  try {
    const tenantId = request.tenantId;
    const result   = await stripeService.getSubscriptionStatus(tenantId);

    if (result?.error) return sendError(reply, result.error, 503);
    return sendSuccess(reply, result, 200);
  } catch (error) {
    request.log.error({ err: error }, 'Failed to fetch Stripe subscription status');
    return sendError(reply, error.message, 500);
  }
};

/**
 * POST /api/billing/webhook
 * Stripe webhook receiver — must be public (no auth) and receive the raw body.
 * The Stripe-Signature header is used to verify the event origin.
 *
 * Fastify content-type: application/json is parsed automatically by Fastify's
 * default body parser. For Stripe signature verification we need the raw Buffer.
 * The route registers a custom content-type parser for application/json on this
 * specific path — see billingRoutes.js for the rawBody setup.
 *
 * curl -X POST http://localhost:4000/api/billing/webhook \
 *   -H "Stripe-Signature: t=...,v1=..." \
 *   -H "Content-Type: application/json" \
 *   --data-raw '{"type":"checkout.session.completed",...}'
 */
exports.stripeWebhook = async (request, reply) => {
  try {
    const signature = request.headers['stripe-signature'];
    if (!signature) return sendError(reply, 'Missing Stripe-Signature header', 400);

    // rawBody is set by the custom parser in billingRoutes.js
    const rawBody = request.rawBody || JSON.stringify(request.body);
    const result  = await stripeService.handleWebhookEvent(rawBody, signature);

    if (result?.error) return sendError(reply, result.error, 400);
    return reply.status(200).send({ received: true });
  } catch (error) {
    request.log.error({ err: error }, 'Failed to process Stripe webhook');
    return sendError(reply, error.message, 500);
  }
};

// ---------------------------------------------------------------------------
// Wompi
// ---------------------------------------------------------------------------

/**
 * POST /api/billing/wompi/link
 * Creates a Wompi payment link for the authenticated tenant.
 *
 * Body: { plan, amountInCents, currency }
 * Response: { url, reference }
 *
 * curl -X POST http://localhost:4000/api/billing/wompi/link \
 *   --cookie "connex_access=TOKEN" \
 *   -H "Content-Type: application/json" \
 *   -d '{"plan":"pro","amountInCents":5000000,"currency":"COP"}'
 */
exports.createWompiLink = async (request, reply) => {
  try {
    const { plan, amountInCents, currency = 'COP' } = request.body || {};
    if (!plan)           return sendError(reply, 'plan es requerido', 400);
    if (!amountInCents)  return sendError(reply, 'amountInCents es requerido', 400);

    const tenantId = request.tenantId;
    const email    = request.user?.email || '';

    const result = await wompiService.createPaymentLink(
      tenantId, email, amountInCents, currency, plan,
    );

    if (result?.error) return sendError(reply, result.error, 400);
    return sendSuccess(reply, result, 200);
  } catch (error) {
    request.log.error({ err: error }, 'Failed to create Wompi payment link');
    return sendError(reply, error.message, 500);
  }
};

/**
 * POST /api/billing/wompi/webhook
 * Wompi webhook receiver — must be public (no auth).
 * The X-Event-Checksum header is used to verify the HMAC-SHA256 signature.
 *
 * curl -X POST http://localhost:4000/api/billing/wompi/webhook \
 *   -H "X-Event-Checksum: <sha256-hex>" \
 *   -H "Content-Type: application/json" \
 *   --data-raw '{"event":"transaction.updated","data":{"transaction":{"status":"APPROVED",...}}}'
 */
exports.wompiWebhook = async (request, reply) => {
  try {
    const signature = request.headers['x-event-checksum'];
    const rawBody   = request.rawBody || JSON.stringify(request.body);
    const result    = await wompiService.handleWebhookEvent(rawBody, signature);

    if (result?.error) {
      // Covers both signature rejection and malformed JSON payloads — without
      // this log, a malformed Wompi webhook responds 400 with zero trace in
      // production logs (AUDIT-CRIT-05).
      request.log.error({ err: result.error }, 'Wompi webhook rejected');
      return sendError(reply, result.error, 400);
    }
    return reply.status(200).send({ received: true });
  } catch (error) {
    request.log.error({ err: error }, 'Failed to process Wompi webhook');
    return sendError(reply, error.message, 500);
  }
};

// ---------------------------------------------------------------------------
// Plans portal (BILLING-PAGOS-03)
// ---------------------------------------------------------------------------

/**
 * GET /api/billing/plans
 * Returns all available plans enriched with the tenant's current plan key.
 *
 * Response: { plans: [...], currentPlan: 'trial' }
 *
 * curl -X GET http://localhost:4000/api/billing/plans \
 *   --cookie "connex_access=TOKEN"
 */
exports.getPlans = async (request, reply) => {
  try {
    const tenantId = request.tenantId;
    const result   = await plansService.getPlansWithCurrentPlan(tenantId);
    return sendSuccess(reply, result, 200);
  } catch (error) {
    request.log.error({ err: error }, 'Failed to fetch billing plans');
    return sendError(reply, error.message, 500);
  }
};

/**
 * POST /api/billing/cancel
 * Cancels the active Stripe subscription for the authenticated tenant.
 * Returns { cancelled: true, subscriptionId } on success.
 *
 * curl -X POST http://localhost:4000/api/billing/cancel \
 *   --cookie "connex_access=TOKEN"
 */
exports.cancelSubscription = async (request, reply) => {
  try {
    const tenantId = request.tenantId;
    const result   = await stripeService.cancelSubscription(tenantId);

    if (result?.error) return sendError(reply, result.error, 400);
    return sendSuccess(reply, result, 200);
  } catch (error) {
    request.log.error({ err: error }, 'Failed to cancel Stripe subscription');
    return sendError(reply, error.message, 500);
  }
};
