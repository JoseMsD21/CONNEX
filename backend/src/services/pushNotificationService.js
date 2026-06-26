const { v4: uuidv4 } = require('uuid');
const webpush = require('web-push');
const db = require('../db/sqlServer');

// Initialize VAPID keys at module load — warn and continue without push if missing.
// VAPID keys are generated once with: npx web-push generate-vapid-keys
const VAPID_CONFIGURED = !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);

if (VAPID_CONFIGURED) {
  webpush.setVapidDetails(
    process.env.VAPID_EMAIL || 'mailto:admin@example.com',
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
  );
} else {
  console.warn('VAPID keys not configured — Web Push notifications are disabled');
}

// In-memory fallback: Map<`${tenantId}:${userId}`, subscription[]>
const inMemorySubscriptions = new Map();

const buildSubscriptionKey = (tenantId, userId) => `${tenantId}:${userId}`;

// ---------------------------------------------------------------------------
// DB helpers
// ---------------------------------------------------------------------------

const findExistingSubscription = async (pool, tenantId, userId, endpoint) => {
  const result = await pool.request()
    .input('tenantId', db.mssql.NVarChar(36), tenantId)
    .input('userId',   db.mssql.NVarChar(36), userId)
    .input('endpoint', db.mssql.NVarChar(db.mssql.MAX), endpoint)
    .query(`
      SELECT id FROM dbo.push_subscriptions
      WHERE tenantId = @tenantId AND userId = @userId AND endpoint = @endpoint
    `);
  return result.recordset[0] || null;
};

const upsertSubscriptionInDb = async (pool, tenantId, userId, subscription, userAgent) => {
  const { endpoint, keys: { p256dh, auth } } = subscription;
  const existing = await findExistingSubscription(pool, tenantId, userId, endpoint);

  if (existing) {
    await pool.request()
      .input('id',        db.mssql.NVarChar(36), existing.id)
      .input('p256dhKey', db.mssql.NVarChar(db.mssql.MAX), p256dh)
      .input('authKey',   db.mssql.NVarChar(db.mssql.MAX), auth)
      .query(`
        UPDATE dbo.push_subscriptions
        SET p256dhKey = @p256dhKey, authKey = @authKey
        WHERE id = @id
      `);
    return existing.id;
  }

  const id = uuidv4();
  await pool.request()
    .input('id',        db.mssql.NVarChar(36), id)
    .input('tenantId',  db.mssql.NVarChar(36), tenantId)
    .input('userId',    db.mssql.NVarChar(36), userId)
    .input('endpoint',  db.mssql.NVarChar(db.mssql.MAX), endpoint)
    .input('p256dhKey', db.mssql.NVarChar(db.mssql.MAX), p256dh)
    .input('authKey',   db.mssql.NVarChar(db.mssql.MAX), auth)
    .input('userAgent', db.mssql.NVarChar(500), userAgent || null)
    .query(`
      INSERT INTO dbo.push_subscriptions (id, tenantId, userId, endpoint, p256dhKey, authKey, userAgent)
      VALUES (@id, @tenantId, @userId, @endpoint, @p256dhKey, @authKey, @userAgent)
    `);
  return id;
};

const deleteSubscriptionInDb = async (pool, tenantId, userId, endpoint) => {
  await pool.request()
    .input('tenantId', db.mssql.NVarChar(36), tenantId)
    .input('userId',   db.mssql.NVarChar(36), userId)
    .input('endpoint', db.mssql.NVarChar(db.mssql.MAX), endpoint)
    .query(`
      DELETE FROM dbo.push_subscriptions
      WHERE tenantId = @tenantId AND userId = @userId AND endpoint = @endpoint
    `);
};

const getSubscriptionsByUserFromDb = async (pool, tenantId, userId) => {
  const result = await pool.request()
    .input('tenantId', db.mssql.NVarChar(36), tenantId)
    .input('userId',   db.mssql.NVarChar(36), userId)
    .query(`
      SELECT endpoint, p256dhKey, authKey
      FROM dbo.push_subscriptions
      WHERE tenantId = @tenantId AND userId = @userId
    `);
  return result.recordset.map(buildSubscriptionFromRow);
};

const getSubscriptionsByTenantFromDb = async (pool, tenantId) => {
  const result = await pool.request()
    .input('tenantId', db.mssql.NVarChar(36), tenantId)
    .query(`
      SELECT endpoint, p256dhKey, authKey
      FROM dbo.push_subscriptions
      WHERE tenantId = @tenantId
    `);
  return result.recordset.map(buildSubscriptionFromRow);
};

