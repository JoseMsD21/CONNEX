# CONNEX — System Architecture

> **Version:** 3.1  
> **Last updated:** 2026-07-06 — `AUDIT-MT-02` cerrado: ADR-013 agregado (recomendación de endurecimiento de `assertTenantScope()`, hallazgo de que la función no tiene callers reales en producción). `DOC-04` cerrado previamente: ADR-009 a ADR-012 agregados (cacheManager, jobQueue, cryptoUtils, tenantUtils), redactados a partir de lectura directa del código real. Ver sección 12.  
> **Historial previo:** 2026-06-29 — Sprint Escalabilidad + Seguridad + BYOK + DT-MT-09-WH + ARQU-02 completos. Versiones de stack corregidas (Fastify 5.x, Node >=18.19, Vite 8, mssql 12.x). Directorio queues/ documentado. Utils nuevos agregados (cacheManager, tenantUtils, cryptoUtils, errorTracker, logger). 15+ rutas de Fase 6 y Sprint Escalabilidad agregadas. Room naming Socket.IO corregido. TD-08 y TD-11 cerrados. MT-03 a MT-10 marcados como COMPLETOS. Prefix apiTokensRoutes corregido a /api/tokens.  
> **Status:** Fases 1–5 CERRADAS. Fase 6 (Post-Producción) EN CURSO — Sprint Escalabilidad + Seguridad + BYOK completados (2026-06-29). 365/365 tests.  
> **Owner:** arquitecto--connex · product-owner--architect-superior--connex

---

## Table of Contents

