/**
 * emailService.js — Email channel: SMTP outbound + IMAP inbound per tenant.
 *
 * Dual-mode: SQL Server when available, in-memory fallback otherwise.
 * Sensitive fields (smtpPass, imapPass) are never returned by the public API.
 *
 * Dependencies (must be installed):
 *   npm install nodemailer imapflow
 */

const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');
const chatService = require('./chatService');
const { findOrCreateConversationByParticipant } = require('../utils/channelBase');
const { DEFAULT_TENANT_ID } = require('../config/constants');

// Fields stripped from every public API response
const SENSITIVE_FIELDS = ['smtpPass', 'imapPass'];

// In-memory config store keyed by tenantId — used when SQL Server is unavailable.
// Also stores outgoing email records for the memory fallback.
const configMemory = new Map();
const sentEmailsMemory = [];

// ---------------------------------------------------------------------------
// Config helpers
// ---------------------------------------------------------------------------

// Build safe (non-sensitive) config object for API responses
const buildSafeConfig = (config) => {
  const safe = { ...config };
  SENSITIVE_FIELDS.forEach((field) => delete safe[field]);
  return safe;
};

// Read env vars as the global fallback when no per-tenant config exists
const buildEnvConfig = () => ({
  smtpHost:  process.env.EMAIL_SMTP_HOST  || '',
  smtpPort:  Number(process.env.EMAIL_SMTP_PORT)  || 587,
  smtpUser:  process.env.EMAIL_SMTP_USER  || '',
  smtpPass:  process.env.EMAIL_SMTP_PASS  || '',
  imapHost:  process.env.EMAIL_IMAP_HOST  || '',
  imapPort:  Number(process.env.EMAIL_IMAP_PORT)  || 993,
  imapUser:  process.env.EMAIL_SMTP_USER  || '',
  imapPass:  process.env.EMAIL_SMTP_PASS  || '',
  fromName:  process.env.EMAIL_FROM_NAME  || 'CONNEX',
  fromEmail: process.env.EMAIL_FROM_EMAIL || '',
  isActive:  true,
});

// Returns the full config (including secrets) for internal use
const getFullConfig = async (tenantId) => {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('tenantId', db.mssql.NVarChar(36), tenantId)
        .query(`
          SELECT id, tenantId, smtpHost, smtpPort, smtpUser, smtpPass,
                 imapHost, imapPort, imapUser, imapPass, fromName, fromEmail, isActive
          FROM dbo.email_configs
          WHERE tenantId = @tenantId
        `);
      if (result.recordset.length > 0) return result.recordset[0];
    } catch (err) {
      console.warn('emailService.getFullConfig DB error, using memory:', err.message);
    }
  }

  return configMemory.get(tenantId) || buildEnvConfig();
};

// Returns safe config (no secrets) for GET /api/channels/email/config
const fetchChannelConfig = async (tenantId) => {
  const config = await getFullConfig(tenantId);
  return buildSafeConfig(config);
};

// Upsert config in DB using MERGE; fallback to in-memory Map
const persistChannelConfig = async (tenantId, incoming) => {
  const existing = await getFullConfig(tenantId);
  const merged = {
    id:        existing.id || uuidv4(),
    tenantId,
    smtpHost:  incoming.smtpHost  !== undefined ? incoming.smtpHost  : existing.smtpHost,
    smtpPort:  incoming.smtpPort  !== undefined ? incoming.smtpPort  : existing.smtpPort,
    smtpUser:  incoming.smtpUser  !== undefined ? incoming.smtpUser  : existing.smtpUser,
    smtpPass:  incoming.smtpPass  !== undefined ? incoming.smtpPass  : existing.smtpPass,
    imapHost:  incoming.imapHost  !== undefined ? incoming.imapHost  : existing.imapHost,
    imapPort:  incoming.imapPort  !== undefined ? incoming.imapPort  : existing.imapPort,
    imapUser:  incoming.imapUser  !== undefined ? incoming.imapUser  : existing.imapUser,
    imapPass:  incoming.imapPass  !== undefined ? incoming.imapPass  : existing.imapPass,
    fromName:  incoming.fromName  !== undefined ? incoming.fromName  : existing.fromName,
    fromEmail: incoming.fromEmail !== undefined ? incoming.fromEmail : existing.fromEmail,
    isActive:  incoming.isActive  !== undefined ? Boolean(incoming.isActive) : existing.isActive,
  };

  if (db.isConfigured) {
    try {
      await upsertConfigToDb(merged);
      return buildSafeConfig(merged);
    } catch (err) {
      console.warn('emailService.persistChannelConfig DB error, using memory:', err.message);
    }
  }

  configMemory.set(tenantId, merged);
  return buildSafeConfig(merged);
};

