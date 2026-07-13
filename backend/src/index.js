require('dotenv').config();
const http = require('http');

// INFRA-MON-01: initialize GlitchTip error tracking as early as possible so
// any uncaught exceptions during startup are captured.
const errorTracker = require('./utils/errorTracker');
errorTracker.init();

// INFRA-MON-02: structured logger with optional Axiom remote ingestion.
const logger = require('./utils/logger');

// SEC-02: Reject the example placeholder value so a developer who copies .env.example
// without changing JWT_SECRET cannot accidentally run a production server with a known secret.
// SEC-03: In production, CORS_ORIGIN must be set to an explicit origin. A wildcard '*' or
// an absent value would allow any browser origin to make credentialed cross-site requests.
const INSECURE_JWT_SECRET = 'cambia_esto_por_una_clave_segura_de_al_menos_32_caracteres';
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const validateStartupSecrets = () => {
  const errors = [];

  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret || jwtSecret === INSECURE_JWT_SECRET) {
    errors.push(
      'JWT_SECRET is missing or uses the example placeholder value. ' +
      'Generate a secure secret with: ' +
      'node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'base64url\'))"'
    );
  }

  if (IS_PRODUCTION) {
    const corsOrigin = process.env.CORS_ORIGIN;
    if (!corsOrigin || corsOrigin.trim() === '*') {
      errors.push(
        'CORS_ORIGIN must be set to the explicit frontend origin in production (e.g. https://app.example.com). ' +
        'Wildcard "*" is not allowed with credentialed requests.'
      );
    }
  }

  if (errors.length > 0) {
    errors.forEach((msg) => console.error(`[STARTUP ERROR] ${msg}`));
    process.exit(1);
  }
};

validateStartupSecrets();

const fastify = require('fastify')({ logger: true });
const jwt = require('jsonwebtoken');
const { parseCookieValue } = require('./utils/cookieParser');
const { registerSwagger } = require('./swagger');
const { runSeed } = require('./db/seed');

// INFRA-CFG-01: @fastify/env gives us a typed, documented, single source of
// truth for every environment variable the backend reads (see envSchema.js).
// Nothing here is `required` — JWT_SECRET and ENCRYPTION_KEY keep their own
// fail-fast checks (validateStartupSecrets() above and utils/cryptoUtils.js),
// and every other variable is optional by design (in-memory fallback pattern).
// Registered first so fastify.config is available to any plugin/route below.
const { envSchema } = require('./config/envSchema');
fastify.register(require('@fastify/env'), { schema: envSchema, dotenv: false });

// CORS — must be registered before routes.
// In production: use explicit CORS_ORIGIN env var (comma-separated list).
// In development: allow any localhost/127.0.0.1 origin so Vite can use any port
// (5173, 5174, 5175…) without requiring config changes.
const LOCALHOST_PATTERN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

const ALLOWED_ORIGINS = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map(o => o.trim())
  : LOCALHOST_PATTERN; // RegExp — @fastify/cors and Socket.IO both accept RegExp

fastify.register(require('@fastify/cors'), {
  origin: ALLOWED_ORIGINS,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Cookie'],
  credentials: true,
});

// Cookie plugin — must be registered before routes so auth middleware can read cookies
fastify.register(require('@fastify/cookie'));

// Security headers — registered after cookie plugin and before routes.
// SEC-AUDIT-04: config lives in middleware/securityHeaders.js (helmet + hsts +
// Permissions-Policy) so the exact same setup can be registered in the
// integration-test app builder (test/helpers/buildApp.js) without duplicating it.
const { registerSecurityHeaders } = require('./middleware/securityHeaders');
registerSecurityHeaders(fastify);

// Rate limiting — global: true applies a moderate limit to ALL routes by default.
// Individual routes can override via config: { rateLimit: { max: N } } or
// disable entirely via config: { rateLimit: false }.
// SEC-15: rate limiting now covers all API endpoints, not just auth.
// Auth endpoints keep their own stricter limits declared in authRoutes.js.
// Webhook endpoints (channels + billing) are given a high limit because
// they receive high-volume calls from Meta/Telegram/Stripe servers, not browsers.
const GENERAL_RATE_LIMIT_MESSAGE = 'Demasiadas solicitudes. Intenta de nuevo en un momento.';
const GENERAL_RATE_LIMIT_MAX     = 100;  // per IP per minute for authenticated API
const GENERAL_RATE_LIMIT_WINDOW  = '1 minute';

