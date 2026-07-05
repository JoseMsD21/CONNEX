/**
 * emailRoutes.js — Email channel routes.
 * All routes require JWT authentication and tenant resolution.
 *
 * Registered under prefix /api/channels in index.js:
 *   GET  /api/channels/email/config — fetch SMTP/IMAP config (secrets stripped)
 *   POST /api/channels/email/config — save SMTP/IMAP config
 *   POST /api/channels/email/send   — send an outbound email
 */

const auth             = require('../middleware/auth');
const resolveTenant    = require('../middleware/resolveTenant');
const checkUsageLimits = require('../middleware/checkUsageLimits');
const emailCtrl        = require('../controllers/emailController');

const configPreHandler = [auth, resolveTenant];
// BILLING-EMAIL: checkUsageLimits enforces per-tenant monthly message quotas on outbound email.
const sendPreHandler   = [auth, resolveTenant, checkUsageLimits('message')];

// AUDIT-ALTO-01: max field lengths — prevents oversized payloads from reaching the controller.
const MAX_SMTP_HOST_LENGTH     = 200;
const MAX_SMTP_USER_LENGTH     = 200;
const MAX_SMTP_PASS_LENGTH     = 500; // must stay generous enough for real app-passwords
const MAX_FROM_NAME_LENGTH     = 200;
const MAX_FROM_EMAIL_LENGTH    = 255;
const MIN_SMTP_PORT            = 1;
const MAX_SMTP_PORT            = 65535;
const MAX_EMAIL_TO_LENGTH      = 255;
const MAX_EMAIL_SUBJECT_LENGTH = 255;
const MAX_EMAIL_TEXT_LENGTH    = 20000;
const MAX_EMAIL_HTML_LENGTH    = 50000;

// CRLF injection is a risk in `to`/`subject` (used as raw SMTP headers), not in the
// message body — this pattern rejects \r and \n as a first layer of defense. The
// controller applies a second, explicit check (see emailController.sendEmail).
const NO_CRLF_PATTERN = '^[^\\r\\n]*$';

// AUDIT-ALTO-01: schema for POST /email/config — all fields optional because
// persistChannelConfig merges the incoming body with the existing stored config.
const saveEmailConfigSchema = {
  body: {
    type: 'object',
    additionalProperties: false,
    properties: {
      smtpHost:  { type: 'string', maxLength: MAX_SMTP_HOST_LENGTH },
      smtpPort:  { type: 'integer', minimum: MIN_SMTP_PORT, maximum: MAX_SMTP_PORT },
      smtpUser:  { type: 'string', maxLength: MAX_SMTP_USER_LENGTH },
      smtpPass:  { type: 'string', maxLength: MAX_SMTP_PASS_LENGTH },
      imapHost:  { type: 'string', maxLength: MAX_SMTP_HOST_LENGTH },
      imapPort:  { type: 'integer', minimum: MIN_SMTP_PORT, maximum: MAX_SMTP_PORT },
      imapUser:  { type: 'string', maxLength: MAX_SMTP_USER_LENGTH },
      imapPass:  { type: 'string', maxLength: MAX_SMTP_PASS_LENGTH },
      fromName:  { type: 'string', maxLength: MAX_FROM_NAME_LENGTH },
      fromEmail: { type: 'string', maxLength: MAX_FROM_EMAIL_LENGTH },
      isActive:  { type: 'boolean' },
    },
  },
};

// AUDIT-ALTO-01: schema for POST /email/send — `to`/`subject` reject \r\n at the
// schema layer; `text`/`html` are left free of that pattern since line breaks in
// the message body are legitimate.
const sendEmailSchema = {
  body: {
    type: 'object',
    required: ['to', 'subject'],
    additionalProperties: false,
    properties: {
      to:      { type: 'string', maxLength: MAX_EMAIL_TO_LENGTH, pattern: NO_CRLF_PATTERN },
      subject: { type: 'string', maxLength: MAX_EMAIL_SUBJECT_LENGTH, pattern: NO_CRLF_PATTERN },
      text:    { type: 'string', maxLength: MAX_EMAIL_TEXT_LENGTH },
      html:    { type: 'string', maxLength: MAX_EMAIL_HTML_LENGTH },
    },
  },
};

module.exports = async (fastify) => {
  fastify.get( '/email/config', { preHandler: configPreHandler }, emailCtrl.getConfig);
  fastify.post('/email/config', { preHandler: configPreHandler, schema: saveEmailConfigSchema }, emailCtrl.saveConfig);
  fastify.post('/email/send',   { preHandler: sendPreHandler, schema: sendEmailSchema }, emailCtrl.sendEmail);
};
