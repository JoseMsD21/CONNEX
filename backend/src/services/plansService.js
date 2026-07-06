/**
 * plansService.js — Plan catalogue and current-plan lookup for the billing portal.
 *
 * BILLING-PAGOS-03: exposes getPlansWithCurrentPlan() which combines the static
 * plan definitions with the tenant's active plan read from DB (or memory fallback).
 *
 * The plan key is stored in dbo.tenants.plan and updated by stripeService /
 * wompiService when a checkout is completed. The fallback value is 'trial'.
 */

'use strict';

const db = require('../db/sqlServer');

// Static plan catalogue — price in USD, null means "contact sales".
const AVAILABLE_PLANS = [
  {
    id: 'trial',
    name: 'Trial',
    price: 0,
    currency: 'USD',
    features: ['IA Groq básica', '50K tokens/mes', '1 canal', '1 agente'],
  },
  {
    id: 'free',
    name: 'Free',
    price: 0,
    currency: 'USD',
    features: ['IA Groq avanzada', '100K tokens/mes', '2 canales', '3 agentes'],
  },
  {
    id: 'pro',
    name: 'Pro',
    price: 29,
    currency: 'USD',
    features: ['IA Gemini Flash', '500K tokens/mes', 'Todos los canales', '10 agentes', 'Analytics'],
  },
  {
    id: 'business',
    name: 'Business',
    price: 99,
    currency: 'USD',
    features: ['IA GPT-4o mini', '2M tokens/mes', 'Multi-tenant', 'API access', 'SLA 99.9%'],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    price: null,
    currency: 'USD',
    features: ['IA Claude', '10M tokens/mes', 'Dedicado', 'Soporte 24/7'],
  },
];

// In-memory fallback: tenantId → plan key
const planMemory = new Map();

/**
 * Reads the active plan key for the tenant from the DB.
 * Falls back to the in-memory cache, then to 'trial' if neither is available.
 */
const fetchCurrentPlanFromDb = async (pool, tenantId) => {
  const result = await pool.request()
    .input('tenantId', db.mssql.NVarChar(50), tenantId)
    .query(`SELECT [plan] FROM dbo.tenants WHERE id = @tenantId`);
  return result.recordset[0]?.plan || null;
};

const resolveTenantPlan = async (tenantId) => {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const plan = await fetchCurrentPlanFromDb(pool, tenantId);
      if (plan) {
        planMemory.set(tenantId, plan);
        return plan;
      }
    } catch (err) {
      console.warn('plansService.resolveTenantPlan: DB read failed, using memory:', err.message);
    }
  }
  return planMemory.get(tenantId) || 'trial';
};

/**
 * Returns the plan catalogue together with the current plan key for the tenant.
 * Response shape: { plans: AVAILABLE_PLANS, currentPlan: 'trial' | 'free' | ... }
 */
async function getPlansWithCurrentPlan(tenantId) {
  const currentPlan = await resolveTenantPlan(tenantId);
  return { plans: AVAILABLE_PLANS, currentPlan };
}

module.exports = { getPlansWithCurrentPlan };