fastify.register(require('@fastify/rate-limit'), {
  global: true,
  max: GENERAL_RATE_LIMIT_MAX,
  timeWindow: GENERAL_RATE_LIMIT_WINDOW,
  // Auth routes override this builder by setting config.rateLimit.max to a low
  // value and providing their own errorResponseBuilder via the per-route config.
  // This default builder covers all non-auth endpoints.
  errorResponseBuilder: (_req, _ctx) => {
    const err = new Error(GENERAL_RATE_LIMIT_MESSAGE);
    err.statusCode = 429;
    return err;
  },
});

// API-03: OpenAPI / Swagger — registered before routes so all route schemas are collected.
// UI available at /api/docs; JSON spec at /api/docs/json.
// BUG-BAJA-01: Guard prevents Swagger UI from being exposed in production.
if (process.env.NODE_ENV !== 'production') {
  registerSwagger(fastify).catch((err) => {
    fastify.log.warn({ err: err.message }, 'Swagger registration failed — docs will not be available');
  });
}

// INFRA-MON-02: log every HTTP response to stdout (and Axiom when configured).
// onResponse fires after the reply is sent so reply.elapsedTime is available.
fastify.addHook('onResponse', (request, reply, done) => {
  logger.info('request', {
    method: request.method,
    url: request.url,
    statusCode: reply.statusCode,
    duration: reply.elapsedTime,
  });
  done();
});

const messageQueue = require('./queues/messageQueue');
const jobQueue     = require('./queues/jobQueue');
// Phase 5 — Bloque 5: SLA breach checker job (AN-03)
const slaBreachChecker = require('./jobs/slaBreachChecker');
// Phase 6D — Campaign block rate checker job
const campaignBlockRateChecker = require('./jobs/campaignBlockRateChecker');
// AUDIT-DEAD-03 — Email IMAP inbox poller job
const emailInboxPoller = require('./jobs/emailInboxPoller');
// COMP-02 — KB website crawler resync scheduler job
const kbResyncScheduler = require('./jobs/kbResyncScheduler');
// Register report:generate worker by side-effect import
require('./services/reportsService');
// COMP-02: register kb:crawl-website worker by side-effect import — must run
// before jobQueue.startJobWorker() below so the handler is wired in time.
require('./services/kbWebsiteSourceService');

// Routes
const chatRoutes = require('./routes/chatRoutes');
const authRoutes = require('./routes/authRoutes');
const contactsRoutes = require('./routes/contactsRoutes');
const whatsappRoutes = require('./routes/whatsappRoutes');
const telegramRoutes = require('./routes/telegramRoutes');
const instagramRoutes = require('./routes/instagramRoutes');
const reportsRoutes = require('./routes/reportsRoutes');
const notificationsRoutes = require('./routes/notificationsRoutes');
const channelsRoutes = require('./routes/channelsRoutes');
const agentRoutes           = require('./routes/agentRoutes');
const exportRoutes          = require('./routes/exportRoutes');
// Phase 3 — IA y Automatización routes
const aiRoutes              = require('./routes/aiRoutes');
const knowledgeBaseRoutes   = require('./routes/knowledgeBaseRoutes');
const workflowsRoutes       = require('./routes/workflowsRoutes');
// Phase 4 — CRM Avanzado routes
const tagsRoutes             = require('./routes/tagsRoutes');
const conversationTagsRoutes = require('./routes/conversationTagsRoutes');
const assignmentRoutes       = require('./routes/assignmentRoutes');
const crmContactsRoutes      = require('./routes/crmContactsRoutes');
const pqrRoutes              = require('./routes/pqrRoutes');
// User profile routes
const usersRoutes            = require('./routes/usersRoutes');
// Phase 5 — Multi-tenant routes
const tenantMembersRoutes    = require('./routes/tenantMembersRoutes');
// Phase 5 — Bloque 3: API token management
const apiTokensRoutes        = require('./routes/apiTokensRoutes');
// Phase 5 — Bloque 5: Advanced analytics
const analyticsRoutes        = require('./routes/analyticsRoutes');
// Feature 3.3 — Quick replies (canned responses per tenant)
const quickRepliesRoutes      = require('./routes/quickRepliesRoutes');
// Feature 3.4 — Conversation custom statuses
const conversationStatusesRoutes = require('./routes/conversationStatusesRoutes');
// Sprint 6 — Pipeline de ventas
const pipelineRoutes = require('./routes/pipelineRoutes');
// INFRA-NOTIF-01 — Web Push Notifications
const pushRoutes = require('./routes/pushRoutes');
// BILLING-IA-05 — Trial period status
const billingRoutes = require('./routes/billingRoutes');
// INFRA-SEARCH-01 — Meilisearch full-text search
const searchRoutes = require('./routes/searchRoutes');
// Phase 6D — Internal agent comments on conversations
const commentsRoutes = require('./routes/commentsRoutes');
// Phase 6B — IA Entrenable: documents + AI agents
const kbRoutes = require('./routes/kbRoutes');
// Phase 6 — Meta channels: Facebook Messenger + Instagram DM
const facebookRoutes = require('./routes/facebookRoutes');
// Phase 6D — Email channel (SMTP + IMAP)
const emailRoutes = require('./routes/emailRoutes');
// Phase 6D — Campañas masivas de WhatsApp
const campaignRoutes        = require('./routes/campaignRoutes');
// Phase 6D — Anti-spam config + opt-out management for campaigns
const campaignAntiSpamRoutes = require('./routes/campaignAntiSpamRoutes');
// Async job queue — status polling endpoint
const jobsRoutes = require('./routes/jobsRoutes');
// Onboarding checklist — tenant setup progress
const onboardingRoutes = require('./routes/onboardingRoutes');

