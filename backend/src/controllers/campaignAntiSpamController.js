/**
 * campaignAntiSpamController.js — Handlers for anti-spam configuration and opt-out management.
 *
 * All handlers require auth + resolveTenant — request.tenantId is always populated
 * before any handler reads it. Business logic lives in campaignService.
 */

'use strict';

const campaignService = require('../services/campaignService');
const db = require('../db/sqlServer');
const { sendSuccess, sendError } = require('../utils/response');

const DEFAULT_HOURLY_RATE_LIMIT = 1000;
const MIN_HOURLY_RATE_LIMIT     = 1;
const MAX_HOURLY_RATE_LIMIT     = 5000;

// In-memory fallback for hourlyRateLimit per tenant when DB is unavailable.
// Map<tenantId, number>
const rateLimitMemory = new Map();

exports.getAntiSpamConfig = async (request, reply) => {
  try {
    const tenantId = request.tenantId;
    if (db.isConfigured) {
      try {
        const pool   = await db.connect();
        const result = await pool.request()
          .input('tenantId', db.mssql.NVarChar(50), tenantId)
          .query(`
            SELECT TOP 1 hourlyRateLimit
            FROM dbo.campaigns
            WHERE tenantId = @tenantId
            ORDER BY createdAt DESC
          `);
        const hourlyRateLimit = result.recordset[0]?.hourlyRateLimit ?? DEFAULT_HOURLY_RATE_LIMIT;
        // AUDIT-ALTO-05: descriptive key ("hourlyRateLimit") instead of generic "data",
        // consistent with the dominant sendSuccess convention across the API.
        return sendSuccess(reply, { hourlyRateLimit }, 200);
      } catch (dbErr) {
        console.warn('getAntiSpamConfig DB failed, falling back to memory:', dbErr.message);
      }
    }
    const hourlyRateLimit = rateLimitMemory.get(tenantId) ?? DEFAULT_HOURLY_RATE_LIMIT;
    return sendSuccess(reply, { hourlyRateLimit }, 200);
  } catch (error) {
    request.log.error({ err: error }, 'Failed to fetch anti-spam config');
    return sendError(reply, error.message, 500);
  }
};

exports.updateAntiSpamConfig = async (request, reply) => {
  try {
    const { hourlyRateLimit } = request.body || {};
    if (
      hourlyRateLimit === undefined ||
      hourlyRateLimit < MIN_HOURLY_RATE_LIMIT ||
      hourlyRateLimit > MAX_HOURLY_RATE_LIMIT
    ) {
      return reply.code(400).send({
        success: false,
        error: 'hourlyRateLimit must be between 1 and 5000',
      });
    }
    const tenantId = request.tenantId;
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        await pool.request()
          .input('hourlyRateLimit', db.mssql.Int,          hourlyRateLimit)
          .input('tenantId',        db.mssql.NVarChar(50), tenantId)
          .query(`
            UPDATE dbo.campaigns
            SET hourlyRateLimit = @hourlyRateLimit
            WHERE tenantId = @tenantId
          `);
        return sendSuccess(reply, { hourlyRateLimit }, 200);
      } catch (dbErr) {
        console.warn('updateAntiSpamConfig DB failed, falling back to memory:', dbErr.message);
      }
    }
    rateLimitMemory.set(tenantId, hourlyRateLimit);
    return sendSuccess(reply, { hourlyRateLimit }, 200);
  } catch (error) {
    request.log.error({ err: error }, 'Failed to update anti-spam config');
    return sendError(reply, error.message, 500);
  }
};

exports.getOptOuts = async (request, reply) => {
  try {
    const tenantId = request.tenantId;
    const optouts  = await campaignService.getOptOuts(tenantId);
    return sendSuccess(reply, { optouts }, 200);
  } catch (error) {
    request.log.error({ err: error }, 'Failed to fetch opt-out list');
    return sendError(reply, error.message, 500);
  }
};

exports.deleteOptOut = async (request, reply) => {
  try {
    const tenantId = request.tenantId;
    const phone    = decodeURIComponent(request.params.phone || '');
    if (!phone) return sendError(reply, 'phone is required', 400);
    await campaignService.deleteOptOut(tenantId, phone);
    return sendSuccess(reply, { deleted: true }, 200);
  } catch (error) {
    request.log.error({ err: error }, 'Failed to delete opt-out entry');
    return sendError(reply, error.message, 500);
  }
};
