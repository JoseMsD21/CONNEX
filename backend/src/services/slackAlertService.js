/**
 * slackAlertService.js — Sends internal team alerts to a Slack channel via Incoming Webhook.
 *
 * This is NOT a customer-facing channel. It is used exclusively for operational
 * alerts from CONNEX backend processes (SLA breaches, AI escalations, etc.).
 *
 * If SLACK_WEBHOOK_URL is not set, every function is a no-op — no errors thrown,
 * no warnings logged. The service degrades silently so callers never need to guard
 * against a missing webhook URL.
 *
 * No npm packages required: uses the native fetch API available in Node 18+.
 */

const SLACK_WEBHOOK_URL = process.env.SLACK_WEBHOOK_URL;

const SEVERITY_COLORS = {
  info:     '#36a64f', // green
  warning:  '#ffcc00', // yellow
  critical: '#dc3545', // red
};

/**
 * Builds the Slack message payload using the legacy attachment format,
 * which is broadly supported across all Slack workspace plans.
 *
 * @param {string} title     - Short summary shown as the notification text
 * @param {string} message   - Detail shown inside the attachment body
 * @param {string} severity  - One of 'info' | 'warning' | 'critical'
 * @returns {object} Slack API payload object
 */
const buildPayload = (title, message, severity) => ({
  text: `[${severity.toUpperCase()}] ${title}`,
  attachments: [
    {
      color: SEVERITY_COLORS[severity] ?? SEVERITY_COLORS.info,
      fields: [{ title: 'Detalle', value: message, short: false }],
      ts: Math.floor(Date.now() / 1000),
    },
  ],
});

/**
 * Posts a structured alert to the Slack Incoming Webhook URL.
 * Returns silently (no error thrown) if the webhook is not configured
 * or if the HTTP request fails.
 *
 * @param {string} title            - Alert title / summary
 * @param {string} message          - Full detail text
 * @param {'info'|'warning'|'critical'} [severity='info'] - Severity level
 * @returns {Promise<void>}
 */
const sendAlert = async (title, message, severity = 'info') => {
  if (!SLACK_WEBHOOK_URL) return;

  const payload = buildPayload(title, message, severity);

  try {
    const response = await fetch(SLACK_WEBHOOK_URL, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify(payload),
    });

    if (!response.ok) {
      console.error(`[slackAlertService] Webhook returned HTTP ${response.status}`);
    }
  } catch (err) {
    // Non-critical — alert delivery failure must never affect the caller's flow
    console.error('[slackAlertService] Failed to deliver alert:', err.message);
  }
};

/**
 * Sends a critical alert when a PQR ticket exceeds its SLA deadline.
 * Includes ticket id, tenant context, and the customer contact when available.
 *
 * @param {object} conversation - PQR ticket or conversation object from the DB
 * @returns {Promise<void>}
 */
const alertSlaBreach = async (conversation) => {
  if (!SLACK_WEBHOOK_URL) return;

  const ticketId  = conversation?.id        ?? 'desconocido';
  const tenantId  = conversation?.tenantId  ?? 'desconocido';
  const contactId = conversation?.contactId ?? 'sin contacto';
  const radicado  = conversation?.radicado  ?? '';

  const detail = [
    `Ticket: ${ticketId}`,
    radicado ? `Radicado: ${radicado}` : null,
    `Tenant: ${tenantId}`,
    `Contacto: ${contactId}`,
  ].filter(Boolean).join(' | ');

  await sendAlert('SLA incumplido en PQR', detail, 'critical');
};

/**
 * Sends an info alert when a conversation is assigned to an agent.
 * Useful for supervisors monitoring team workload in real time.
 *
 * @param {object} conversation - Conversation object with id, tenantId, channel, etc.
 * @param {object} agent        - Agent user object with id and email
 * @returns {Promise<void>}
 */
const alertNewAssignment = async (conversation, agent) => {
  if (!SLACK_WEBHOOK_URL) return;

  const conversationId = conversation?.id      ?? 'desconocido';
  const tenantId       = conversation?.tenantId ?? 'desconocido';
  const channel        = conversation?.channel  ?? 'desconocido';
  const agentEmail     = agent?.email           ?? agent?.id ?? 'desconocido';

  const detail = [
    `Conversación: ${conversationId}`,
    `Canal: ${channel}`,
    `Agente: ${agentEmail}`,
    `Tenant: ${tenantId}`,
  ].join(' | ');

  await sendAlert('Nueva asignación de conversación', detail, 'info');
};

/**
 * Sends a warning alert when the AI pipeline encounters an error or falls back
 * to a degraded mode (e.g. no API key, token limit exceeded, timeout).
 *
 * @param {string} tenantId      - Tenant where the error occurred
 * @param {string} errorMessage  - Human-readable description of the failure
 * @returns {Promise<void>}
 */
const alertAiError = async (tenantId, errorMessage) => {
  if (!SLACK_WEBHOOK_URL) return;

  const safeTenantId = tenantId    ?? 'desconocido';
  const safeMessage  = errorMessage ?? 'Sin detalle';

  const detail = `Tenant: ${safeTenantId} | Error: ${safeMessage}`;

  await sendAlert('Error en el pipeline de IA', detail, 'warning');
};

module.exports = { sendAlert, alertSlaBreach, alertNewAssignment, alertAiError };