fastify.register(authRoutes,            { prefix: '/api/auth' });
fastify.register(chatRoutes,            { prefix: '/api/chat' });
fastify.register(exportRoutes,          { prefix: '/api/chat' });
fastify.register(conversationTagsRoutes,{ prefix: '/api/chat' });
fastify.register(contactsRoutes,        { prefix: '/api/contacts' });
fastify.register(crmContactsRoutes,     { prefix: '/api/contacts' });
fastify.register(whatsappRoutes,        { prefix: '/api/whatsapp' });
fastify.register(telegramRoutes,        { prefix: '/api/telegram' });
fastify.register(instagramRoutes,       { prefix: '/api/instagram' });
fastify.register(reportsRoutes,         { prefix: '/api/reports' });
fastify.register(notificationsRoutes,   { prefix: '/api/notifications' });
fastify.register(channelsRoutes,        { prefix: '/api/channels' });
// BE-BAJO-05: Two separate agent-related route groups use intentionally different prefixes.
// /api/agents (plural) — agentRoutes: GET /api/agents lists agents in the legacy system table.
// /api/agent  (singular) — assignmentRoutes: PUT /api/agent/status updates the *own* status
//   of the currently authenticated agent ("myself"). Singular signals self-referential action.
//   A developer looking for /api/agents/status will not find it there — it lives here.
fastify.register(agentRoutes,           { prefix: '/api/agents' });
fastify.register(tagsRoutes,            { prefix: '/api/tags' });
fastify.register(assignmentRoutes,      { prefix: '/api' });
fastify.register(pqrRoutes,            { prefix: '/api/pqr' });
fastify.register(aiRoutes,             { prefix: '/api/ai' });
fastify.register(knowledgeBaseRoutes, { prefix: '/api/knowledge-base' });
fastify.register(workflowsRoutes,     { prefix: '/api/workflows' });
fastify.register(usersRoutes,         { prefix: '/api/users' });
fastify.register(tenantMembersRoutes, { prefix: '/api/tenants' });
fastify.register(apiTokensRoutes,     { prefix: '/api/tokens' });
fastify.register(analyticsRoutes,     { prefix: '/api/analytics' });
fastify.register(quickRepliesRoutes,          { prefix: '/api/chat' });
fastify.register(conversationStatusesRoutes,  { prefix: '/api/chat' });
fastify.register(pipelineRoutes,              { prefix: '/api/pipeline' });
fastify.register(pushRoutes,                  { prefix: '/api/push' });
fastify.register(billingRoutes,               { prefix: '/api/billing' });
fastify.register(searchRoutes,                { prefix: '/api/search' });
fastify.register(commentsRoutes,              { prefix: '/api/chat' });
fastify.register(kbRoutes,                    { prefix: '/api/kb' });
fastify.register(emailRoutes,                 { prefix: '/api/channels' });
fastify.register(facebookRoutes,              { prefix: '/api/facebook' });
fastify.register(campaignRoutes,              { prefix: '/api/campaigns' });
fastify.register(campaignAntiSpamRoutes,      { prefix: '/api/campaigns' });
fastify.register(jobsRoutes,                  { prefix: '/api' });
fastify.register(onboardingRoutes,            { prefix: '/api/onboarding' });