const upsertConfigToDb = async (config) => {
  const pool = await db.connect();
  await pool.request()
    .input('id',        db.mssql.NVarChar(36),            config.id)
    .input('tenantId',  db.mssql.NVarChar(36),            config.tenantId)
    .input('smtpHost',  db.mssql.NVarChar(200),           config.smtpHost || null)
    .input('smtpPort',  db.mssql.Int,                     config.smtpPort || 587)
    .input('smtpUser',  db.mssql.NVarChar(200),           config.smtpUser || null)
    .input('smtpPass',  db.mssql.NVarChar(db.mssql.MAX),  config.smtpPass || null)
    .input('imapHost',  db.mssql.NVarChar(200),           config.imapHost || null)
    .input('imapPort',  db.mssql.Int,                     config.imapPort || 993)
    .input('imapUser',  db.mssql.NVarChar(200),           config.imapUser || null)
    .input('imapPass',  db.mssql.NVarChar(db.mssql.MAX),  config.imapPass || null)
    .input('fromName',  db.mssql.NVarChar(200),           config.fromName || null)
    .input('fromEmail', db.mssql.NVarChar(200),           config.fromEmail || null)
    .input('isActive',  db.mssql.Bit,                     config.isActive ? 1 : 0)
    .query(`
      MERGE dbo.email_configs AS target
      USING (VALUES (@tenantId)) AS source(tenantId) ON target.tenantId = source.tenantId
      WHEN MATCHED THEN UPDATE SET
        smtpHost = @smtpHost, smtpPort = @smtpPort, smtpUser = @smtpUser, smtpPass = @smtpPass,
        imapHost = @imapHost, imapPort = @imapPort, imapUser = @imapUser, imapPass = @imapPass,
        fromName = @fromName, fromEmail = @fromEmail, isActive = @isActive,
        updatedAt = SYSUTCDATETIME()
      WHEN NOT MATCHED THEN INSERT
        (id, tenantId, smtpHost, smtpPort, smtpUser, smtpPass,
         imapHost, imapPort, imapUser, imapPass, fromName, fromEmail, isActive)
      VALUES
        (@id, @tenantId, @smtpHost, @smtpPort, @smtpUser, @smtpPass,
         @imapHost, @imapPort, @imapUser, @imapPass, @fromName, @fromEmail, @isActive);
    `);
};

// ---------------------------------------------------------------------------
// SMTP — send outbound email
// ---------------------------------------------------------------------------

// Lazy-load nodemailer to avoid crash if not installed yet
const createNodemailerTransport = (smtpConfig) => {
  // eslint-disable-next-line import/no-extraneous-dependencies
  const nodemailer = require('nodemailer');
  return nodemailer.createTransport({
    host: smtpConfig.smtpHost,
    port: smtpConfig.smtpPort || 587,
    secure: smtpConfig.smtpPort === 465,
    auth: { user: smtpConfig.smtpUser, pass: smtpConfig.smtpPass },
  });
};

/**
 * Send an outbound email on behalf of a tenant.
 * Falls back to in-memory record when SMTP is not configured.
 *
 * @param {string} tenantId
 * @param {{ to: string, subject: string, text?: string, html?: string }} options
 * @returns {Promise<{ id: string, to: string, subject: string, sentAt: string }>}
 */
const sendEmail = async (tenantId = DEFAULT_TENANT_ID, { to, subject, text, html }) => {
  const config = await getFullConfig(tenantId);
  const record = buildSentRecord(tenantId, to, subject);

  if (!config.smtpHost || !config.smtpUser || !config.smtpPass) {
    console.warn('emailService.sendEmail: SMTP not configured — storing in memory only');
    sentEmailsMemory.push(record);
    return record;
  }

  const transport = createNodemailerTransport(config);
  await transport.sendMail({
    from:    `"${config.fromName || 'CONNEX'}" <${config.fromEmail || config.smtpUser}>`,
    to,
    subject,
    text,
    html,
  });

  return record;
};