1. [Executive Overview](#1-executive-overview)
2. [System Layers Diagram](#2-system-layers-diagram)
3. [Technology Stack](#3-technology-stack)
4. [Backend Architecture](#4-backend-architecture)
5. [Dual DB / In-Memory Pattern](#5-dual-db--in-memory-pattern)
6. [Frontend Architecture](#6-frontend-architecture)
7. [Authentication & Security Architecture](#7-authentication--security-architecture)
8. [Real-Time Architecture](#8-real-time-architecture)
9. [Channel Architecture](#9-channel-architecture)
10. [Database Architecture](#10-database-architecture)
11. [Multi-Tenant Architecture](#11-multi-tenant-architecture)
12. [Architecture Decision Records](#12-architecture-decision-records)
13. [Technical Debt Register](#13-technical-debt-register)
14. [Product Roadmap](#14-product-roadmap)

---

## 1. Executive Overview

CONNEX es una plataforma omnichannel de atención al cliente que unifica conversaciones de múltiples canales (WhatsApp, Telegram, web, email) en un único dashboard para equipos de soporte.

**Propósito:** Eliminar la fragmentación de canales de atención al cliente en empresas latinoamericanas, comenzando con el mercado colombiano.

**Filosofía de arquitectura:**
- **Developer Experience primero:** el sistema funciona completamente sin infraestructura (SQL Server, Docker) gracias al fallback in-memory. Un desarrollador nuevo puede contribuir en minutos.
- **Escalabilidad incremental:** el código actual ya tiene ganchos para multi-tenant, pero no los expone hasta que sea necesario. Toda tabla tiene `tenantId`.
- **Seguridad por defecto:** el servidor no arranca si falta `JWT_SECRET`. Las rutas privadas requieren declaración explícita de `preHandler: auth`.

**Estado actual:** Fase 6 Post-Producción — EN CURSO. Fases 1–5 completamente cerradas. 365/365 tests. El flujo completo Login → Dashboard → Chat en tiempo real + WhatsApp + Telegram + Facebook + Instagram + Email + IA + Workflows + CRM 360° + PQR + Analytics + Billing + Web Push está operativo. Sprint Escalabilidad completo (2026-06-29): cache LRU+Redis, colas BullMQ duales, 19 índices SQL Server, BYOK AES-256 para Enterprise, config multi-tenant scopeada por tenant.

---

## 2. System Layers Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         EXTERNAL CLIENTS                                │
│                                                                         │
│  Browser (React App)    WhatsApp Business API    Telegram Bot API       │
│  http://localhost:5173  meta webhook callbacks   bot webhook callbacks  │
└────────────┬────────────────────┬────────────────────┬──────────────────┘
             │ HTTP + WebSocket   │ HTTPS POST         │ HTTPS POST
             │ (Axios + Socket.IO)│ (webhook)          │ (webhook)
             ▼                   ▼                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                      BACKEND (Fastify 5.x)                              │
│                      http://localhost:4000                              │
│                                                                         │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │                         Plugins Layer                             │  │
│  │  @fastify/cors  │  @fastify/rate-limit  │  Socket.IO Server       │  │
│  └──────────────────────────────────────────────────────────────────┘  │
│                                                                         │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │                          Routes Layer                             │  │
│  │  /api/auth (+ switch-tenant)  │  /api/chat  │  /api/contacts     │  │
│  │  /api/whatsapp  │  /api/telegram  │  /api/reports                │  │
│  │  /api/notifications  │  /api/channels  │  /api/analytics         │  │
│  │  /api/ai  │  /api/workflows  │  /api/knowledge-base              │  │
│  │  /api/tags  │  /api/pqr  │  /api/tenants  │  /api/agent          │  │
│  │  /api/users  │  /api/health                                       │  │
│  └──────────────────────────────────────────────────────────────────┘  │
│                                                                         │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │                       Middleware Layer                            │  │
│  │  auth.js (JWT verify)  │  resolveTenant.js (tenantId from JWT)   │  │
│  │  requireRole.js (rol mínimo)  │  errorHandler.js (errores)       │  │
│  └──────────────────────────────────────────────────────────────────┘  │
│                                                                         │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │                      Controllers Layer                            │  │
│  │  authController  │  chatController  │  contactsController        │  │
│  │  whatsappController  │  telegramController  │  aiController      │  │
│  │  workflowsController  │  knowledgeBaseController  │  pqrController│  │
│  │  analyticsController  │  reportsController  │  userController    │  │
│  └──────────────────────────────────────────────────────────────────┘  │
│                                                                         │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │                       Services Layer                              │  │
│  │  chatService  │  agentService  │  contactsService                │  │
│  │  whatsappService  │  telegramService  │  tenantMembersService    │  │
│  └──────────────────────────────────────────────────────────────────┘  │
│                                                                         │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │                        Database Layer                             │  │
│  │  sqlServer.js (connect, isConfigured)  │  initDb.js (migrations) │  │
│  └──────────────────────────────────────────────────────────────────┘  │
│                                                                         │
└────────────────────────┬──────────────────────────┬─────────────────────┘
                         │ mssql pool (max 10 conn)  │ In-Memory fallback
              ┌──────────▼──────────┐     ┌──────────▼──────────┐
              │   SQL Server        │     │   JS Arrays         │
              │   connex_dev        │     │   (per-service)     │
              │   (if MSSQL_* env)  │     │   (if no SQL cfg)   │
              └─────────────────────┘     └─────────────────────┘
```

---

## 3. Technology Stack

### Backend

| Tecnología | Versión | Rol | Razón de elección |
|-----------|---------|-----|-------------------|
| Node.js | >= 18.19.0 | Runtime | Ecosistema maduro, async nativo |
| Fastify | 5.8.5 | HTTP Server | 2-3x más rápido que Express, schema validation built-in |
| Socket.IO | 4.7 | Real-time | Compatible con proxies y load balancers (no WebSockets puros) |
| mssql | 12.x | DB client | Driver oficial para SQL Server (CVE GHSA-m5vv-6r4h-3vj9 cerrado) |
| jsonwebtoken | 9.x | JWT | Estándar de la industria |
| bcryptjs | 2.4.3 | Password hash | Brute-force resistant, pure JS (sin binarios nativos) |
| @fastify/rate-limit | 10.x | Rate limiting | Integrado con Fastify, global: true — 100 req/IP/min |
| @fastify/cors | 11.x | CORS | Control de orígenes permitidos |
| @fastify/helmet | 13.x | Security headers | CSP, HSTS, noSniff, xssProtection |
| @fastify/cookie | 10.x | Cookies | Lectura de cookies HttpOnly en handlers |
| @fastify/swagger | 9.x | API docs | OpenAPI 3.0 — solo en NODE_ENV != production |
| ioredis | — | Redis client | Cache LRU+Redis (cacheManager) + BullMQ connection |
| bullmq | — | Queue | Cola incoming-messages + ai-pipeline (si REDIS_URL definida) |
| uuid | 10.x | ID generation | UUID v4 — seguro para multi-tenant |
| dotenv | 16.x | Config | Variables de entorno desde `.env` |

### Frontend

| Tecnología | Versión | Rol | Razón de elección |
|-----------|---------|-----|-------------------|
| React | 18.2 | UI framework | Ecosistema, team familiarity |
| Vite | 8.0 | Build tool | HMR ultrarrápido, zero config |
| Tailwind CSS | 3.3 | Styling | Utility-first, dark theme nativo |
| React Router | 6.14 | Routing | Estándar de facto para SPA React |
| axios | 1.4 | HTTP client | Interceptors para JWT, mejor DX que fetch |
| socket.io-client | 4.8.3 | WebSocket | Pair con servidor Socket.IO |
| lucide-react | 0.575 | Icons | Ligero, consistente, tree-shakeable |
| react-icons/si | 5.x | Icons (logos) | Simple Icons — logos de marcas (WhatsApp, Telegram, etc.) |

### Infrastructure (dev)

| Herramienta | Versión | Propósito |
|-------------|---------|-----------|
| nodemon | 3.x | Hot-reload del backend |
| Node --test | built-in | Test runner (sin Jest/Mocha) |

---

## 4. Backend Architecture

### Flujo de una petición HTTP

```
Incoming HTTP Request
        │
        ▼
  CORS check (@fastify/cors)
  Rate limit check (si aplica)
        │
        ▼
  Route match (routes/*.js)
        │
        ├── public route? → skip preHandler
        │
        └── private route? → preHandler: auth.js
                                  │
                                  ├── jwt.verify() → OK
                                  │   request.user = { sub, email, role }
                                  │
                                  └── jwt.verify() → FAIL → 401 Unauthorized
        │
        ▼
  Controller (controllers/*.js)
  ┌─────────────────────────────────────────┐
  │ 1. const { campo } = request.body || {} │
  │ 2. Validate inputs                      │
  │ 3. const result = await service.method()│
  │ 4. return sendSuccess/sendError(reply)  │
  └─────────────────────────────────────────┘
        │
        ▼
  Service (services/*.js)
  ┌─────────────────────────────────────────┐
  │ if (db.isConfigured) {                  │
  │   try { SQL query } catch { warn }      │
  │ }                                       │
  │ // fallback: array JS                   │
  └─────────────────────────────────────────┘
        │
        ▼
  utils/response.js
  sendSuccess(reply, data, statusCode)
  → { success: true, data: {...} }
```

### Estructura de directorios

```
backend/src/
├── index.js          — Bootstrap, plugins, routes, Socket.IO init, ngrok auto-detect
├── controllers/      — HTTP layer: extraer params, validar, llamar service
│   ├── authController.js        — login, register, refresh, switchTenant
│   ├── chatController.js        — conversations + messages + assign + export + summary
│   ├── contactsController.js    — CRM básico
│   ├── whatsappController.js    — webhook + config + send
│   ├── telegramController.js    — webhook + config + send
│   ├── instagramController.js   — webhook + config + send — Fase 6C
│   ├── facebookController.js    — webhook + config + send — Fase 6C
│   ├── emailController.js       — SMTP/IMAP config + send — Fase 6D
│   ├── channelsController.js    — GET /api/channels/status
│   ├── reportsController.js     — GET /api/reports/stats, POST /api/reports/generate
│   ├── jobsController.js        — GET /api/jobs/:jobId/status — Sprint Escalabilidad
│   ├── analyticsController.js   — 4 endpoints analytics avanzado — Fase 5
│   ├── notificationsController.js — GET/PUT /api/notifications/prefs
│   ├── aiController.js          — GET/PUT /api/ai/config (+ BYOK), GET /api/ai/usage, POST /api/ai/suggest-reply — Fase 3 + BILLING-IA-08
│   ├── knowledgeBaseController.js — CRUD + search /api/knowledge-base — Fase 3
│   ├── knowledgeBaseDocumentController.js — documents CRUD + ai agents CRUD /api/kb — Fase 6B
│   ├── workflowsController.js   — CRUD + toggle — Fase 3
│   ├── userController.js        — PATCH /api/users/me
│   ├── pqrController.js         — CRUD + estado público — Fase 4
│   ├── assignmentController.js  — config asignación + agent-load — Fase 4
│   ├── agentController.js       — PUT /api/agent/status — Fase 4
│   ├── crmContactsController.js — canales, historial 360°, stats, campos custom — Fase 4
│   ├── quickRepliesController.js  — GET/POST/DELETE /api/chat/quick-replies — Fase 6A
│   ├── conversationStatusesController.js — conversation-statuses CRUD — Fase 6A
│   ├── commentsController.js    — notas internas /api/chat/conversations/:id/comments — Fase 6C
│   ├── campaignController.js    — campañas bulk WhatsApp — Fase 6D
│   ├── searchController.js      — GET /api/search (Meilisearch) — Fase 6E
│   ├── billingController.js     — Stripe + Wompi + planes — Fase 6E
│   ├── apiTokensController.js   — CRUD /api/tokens — Fase 5
│   └── tenantMembersController.js — CRUD miembros + invitaciones — Fase 5
├── services/         — Business logic: SQL o fallback in-memory
├── routes/           — Route declarations con preHandlers
├── middleware/
│   ├── auth.js           — JWT verification → request.user
│   ├── resolveTenant.js  — tenantId del JWT → request.tenantId — Fase 5
│   ├── requireRole.js    — rol mínimo requerido — Fase 5
│   ├── checkUsageLimits.js — límites de uso por plan del tenant — Fase 5
│   ├── authApiToken.js   — Bearer token M2M → request.tenantId — Fase 5
│   └── errorHandler.js   — Fastify setErrorHandler + GlitchTip reporting
├── db/
│   ├── sqlServer.js  — Pool mssql, exports: { connect, mssql, config, isConfigured }
│   ├── initDb.js     — Idempotent table creation (IF NOT EXISTS) — 40+ tablas Fases 1–6
│   ├── migrationRunner.js — Mecanismo de migraciones versionadas
│   ├── migrations/
│   │   └── 001_performance_indexes.sql — 19 índices SQL Server — Sprint Escalabilidad
│   └── seed.js       — Pre-populate 7 usuarios de prueba
├── queues/           — Sistema de colas asíncronas
│   ├── messageQueue.js     — Cola BullMQ incoming-messages (+ fallback webhookQueue) — Fase 2 + ARQU-02
│   ├── aiPipelineQueue.js  — Cola BullMQ ai-pipeline separada — ARQU-02
│   ├── redisConnection.js  — Factory createRedisConnection() para BullMQ — ARQU-02
│   └── jobQueue.js         — Cola general async in-process con BullMQ — Sprint Escalabilidad
└── utils/
    ├── response.js         — sendSuccess(), sendError()
    ├── webhookHelper.js    — emitToRoom(), emitBroadcast() — Fase 2
    ├── channelBase.js      — normalizeIncomingMessage(), findOrCreateConversationByParticipant(), retryWithBackoff() — Fase 2
    ├── channelConfigBase.js — fetchSafeConfig/getFullConfig/persistConfig/initializeConfigFromDb — Fase 2
    ├── webhookQueue.js     — enqueue(), getQueueDepth(), isProcessing() — Fase 2
    ├── aiPipeline.js       — runPipeline() workflows→KB→sentimiento→Claude — Fase 3
    ├── sentimentAnalyzer.js — analyze() via Claude API — Fase 3
    ├── cacheManager.js     — Cache LRU+Redis dos capas: get(), set(), invalidate(), invalidatePattern() — Sprint Escalabilidad
    ├── tenantUtils.js      — assertTenantScope(), validateTenantId() para RLS — Sprint Escalabilidad
    ├── cryptoUtils.js      — AES-256-CBC encryptApiKey()/decryptApiKey() con IV aleatorio — BILLING-IA-08
    ├── errorTracker.js     — GlitchTip/Sentry no-op si GLITCHTIP_DSN no definida — Fase 6E
    └── logger.js           — Logger estructurado Axiom; no-op si AXIOM_TOKEN no definido — Fase 6E
```

### Registro de rutas en index.js

```js
// Fase 1
fastify.register(authRoutes,          { prefix: '/api/auth' });          // login, register, refresh, logout, change-password, switch-tenant
fastify.register(chatRoutes,          { prefix: '/api/chat' });          // conversations + messages + assign + export + summary
fastify.register(contactsRoutes,      { prefix: '/api/contacts' });      // CRM básico
fastify.register(whatsappRoutes,      { prefix: '/api/whatsapp' });
fastify.register(telegramRoutes,      { prefix: '/api/telegram' });
fastify.register(reportsRoutes,       { prefix: '/api/reports' });       // stats + generate (async job)
fastify.register(notificationsRoutes, { prefix: '/api/notifications' });
fastify.register(usersRoutes,         { prefix: '/api/users' });         // PATCH /api/users/me
// Fase 2
fastify.register(channelsRoutes,      { prefix: '/api/channels' });      // status + emailRoutes bajo /email
// Fase 3
fastify.register(aiRoutes,            { prefix: '/api/ai' });
fastify.register(workflowsRoutes,     { prefix: '/api/workflows' });
fastify.register(knowledgeBaseRoutes, { prefix: '/api/knowledge-base' });
// Fase 4
fastify.register(tagsRoutes,          { prefix: '/api/tags' });
fastify.register(pqrRoutes,           { prefix: '/api/pqr' });
fastify.register(assignmentRoutes,    { prefix: '/api/tenants' });       // config asignación + agent-load
fastify.register(agentRoutes,         { prefix: '/api/agent' });         // PUT /api/agent/status
fastify.register(crmContactsRoutes,   { prefix: '/api/contacts' });      // canales, historial 360°, stats, campos custom
fastify.register(conversationTagsRoutes, { prefix: '/api/chat' });       // tags en conversaciones
// Fase 5
fastify.register(analyticsRoutes,     { prefix: '/api/analytics' });     // 4 endpoints analytics
fastify.register(tenantMembersRoutes, { prefix: '/api/tenants' });       // CRUD miembros
fastify.register(apiTokensRoutes,     { prefix: '/api/tokens' });        // CRUD API tokens — prefijo CORRECTO: /api/tokens (no /api/tenants)
// Fase 6 — Sprint Fases 6B-6E (2026-06-27) + Sprint Escalabilidad (2026-06-29)
fastify.register(kbRoutes,            { prefix: '/api/kb' });            // documents CRUD + ai agents CRUD (RAG Phase 6B)
fastify.register(facebookRoutes,      { prefix: '/api/facebook' });      // Facebook Messenger — Fase 6C
fastify.register(instagramRoutes,     { prefix: '/api/instagram' });     // Instagram Direct — Fase 6C
fastify.register(commentsRoutes,      { prefix: '/api/chat' });          // notas internas /conversations/:id/comments — Fase 6C
fastify.register(campaignRoutes,      { prefix: '/api/campaigns' });     // campañas bulk WhatsApp — Fase 6D
fastify.register(emailRoutes,         { prefix: '/api/channels' });      // email: /channels/email/config + /send — Fase 6D
fastify.register(searchRoutes,        { prefix: '/api/search' });        // Meilisearch full-text — Fase 6E
fastify.register(billingRoutes,       { prefix: '/api/billing' });       // Stripe + Wompi + planes — Fase 6E
fastify.register(pushRoutes,          { prefix: '/api/push' });          // Web Push VAPID — Fase 6E
fastify.register(jobsRoutes,          { prefix: '/api/jobs' });          // status de jobs async — Sprint Escalabilidad
fastify.register(pipelineRoutes,      { prefix: '/api/pipeline' });      // Kanban de ventas — Sprint 6
fastify.get('/api/health', ...);
```

---

## 5. Dual DB / In-Memory Pattern

Este patrón es el núcleo de la Developer Experience de CONNEX. Permite que el sistema funcione sin ninguna base de datos instalada.

### Lógica de activación

```
db.isConfigured = true   si: mssql instalado + al menos una MSSQL_* var definida
db.isConfigured = false  si: no hay MSSQL_* vars en el entorno
```

### Patrón canónico (en todos los services):

```js
const doOperation = async (param) => {
  // Construir el objeto de resultado independientemente del almacenamiento
  const item = buildItem(param);

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await pool.request()
        .input('id', db.mssql.NVarChar(50), item.id)
        .input('name', db.mssql.NVarChar(200), item.name)
        .query('INSERT INTO dbo.tabla (id, name) VALUES (@id, @name)');
      return item;
    } catch (err) {
      // WARN (no ERROR) — el fallback es comportamiento esperado
      console.warn('DB doOperation failed, falling back to memory:', err.message);
      // NO hacer return aquí — continúa al fallback
    }
  }

  // Fallback: equivalente en array JS
  inMemoryItems.push(item);
  return item;
};
```

### Arrays in-memory por service

| Service | Variable | Datos pre-poblados |
|---------|----------|--------------------|
| authController.js | `inMemoryUsers[]`, `inMemoryTenants[]`, `inMemoryMemberships[]` | 7 usuarios por seed.js; tenant 'default' |
| chatService.js | `conversations[]` | 1 conversación demo |
| agentService.js | `agents[]` | 2 agentes demo con UUIDs estables |
| contactsService.js | `contacts[]` | 3 contactos demo con UUIDs estables |
| whatsappService.js | `channelConfig` | Objeto vacío |
| telegramService.js | `channelConfig` | Objeto vacío |
| notificationsService.js | `inMemoryPrefs[]` | Vacío |
| reportsService.js | — | Datos estáticos de demo |
| aiService.js | `DEFAULT_AI_CONFIG` | `isEnabled: false` |
| knowledgeBaseService.js | `inMemoryArticles[]` | Vacío |
| workflowsService.js | `inMemoryWorkflows[]` | Vacío |
| tagsService.js | `inMemoryTags[]`, `inMemoryConvTags[]` | Vacío |
| pqrService.js | `inMemoryTickets[]` | Vacío |
| assignmentService.js | `inMemoryAgentCapacity[]`, `inMemoryAssignmentConfig[]` | Config 'default' con mode manual |

### Invariante crítica

> **El fallback in-memory NUNCA debe romperse.** Es la garantía de que el proyecto funciona sin infraestructura. Cualquier cambio en los services debe mantener el bloque fallback funcionando correctamente.

---

## 6. Frontend Architecture

### Flujo de navegación

```
App.jsx
  │
  ├── isAuthenticated=true?
  │     └── render <Dashboard />  (fuera del Router)
  │           ├── Sidebar (setActiveView)
  │           ├── Header
  │           └── activeView switch:
  │                 ├── 'inbox'    → <Inbox />
  │                 ├── 'contacts' → <Contacts />
  │                 ├── 'reports'  → <Reports />
  │                 └── 'settings' → <Settings />
  │
  └── isAuthenticated=false?
        └── <BrowserRouter>
              ├── /          → <Landing />
              ├── /login     → <Login />
              ├── /caracteristicas → <CaracteristicasPage />
              └── ... otras páginas públicas
```

### Capa de servicios frontend

```
components/*.jsx
    │ import (never apiClient directly)
    ▼
hooks/use*.js
    │ import
    ▼
services/*Service.js
    │ import
    ▼
services/api.js        ← axios instance
                          baseURL: VITE_API_URL
                          interceptor: Authorization: Bearer TOKEN
    │ HTTP
    ▼
Backend API
```

### Persistencia de autenticación

```js
// App.jsx — inicialización
// Lee connex_user de localStorage para saber si hay sesión activa.
// La validez real la confirma la cookie HttpOnly connex_access (el servidor la verifica).
const [isAuthenticated, setIsAuthenticated] = useState(
  !!localStorage.getItem('connex_user')
);

// Login.jsx — después del login exitoso
// El backend emite cookies HttpOnly connex_access + connex_refresh.
// El frontend guarda solo el objeto user (no sensible) en localStorage para UX.
localStorage.setItem('connex_user', JSON.stringify(user));
setIsAuthenticated(true);

// Sidebar.jsx — logout
// POST /api/auth/logout → servidor borra refreshTokenStore + Set-Cookie Max-Age=0
localStorage.removeItem('connex_user');
setIsAuthenticated(false);
```

**El JWT nunca se guarda en localStorage.** Las cookies HttpOnly son inaccesibles desde JavaScript y resisten ataques XSS.

---

## 7. Authentication & Security Architecture

### JWT Flow completo (cookies HttpOnly — SEC-08 resuelto)

```
1. POST /api/auth/login
   Body: { email, password }
        │
        ▼
   authController.login()
   ├── SQL disponible? → SELECT user WHERE email = @email
   │                    bcrypt.compare(password, passwordHash)
   └── Fallback? → busca en inMemoryUsers[]
                   bcrypt.compare(password, hash)
        │
        ▼
   jwt.sign({ sub, email, role, tenantId, tenantRole }, JWT_SECRET, { expiresIn: '15m' })  ← access token (MT-02)
   jwt.sign({ sub }, JWT_SECRET, { expiresIn: '7d' })                                     ← refresh token
        │
        ▼
   Set-Cookie: connex_access=<access_token>;  HttpOnly; SameSite=Strict
   Set-Cookie: connex_refresh=<refresh_token>; HttpOnly; SameSite=Strict
   Response body: { user } — sin token en body

2. Cada request subsecuente:
   Navegador envía cookie connex_access automáticamente (withCredentials: true)
        │
        ▼
   auth.js middleware:
   ├── Lee request.cookies.connex_access (preferido)
   ├── Fallback: Authorization: Bearer <token> (para tests con curl)
   ├── jwt.verify(token, JWT_SECRET) → OK
   │   request.user = { sub, email, role, tenantId, tenantRole, iat, exp }
   └── jwt.verify() → FAIL → sendError(reply, 'Unauthorized', 401)

3. Si connex_access expira (401 + code: TOKEN_EXPIRED):
   api.js interceptor → POST /api/auth/refresh silenciosamente
        │
        ▼
   authController.refresh() → verifica connex_refresh contra refreshTokenStore
   → emite nuevo connex_access (15 min) via Set-Cookie
   → api.js reintenta el request original — transparente al componente
```

### Constantes de seguridad

| Constante | Valor | Archivo |
|-----------|-------|---------|
| `JWT_SECRET` | `process.env.JWT_SECRET` (obligatorio — server no arranca sin él) | authController.js |
| `ACCESS_TOKEN_EXPIRES` | `'15m'` | authController.js |
| `REFRESH_TOKEN_EXPIRES` | `'7d'` | authController.js |
| `BCRYPT_ROUNDS` | `10` | authController.js |
| `MIN_PASSWORD_LENGTH` | `8` | authController.js |
| `GENERIC_AUTH_ERROR` | `'Credenciales inválidas'` | authController.js |

### Endpoints públicos

Solo estos endpoints no requieren JWT:

```
GET  /api/health
POST /api/auth/login
POST /api/auth/register
GET  /api/whatsapp/webhook   (verificación Meta)
POST /api/whatsapp/webhook   (mensajes entrantes Meta)
POST /api/telegram/webhook   (updates Telegram)
GET  /api/pqr/:radicado      (consulta pública de ticket PQR por radicado — Fase 4)
```

### Rate limiting

```js
// authRoutes.js
fastify.post('/login', {
  config: { rateLimit: { max: 5, timeWindow: '15 minutes' } }
}, authController.login);
```

---

## 8. Real-Time Architecture

### Inicialización de Socket.IO

Socket.IO se inicializa **una sola vez** en `index.js`, después de que el servidor HTTP está escuchando. Se decora en la instancia de Fastify para acceso global:

```js
fastify.decorate('io', io);
// Acceso desde controllers: request.server.io
```

### Room naming convention

| Room | Formato | Subscribers |
|------|---------|-------------|
| Conversación (tenant-scoped) | `tenant:{tenantId}:conversation:{conversationId}` | Agentes del tenant que tienen abierta esa conversación |
| Tenant broadcast | `tenant:{tenantId}` | Todos los sockets del tenant |
| Broadcast global | (sin room) | Todos los clientes conectados |

> **Nota:** El formato legacy `conversation:{conversationId}` fue eliminado en Fase 2 (BUG-CRITICO-RT-02). Todo el código usa el formato tenant-scoped. La documentación anterior que mostraba el formato sin prefijo de tenant estaba desactualizada.

### Event catalog

| Evento | Dirección | Room destino | Trigger |
|--------|-----------|-------------|---------|
| `joinConversation` | client→server | — | Cliente abre una conversación |
| `leaveConversation` | client→server | — | Cliente cierra una conversación |
| `sendMessage` | client→server | — | P2P alternativo al REST |
| `message` | server→room | `tenant:{tenantId}:conversation:{id}` | REST POST /messages o webhook |
| `agentAssigned` | server→room | `tenant:{tenantId}:conversation:{id}` | PUT /assign |
| `conversationAssigned` | server→room | `tenant:{tenantId}:conversation:{id}` | POST /assign-agent |
| `newWhatsAppMessage` | server→broadcast | `tenant:{tenantId}` | Webhook WhatsApp recibido |
| `newTelegramMessage` | server→broadcast | `tenant:{tenantId}` | Webhook Telegram recibido |
| `newFacebookMessage` | server→broadcast | `tenant:{tenantId}` | Webhook Facebook Messenger recibido |
| `newInstagramMessage` | server→broadcast | `tenant:{tenantId}` | Webhook Instagram Direct recibido |
| `conversationEscalated` | server→broadcast | `tenant:{tenantId}` | Pipeline IA detecta escalación |
| `conversationDeleted` | server→broadcast | `tenant:{tenantId}` | DELETE /conversations/:id |

### Flujo de mensaje en tiempo real

```
Agente escribe mensaje en Inbox.jsx
    │
    ▼ POST /api/chat/conversations/:id/messages
    │
    ▼ chatController.postMessage()
    │   chatService.addMessage() → INSERT + UPDATE lastMessage
    │
    ▼ request.server.io.to('tenant:{tenantId}:conversation:{id}').emit('message', {
    │     conversationId,
    │     message: { id, content, senderId, createdAt }
    │   })
    │
    ▼ Todos los sockets del tenant en room de la conversación reciben el evento
      → Inbox.jsx actualiza la lista de mensajes en tiempo real
```

---

## 9. Channel Architecture

### Módulos compartidos (Fase 2)

```
backend/src/utils/
├── webhookHelper.js     emitToRoom(server, room, event, data)
│                        emitBroadcast(server, event, data)
│                        Centraliza emisión de Socket.IO — elimina duplicación entre controllers
│
├── channelBase.js       normalizeIncomingMessage({ senderId, text, senderName, channel })
│                        findOrCreateConversationByParticipant(participantId, displayName, channel)
│                        retryWithBackoff(asyncFn, maxRetries=3, baseDelayMs=1000)
│                        Constantes: MAX_SEND_RETRIES=3, RETRY_BASE_DELAY_MS=1000
│
└── webhookQueue.js      enqueue(jobFn)     — encola async fn para ejecución serial vía setImmediate
                         getQueueDepth()    — número de jobs pendientes
                         isProcessing()     — true si hay un job ejecutándose
                         Sin Redis. Cola in-process. Migración a BullMQ en Fase 3 si volumen lo justifica.
```

### Flujo de mensaje entrante con cola (Fase 2)

```
POST /api/whatsapp/webhook (o /api/telegram/webhook)
        │
        ▼ Validar firma HMAC (WA) o secretToken (TG) — ANTES de encolar
        │
        ▼ reply.status(200).send()  ← Meta/Telegram NO espera el procesamiento
        │
        ▼ webhookQueue.enqueue(async () => {
              result = await channelService.processIncomingWebhook(body)
              if (!result) return
              emitToRoom(server, `conversation:${result.conversation.id}`, 'message', {...})
              emitBroadcast(server, 'newWhatsAppMessage' | 'newTelegramMessage', {...})
          })
          └── Los jobs se procesan en SERIE — previene race conditions en findOrCreate
```

### Lógica de retry para envíos (Fase 2)

```
sendWhatsAppMessage(toPhone, text, config)
sendTelegramMessage(chatId, text, botToken)
        │
        ▼ retryWithBackoff(() => callExternalApi(payload), 3, 1000)
              Intento 1 → falla → espera 1000ms
              Intento 2 → falla → espera 2000ms
              Intento 3 → falla → channelConfigMemory.lastError = err.message → throw
                        → éxito → return resultado
```

### WhatsApp (Meta Business Cloud API)

```
Configuración:
  Agente → Settings → Integraciones → WhatsApp
  PUT /api/whatsapp/config { phoneNumberId, accessToken, verifyToken, businessAccountId, appSecret }
        │
        ▼
  Meta verifica webhook:
  GET /api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=...
        │
        ▼
  Meta registra webhook URL → empieza a enviar mensajes

Mensaje entrante (Fase 2 con cola):
  Meta → POST /api/whatsapp/webhook
        │
        ▼ isValidWhatsAppSignature(rawBody, hmacHeader, appSecret) ← HMAC-SHA256 (SEC-06)
        ▼ reply.status(200).send()
        ▼ webhookQueue.enqueue(async () => {
              result = whatsappService.processIncomingWebhook(body)
                ├── findOrCreateConversationByParticipant(phone, name, 'whatsapp')
                ├── chatService.addMessage(...)
                └── updateLastMessageAt() → channelConfigMemory + DB
              emitToRoom(server, room, 'message', {...})
              emitBroadcast(server, 'newWhatsAppMessage', {...})
          })
```

### Telegram (Bot API)

```
Configuración:
  Agente → Settings → Integraciones → Telegram
  PUT /api/telegram/config { botToken, webhookUrl, secretToken }
        │
        ▼ telegramService.saveConfig()
        │   Telegram getMe() → valida botToken
        │   Telegram setWebhook(webhookUrl, secretToken) → registra webhook automáticamente

Mensaje entrante (Fase 2 con cola):
  Telegram → POST /api/telegram/webhook
    Header: x-telegram-bot-api-secret-token: {secretToken}
        │
        ▼ incomingSecret === config.secretToken ← validación (SEC-07)
        ▼ reply.status(200).send()
        ▼ webhookQueue.enqueue(async () => {
              result = telegramService.processIncomingWebhook(body)
                ├── findOrCreateConversationByParticipant(chatId, name, 'telegram')
                ├── chatService.addMessage(...)
                └── updateLastMessageAt() → channelConfigMemory + DB
              emitToRoom(server, room, 'message', {...})
              emitBroadcast(server, 'newTelegramMessage', {...})
          })
```

### Panel de estado de canales (Fase 2)

```
GET /api/channels/status (JWT requerido)
        │
        ▼ channelStatusService.getChannelsStatus()
              [whatsappService.getFullConfig(), telegramService.getFullConfig()]
                └── Cada config tiene: isConnected, lastMessageAt, lastError
              webhookQueue.getQueueDepth() → queueDepth compartido
        │
        ▼ Response: { channels: [{ name, isConnected, lastMessageAt, lastError, queueDepth }] }

Migraciones DB (Fase 2):
  whatsapp_channels: + lastMessageAt DATETIME2 NULL, + lastError NVARCHAR(500) NULL
  telegram_channels: + lastMessageAt DATETIME2 NULL, + lastError NVARCHAR(500) NULL
  Función: migrateChannelStatusColumns() en initDb.js — idempotente (IF NOT EXISTS)
```

---

## 10. Database Architecture

### Diagrama de entidades

```
tenants (1) ──────────────────────────── (*) tenant_members (*) ──── (1) users
    │                                                                      
    │ (1)                                                                  
    │                                                                      
    ├── (*) conversations                                                  
    │         │                                                            
    │         │ (1) ──── (*) messages                                      
    │         │                                                            
    │         └── (n) ──── (1) agents (assignedTo)                        
    │                                                                      
    ├── (*) contacts                                                       
    ├── (*) whatsapp_channels                                              
    └── (*) telegram_channels                                              
```

### Resumen de tablas

| Tabla | Fase | Propósito | Filas estimadas |
|-------|------|-----------|----------------|
| tenants | 1 | Organizaciones/clientes del SaaS | Baja (una por empresa) |
| users | 1 | Usuarios del sistema | Media (decenas por tenant) |
| agents | 1 | Agentes de atención (legacy) | Media (decenas por tenant) |
| tenant_members | 1 | Relación user↔tenant con rol | Media |
| conversations | 1 | Conversaciones con clientes | Alta (miles/mes) |
| messages | 1 | Mensajes individuales | Muy alta (decenas de miles/mes) |
| whatsapp_channels | 1 | Configuración de canal WhatsApp | Una por tenant |
| telegram_channels | 1 | Configuración de canal Telegram | Una por tenant |
| contacts | 1+4 | CRM de clientes (13 columnas nuevas en Fase 4) | Alta (cientos/miles por tenant) |
| notification_prefs | 1 | Preferencias de notificación por usuario | Una por usuario |
| conversation_audit | 1 | Registro inmutable de cambios de estado | Alta (una fila por cambio) |
| roles | 2 | Permisos granulares por tenant | Baja (4 roles sistema por tenant) |
| tenant_invitations | 2 | Invitaciones por email para unirse al tenant | Media (una por invitación) |
| api_tokens | 2 | Tokens M2M con hash bcrypt | Baja (pocos por tenant) |
| ai_configs | 3 | Config IA por tenant (upsert — 1 fila por tenant) | Una por tenant |
| ai_interactions | 3 | Log de cada llamada al LLM | Alta (una por mensaje IA) |
| workflows | 3 | Automatizaciones "si X entonces Y" | Baja (máx 20 activos/tenant) |
| knowledge_base | 3 | Artículos RAG por tenant | Media (decenas por tenant) |
| tags | 4 | Etiquetas por tenant con color | Baja (decenas por tenant) |
| conversation_tags | 4 | Asociación N:M conversaciones↔tags | Media |
| pqr_tickets | 4 | PQR colombiano con radicado único y SLA | Media (cientos/mes) |
| contact_channels | 4 | Canales adicionales por contacto | Media |
| contact_custom_field_definitions | 4 | Campos custom por tenant | Baja |
| agent_capacity | 4 | Carga activa del agente para asignación automática | Una por agente activo |
| tenant_assignment_config | 4 | Config de asignación por tenant (upsert) | Una por tenant |

### Estrategia de indexación

```sql
-- Conversaciones: filtrar por tenant + estado + fecha
CREATE INDEX IX_Conversations_Tenant ON dbo.conversations(tenantId, status, createdAt)

-- Mensajes: cargar thread de una conversación
CREATE INDEX IX_Messages_Tenant ON dbo.messages(tenantId, conversationId, createdAt)
```

### Convenciones de tipos SQL

| Uso | Tipo | Ejemplo |
|-----|------|---------|
| IDs | NVARCHAR(50) | id, tenantId, userId |
| Nombres | NVARCHAR(200) | name, title |
| Tokens/URLs | NVARCHAR(500) | accessToken, webhookUrl |
| Texto libre | NVARCHAR(MAX) | content, notes, metadata |
| Booleanos | BIT | isActive, isConnected |
| Fechas UTC | DATETIME2 DEFAULT SYSUTCDATETIME() | createdAt, updatedAt |
| Enteros | INT | maxAgents, maxConversations |

### Política de campos sensibles

| Tabla | Campo | Política |
|-------|-------|----------|
| users | passwordHash | Nunca incluir en SELECT de respuesta |
| whatsapp_channels | accessToken | Nunca devolver en GET /config |
| telegram_channels | botToken | Nunca devolver en GET /config |

---

## 11. Multi-Tenant Architecture

**Estado:** OPERATIVO — MT-01 a MT-10 completados (2026-06-13)

### Flujo de autenticación multi-tenant

1. Login: `POST /api/auth/login` → JWT con `tenantId` + `tenantRole`
2. Switch de tenant: `POST /api/auth/switch-tenant` → nuevo JWT con el tenant seleccionado
3. Listar tenants: `GET /api/auth/tenants` → lista de membresías activas del usuario

```
POST /api/auth/login
  ├── SQL disponible? → JOIN tenant_members + tenants → membership + tenantName
  └── Fallback? → membership con tenantId='default', tenantName='Default Tenant'
        │
        ▼ signAccessToken(user, membership)
        { sub, email, role, tenantId, tenantRole }
        │
        ▼ buildPublicUser(user, membership)
        { id, email, name, role, tenantId, tenantName, tenantRole }
        ← devuelto en body y guardado en localStorage como connex_user

POST /api/auth/switch-tenant { tenantId }
  ├── Verifica membresía activa en tenant_members
  ├── Emite nuevas cookies connex_access + connex_refresh
  └── Devuelve { tenantId, tenantRole } para actualizar connex_user en localStorage
```

### Middleware chain

Para rutas protegidas con aislamiento de tenant:

```js
preHandler: [auth, resolveTenant]
// 1. auth.js: verifica JWT → inyecta request.user
// 2. resolveTenant.js: verifica membresía activa → inyecta request.tenantId, request.tenantRole
```

Para rutas con control de rol mínimo:

```js
preHandler: [auth, resolveTenant, requireRole(['owner', 'admin'])]
```

### Aislamiento de datos

- Todos los services filtran por `tenantId` en SQL (`WHERE tenantId = @tenantId`) y en fallback in-memory (`.filter(item => item.tenantId === tenantId)`)
- Los controllers leen `request.tenantId` del middleware — nunca `request.user?.tenantId` directamente
- Los tenantMembersController valida que el URL param `:tenantId` coincida con el JWT tenantId (doble barrera)

### Socket.IO multi-tenant

Room naming: `tenant:{tenantId}:conversation:{conversationId}`
- Los clientes hacen `joinConversation` con este formato
- El middleware del socket verifica que el `requestedTenantId` coincida con `socket.tenantId`
- Todos los `emitToRoom` en controllers y pipeline de IA usan el room tenant-scoped

### Tabla de componentes MT

| Componente | Archivo | Estado |
|------------|---------|--------|
| Middleware resolveTenant | `backend/src/middleware/resolveTenant.js` | OPERATIVO |
| Middleware requireRole | `backend/src/middleware/requireRole.js` | OPERATIVO |
| JWT con tenantId+tenantRole | `backend/src/controllers/authController.js` | OPERATIVO |
| Switch tenant endpoint | `POST /api/auth/switch-tenant` | OPERATIVO |
| Tabla tenant_members | `backend/src/db/initDb.js` | OPERATIVO |
| Tabla tenant_invitations | `backend/src/db/initDb.js` | OPERATIVO |
| CRUD miembros + invitaciones | `backend/src/services/tenantMembersService.js` | OPERATIVO |
| Panel Team en Settings | `frontend/src/components/Settings.jsx` | OPERATIVO — invite, remove, cambio de rol |
| TenantSwitcher | `frontend/src/components/TenantSwitcher.jsx` | OPERATIVO |
| Rooms Socket.IO tenant-scoped | `backend/src/index.js` + controllers | OPERATIVO |

### Restricciones no negociables (vigentes)

- Un request autenticado NUNCA puede acceder a datos de un tenant al que el usuario no pertenece
- Toda tabla nueva requiere `tenantId NOT NULL`
- El superadmin de plataforma (role='admin' en tabla users) NO puede leer conversaciones, mensajes ni contactos de ningún tenant
- El fallback in-memory siempre filtra por `tenantId`
- Leer `docs/architecture/ARCHITECTURE_MULTITENANT.md` antes de extender la arquitectura multi-tenant

---

## 12. Architecture Decision Records

### ADR-001: Fastify sobre Express

**Contexto:** Necesitábamos un framework HTTP para Node.js.  
**Opciones:** Express, Fastify, Hapi, Koa  
**Decisión:** Fastify  
**Razones:**
- 2-3x mejor throughput que Express en benchmarks reales
- Schema validation JSON built-in (aunque no la usamos aún)
- Plugin system más organizado que Express middleware
- Soporte nativo para async/await sin wrappers

**Consecuencias:** Menor cantidad de recursos de la comunidad vs Express, pero la API es muy similar.

---

### ADR-002: SQL Server sobre MongoDB/PostgreSQL

**Contexto:** Elección de base de datos principal.  
**Opciones:** MongoDB, PostgreSQL, MySQL, SQL Server  
**Decisión:** SQL Server  
**Razones:**
- Requerimiento explícito del cliente/proyecto
- Familiaridad del equipo con T-SQL
- mssql driver maduro para Node.js

**Consecuencias:** Más costoso en producción (licencias), pero Express Edition es gratuita para desarrollo.

---

### ADR-003: Fallback in-memory como ciudadano de primera clase

**Contexto:** La fricción de instalar SQL Server para contribuir al proyecto era alta.  
**Opciones:** Docker obligatorio, SQLite para dev, in-memory puro  
**Decisión:** In-memory con mismo contrato de API que los services SQL  
**Razones:**
- Zero setup para nuevos desarrolladores
- Tests corren sin infraestructura
- Demo instantáneo sin persistencia

**Consecuencias:** Duplicación de lógica en cada service (SQL + array). Requiere disciplina para mantener el fallback actualizado.

---

### ADR-004: JWT stateless sobre sesiones en DB

**Contexto:** Estrategia de autenticación.  
**Opciones:** Sessions en DB, Redis sessions, JWT stateless  
**Decisión:** JWT stateless  
**Razones:**
- Escala horizontalmente sin sticky sessions ni Redis
- Funciona con el fallback in-memory (sin DB de sesiones)
- Estándar conocido por el equipo

**Consecuencias:** Tokens no pueden invalidarse antes de expirar. Cuando se roba un token, es válido por hasta 7 días. Solución futura: refresh token de corta duración.

---

### ADR-005: Socket.IO sobre WebSockets puros

**Contexto:** Implementar mensajería en tiempo real.  
**Opciones:** WebSockets puros (ws), Socket.IO, Server-Sent Events  
**Decisión:** Socket.IO  
**Razones:**
- Auto-reconnection built-in
- Compatible con proxies y load balancers que no soportan WebSocket
- Room management built-in (fundamental para nuestro caso de uso)
- Fallback a long-polling cuando WebSocket no está disponible

**Consecuencias:** Overhead de protocolo vs WebSockets puros, dependencia adicional. Aceptable dado que el sistema no maneja millones de usuarios en esta fase.

---

### ADR-006: React + Vite sobre Next.js

**Contexto:** Framework del frontend.  
**Opciones:** Next.js, Create React App, Vite + React  
**Decisión:** Vite + React  
**Razones:**
- No necesitamos SSR en esta fase (dashboard privado, no SEO-sensitive)
- Vite es significativamente más rápido que CRA en dev
- Menor complejidad que Next.js para un SPA

**Consecuencias:** Si en Fase 5 se necesita SEO (landing pública), habrá que migrar la landing a Next.js o usar un generador estático separado.

---

### ADR-007: UUID v4 para IDs

**Contexto:** Estrategia de generación de IDs.  
**Opciones:** IDs incrementales (1, 2, 3...), CUID, UUID v4  
**Decisión:** UUID v4  
**Razones:**
- No expone conteos de entidades (seguridad)
- Funciona correctamente en multi-tenant sin colisiones
- Compatible con el fallback in-memory (no depende de DB para generar)

**Consecuencias:** Los IDs son más largos (36 chars). Hay que indexar correctamente para que las queries sean eficientes.

---

### ADR-008: Mantener `dbo.tenants.subscriptionPlan` junto a `plan` (por ahora) tras el backfill de datos

**Estado:** ACEPTADO — decisión de `db--admin--connex`, 2026-07-04.
**Contexto:** `AUDIT-CRIT-04` detectó que `dbo.tenants.plan` (agregada como `ALTER TABLE ... ADD plan NVARCHAR(50) DEFAULT 'trial'` en `initDb.js` línea ~1133) nunca recibió el DEFAULT en filas preexistentes porque SQL Server no lo aplica retroactivamente sin `WITH VALUES`. El fix defensivo (`COALESCE(plan, subscriptionPlan, 'free')`) ya está aplicado en `authApiToken.js` y `tenantMembersController.js`. La migración `006_backfill_tenants_plan.sql` (`backend/src/db/migrations/`) resuelve el backfill de datos (`UPDATE ... SET plan = COALESCE(subscriptionPlan, 'free') WHERE plan IS NULL`). Queda pendiente la pregunta separada: ¿se elimina la columna legado `subscriptionPlan` ahora que `plan` está respaldada, o se mantienen ambas?

**Verificación de código antes de decidir (2026-07-04):**
- `subscriptionPlan` es `NOT NULL DEFAULT 'free'` desde Fase 1 (`initDb.js:42`). Ningún código de la aplicación la escribe después del INSERT inicial de un tenant (`authService.js:319` la deja en su default al crear un tenant nuevo) — es decir, hoy es un valor congelado, nunca actualizado tras la creación.
- `plan` sí se actualiza activamente en cada pago aprobado (`stripeService.js`, `wompiService.js`) y es la única columna que refleja el plan real vigente de un tenant.
- Grep de todo el repositorio confirma que `subscriptionPlan` solo aparece en 3 archivos de código (`initDb.js`, `authApiToken.js`, `tenantMembersController.js`, los dos últimos ya con el fallback `COALESCE`) y en documentación — ningún componente de frontend ni ningún test depende de ella directamente.
- Ningún entorno de producción real ha ejecutado todavía ninguna migración de este proyecto — `006_backfill_tenants_plan.sql` sería la primera vez que se corre una migración SQL contra una base de datos real.

**Opciones consideradas:**
- **(a) Eliminar `subscriptionPlan` ahora**, en la misma ventana en que se aplica el backfill de `006`, y simplificar el `COALESCE` a solo `plan`.
- **(b) Mantener ambas columnas indefinidamente** como red de seguridad permanente.
- **(c, decisión tomada) Diferir la eliminación a una migración futura separada**, condicionada a que se cumplan checkpoints operativos concretos — no es "nunca borrar" ni "borrar ya", es secuenciar el riesgo.

**Decisión:** Opción (c). Se ejecuta `006_backfill_tenants_plan.sql` ahora (solo backfill de datos, sin DDL destructivo). La eliminación de `subscriptionPlan` se pospone a una migración `00N_drop_tenants_subscription_plan.sql` futura, que solo debe escribirse cuando **ambas** condiciones se cumplan:
1. Al menos un ciclo completo de deploy a producción real ha corrido con `006` aplicada y verificada (es decir, ya existe al menos una migración real ejecutada con éxito en este proyecto — hoy no existe ninguna, este sería el primer precedente).
2. `MULTI_TENANT_STRICT=true` está activo en producción (criterios G-03 a G-10 de `MULTITENANT_ACTIVATION_CRITERIA.md` cumplidos), momento en el que de todas formas hay que tocar `dbo.tenants` con la migración del tenant `'default'` — es más eficiente agrupar el DROP COLUMN con esa ventana de mantenimiento ya planeada que abrir una ventana adicional solo para esto.

**Razones:**
- Regla del proyecto: "ante duda entre conveniencia y seguridad, elige seguridad" — un `DROP COLUMN` es irreversible sin restore desde backup; un backfill (`UPDATE`) no lo es. No tiene sentido combinar la primera operación DDL destructiva del proyecto con la primera migración de datos real que se ejecuta contra un entorno real.
- El costo de mantener la columna es objetivamente bajo: `NVARCHAR(50)` en una tabla `tenants` (cardinalidad de decenas/cientos de filas en esta fase, no una tabla de alto volumen como `messages`). No hay presión de storage ni de performance que justifique apurar el DROP.
- `subscriptionPlan` hoy es inerte (sin escritura activa, solo lectura de respaldo) — no representa un riesgo de inconsistencia mientras nadie vuelva a escribirle. El riesgo real no es "dejarla", es "que alguien la reactive por error"; ese riesgo se mitiga con este ADR + el comentario ya presente en `006_backfill_tenants_plan.sql`, no con un DROP apurado.
- Agrupar el DROP con la migración del tenant `'default'` (que de todas formas requiere ventana de mantenimiento, backup previo y `BEGIN TRANSACTION` sobre `dbo.tenants` y tablas relacionadas, ver sección 3 de `MULTITENANT_ACTIVATION_CRITERIA.md`) evita una ventana de mantenimiento extra solo para una columna que ya no aporta valor pero tampoco genera daño activo.

**Consecuencias:**
- `dbo.tenants` conserva una columna muerta (`subscriptionPlan`) por un período indeterminado, hasta que se cumplan los dos checkpoints. Debe quedar documentado en `docs/reference/DATABASE.md` como "legacy — no escribir, solo lectura de fallback" para que nadie la reintroduzca en código nuevo.
- El `COALESCE(plan, subscriptionPlan, 'free')` en `authApiToken.js`/`tenantMembersController.js` se mantiene sin cambios hasta que se elimine la columna — en ese momento ambos sitios deben simplificarse a leer solo `plan` en el mismo commit que el DROP.
- Esta decisión no bloquea ni depende de la activación de `MULTI_TENANT_STRICT` — son dos migraciones independientes que conviene ejecutar en la misma ventana de mantenimiento cuando ambas estén listas, no que una espere a la otra.

---

### ADR-009: Cache de dos capas — LRU in-process + Redis opcional (`cacheManager.js`)

**Contexto:** Endpoints de alta frecuencia (estado de canales, quick replies, artículos de knowledge base, métricas, perfil de usuario) repetían la misma query SQL en cada request, generando carga innecesaria sobre SQL Server. El Sprint Escalabilidad (2026-06-29) requería una capa de cache sin sacrificar el Developer Experience del proyecto (funcionar sin infraestructura externa).
**Opciones:** Solo Redis (requiere infraestructura externa siempre activa), solo LRU in-process (no se comparte entre instancias y se pierde en cada reinicio), cache de dos capas (LRU siempre activo + Redis opcional como capa 2)
**Decisión:** Cache de dos capas, implementado en `backend/src/utils/cacheManager.js`: `LRUCache` (`lru-cache@10`, `max: 500` entradas) siempre activo como Tier 1; Redis vía `ioredis` se activa solo si `REDIS_URL` está definida como Tier 2. Cualquier fallo de Redis se loguea con `console.warn` y la operación continúa solo con LRU — nunca lanza error hacia el caller.
**Razones:**
- Mantiene el mismo principio que el fallback in-memory de la base de datos: el sistema funciona completo sin infraestructura externa.
- TTLs calibrados por dominio según la volatilidad real de los datos: `TTL_CHANNELS` (300s), `TTL_QUICK_REPLIES` (600s), `TTL_KNOWLEDGE_BASE` (900s), `TTL_METRICS` (120s), `TTL_USER_PROFILE` (60s).
- `get()` hace backfill de LRU desde Redis usando el TTL más conservador (`TTL_USER_PROFILE`, 60s) tras un miss local, para no servir datos más allá de su expiración real en Redis.
- `invalidatePattern()` usa `SCAN` + `DEL` en Redis (nunca `KEYS`) para no bloquear el servidor bajo carga.
- En modo test (`NODE_ENV=test`) todo TTL se fuerza a 1 segundo, para que los tests nunca dependan de datos cacheados obsoletos.

**Consecuencias:** Sin `REDIS_URL`, cada instancia de backend mantiene su propio cache LRU aislado — en un despliegue con múltiples instancias (escalado horizontal) esto puede causar inconsistencias breves entre instancias hasta que cada TTL expira localmente. Esto es aceptable con una sola instancia (estado actual), pero cuando el proyecto escale horizontalmente, activar `REDIS_URL` en producción deja de ser opcional y pasa a ser requisito de consistencia entre instancias. Además, `invalidate()`/`invalidatePattern()` deben invocarse explícitamente tras cada mutación de datos cacheados — no hay invalidación automática por escritura.

---

### ADR-010: Cola in-process + BullMQ opcional para jobs generales (`jobQueue.js`)

**Contexto:** Operaciones que tardan más de lo aceptable para una respuesta HTTP síncrona (ej. `POST /api/reports/generate`) necesitaban ejecutarse en segundo plano con seguimiento de estado vía `GET /api/jobs/:jobId/status`. El proyecto ya tenía dos colas con la misma filosofía para otros dominios: `messageQueue.js` (cola `incoming-messages`, mensajes entrantes de canales) y `aiPipelineQueue.js` (cola `ai-pipeline`, separada del pipeline de IA — ver ADR ARQU-02 en `docs/COMPLETED.md`). Faltaba el equivalente para jobs de propósito general no atados a canales ni a IA.
**Opciones:** BullMQ obligatorio (requiere Redis siempre disponible), cola in-process pura (`Map` + `setImmediate`, sin persistencia ni reintentos), cola in-process por defecto + BullMQ como upgrade opcional si `REDIS_URL` está definida — replicando el patrón ya validado de `messageQueue.js`/`aiPipelineQueue.js`
**Decisión:** Cola in-process por defecto + BullMQ opcional, implementada en `backend/src/queues/jobQueue.js` con la API `registerWorker(jobType, handlerFn)`, `enqueueJob(jobType, payload)`, `getJobStatus(jobId)`, `startJobWorker()`, `closeJobQueue()`. Cuando `REDIS_URL` está definida, usa BullMQ con la cola `general-jobs` (nombre deliberadamente distinto de `incoming-messages` y `ai-pipeline` — las tres colas son completamente independientes), con `MAX_JOB_ATTEMPTS=3` y backoff exponencial (`BACKOFF_DELAY_MS=1000`). Sin Redis, cae a `jobStatusMap` (Map en memoria) + `setImmediate`, sin reintentos automáticos.
**Razones:**
- Consistencia arquitectónica: la misma filosofía "in-process por defecto, BullMQ como upgrade opcional sin reescritura" ya validada en `messageQueue.js` y `aiPipelineQueue.js` se replica aquí — quien entiende una cola del proyecto entiende las tres.
- El servidor nunca falla al arrancar por falta de Redis: `tryInitBullMQ()` atrapa cualquier error de conexión y cae al fallback in-process con un `console.warn`.
- BullMQ requiere conexiones IORedis separadas para Queue, Worker y lectura de estado (`createRedisConnections()`) porque el Worker usa comandos bloqueantes (`BLMOVE`/`BRPOP`) que monopolizan la conexión — compartirla con las otras causaría stalls silenciosos bajo carga.
- Se agregó `jobDeadLetterStore` como ledger de trazabilidad (mejora de auditoría interna, `AUDIT-MEDIO`): un job que falla permanentemente, o que queda huérfano por un reinicio del proceso a mitad de ejecución, deja un rastro (`markFailed`/`markRunning`/`markResolved`) en vez de desaparecer sin dejar evidencia. `recoverOrphanedJobs()` corre automáticamente al inicio de `startJobWorker()` para recuperar jobs que quedaron en estado `'running'` tras un reinicio abrupto del proceso.

**Consecuencias:** Sin Redis, el estado de los jobs vive solo en memoria del proceso (`jobStatusMap`) — un reinicio del backend pierde el historial de jobs que no se hayan consultado a tiempo. Con Redis, el estado persiste 24h (`REDIS_JOB_TTL_SECONDS=86400`) independientemente del ciclo de vida del proceso Node. Mantener tres colas independientes (`incoming-messages`, `ai-pipeline`, `general-jobs`) implica más superficie operativa que una única cola compartida cuando Redis está activo, pero evita que un job lento de un dominio bloquee a los otros dos.

---

### ADR-011: `crypto` nativo de Node.js con AES-256-CBC para BYOK (`cryptoUtils.js`)

**Contexto:** `BILLING-IA-08` introdujo BYOK (Bring Your Own Key): tenants Enterprise pueden guardar su propia API key de proveedor de IA (Claude/OpenAI) en `dbo.ai_configs`. Esa clave debe cifrarse en reposo — en texto plano sería una filtración crítica ante cualquier acceso no autorizado a la base de datos.
**Opciones:** Librería externa de cifrado de alto nivel (ej. `node-forge`, `crypto-js`), servicio externo de KMS (AWS KMS, Azure Key Vault), módulo `crypto` nativo de Node.js con AES-256-CBC
**Decisión:** Módulo `crypto` nativo (sin dependencia npm adicional), algoritmo `aes-256-cbc`, implementado en `backend/src/utils/cryptoUtils.js`. `encryptApiKey(plaintext)` genera un IV aleatorio de 16 bytes (`crypto.randomBytes(IV_BYTE_LENGTH)`) en cada llamada y devuelve el string `iv_hex:ciphertext_hex`. `decryptApiKey(ciphertext)` separa el IV del ciphertext por el separador `:`, reconstruye ambos `Buffer` desde hex, y usa `crypto.createDecipheriv()` con el mismo algoritmo. La clave de 32 bytes se deriva de `process.env.ENCRYPTION_KEY` vía `deriveEncryptionKey()`, que acepta tres formatos de entrada (64 chars hex, 44 chars base64, o 32 chars ASCII) y lanza un error explícito si la variable falta o el formato es inválido — nunca usa una clave por defecto.
**Razones:**
- `crypto` es parte del runtime de Node.js: cero dependencias nuevas, cero superficie de ataque adicional de una librería de terceros con su propio ciclo de parches.
- AES-256-CBC es un algoritmo estándar, ampliamente auditado, con soporte de aceleración por hardware (AES-NI) en la mayoría de CPUs de producción — no había necesidad de un algoritmo propietario ni de reinventar la rueda.
- Un IV aleatorio por cifrado (nunca reutilizado, nunca derivado del plaintext) es el requisito mínimo de seguridad de CBC — reutilizar un IV entre cifrados con la misma clave filtra información sobre el plaintext. Queda garantizado por diseño: `crypto.randomBytes(IV_BYTE_LENGTH)` se invoca en cada llamada a `encryptApiKey()`.
- Evita depender de un servicio externo de KMS: sin costo adicional, sin latencia de red, sin una cuenta cloud nueva (AWS/Azure) para una feature que hoy solo aplica a tenants Enterprise.
- `isEncryptedValue()` hace idempotente cualquier backfill o migración futura: un valor que ya matchea el patrón `iv_hex:ciphertext_hex` nunca se re-encripta accidentalmente.

**Consecuencias:** AES-256-CBC no provee autenticación de integridad (no es un modo AEAD como GCM) — un actor con acceso de escritura directo a la base de datos podría alterar el ciphertext sin que `decryptApiKey()` lo detecte siempre como manipulación (solo fallaría si el padding queda corrupto). Dado que el ciphertext vive bajo los mismos controles de acceso que el resto de la DB, y que ese actor ya tendría un acceso mucho más amplio, este trade-off se aceptó conscientemente; si se requiere integridad explícita a futuro, migrar a `aes-256-gcm` es el camino natural (el formato cambiaría a `iv:ciphertext:authTag`). Si `ENCRYPTION_KEY` se pierde o se rota sin un plan de re-cifrado, todas las API keys BYOK guardadas quedan irrecuperables — comportamiento deliberado: `deriveEncryptionKey()` siempre lanza error explícito en ese caso, nunca falla en silencio.

---

### ADR-012: Row-Level Security a nivel de aplicación en vez de RLS nativo de SQL Server (`tenantUtils.js`)

**Contexto:** CONNEX es multi-tenant: toda tabla de negocio tiene `tenantId`, y ningún request autenticado debe poder leer o modificar datos de un tenant distinto al suyo. Se necesitaba un mecanismo consistente para verificar ese scope en el momento en que un recurso ya fue cargado por su ID (ej. `GET /conversations/:id`), como capa adicional sobre el filtro `WHERE tenantId = @tenantId` que cada query SQL ya aplica.
**Opciones:** Row-Level Security nativo de SQL Server (`CREATE SECURITY POLICY` + funciones de predicado por sesión), verificación manual de `tenantId` únicamente en cada query SQL sin capa adicional, helpers de aplicación invocados explícitamente en controllers/services tras cargar un recurso
**Decisión:** Helpers de aplicación en `backend/src/utils/tenantUtils.js`:
- `validateTenantId(tenantId)` — lanza un error con `statusCode=400` ("tenantId requerido") si `tenantId` es falsy, la cadena literal `'undefined'`, o vacío. Previene que una query se ejecute alguna vez sin un tenantId válido propagado.
- `assertTenantScope(tenantId, resourceTenantId)` — compara el tenantId del request contra el tenantId real del recurso ya cargado. Su comportamiento depende de `MULTI_TENANT_STRICT` (`process.env.MULTI_TENANT_STRICT === 'true'`):
  - **Modo strict** (`MULTI_TENANT_STRICT=true`): si no coinciden, lanza un `Error` con `statusCode=403` ("Acceso denegado: recurso fuera del scope del tenant") — bloquea la request.
  - **Modo no-strict** (default actual, `MULTI_TENANT_STRICT` no definida): si no coinciden, solo emite `console.warn('[RLS] Cross-tenant access attempt: ...')` y la función retorna normalmente — **no bloquea la request**.

**Razones:**
- RLS nativo de SQL Server (opción descartada) requeriría propagar el `tenantId` de sesión vía `SESSION_CONTEXT` o un rol por conexión en cada conexión del pool `mssql` — incompatible con el patrón actual de un pool compartido (máx. 10 conexiones) reutilizado entre requests de distintos tenants, y no aplicaría en absoluto al fallback in-memory, que no tiene motor SQL sobre el cual definir una security policy. Habría exigido reescribir la capa de acceso a datos completa.
- Los helpers de aplicación funcionan idénticamente contra SQL Server y contra el fallback in-memory — ninguna alternativa evaluada cumple esa invariante no negociable del proyecto.
- `assertTenantScope()` se diseñó como defensa en profundidad *adicional* sobre el filtro `WHERE tenantId` ya presente en cada query — no lo reemplaza. Cubre el caso en que un ID de recurso llega desde una fuente no confiable (ej. un parámetro de URL) y el filtro de tenant de la query se omitió por error humano.
- El modo no-strict como default permitió desplegar el chequeo de forma incremental, observando vía logs si hay falsos positivos, antes de convertirlo en bloqueante para tráfico real.

**Consecuencias:**
- **Decisión pendiente — no resuelta por este ADR:** hoy, en modo no-strict (el default vigente en todos los entornos), `assertTenantScope()` es una protección puramente informativa — un intento real de acceso cross-tenant solo genera un `console.warn` y la request continúa sin bloquearse. Si esto es aceptable como diseño permanente, o si debe endurecerse (activar `MULTI_TENANT_STRICT=true` como default, o cambiar la política) antes de considerar el aislamiento multi-tenant "completo", es una decisión asignada a `db--admin--connex` + `arquitecto--connex` — ver `docs/PENDING.md` → "Plan de Trabajo Segmentado por Agente" → `db--admin--connex` → tarea 1 ("ADR de `AUDIT-MT-02`"). Los criterios formales para activar `MULTI_TENANT_STRICT=true` en producción están en `docs/deployment/MULTITENANT_ACTIVATION_CRITERIA.md`.
- Cualquier código nuevo que cargue un recurso por ID debe invocar `assertTenantScope()` explícitamente — no hay enforcement automático a nivel de framework ni de ORM; omitir la llamada es un error humano posible, mitigado hoy solo por revisión de código.

---

### ADR-013: Endurecimiento de `assertTenantScope()` — de "warning permanente" a "bloqueo obligatorio activado por fases" (`AUDIT-MT-02`)

**Contexto:** ADR-012 documentó el comportamiento actual de `assertTenantScope()` pero remitió explícitamente la decisión de si el modo no-strict (solo `console.warn`, sin bloquear) es aceptable como diseño permanente, o si debe endurecerse antes de considerar "completo" el aislamiento multi-tenant. Esta tarea (`AUDIT-MT-02`, asignada a `db--admin--connex`) resuelve esa decisión pendiente. Es insumo directo y bloqueante para `arquitecto--connex` (tarea "Veredicto AUDIT-MT-BLOCKER", `docs/PENDING.md` línea 146) y para `seguridad--connex` (tarea 3, firma conjunta del veredicto de activación de `MULTI_TENANT_STRICT=true`).

Al leer el código real (no solo `docs/architecture/ARCHITECTURE.md`), aparece un hallazgo que cambia el peso de la decisión: **`assertTenantScope()` no tiene ningún caller en código de producción hoy.** Un `grep` dirigido de `assertTenantScope` y de `tenantUtils` en todo `backend/src/` solo devuelve la propia definición (`backend/src/utils/tenantUtils.js:11`) y su comentario JSDoc (`tenantUtils.js:3`) — ningún controller ni service la importa o invoca. El único lugar que la ejercita es su test unitario (`backend/test/tenantUtils.test.js:28`), que fuerza `MULTI_TENANT_STRICT='true'` en un `before()` (línea 18) para probar la rama de bloqueo de forma aislada, sin pasar nunca por una request HTTP real. Es decir: la "defensa en profundidad" que ADR-012 describe (sección "Razones", tercer punto) es hoy teórica — no protege nada en producción porque nadie la llama, independientemente de si `MULTI_TENANT_STRICT` está en `true` o `false`.

Lo que sí existe en producción es un patrón distinto y más limitado: guards ad-hoc por archivo que verifican únicamente que `tenantId` no venga vacío bajo modo strict (no verifican que un recurso ya cargado pertenezca al tenant correcto, que es el propósito específico de `assertTenantScope`). Ejemplos confirmados por grep: `backend/src/controllers/chatController.js:21`, `commentsController.js:15`, `pipelineController.js:14`, `quickRepliesController.js:11`, `conversationStatusesController.js:11`, `backend/src/services/contactsService.js:15` y `:169`, `knowledgeBaseService.js:35`, `reportsService.js:105`, `workflowsService.js:27`, `tenantMembersService.js:112`, `backend/src/utils/aiPipeline.js:37`, `backend/src/services/chatService.js:20`. Todos comparten el condicional `if (process.env.MULTI_TENANT_STRICT === 'true' && !tenantId)` (o variante sin el `&&`) — cubren "falta el tenantId", no "el recurso cargado no pertenece a este tenant". El caso que `assertTenantScope()` fue diseñada para cubrir (un ID de recurso llega desde una fuente no confiable, ej. `:id` en la URL, y el `WHERE tenantId` de la query se omitió por error humano) sigue sin ningún control real hoy, en ningún modo.

**Opciones consideradas:**
- **(a) Dejar el modo no-strict como diseño permanente** — aceptar que `assertTenantScope()` seguirá siendo solo informativa indefinidamente, incluso después de activar `MULTI_TENANT_STRICT=true` en producción.
- **(b) Cambiar el default de la función a bloqueante siempre**, sin condicionarlo a `MULTI_TENANT_STRICT`, eliminando el modo no-strict del código.
- **(c, decisión tomada) Endurecer en dos frentes independientes, secuenciados:** (1) cablear `assertTenantScope()` en los puntos reales de carga de recursos por ID — hoy inexistente, es la brecha más urgente porque no depende de ningún flag; (2) mantener el comportamiento condicional a `MULTI_TENANT_STRICT` ya implementado (no tocar `tenantUtils.js`), y recomendar que el modo no-strict se trate explícitamente como **transitorio** (válido solo mientras el único tenant real en producción es `'default'`), no como política final — la activación de `MULTI_TENANT_STRICT=true` sigue gobernada por los criterios G-03 a G-10 ya definidos en `docs/deployment/MULTITENANT_ACTIVATION_CRITERIA.md`, este ADR no los reemplaza ni los adelanta.

**Decisión:** Opción (c). Recomendación técnica formal para `arquitecto--connex` + `seguridad--connex`:

1. **No es aceptable como diseño permanente** que `assertTenantScope()` se quede en modo "solo advierte" de forma indefinida una vez que existan tenants reales distintos en producción — el propio ADR-012 la justifica como "defensa en profundidad", y una defensa que nunca bloquea deja de serlo en la práctica. El modo no-strict es razonable *hoy*, mientras el único tenant activo en producción es `'default'` (no hay tráfico cross-tenant real que proteger), pero deja de serlo en el momento en que se complete la migración de G-03 a G-10 — en ese punto, mantenerlo en modo warning sería dejar el control opcional exactamente cuando empieza a importar.
2. **Antes de eso, hay una brecha más urgente que resolver primero y que no depende de ningún flag:** `assertTenantScope()` debe cablearse en los controllers/services que cargan un recurso por ID desde un parámetro no confiable (conversación, contacto, ticket PQR, etc.) — hoy no la invoca nadie, así que activar `MULTI_TENANT_STRICT=true` en producción **no añadiría ninguna protección real vía esta función**, porque no hay ningún caller que la ejecute. Esta tarea de cableado corresponde a `backend--dev--connex`, no a este ADR, pero debe quedar como prerrequisito explícito del veredicto de `arquitecto--connex`.
3. La activación de `MULTI_TENANT_STRICT=true` en sí (que sí cambiaría el comportamiento de los guards ad-hoc ya listados) sigue correctamente gobernada por `MULTITENANT_ACTIVATION_CRITERIA.md` — este ADR no recomienda adelantarla ni activarla como parte de este cierre.

**Razones:**
- Regla del proyecto ("ante duda entre conveniencia y seguridad, elige seguridad") aplica de forma distinta a cada uno de los dos problemas encontrados: el cableado faltante (punto 2) no tiene ningún costo de negocio en resolverlo — es simplemente invocar una función pura ya escrita y testeada en los puntos correctos; el cambio de default a bloqueante (punto 1) sí tiene costo operativo real (falsos positivos contra el tenant `'default'` mientras conviven datos de un solo tenant) y por eso permanece correctamente atado a los criterios G-03–G-10 ya existentes, no se apura.
- Encontrar que la función no tiene callers reales es una evidencia más fuerte para "hay que endurecer" que el trade-off descrito originalmente en ADR-012: no se trata solo de "el warning no bloquea", sino de que el mecanismo de defensa en profundidad prometido no se ejecuta en ningún request real hoy. Recomendar solo "activar `MULTI_TENANT_STRICT=true`" sin mencionar el cableado ausente habría dado una falsa sensación de que activar el flag ya resuelve el problema — no lo resuelve por sí solo para esta función específica.
- Mantener el condicional en `tenantUtils.js` (no eliminar el modo no-strict del código, opción (b) descartada) preserva la reversibilidad y el mismo patrón ya validado en el resto del proyecto (guards condicionados a `MULTI_TENANT_STRICT`), evitando una segunda fuente de verdad sobre cuándo bloquear.

**Consecuencias:**
- Esta recomendación no cierra `AUDIT-MT-02` como "endurecido" — deja dos acciones de seguimiento explícitas y con dueño: (1) `backend--dev--connex` debe cablear `assertTenantScope()` en los puntos de carga de recursos por ID (nueva tarea, no existente aún en `docs/PENDING.md` antes de este ADR); (2) `arquitecto--connex` + `seguridad--connex` deben tratar "modo no-strict permanente" como **no aceptable** en su veredicto de `AUDIT-MT-BLOCKER`, condicionando la salida del estado transitorio a la finalización de G-03–G-10, no a un plazo arbitrario.
- Mientras el cableado del punto 2 de la Decisión no se implemente, `MULTI_TENANT_STRICT=true` seguirá sin aportar ninguna protección adicional específicamente vía `assertTenantScope()` — sí la sigue aportando vía los guards ad-hoc ya listados (que cubren un caso distinto: tenantId ausente, no recurso cross-tenant).
- No se modifica `backend/src/utils/tenantUtils.js` como parte de este ADR — es una recomendación de política y de cableado, no un cambio de código. El fallback en memoria no se ve afectado: `assertTenantScope()` es agnóstica a SQL Server vs memoria por diseño (opera solo sobre los dos strings `tenantId` que recibe).

---

## 13. Technical Debt Register

| ID | Severidad | Área | Descripción | Impacto | Plan |
|----|-----------|------|-------------|---------|------|
| ~~TD-01~~ | ~~🔴 Alto~~ | ~~Seguridad~~ | ~~JWT_SECRET en historial de git~~ | **CERRADO** — credenciales rotadas | — |
| ~~TD-02~~ | ~~🟡 Medio~~ | ~~Auth~~ | ~~No hay refresh token~~ | **CERRADO** — access 15min + refresh 7d HttpOnly | — |
| ~~TD-03~~ | ~~🟡 Medio~~ | ~~DB~~ | ~~`trustServerCertificate: true` hardcodeado~~ | **CERRADO** — condicional `process.env.NODE_ENV !== 'production'` | — |
| ~~TD-10~~ | ~~🟡 Medio~~ | ~~Backend~~ | ~~No hay helmet/CSP headers~~ | **CERRADO** — `@fastify/helmet@13` con CSP, HSTS, noSniff, xssProtection | — |
| ~~TD-08~~ | ~~🟠 Bajo~~ | ~~Backend~~ | ~~Logger no estructurado (console.warn/error)~~ | **CERRADO** — `logger.js` con ingesta Axiom implementado en Fase 6E; `errorTracker.js` con GlitchTip para 5xx | — |
| ~~TD-11~~ | ~~🟠 Bajo~~ | ~~Auth~~ | ~~`refreshTokenStore` en memoria no sobrevive reinicios~~ | **CERRADO** — refresh token store migrado a jerarquía Redis → DB → Map (DT-SEC-17 resuelto 2026-06-17) | — |
| ~~TD-12~~ | ~~🟠 Bajo~~ | ~~Multi-tenant~~ | ~~`tenantId='default'` hardcodeado en 6 services~~ | **CERRADO** — MT-03/MT-04 completados. Guards IS_STRICT implementados. `tenantUtils.assertTenantScope()` en Sprint Escalabilidad | — |
| TD-06 | 🟠 Bajo | Testing | CI/CD configurado pero `deploy-staging.yml` tiene step de deploy como placeholder | Deploy a staging no automatizado | Completar step de deploy en deploy-staging.yml |
| TD-07 | 🟠 Bajo | DB | `migrationRunner.js` existe pero no se usa en CI | Difícil rastrear migraciones en producción | Activar en pipeline CI/CD |
| TD-13 | 🟡 Medio | IA | Búsqueda KB es LIKE keyword, no embeddings semánticos | Precisión RAG limitada | `embeddingHelper.js` existe para RAG semántico — pendiente de integración completa |

---

## 14. Product Roadmap

### Fase 1 — Estabilización (CERRADA — 100% completa)

| Item | Estado |
|------|--------|
| Servidor Fastify + CORS + Socket.IO + JWT | ✅ |
| Auth: register, login, change-password | ✅ |
| Conversaciones CRUD + paginación + filtros | ✅ |
| Mensajes REST + broadcast Socket.IO | ✅ |
| WhatsApp webhook + config + send (con HMAC-SHA256) | ✅ |
| Telegram webhook + config + send (con secretToken) | ✅ |
| Landing + Login + Dashboard UI completa | ✅ |
| Rate limiting en auth | ✅ |
| Multi-tenant base (tabla tenants + tenantId) | ✅ |
| Tests de integración (59 casos, auth + chat + contacts + channels + integration) | ✅ |
| Contacts backend completo (GET, POST, PUT, DELETE + tests) | ✅ |
| Reports backend (GET /api/reports/stats — SQL + fallback) | ✅ |
| Reports frontend (useReportsStats hook + res.data.data correcto) | ✅ |
| Notifications backend (GET/PUT /api/notifications/prefs) | ✅ |

### Fase 2 — Canales (CERRADA — 100% completa)

| Item | Estado |
|------|--------|
| webhookQueue.js — cola in-process FIFO | ✅ |
| channelBase.js — findOrCreate + normalizeMessage + retryWithBackoff | ✅ |
| webhookHelper.js — emitToRoom + emitBroadcast centralizados | ✅ |
| GET /api/channels/status — panel de estado WA + TG | ✅ |
| lastMessageAt + lastError en tablas de canales | ✅ |
| Retry con backoff exponencial (3 intentos, 1s/2s/4s) | ✅ |
| Asignación PATCH /conversations/:id/assign + Socket.IO | ✅ |
| Exportación CSV GET /conversations/export con BOM UTF-8 | ✅ |
| OnboardingWizard modal 4 pasos | ✅ |
| ngrok helper para desarrollo local con webhooks | ✅ |
| Facebook Messenger / Instagram Direct | Pospuesto — Meta App Review puede tardar semanas |

### Fase 3 — IA y Automatización (CERRADA — 100% completa)

| Item | Estado |
|------|--------|
| Claude API integration (`aiService.js` + prompt caching) + soporte multi-proveedor (`generateResponse` / `callClaude` / `callOpenAi` / `dispatchToProvider`) | ✅ |
| Sistema RAG (`knowledgeBaseService.js` — CRUD + `searchRelevant()`) | ✅ |
| Workflows visuales (`workflowsService.js` — CRUD + `evaluateWorkflows()` + caché 60s) | ✅ |
| Análisis de sentimiento (`sentimentAnalyzer.js` via Claude API) | ✅ |
| Pipeline IA (`aiPipeline.js` — workflows→KB→sentimiento→Claude→log→Socket.IO) | ✅ |
| Tablas DB (`ai_configs`, `ai_interactions`, `workflows`, `knowledge_base`) | ✅ |
| Frontend KnowledgeBase.jsx + Workflows.jsx + Settings Brain | ✅ |
| Inbox badge IA + banner `conversationEscalated` | ✅ |
| Workflow actions assign/tag ejecutan acciones reales (IA-03) | ✅ |
| Tests (ai.test.js + workflows.test.js + knowledge_base.test.js) | ✅ |

### Fase 4 — CRM Avanzado (CERRADA — 100% completa)

| Item | Estado |
|------|--------|
| Tags y segmentación (`tags`, `conversation_tags`) | ✅ |
| Asignación automática por carga de agente (`agent_capacity`, `tenant_assignment_config`) | ✅ |
| CRM Contactos 360° multi-canal (`contact_channels`, `contact_custom_field_definitions`, 13 columnas nuevas en `contacts`) | ✅ |
| PQR colombiano con radicado único y SLA (`pqr_tickets`) | ✅ |
| Exportación CSV conversaciones (BOM UTF-8, filtros, filename español) | ✅ |
| Frontend Tags en Inbox (FE-01) + AgentStatus en Header (FE-02) + Panel PQR (FE-05) | ✅ |

### Fase 5 — Empresarial / Multi-tenant (CERRADA — 100% completa)

| Item | Estado |
|------|--------|
| MT-01: `resolveTenant.js` + índices DB + columnas límites en `tenants` | ✅ |
| MT-02: `tenantId`/`tenantName`/`tenantRole` en JWT + `switch-tenant` | ✅ |
| MT-03: Parametrizar tenantId en services (chatService, contactsService, reportsService) | ✅ |
| MT-04: Aplicar `[auth, resolveTenant]` como preHandler en todas las rutas | ✅ |
| MT-05: `socket.tenantId` en handshake + rooms tenant-scoped `tenant:{id}:conversation:{id}` | ✅ |
| MT-06: Panel gestión miembros + invitaciones por email | ✅ |
| MT-07: Frontend panel Settings miembros + API tokens (`TenantSwitcher.jsx`, `AcceptInvitation.jsx`) | ✅ |
| MT-08: `multitenant.test.js` — tests de aislamiento cross-tenant | ✅ |
| MT-09: Guards `IS_STRICT` en controllers/services + fixes resolveTenant en /send WhatsApp y Telegram | ✅ |
| MT-10: Documentación post-MT actualizada | ✅ |
| Analytics avanzado backend (AN-01) + frontend Analytics.jsx (AN-02) | ✅ |
| API pública REST + Swagger/OpenAPI (`apiTokensRoutes.js`) — prefix `/api/tokens` | ✅ |
| Facturación y planes (Stripe + Wompi) | ✅ — Fase 6E |
| Mobile app (React Native o PWA) | Pendiente |

### Fase 6 — Post-Producción (EN CURSO)

| Item | Estado |
|------|--------|
| Quick Replies + Conversation Statuses (Fase 6A) | ✅ |
| KB Entrenable + AI Agents + RAG Phase 6B | ✅ |
| Facebook Messenger + Instagram Direct + Notas Internas (Fase 6C) | ✅ |
| Email SMTP/IMAP + Campañas Bulk WhatsApp (Fase 6D) | ✅ |
| Billing Stripe+Wompi + Web Push VAPID + Búsqueda Meilisearch + GlitchTip + Axiom (Fase 6E) | ✅ |
| BYOK (Bring Your Own Key) AES-256 para plan Enterprise (BILLING-IA-08) | ✅ |
| Config WhatsApp/Telegram scopeada por tenant (DT-MT-09-WH) | ✅ |
| Segunda cola ai-pipeline BullMQ separada (ARQU-02) | ✅ |
| Cache LRU+Redis + tenantUtils RLS + 19 índices SQL Server (Sprint Escalabilidad) | ✅ |
| UX Specs pendientes (palette migration, settings navigation, workflow builder, inbox CRM) | En progreso |
| Pipeline Kanban de ventas (Sprint 6) | ✅ |
| MULTI_TENANT_STRICT=true en producción | Pendiente — ver MULTITENANT_ACTIVATION_CRITERIA.md |

---

### ADR-001: BullMQ Dual-Queue Architecture

**Estado:** PROPUESTO — implementación pendiente de que el volumen supere el threshold definido en la sección 5.
**Fecha:** 2026-06-24
**Autor:** arquitecto--connex
**Contexto del sistema al momento de redacción:** `messageQueue.js` (en `backend/src/queues/`) ya implementa BullMQ con una sola cola `incoming-messages` y fallback automático a `webhookQueue.js`. Este ADR documenta la evolución a arquitectura de dos colas separadas y los criterios para activarla.

---

#### 1. Contexto y motivación

**Estado actual (una sola cola)**

`backend/src/queues/messageQueue.js` usa una única cola BullMQ llamada `incoming-messages` que procesa el ciclo completo de un mensaje entrante:
1. `processIncomingWebhook()` — persiste conversación y mensaje en DB
2. `emitChannelResult()` — emite al frontend via Socket.IO
3. `runAiPipelineForResult()` — llama a Claude API, busca en KB, evalúa workflows

Los pasos 1 y 2 son de latencia baja y predecible (SQL Server local o en red). El paso 3 puede tomar entre 200 ms y 8 segundos dependiendo de la carga en la Claude API. Cuando la IA está bajo presión, los trabajos siguientes en la cola esperan aunque no necesiten IA.

**Problema que resuelve la separación**

Con una sola cola, una ráfaga de llamadas lentas a la Claude API puede provocar que mensajes nuevos entrantes esperen varios segundos antes de ser persistidos y visibles en el dashboard. El webhook de Meta espera un 200 inmediato (ya implementado), pero el frontend experimenta retraso en `message` events de Socket.IO porque `emitChannelResult` ocurre en el mismo worker que espera por la IA.

Separar en dos colas elimina este acoplamiento:
- `incoming-messages`: Persiste y emite. Latencia objetivo < 100 ms por job. Nunca debe ser bloqueado por la IA.
- `ai-pipeline`: Procesa la respuesta de la IA. Puede quedar pendiente o fallar sin afectar la visibilidad del mensaje en el dashboard.

**Por qué no usar una sola cola con concurrencia alta**

Aumentar la concurrencia del worker actual procesaría múltiples mensajes en paralelo, pero `findOrCreateConversationByParticipant` tiene una race condition inherente (SELECT + INSERT) que ya fue resuelta con procesamiento serial. La concurrencia paralela en `incoming-messages` requeriría un lock optimista o un `MERGE` en SQL antes de poder aumentarse. La separación de colas evita tocar esa lógica mientras resuelve el problema de latencia.

---

#### 2. Diagrama de flujo (ASCII)

```
External Provider (Meta / Telegram / Instagram)
        |
        | HTTPS POST /api/whatsapp/webhook
        |             /api/telegram/webhook
        |             /api/instagram/webhook
        v
+------------------+
| Controller layer |   <-- Auth/HMAC validation here, BEFORE enqueue
| (per channel)    |   reply.status(200).send() immediately
+------------------+
        |
        | messageQueue.enqueue(jobFn, jobData)
        |
        +------ Redis available? -----+
        |                              |
       YES                            NO
        |                              |
        v                              v
+------------------+          +---------------------+
|  BullMQ Queue    |          |  webhookQueue.js    |
| "incoming-       |          |  (in-process FIFO)  |
|  messages"       |          |  jobFn runs:        |
| concurrency: 1   |          |  - processWebhook() |
+------------------+          |  - emitToRoom()     |
        |                     |  - runPipeline()    |
        | Worker picks job    +---------------------+
        v
+------------------+
| Worker A:        |
| dispatchJobData()|
|  1. processInco- |
|     mingWebhook()|   <-- persist conversation + message to DB
|  2. emitChannel- |
|     Result()     |   <-- Socket.IO emit to room + broadcast
+------------------+
        |
        | result.aiEnabled == true?
        |
       YES
        |
        v
+------------------+
|  BullMQ Queue    |
| "ai-pipeline"    |
| concurrency: 2   |
+------------------+
        |
        | Worker picks job
        v
+------------------+
| Worker B:        |
| runAiPipeline()  |
|  1. evaluateWork-|
|     flows()      |   <-- match trigger → auto_reply or escalate
|  2. searchKB()   |   <-- RAG context (LIKE keyword today)
|  3. analyze()    |   <-- sentiment via Claude API
|  4. generateRe-  |
|     ply()        |   <-- Claude API call (200ms–8s)
|  5. persistReply |
|  6. emitToRoom() |   <-- Socket.IO emit (ai message)
|  7. logInteract- |
|     ion()        |
+------------------+
        |
        | AI disabled OR
        | after-hours reply sent?
        |
       YES
        |
        v
  (skip ai-pipeline enqueue entirely)
```

**Path de error por cola**

```
incoming-messages job fails:
  Attempt 1 → wait 1 s → Attempt 2 → wait 2 s → Attempt 3 → mark failed
  Message may not be persisted. Alert via worker 'failed' event.
  Frontend never receives Socket.IO event for this message.

ai-pipeline job fails:
  Attempt 1 → wait 5 s → Attempt 2 → wait 30 s → Attempt 3 → wait 5 min → mark failed
  Message IS already persisted (paso previo). Dashboard muestra el mensaje del cliente.
  No AI reply is generated. Human agent takes over.
  Alert via worker 'failed' event → Slack/email notification (future).
```

---

#### 3. Estrategia de retry diferenciada

**Cola `incoming-messages`**

Objetivo: recuperarse de errores transitorios de DB (deadlock, timeout de pool) con mínima latencia.

```
Intento 1 → FALLA → espera 1 000 ms
Intento 2 → FALLA → espera 2 000 ms
Intento 3 → FALLA → marca failed
```

Configuración BullMQ:
```js
{
  attempts: 3,
  backoff: { type: 'exponential', delay: 1000 }
}
```

Este patrón es idéntico al `retryWithBackoff` que ya usa `channelBase.js` para el envío de mensajes salientes (MAX_SEND_RETRIES=3, RETRY_BASE_DELAY_MS=1000), manteniendo consistencia en el sistema.

Justificación del delay corto: los errores esperados son deadlocks de SQL Server (resueltos en ~500 ms) y pool exhaustion (resueltos cuando otra conexión se libera). La IA no está involucrada, por lo que no necesita espera larga.

**Cola `ai-pipeline`**

Objetivo: tolerar indisponibilidad temporal de la Claude API (rate limits, mantenimiento, red).

```
Intento 1 → FALLA → espera 5 000 ms
Intento 2 → FALLA → espera 30 000 ms
Intento 3 → FALLA → espera 300 000 ms (5 min)
Intento 4 → marca failed
```

Configuración BullMQ:
```js
{
  attempts: 4,
  backoff: { type: 'exponential', delay: 5000 }
}
```

Justificación del delay largo y jitter: La API de Claude devuelve 429 (rate limit) o 529 (overloaded) con headers `Retry-After` entre 5 y 60 segundos. Un backoff con base de 5 s y exponencial alcanza valores que respetan esas ventanas. El jitter se implementa en el worker sumando `Math.random() * delay * 0.2` para evitar que múltiples tenants reintenten simultáneamente tras una recuperación de la API.

Intento 4 vs 3: la IA puede estar caída varios minutos. Un cuarto intento a los 5 minutos cubre el escenario de mantenimiento breve de Anthropic sin acumular jobs indefinidamente.

---

#### 4. Fallback a cola in-process

**Escenario:** Redis no está disponible al arrancar el servidor.

**Detección:**

Durante `startWorker(server)` en `messageQueue.js`, se ejecuta `tryInitBullMQ()` que:
1. Crea una conexión ioredis con `lazyConnect: true` y `connectTimeout: 3000`.
2. Llama `connection.connect()`.
3. Si `connect()` lanza o timeout expira → `redisIsAvailable = false`, `bullQueue = null`.

Este comportamiento ya está implementado. Con la arquitectura dual-queue, la detección cubre ambas colas: si Redis no está disponible, ninguna de las dos colas BullMQ se inicializa.

**Comportamiento en fallback:**

```
enqueue(jobFn, jobData):
  if (!redisIsAvailable) {
    webhookQueue.enqueue(jobFn)   // jobFn incluye todo: persist + emit + runPipeline
    return
  }
  // BullMQ path: enqueue to incoming-messages only
  // ai-pipeline is enqueued by Worker A after successful processing
```

El `jobFn` que los controllers ya construyen hoy (visible en `whatsappController.js:107-120` y `telegramController.js:83-96`) incluye el ciclo completo: `processIncomingWebhook` + `emitToRoom` + `runPipeline`. Este diseño fue intencional: el fallback nunca necesita conocer la separación en dos colas porque ejecuta todo en serie in-process.

**Funcionalidad que se mantiene en fallback:**
- Ingesta de mensajes entrantes (persist + Socket.IO emit)
- Pipeline de IA (workflows, KB, sentimiento, Claude reply)
- After-hours auto-reply
- Todos los endpoints REST (no dependen de Redis)

**Funcionalidad que se pierde en fallback vs BullMQ:**
- Persistencia de jobs entre reinicios del servidor (un crash en medio de un job lo pierde)
- Métricas de cola visibles via `getWaitingCount()` (se reporta `getQueueDepth()` del array)
- Concurrencia controlada en `ai-pipeline` (el fallback siempre es serial)
- Panel de BullMQ Dashboard / Bull Board (herramienta de observabilidad)

La pérdida es aceptable: el sistema fue diseñado desde el principio para funcionar sin Redis. La regla del fallback in-memory nunca se rompe.

---

#### 5. Threshold de activación

**Criterio principal (volumen)**

Migrar de `webhookQueue.js` a BullMQ dual-queue cuando se supere de forma sostenida:

> 500 mensajes por minuto durante al menos 5 minutos consecutivos

Este valor es el documentado en `webhookQueue.js` y en el roadmap. La justificación: con `setImmediate` y procesamiento serial, cada job tarda ~20-80 ms en la ruta no-IA (SQL + Socket.IO). A 60 jobs/minuto el array tiene latencia < 80 ms. A 500 jobs/minuto la latencia de cola supera 500 ms, degradando la experiencia en tiempo real.

**Criterios secundarios (calidad de servicio)**

Activar también si cualquiera de estos se cumple independientemente del volumen:

| Indicador | Umbral de acción |
|-----------|-----------------|
| Latencia media de Socket.IO `message` event > 800 ms sostenida por 10 min | Activar BullMQ inmediatamente |
| Jobs fallidos por timeout del pipeline de IA > 5% del total en 1 hora | Activar dual-queue (separar IA del ingress) |
| Cola in-process acumula > 50 jobs pendientes (getQueueDepth) | Activar BullMQ |
| Reinicio del servidor pierde > 3 mensajes en producción en 1 semana | Activar BullMQ (persistencia) |

**Cómo medir la cola in-process actual**

`GET /api/channels/status` ya expone `queueDepth` usando `messageQueue.getQueueDepth()`. Para instrumentar el volumen:

```js
// En el controller, antes de enqueue:
const startMs = Date.now();
await messageQueue.enqueue(jobFn, jobData);
const waitMs = Date.now() - startMs; // tiempo hasta que el job empieza, no hasta que termina
// Emitir a un endpoint de métricas internas o loguear con nivel 'warn' si > 200 ms
```

Para volumen por minuto, agregar un contador de ventana deslizante en `webhookQueue.js`:

```js
// Contar llamadas a enqueue() en los últimos 60 segundos
// Exponer como getMessageRate() junto a getQueueDepth()
// Consultar desde /api/channels/status o desde un cron de monitoreo
```

**Criterio de desactivación (vuelta a fallback)**

Si Redis falla en producción después de estar activo, el servidor NO cae. `enqueue()` detecta `redisIsAvailable = false` y redirige al array in-process. Los jobs en cola en Redis no se procesan hasta que Redis vuelve — los mensajes de esa ventana se pierden. Esto es un trade-off aceptado y documentado.

---

#### 6. Impacto en el código existente

**Archivos que NO cambian (diseño intencionalmente compatible)**

Los controllers de canales ya usan la firma `messageQueue.enqueue(jobFn, jobData)` con ambos argumentos. Este diseño fue anticipado en la implementación actual. Migrar a dual-queue requiere cero cambios en:
- `backend/src/controllers/whatsappController.js`
- `backend/src/controllers/telegramController.js`
- `backend/src/controllers/instagramController.js` (cuando se implemente)

**Archivos que cambian**

| Archivo | Cambio requerido |
|---------|-----------------|
| `backend/src/queues/messageQueue.js` | Agregar segunda cola `ai-pipeline`. `dispatchJobData()` termina con `emitChannelResult()` y luego `bullAiQueue.add(...)` en lugar de llamar `runAiPipelineForResult()` directamente. |
| `backend/src/index.js` | Cambiar `messageQueue.startWorker(fastify)` para pasar también la instancia de `fastifyServer` al worker de IA. No hay nueva línea de registro — el worker de IA arranca dentro de `startWorker()`. |

**Archivos nuevos que se crearían**

```
backend/src/queues/
├── messageQueue.js        — EXISTE (modificar para dual-queue)
├── aiPipelineQueue.js     — NUEVO: cola + worker para ai-pipeline
│                             Exporta: { enqueueAiJob, startAiWorker, closeAiQueue }
│                             Worker: llama runPipeline() con datos del job
└── redisConnection.js     — NUEVO: conexión ioredis compartida entre ambas colas
                              Exporta: { createConnection, isRedisAvailable }
                              Elimina la duplicación de lógica de conexión
```

Separar `redisConnection.js` es importante: ambas colas deben compartir el mismo pool ioredis para no abrir dos conexiones a Redis innecesariamente y para que `isRedisAvailable` sea un estado global coherente.

**Variables de entorno necesarias**

| Variable | Valor por defecto (dev) | Descripción |
|----------|------------------------|-------------|
| `REDIS_URL` | `redis://localhost:6379` | URL de conexión a Redis. Si no alcanzable, activa fallback in-process. |
| `BULLMQ_INCOMING_CONCURRENCY` | `1` | Concurrencia del worker `incoming-messages`. Mantener en 1 para preservar la serial processing que previene race conditions en `findOrCreate`. |
| `BULLMQ_AI_CONCURRENCY` | `2` | Concurrencia del worker `ai-pipeline`. Permite procesar 2 respuestas de IA simultáneamente. Ajustar según rate limits de la cuenta de Anthropic. |
| `BULLMQ_CONNECT_TIMEOUT_MS` | `3000` | Timeout de conexión inicial a Redis. Mantener bajo para que el servidor arranque rápido en desarrollo sin Redis. |

**Variables que NO se agregan**

`ANTHROPIC_API_KEY` ya existe. La cola `ai-pipeline` no necesita variable nueva — el worker llama `runPipeline()` que internamente llama `aiService.generateReply()` que ya lee `ANTHROPIC_API_KEY`.

**Esquema del job en `ai-pipeline`**

```js
// Dato serializado al enqueue en incoming-messages worker:
{
  conversationId: string,   // UUID
  messageId: string,        // UUID
  tenantId: string,         // UUID o 'default'
  channel: string           // 'whatsapp' | 'telegram' | 'instagram'
}
// El worker de ai-pipeline rehidrata conversation y message desde DB
// usando chatService.getConversationById() y chatService.getMessageById()
// No serializar objetos completos — son grandes y pueden estar desactualizados
```

**Consideración de orden de inicialización**

```
index.js arranque:
  1. fastify.listen() → servidor HTTP listo
  2. io = socketIo(fastify.server) → Socket.IO listo
  3. fastify.decorate('io', io) → io accesible desde controllers
  4. await messageQueue.startWorker(fastify)
       └── await tryInitBullMQ()
             ├── Redis OK → initIncomingQueue() + initAiQueue()
             └── Redis FAIL → redisIsAvailable = false
```

El orden es idéntico al actual. Los workers de BullMQ solo arrancan si Redis está disponible, y acceden a `fastify.io` a través del `fastifyServer` capturado en `startWorker(server)`.

---

#### Decisiones técnicas y trade-offs documentados

| Decisión | Alternativa descartada | Razón |
|----------|------------------------|-------|
| Concurrencia 1 en `incoming-messages` | Concurrencia 3-5 con MERGE SQL | La race condition en `findOrCreateConversationByParticipant` requiere trabajo adicional en SQL antes de paralelizar. Scope separado. |
| Rehidratar conversation desde DB en worker `ai-pipeline` | Serializar conversation completa en el job | Un objeto conversation serializado puede estar desactualizado si otro job modifica la conversación entre el enqueue y el procesamiento. Leer desde DB garantiza consistencia. |
| Shared `redisConnection.js` | Una conexión por cola | BullMQ requiere que cada Queue y Worker tengan su propia instancia de conexión (limitación de ioredis/BullMQ), pero pueden compartir las mismas credenciales y el mismo health check de disponibilidad. |
| Fallback in-process corre todo el pipeline serial | Fallback sin IA | El fallback replica el comportamiento completo del sistema. Perder la IA en desarrollo sin Redis sería una sorpresa para quienes desarrollan features de IA localmente. |
| Delay base 5 s en `ai-pipeline` | 1 s (como `incoming-messages`) | La Claude API en estado de rate limit devuelve headers `Retry-After: 30`. Un delay base de 1 s generaría ráfagas de reintentos que agravan el problema. 5 s es un punto de entrada razonable antes de la espera exponencial. |

---

### Multi-Tenant: DEFAULT_TENANT_ID Sentinel

> Auditoría realizada: 2026-06-24. Revisados 26 archivos (25 consumidores + 1 definición).

#### Qué es el centinela

`DEFAULT_TENANT_ID = 'default'` se define en `backend/src/config/constants.js`. Su función es actuar como tenant de fallback durante las Fases 1–4 (operación single-tenant) y en desarrollo local sin SQL Server. Cuando `MULTI_TENANT_STRICT=true` se active (MT-09), ningún JWT real debe dejar activar este centinela — hacerlo abriría una brecha de aislamiento cross-tenant.

#### Qué activa MULTI_TENANT_STRICT

```
process.env.MULTI_TENANT_STRICT === 'true'
```

Cuando es `true`, `resolveTenant.js` exige verificación de membresía activa en DB para TODOS los tenants, incluido `'default'`. Los servicios de webhook siguen siendo la única excepción legítima porque operan fuera del contexto JWT.

#### Tabla de clasificación completa

| Archivo | Línea aprox. | Patrón de uso | Clasificación | Motivo |
|---------|-------------|--------------|--------------|--------|
| `config/constants.js` | 14 | Definición del centinela | — | Fuente |
| `controllers/whatsappController.js` | 104 | `config.tenantId \|\| DEFAULT_TENANT_ID` | **SEGURO** | Ruta `POST /api/whatsapp/webhook` sin JWT. Meta llama directamente. El fallback es el único tenant disponible. |
| `controllers/telegramController.js` | 78 | `config.tenantId \|\| DEFAULT_TENANT_ID` | **SEGURO** | Ruta `POST /api/telegram/webhook` sin JWT. Telegram llama directamente. |
| `controllers/instagramController.js` | 80 | `config.tenantId \|\| DEFAULT_TENANT_ID` | **SEGURO** | Ruta `POST /api/instagram/webhook` sin JWT. Meta llama directamente. |
| `services/whatsappService.js` | 205 | `tenantId = DEFAULT_TENANT_ID` (default param) | **SEGURO** | Solo invocado desde `whatsappController.receiveWebhook`. El caller siempre pasa `webhookTenantId`. |
| `services/telegramService.js` | 214 | `tenantId = DEFAULT_TENANT_ID` (default param) | **SEGURO** | Solo invocado desde `telegramController.receiveWebhook`. El caller siempre pasa `webhookTenantId`. |
| `services/instagramService.js` | 221 | `tenantId = DEFAULT_TENANT_ID` (default param) | **SEGURO** | Solo invocado desde `instagramController.receiveWebhook`. El caller siempre pasa `webhookTenantId`. |
| `controllers/authController.js` | 74, 100, 125 | `tenantId: DEFAULT_TENANT_ID` (literal) | **SEGURO** | Dentro del fallback en memoria de `register` y `loginWithMemory`. El JWT no existe aún — estas funciones crean la sesión inicial. |
| `services/authService.js` | 20 | Solo `require` sin uso activo | **SEGURO** | Import sin uso con `\|\|`. |
| `services/pipelineService.js` | 8–14 | Datos seed del array en memoria | **SEGURO** | Array de 6 stages hardcodeados para el tenant por defecto. Solo lectura en dev sin DB. |
| `services/conversationStatusesService.js` | 9–15 | Datos seed del array en memoria | **SEGURO** | Array de 6 statuses hardcodeados. Solo lectura en dev sin DB. |
| `services/quickRepliesService.js` | 11–25 | Datos seed del array en memoria | **SEGURO** | Array de 3 quick replies hardcodeados. Solo lectura en dev sin DB. |
| `services/contactsService.js` | 23–43 | Datos seed del array en memoria | **SEGURO** | 3 contactos demo hardcodeados. Solo lectura en dev sin DB. |
| `services/assignmentService.js` | 26 | Config de asignación en memoria | **SEGURO** | Objeto de configuración por defecto para dev. |
| `services/pqrService.js` | 23 | Solo `require` sin uso activo | **SEGURO** | Import sin uso con `\|\|`. |
| `services/crmContactsService.js` | 8 | Solo `require` sin uso activo | **SEGURO** | Import sin uso con `\|\|`. |
| `controllers/chatController.js` | 18 | `request.tenantId ?? DEFAULT_TENANT_ID` | **REQUIERE GUARD** | Ver análisis abajo. |
| `controllers/conversationStatusesController.js` | 8 | `request.tenantId ?? DEFAULT_TENANT_ID` | **REQUIERE GUARD** | Ver análisis abajo. |
| `controllers/quickRepliesController.js` | 8 | `request.tenantId ?? DEFAULT_TENANT_ID` | **REQUIERE GUARD** | Ver análisis abajo. |
| `controllers/pipelineController.js` | 11 | `request.tenantId ?? DEFAULT_TENANT_ID` | **REQUIERE GUARD** | Ver análisis abajo. |
| `services/chatService.js` | 141, 182, 207, 243, 280, 316, 348, 396, 423, 448, 476, 503 | `tenantId = DEFAULT_TENANT_ID` (default param) | **REQUIERE GUARD** | Ver análisis abajo. |
| `services/contactsService.js` | 92, 120, 139, 184, 204 | Default param + `tenantId \|\| DEFAULT_TENANT_ID` en línea 139 | **REQUIERE GUARD** | La línea 139 activa el centinela si el caller pasa `tenantId` vacío, no solo si lo omite. |
| `services/reportsService.js` | 97 | `tenantId = DEFAULT_TENANT_ID` (default param) | **REQUIERE GUARD** | Ver análisis abajo. |
| `services/tenantMembersService.js` | 107 | `tenantId = DEFAULT_TENANT_ID` (default param) | **REQUIERE GUARD** | Ver análisis abajo. |
| `services/knowledgeBaseService.js` | 40, 86, 125, 164, 207, 236 | `tenantId = DEFAULT_TENANT_ID` (default param) | **REQUIERE GUARD** | Ver análisis abajo. |
| `services/workflowsService.js` | 49, 71, 94, 159, 209, 235 | `tenantId = DEFAULT_TENANT_ID` (default param) | **REQUIERE GUARD** | Ver análisis abajo. |
| `utils/aiPipeline.js` | 39 | `tenantId = DEFAULT_TENANT_ID` (default param) | **REQUIERE GUARD** | Invocado desde controllers de webhook (seguro hoy) y potencialmente desde rutas autenticadas en Fase 3. |

#### Análisis de los REQUIERE GUARD

**Patrón `resolveTenantId` en controllers**

Los cuatro controllers (`chatController`, `conversationStatusesController`, `quickRepliesController`, `pipelineController`) definen esta función local:

```js
const resolveTenantId = (request) => request.tenantId ?? DEFAULT_TENANT_ID;
```

El operador `??` solo dispara cuando `request.tenantId` es `null` o `undefined`. `resolveTenant.js` inyecta `request.tenantId` cuando el middleware corre correctamente. El riesgo se activa en dos escenarios:

1. Una ruta nueva usa uno de estos controllers pero olvida agregar `resolveTenant` al `preHandler` — el usuario tiene JWT válido con `tenantId` real, pero `request.tenantId` es `undefined`, y `resolveTenantId` devuelve `'default'`, exponiendo datos del tenant centinela a un usuario de otro tenant.
2. Un bug en `resolveTenant.js` lleva el middleware a retornar sin asignar `request.tenantId` (actualmente no ocurre, pero es un riesgo en refactors futuros).

**Fix propuesto para los cuatro controllers:**

```js
// Reemplazar el helper actual en los cuatro controllers:
const IS_STRICT = process.env.MULTI_TENANT_STRICT === 'true';

const resolveTenantId = (request) => {
  if (request.tenantId) return request.tenantId;
  if (IS_STRICT) {
    // resolveTenant middleware must have set request.tenantId before this point.
    // If missing, the route preHandler is misconfigured — fail fast instead of
    // silently falling back to the default tenant and leaking cross-tenant data.
    throw new Error('tenantId missing from request after resolveTenant — route misconfiguration');
  }
  return DEFAULT_TENANT_ID;
};
```

**Patrón default param en services**

Los servicios usan `tenantId = DEFAULT_TENANT_ID` como default parameter de JavaScript. El default solo se activa si el caller invoca la función sin pasar el argumento, o pasando `undefined` explícitamente. Los controllers actuales siempre pasan el tenantId que obtienen de `resolveTenantId(request)` — por eso esta cadena es segura hoy.

El riesgo potencial es código futuro que invoque los services directamente sin tenantId: un job en background, un script de migración, o un test mal escrito.

**Fix propuesto para services cuando `MULTI_TENANT_STRICT=true`:**

Patrón a aplicar al inicio de cada función pública de service que reciba `tenantId`:

```js
// Al inicio de la función, antes de cualquier query:
const IS_STRICT = process.env.MULTI_TENANT_STRICT === 'true';

if (IS_STRICT && (!tenantId || tenantId === DEFAULT_TENANT_ID)) {
  throw new Error(
    `[chatService.fetchConversations] tenantId real requerido en modo strict. Recibido: ${tenantId}`
  );
}
```

**Caso especial: `contactsService.js:139`**

Esta línea usa `||` dentro del cuerpo de la función (no como default param):

```js
tenantId: tenantId || DEFAULT_TENANT_ID,
```

Esto es más peligroso que un default param porque se activa cuando `tenantId` es una string vacía `''`, `null`, o `undefined` — cualquiera de los tres valores pasa el destructuring del argumento sin error JavaScript, pero lleva al centinela silenciosamente.

**Fix propuesto:**

```js
async createContact({ name, email, phone, ..., tenantId }) {
  // Validate tenantId before building the contact object.
  // In strict mode, an empty tenantId is a bug in the caller, not a fallback scenario.
  const IS_STRICT = process.env.MULTI_TENANT_STRICT === 'true';
  if (IS_STRICT && !tenantId) {
    throw new Error('contactsService.createContact: tenantId es requerido en modo strict');
  }
  const safeTenantId = tenantId || DEFAULT_TENANT_ID;

  const contact = {
    id: uuidv4(),
    tenantId: safeTenantId,   // was: tenantId || DEFAULT_TENANT_ID
    ...
  };
```

#### Resumen de riesgo por escenario

| Escenario | Riesgo con MULTI_TENANT_STRICT=false | Riesgo con MULTI_TENANT_STRICT=true | Condición de activación |
|-----------|--------------------------------------|--------------------------------------|------------------------|
| Webhook de canal entrante (WhatsApp/Telegram/Instagram) | Ninguno | Ninguno | Rutas sin JWT — diseño intencional |
| Ruta autenticada con `[auth, resolveTenant]` bien configurada | Ninguno | Ninguno | El middleware garantiza `request.tenantId` |
| Ruta autenticada con `auth` pero SIN `resolveTenant` | Bajo (tenant único, no hay fuga real) | **Alto** | Nueva ruta mal configurada |
| Llamada directa a service sin tenantId desde job/script | Bajo | **Medio** | Solo si se escribe código nuevo sin pasar tenantId |
| `createContact` con `tenantId: ''` explícito | Bajo | **Medio** | Caller pasa string vacía |

#### Prerrequisitos para activar MT-09 (`MULTI_TENANT_STRICT=true`)

Los siguientes cambios deben completarse antes de encender el flag en producción:

1. Aplicar el guard `IS_STRICT` con `throw` en los cuatro helpers `resolveTenantId` de `chatController`, `conversationStatusesController`, `quickRepliesController` y `pipelineController`.
2. Corregir `contactsService.createContact:139` para validar explícitamente `tenantId` en modo strict antes de usar el operador `||`.
3. Añadir el guard de strict al inicio de cada función pública de `chatService`, `contactsService`, `reportsService`, `tenantMembersService`, `knowledgeBaseService`, `workflowsService` y `aiPipeline` que reciba `tenantId` como parámetro.
4. Completar MT-08 (tests de aislamiento cross-tenant) para verificar que ninguna query devuelve datos de otro tenant bajo `MULTI_TENANT_STRICT=true`.