// Health check route — exempt from rate limiting (infrastructure probes must not be blocked).
fastify.get('/api/health', { config: { rateLimit: false } }, async (request, reply) => {
  return {
    status: 'OK',
    service: 'CONNEX Backend',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
  };
});

// Centralized error handler (registered after routes)
const errorHandler = require('./middleware/errorHandler');
fastify.setErrorHandler(errorHandler);

// Verifies the JWT from the connex_access HttpOnly cookie in the Socket.IO handshake.
// MT-05: also extracts tenantId and tenantRole from the decoded payload so every
// event handler can enforce tenant isolation without extra DB lookups.
const authenticateSocketConnection = (socket, next) => {
  const cookieHeader = socket.handshake.headers.cookie || '';
  const accessToken = parseCookieValue(cookieHeader, 'connex_access');

  if (!accessToken) {
    return next(new Error('Authentication required'));
  }

  try {
    const decoded = jwt.verify(accessToken, process.env.JWT_SECRET);
    socket.userId    = decoded.sub;
    socket.userEmail = decoded.email;
    socket.userRole  = decoded.role;
    // MT-05: inject tenant context — available in all downstream event handlers.
    socket.tenantId   = decoded.tenantId   || 'default';
    socket.tenantRole = decoded.tenantRole || 'agent';
    return next();
  } catch (_err) {
    return next(new Error('Invalid or expired token'));
  }
};

// Persists and broadcasts a message received via Socket.IO.
// MT-05: uses tenant-scoped room names (tenant:{tenantId}:conversation:{id}).
// Defense-in-depth: re-checks socket.userId even though the io.use middleware already
// validated the JWT. Returns an error event to the sender if the message cannot be saved.
const handleSendMessage = async (io, socket, data) => {
  if (!socket.userId) {
    socket.emit('error', { message: 'Authentication required' });
    return;
  }

  const { conversationId, content } = data || {};
  if (!conversationId || !content) {
    socket.emit('error', { message: 'conversationId and content are required' });
    return;
  }

  const tenantId = socket.tenantId || 'default';
  // MT-05: room name includes tenantId to isolate events between tenants.
  const room = `tenant:${tenantId}:conversation:${conversationId}`;

  try {
    const chatService = require('./services/chatService');
    const message = await chatService.addMessage(conversationId, {
      content,
      senderId: socket.userId,
    }, tenantId);
    io.to(room).emit('message', { conversationId, message });
    fastify.log.info({ room }, 'Message persisted and broadcast via socket');
  } catch (err) {
    fastify.log.error({ err: err.message, room }, 'Failed to persist socket message');
    socket.emit('error', { message: 'Failed to send message' });
  }
};

const setupSocketIO = (server) => {
  const { Server } = require('socket.io');

  // SEC-NUEVO-04: reuse ALLOWED_ORIGINS instead of hardcoding a string
  const io = new Server(server, {
    cors: {
      origin: ALLOWED_ORIGINS,
      methods: ['GET', 'POST'],
      credentials: true,
    },
    reconnection: true,
  });

  fastify.decorate('io', io);

  // SEC-NUEVO-01: reject unauthenticated connections before any event handler runs
  io.use(authenticateSocketConnection);

  io.on('connection', (socket) => {
    fastify.log.info({ socketId: socket.id, userId: socket.userId }, 'Socket connected');

    // SEC-13 + MT-05: verify the conversation exists AND belongs to the socket's tenant
    // before joining the room. Prevents authenticated users from subscribing to rooms
    // for conversations in other tenants (cross-tenant data isolation).
    socket.on('joinConversation', async (data) => {
      const { conversationId, tenantId: requestedTenantId } = data || {};
      if (!conversationId) {
        socket.emit('error', { message: 'conversationId is required' });
        return;
      }

      // MT-05: reject if the client requests a room in a tenant they don't own.
      const socketTenantId = socket.tenantId || 'default';
      const targetTenantId = requestedTenantId || socketTenantId;
      if (targetTenantId !== socketTenantId) {
        socket.emit('error', { message: 'Acceso denegado' });
        return;
      }

      try {
        const chatService = require('./services/chatService');
        const conversation = await chatService.getConversationById(conversationId, socketTenantId);
        if (!conversation) {
          socket.emit('error', { message: 'Conversation not found' });
          return;
        }
        // MT-05: room name includes tenantId for full isolation between tenants.
        const room = `tenant:${socketTenantId}:conversation:${conversationId}`;
        socket.join(room);
        fastify.log.info({ socketId: socket.id, room }, 'Socket joined room');
      } catch (err) {
        fastify.log.error({ err: err.message }, 'joinConversation lookup failed');
        socket.emit('error', { message: 'Failed to join conversation' });
      }
    });

    socket.on('leaveConversation', (data) => {
      const socketTenantId = socket.tenantId || 'default';
      const room = `tenant:${socketTenantId}:conversation:${data?.conversationId}`;
      socket.leave(room);
      fastify.log.info({ socketId: socket.id, room }, 'Socket left room');
    });

    // SEC-NUEVO-02: persist message before broadcast; emit error on failure
    socket.on('sendMessage', (data) => handleSendMessage(io, socket, data));

    socket.on('disconnect', () => {
      fastify.log.info({ socketId: socket.id }, 'Socket disconnected');
    });
  });

  fastify.log.info('Socket.IO initialized');
  return io;
};

