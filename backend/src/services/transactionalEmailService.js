// System transactional emails — NOT the per-tenant Email channel (see emailService.js)

const nodemailer = require('nodemailer');

const DEFAULT_FROM_NAME  = 'CONNEX';
const PALETTE_BG         = '#f8fafc'; // slate-50
const PALETTE_TEXT       = '#0f172a'; // slate-900
const PALETTE_ACCENT     = '#4f46e5'; // indigo-600

// Lazy singleton — null when SMTP env vars are absent
let transporter = null;

function getTransporter() {
  if (!process.env.EMAIL_SMTP_HOST) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host:   process.env.EMAIL_SMTP_HOST,
      port:   Number(process.env.EMAIL_SMTP_PORT) || 587,
      secure: Number(process.env.EMAIL_SMTP_PORT) === 465,
      auth: {
        user: process.env.EMAIL_SMTP_USER,
        pass: process.env.EMAIL_SMTP_PASS,
      },
    });
  }
  return transporter;
}

// Build the "From" header from env vars
function buildFromAddress() {
  const name  = process.env.EMAIL_FROM_NAME  || DEFAULT_FROM_NAME;
  const email = process.env.EMAIL_FROM_EMAIL || process.env.EMAIL_SMTP_USER || '';
  return `"${name}" <${email}>`;
}

// Wrap any content block inside the shared branded shell
function wrapHtmlShell(bodyContent) {
  return `
    <div style="background:${PALETTE_BG};padding:40px 0;font-family:sans-serif;color:${PALETTE_TEXT}">
      <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:8px;padding:32px">
        <h2 style="color:${PALETTE_ACCENT};margin-top:0">CONNEX</h2>
        ${bodyContent}
      </div>
    </div>`.trim();
}

// Deliver a single transactional message; returns nodemailer info or undefined
async function deliver(to, subject, html) {
  const transport = getTransporter();
  if (!transport) return undefined;
  return transport.sendMail({ from: buildFromAddress(), to, subject, html });
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

async function sendWelcomeEmail(user) {
  const transport = getTransporter();
  if (!transport) {
    console.warn('transactionalEmail: SMTP not configured, skipping sendWelcomeEmail');
    return undefined;
  }
  const html = wrapHtmlShell(`
    <p>Hola <strong>${user.name}</strong>,</p>
    <p>Tu cuenta en CONNEX ha sido creada. Ya puedes acceder y gestionar tus conversaciones.</p>
    <p style="margin-top:24px">
      <a href="#" style="background:${PALETTE_ACCENT};color:#fff;padding:10px 20px;border-radius:6px;text-decoration:none">
        Ir a CONNEX
      </a>
    </p>`);
  return deliver(user.email, 'Bienvenido a CONNEX', html);
}

async function sendInvitationEmail(email, tenantName, inviteUrl) {
  const transport = getTransporter();
  if (!transport) {
    console.warn('transactionalEmail: SMTP not configured, skipping sendInvitationEmail');
    return undefined;
  }
  const html = wrapHtmlShell(`
    <p>Has sido invitado a unirte al equipo <strong>${tenantName}</strong> en CONNEX.</p>
    <p>Haz clic en el botón para aceptar la invitación:</p>
    <p style="margin-top:24px">
      <a href="${inviteUrl}" style="background:${PALETTE_ACCENT};color:#fff;padding:10px 20px;border-radius:6px;text-decoration:none">
        Aceptar invitación
      </a>
    </p>`);
  return deliver(email, `Invitación a ${tenantName} en CONNEX`, html);
}

async function sendTrialExpiringEmail(email, tenantName, daysLeft) {
  const transport = getTransporter();
  if (!transport) {
    console.warn('transactionalEmail: SMTP not configured, skipping sendTrialExpiringEmail');
    return undefined;
  }
  const html = wrapHtmlShell(`
    <p>El período de prueba de <strong>${tenantName}</strong> vence en <strong>${daysLeft} día(s)</strong>.</p>
    <p>Para continuar usando CONNEX sin interrupciones, activa tu suscripción antes de que expire.</p>
    <p style="margin-top:24px">
      <a href="#" style="background:${PALETTE_ACCENT};color:#fff;padding:10px 20px;border-radius:6px;text-decoration:none">
        Activar suscripción
      </a>
    </p>`);
  return deliver(email, `Tu prueba de CONNEX vence en ${daysLeft} día(s)`, html);
}

async function sendSlaBreachedEmail(email, ticketInfo) {
  const transport = getTransporter();
  if (!transport) {
    console.warn('transactionalEmail: SMTP not configured, skipping sendSlaBreachedEmail');
    return undefined;
  }
  const { conversationId, subject, agentName, hoursOverdue } = ticketInfo;
  const html = wrapHtmlShell(`
    <p style="color:#dc2626;font-weight:bold">Alerta: SLA incumplido</p>
    <table style="border-collapse:collapse;width:100%;font-size:14px">
      <tr><td style="padding:6px 0;color:#64748b">Conversación</td><td>${conversationId}</td></tr>
      <tr><td style="padding:6px 0;color:#64748b">Asunto</td><td>${subject}</td></tr>
      <tr><td style="padding:6px 0;color:#64748b">Agente</td><td>${agentName}</td></tr>
      <tr><td style="padding:6px 0;color:#64748b">Horas de retraso</td><td><strong>${hoursOverdue}h</strong></td></tr>
    </table>
    <p style="margin-top:16px">Atiende esta conversación lo antes posible.</p>`);
  return deliver(email, `SLA incumplido — ${subject}`, html);
}

module.exports = {
  sendWelcomeEmail,
  sendInvitationEmail,
  sendTrialExpiringEmail,
  sendSlaBreachedEmail,
};