const buildSentRecord = (tenantId, to, subject) => ({
  id:      uuidv4(),
  tenantId,
  to,
  subject,
  sentAt:  new Date().toISOString(),
});

// ---------------------------------------------------------------------------
// Contact resolution
// ---------------------------------------------------------------------------

/**
 * Find or create a contact from an inbound email sender.
 * Delegates to the shared channelBase helper so the logic is consistent
 * with how WhatsApp/Telegram create contacts.
 *
 * @param {string} tenantId
 * @param {string} fromEmail
 * @param {string} fromName
 * @returns {Promise<object>} conversation object
 */
const getOrCreateContact = async (tenantId, fromEmail, fromName) =>
  findOrCreateConversationByParticipant(fromEmail, fromName || fromEmail, 'email', tenantId);

// ---------------------------------------------------------------------------
// IMAP — poll inbox for unseen emails
// ---------------------------------------------------------------------------

/**
 * Connect via IMAP, fetch UNSEEN messages, and persist each as a CONNEX message.
 * Returns an array of processed message summaries.
 * Non-fatal — logs a warn and returns [] when IMAP is unconfigured.
 *
 * @param {string} tenantId
 * @returns {Promise<Array<{ conversationId: string, messageId: string, from: string, subject: string }>>}
 */
const pollInbox = async (tenantId = DEFAULT_TENANT_ID) => {
  const config = await getFullConfig(tenantId);

  if (!config.imapHost || !config.imapUser || !config.imapPass) {
    console.warn('emailService.pollInbox: IMAP not configured for tenant', tenantId);
    return [];
  }

  try {
    return await connectAndFetchUnseen(config, tenantId);
  } catch (err) {
    console.error('emailService.pollInbox error:', err.message);
    return [];
  }
};

const connectAndFetchUnseen = async (config, tenantId) => {
  // eslint-disable-next-line import/no-extraneous-dependencies
  const { ImapFlow } = require('imapflow');

  const client = new ImapFlow({
    host:   config.imapHost,
    port:   config.imapPort || 993,
    secure: (config.imapPort || 993) === 993,
    auth:   { user: config.imapUser, pass: config.imapPass },
    logger: false,
  });

  await client.connect();
  const results = [];

  try {
    await client.mailboxOpen('INBOX');
    results.push(...await fetchUnseenMessages(client, tenantId));
  } finally {
    await client.logout();
  }

  return results;
};

const fetchUnseenMessages = async (client, tenantId) => {
  const results = [];
  for await (const message of client.fetch({ seen: false }, { envelope: true, bodyParts: ['1'] })) {
    const processed = await processInboundEmail(message, tenantId);
    if (processed) results.push(processed);
    // Mark as seen so we don't reprocess on next poll
    await client.messageFlagsAdd(message.seq, ['\\Seen']);
  }
  return results;
};

const processInboundEmail = async (imapMessage, tenantId) => {
  const envelope = imapMessage.envelope;
  const fromAddress = envelope?.from?.[0]?.address || 'unknown@email.com';
  const fromName    = envelope?.from?.[0]?.name    || fromAddress;
  const subject     = envelope?.subject            || '(sin asunto)';
  const textBody    = imapMessage.bodyParts?.get('1')?.toString() || '';

  const content = `[Email] ${subject}\n\n${textBody}`.trim();

  const conversation = await getOrCreateContact(tenantId, fromAddress, fromName);
  const message = await chatService.addMessage(
    conversation.id,
    { senderId: fromAddress, content, externalId: `email:${imapMessage.uid || uuidv4()}` },
    tenantId
  );

  return {
    conversationId: conversation.id,
    messageId:      message.id,
    from:           fromAddress,
    subject,
  };
};

// ---------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------

module.exports = {
  fetchChannelConfig,
  persistChannelConfig,
  sendEmail,
  getOrCreateContact,
  pollInbox,
};