// Queries the ngrok local API to get the active HTTPS tunnel URL.
// Returns null if ngrok is not running or the tunnel is not yet ready.
const detectNgrokUrl = (retries = 4, delayMs = 1500) =>
  new Promise((resolve) => {
    const attempt = (remaining) => {
      const req = http.get('http://localhost:4040/api/tunnels', (res) => {
        let raw = '';
        res.on('data', (chunk) => { raw += chunk; });
        res.on('end', () => {
          try {
            const tunnels = JSON.parse(raw).tunnels || [];
            const tunnel = tunnels.find((t) => t.proto === 'https');
            resolve(tunnel?.public_url || null);
          } catch {
            resolve(null);
          }
        });
      });
      req.on('error', () => {
        if (remaining > 0) setTimeout(() => attempt(remaining - 1), delayMs);
        else resolve(null);
      });
      req.end();
    };
    attempt(retries);
  });

// Re-registers the Telegram webhook with the given base URL.
// Only runs if the bot is already connected and has a valid token.
const autoRegisterTelegramWebhook = async (appBaseUrl, log) => {
  const telegramService = require('./services/telegramService');
  const config = await telegramService.getFullConfig();
  if (!config?.isConnected || !config?.botToken) return;
  const webhookUrl = `${appBaseUrl}/api/telegram/webhook`;
  try {
    await telegramService.setWebhook(config.botToken, webhookUrl, config.secretToken);
    await telegramService.persistChannelConfig({ webhookUrl });
    log.info(`Telegram webhook auto-registered: ${webhookUrl}`);
  } catch (err) {
    log.warn({ err: err.message }, 'Telegram webhook auto-registration failed — re-save config from the UI');
  }
};