// Reconstruct a web-push subscription object from a DB row.
const buildSubscriptionFromRow = (row) => ({
  endpoint: row.endpoint,
  keys: { p256dh: row.p256dhKey, auth: row.authKey },
});

// ---------------------------------------------------------------------------
// Send helpers
// ---------------------------------------------------------------------------

// Sends push to a single subscription. Returns false if the subscription is gone (410).
const sendToOneSubscription = async (subscription, payload) => {
  if (!VAPID_CONFIGURED) return true;
  try {
    await webpush.sendNotification(subscription, JSON.stringify(payload));
    return true;
  } catch (err) {
    if (err.statusCode === 410 || err.statusCode === 404) return false; // subscription expired
    console.warn('Push delivery failed:', err.message);
    return true; // non-fatal — keep the subscription
  }
};

// Sends push to a list of subscriptions, filtering out expired ones.
const sendToMany = async (subscriptions, payload) => {
  await Promise.allSettled(subscriptions.map((sub) => sendToOneSubscription(sub, payload)));
};

// ---------------------------------------------------------------------------
// In-memory fallback helpers
// ---------------------------------------------------------------------------

const getMemorySubscriptions = (tenantId, userId) => {
  const key = buildSubscriptionKey(tenantId, userId);
  return inMemorySubscriptions.get(key) || [];
};

const getAllMemorySubscriptionsForTenant = (tenantId) => {
  const result = [];
  for (const [key, subs] of inMemorySubscriptions.entries()) {
    if (key.startsWith(`${tenantId}:`)) result.push(...subs);
  }
  return result;
};

const upsertMemorySubscription = (tenantId, userId, subscription) => {
  const key = buildSubscriptionKey(tenantId, userId);
  const existing = inMemorySubscriptions.get(key) || [];
  const withoutDuplicate = existing.filter((s) => s.endpoint !== subscription.endpoint);
  inMemorySubscriptions.set(key, [...withoutDuplicate, subscription]);
};

const removeMemorySubscription = (tenantId, userId, endpoint) => {
  const key = buildSubscriptionKey(tenantId, userId);
  const existing = inMemorySubscriptions.get(key) || [];
  inMemorySubscriptions.set(key, existing.filter((s) => s.endpoint !== endpoint));
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

async function saveSubscription(tenantId, userId, subscription, userAgent) {
  const { endpoint, keys } = subscription || {};
  if (!endpoint || !keys?.p256dh || !keys?.auth) {
    throw new Error('Invalid subscription object — endpoint, keys.p256dh and keys.auth are required');
  }

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await upsertSubscriptionInDb(pool, tenantId, userId, subscription, userAgent);
      return;
    } catch (err) {
      console.warn('DB saveSubscription failed, falling back to memory:', err.message);
    }
  }
  upsertMemorySubscription(tenantId, userId, subscription);
}

async function removeSubscription(tenantId, userId, endpoint) {
  if (!endpoint) throw new Error('endpoint is required');

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await deleteSubscriptionInDb(pool, tenantId, userId, endpoint);
      return;
    } catch (err) {
      console.warn('DB removeSubscription failed, falling back to memory:', err.message);
    }
  }
  removeMemorySubscription(tenantId, userId, endpoint);
}

async function sendPushToUser(tenantId, userId, payload) {
  if (!VAPID_CONFIGURED) return;

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const subscriptions = await getSubscriptionsByUserFromDb(pool, tenantId, userId);
      await sendToMany(subscriptions, payload);
      return;
    } catch (err) {
      console.warn('DB sendPushToUser failed, falling back to memory:', err.message);
    }
  }
  const subscriptions = getMemorySubscriptions(tenantId, userId);
  await sendToMany(subscriptions, payload);
}

async function sendPushToTenant(tenantId, payload) {
  if (!VAPID_CONFIGURED) return;

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const subscriptions = await getSubscriptionsByTenantFromDb(pool, tenantId);
      await sendToMany(subscriptions, payload);
      return;
    } catch (err) {
      console.warn('DB sendPushToTenant failed, falling back to memory:', err.message);
    }
  }
  const subscriptions = getAllMemorySubscriptionsForTenant(tenantId);
  await sendToMany(subscriptions, payload);
}

module.exports = { saveSubscription, removeSubscription, sendPushToUser, sendPushToTenant };