const start = async () => {
  try {
    const port = process.env.PORT || 4000;
    const host = process.env.HOST || '127.0.0.1';

    // Socket.IO must be set up BEFORE fastify.listen() — fastify.decorate cannot
    // be called after the server starts. fastify.server (the raw Node http.Server)
    // is available before listen() binds to a port.
    try {
      setupSocketIO(fastify.server);
    } catch (err) {
      fastify.log.warn({ err: err.message }, 'Socket.IO initialization failed');
    }

    // DT-SEC-17: initialise Redis for refresh token persistence.
    // Falls back silently to DB/memory if REDIS_URL is not set or Redis is unreachable.
    try {
      const { tryInitRedis } = require('./services/authService');
      await tryInitRedis();
    } catch (err) {
      fastify.log.warn({ err: err.message }, 'Redis init for auth skipped — using DB/memory fallback');
    }

    await fastify.listen({ port, host });

    // Start message queue worker — falls back silently if Redis is unavailable.
    // Pass the fastify instance so the BullMQ worker can access io and emit
    // Socket.IO events after persisting each message (SEC-11 fix).
    try {
      await messageQueue.startWorker(fastify);
    } catch (err) {
      fastify.log.warn({ err: err.message }, 'messageQueue worker failed to start — using in-memory fallback');
    }

    // Start general-purpose job queue worker — falls back silently if Redis is unavailable.
    try {
      await jobQueue.startJobWorker();
    } catch (err) {
      fastify.log.warn({ err: err.message }, 'jobQueue worker failed to start — using in-memory fallback');
    }

    // Start AI pipeline queue worker — must be started explicitly so BullMQ
    // jobs enqueued by messageQueue are consumed when Redis is available.
    // Without this, ai-pipeline jobs accumulate in Redis but never execute.
    try {
      const { startAiWorker } = require('./queues/aiPipelineQueue');
      await startAiWorker(fastify);
    } catch (err) {
      fastify.log.warn({ err: err.message }, 'aiPipelineQueue worker failed to start — AI pipeline fallback active');
    }

    // Seed initial users so in-memory fallback has working credentials
    try {
      await runSeed();
    } catch (err) {
      fastify.log.warn({ err: err.message }, 'Seed failed — proceeding without seed data');
    }

    // Restore channel configs into memory from DB or dev file store.
    // Must run after seed so the DB pool is ready when db.isConfigured = true.
    // This fixes the "channel shows Disconnected after restart" bug.
    try {
      const telegramService = require('./services/telegramService');
      const whatsappService = require('./services/whatsappService');
      const instagramService = require('./services/instagramService');
      const facebookService = require('./services/facebookService');
      await Promise.all([
        telegramService.initializeFromDb(),
        whatsappService.initializeFromDb(),
        instagramService.initializeFromDb(),
        facebookService.initializeFromDb(),
      ]);
      fastify.log.info('Channel configs restored into memory');
    } catch (err) {
      fastify.log.warn({ err: err.message }, 'Channel config restore failed — channels will show as disconnected until reconfigured');
    }

    // Auto-detect ngrok tunnel in development when APP_URL is not configured.
    // Detects the active HTTPS tunnel URL from ngrok's local API and re-registers
    // the Telegram webhook automatically so incoming messages reach the inbox.
    if (!process.env.APP_URL && process.env.NODE_ENV !== 'production') {
      try {
        const ngrokUrl = await detectNgrokUrl();
        if (ngrokUrl) {
          process.env.APP_URL = ngrokUrl;
          fastify.log.info(`ngrok detected — APP_URL auto-set to ${ngrokUrl}`);
          await autoRegisterTelegramWebhook(ngrokUrl, fastify.log);
        } else {
          fastify.log.warn('APP_URL not set and ngrok not detected — Telegram/WhatsApp webhooks will not receive messages');
        }
      } catch (err) {
        fastify.log.warn({ err: err.message }, 'ngrok auto-detect failed');
      }
    }

    // AN-03: start SLA breach checker — runs immediately then every hour.
    // Marks pqr_tickets with slaDeadline < NOW() and status not in ('resuelto','cerrado') as slaBreached=1.
    try {
      slaBreachChecker.startSlaBreachChecker(fastify);
    } catch (err) {
      fastify.log.warn({ err: err.message }, 'SLA breach checker failed to start');
    }

    // COMP-02: start KB website source resync scheduler — runs immediately then
    // every hour. Re-enqueues 'kb:crawl-website' for sources whose resyncSchedule
    // ('daily'/'weekly') is due.
    try {
      kbResyncScheduler.startKbResyncScheduler(fastify);
    } catch (err) {
      fastify.log.warn({ err: err.message }, 'KB resync scheduler failed to start');
    }

    // Phase 6D: start campaign block rate checker — runs immediately then every 5 minutes.
    // Pauses sending campaigns whose block rate exceeds 1.5% to protect sender reputation.
    try {
      campaignBlockRateChecker.startCampaignBlockRateChecker(() => fastify.io);
    } catch (err) {
      fastify.log.warn({ err: err.message }, 'Campaign block rate checker failed to start');
    }

    // AUDIT-DEAD-03: start email inbox poller — runs immediately then every 5 minutes.
    // Polls IMAP for every tenant with a fully configured inbox (emailService.pollInbox).
    try {
      emailInboxPoller.startEmailInboxPoller(fastify);
    } catch (err) {
      fastify.log.warn({ err: err.message }, 'Email inbox poller failed to start');
    }

    // TODO (AUDIT-DEAD-02 nice-to-have, intentionally omitted): correct agent_capacity
    // drift on startup by calling assignmentService.recalculateAgentLoad(tenantId) for
    // every active tenant. Skipped because there is no existing, already-vetted query
    // to enumerate all tenant IDs (no "SELECT DISTINCT tenantId FROM dbo.tenant_members"
    // or equivalent helper anywhere in the codebase today) — inventing one here risks
    // an unreviewed full-table scan on every boot for a purely corrective, non-blocking
    // nice-to-have. The mandatory fix (decrementing on close, see chatService.js
    // updateConversationStatus) already stops the counter from drifting further;
    // this TODO only covers correcting pre-existing drift. Revisit once a tenant
    // registry/listing helper exists (e.g. alongside a tenants admin endpoint).
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

start();
