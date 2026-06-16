# CONNEX — Backend Developer Guide

> **Version:** 1.7  
> **Last updated:** 2026-06-14 — Directory structure actualizada con todos los archivos de Fase 3-5 (aiController, knowledgeBaseController, workflowsController, analyticsController, exportController, assignmentController, crmContactsController, pqrController, userController; aiService, analyticsService, knowledgeBaseService, workflowsService, tagsService, notificationsService, channelStatusService, pqrService, assignmentService, crmContactsService; middleware resolveTenant y requireRole; utils aiPipeline, sentimentAnalyzer, embeddingHelper; jobs slaBreachChecker; config constants). Tests: 229/229 en 19+ suites.  
> **Stack:** Node.js + Fastify 4 + SQL Server + Socket.IO + JWT

---

## Table of Contents

- [Architecture Pattern](#architecture-pattern)
- [Directory Structure](#directory-structure)
- [Environment Variables](#environment-variables)
- [Scripts](#scripts)
- [How to Add a New Endpoint](#how-to-add-a-new-endpoint)
- [Service Pattern (Dual DB)](#service-pattern-dual-db)
- [Controller Pattern](#controller-pattern)
- [Route Pattern](#route-pattern)
- [Database Migrations](#database-migrations)
- [Authentication Middleware](#authentication-middleware)
- [Socket.IO Integration](#socketio-integration)
- [Error Handling](#error-handling)
- [Response Utilities](#response-utilities)
- [SQL Types Reference](#sql-types-reference)
- [Code Quality Rules](#code-quality-rules)
- [Common Pitfalls](#common-pitfalls)

---

## Architecture Pattern

```
HTTP Request
    │
    ▼
routes/*.js          ← declaración de rutas, preHandlers
    │
    ▼ preHandler: auth.js (si es ruta privada)
    │
    ▼
controllers/*.js     ← extraer params, validar body, llamar service
    │
    ▼
services/*.js        ← business logic + dual DB/memory
    │
    ├── db.isConfigured? → SQL Server → pool.request().query()
    └── fallback      → in-memory array
    │
    ▼
utils/response.js    ← sendSuccess() o sendError()
    │
    ▼
HTTP Response        ← { success: true/false, data/message }
```

**Regla fundamental:** Controllers no contienen business logic. Services no contienen HTTP logic. Routes solo declaran rutas.

---

## Directory Structure

```
backend/
├── src/
│   ├── index.js                   — Bootstrap: server, plugins, rutas, Socket.IO, jobs
│   ├── controllers/
│   │   ├── authController.js      — register, login, refresh, logout, changePassword, getTenants, switchTenant
│   │   ├── chatController.js      — conversations CRUD + messages + assign + export + tags
│   │   ├── contactsController.js  — contacts CRUD básico
│   │   ├── crmContactsController.js — CRM 360°: channels, conversations, stats, custom fields
│   │   ├── whatsappController.js  — webhook verify/receive + config + send
│   │   ├── telegramController.js  — webhook receive + config + info + send
│   │   ├── channelsController.js  — GET /api/channels/status
│   │   ├── reportsController.js   — GET /api/reports/stats
│   │   ├── analyticsController.js — /api/analytics/* (volume, response-time, agent-perf, messages)
│   │   ├── notificationsController.js — GET/PUT /api/notifications/prefs
│   │   ├── aiController.js        — GET/PUT /api/ai/config, GET /api/ai/usage (Fase 3)
│   │   ├── knowledgeBaseController.js — CRUD + search /api/knowledge-base (Fase 3)
│   │   ├── workflowsController.js — CRUD + toggle /api/workflows (Fase 3)
│   │   ├── assignmentController.js — assignment config + agent load + agent status
│   │   ├── pqrController.js       — CRUD tickets PQR colombiano (Fase 4)
│   │   ├── exportController.js    — GET /api/chat/conversations/export (CSV)
│   │   ├── userController.js      — PATCH /api/users/me (perfil propio)
│   │   └── apiTokensController.js — CRUD tokens API pública (Fase 5)
│   ├── services/
│   │   ├── chatService.js         — fetchConversations, getConversationById, createConversation, addMessage, assign (todas con tenantId)
│   │   ├── agentService.js        — getAgents, getAgentById
│   │   ├── contactsService.js     — getContacts, getContactById, createContact, updateContact, deleteContact (todas con tenantId)
│   │   ├── crmContactsService.js  — channels 360°, historial, stats, custom fields
│   │   ├── whatsappService.js     — processIncomingWebhook, sendWhatsAppMessage, fetchChannelConfig, persistChannelConfig + retry + lastMessageAt
│   │   ├── telegramService.js     — processIncomingWebhook, sendTelegramMessage, getBotInfo, setWebhook + retry + lastMessageAt
│   │   ├── channelStatusService.js — getChannelsStatus() (Fase 2)
│   │   ├── reportsService.js      — getStats(tenantId, range)
│   │   ├── analyticsService.js    — volume, responseTime, agentPerf, messageMetrics (Bloque 5)
│   │   ├── notificationsService.js — getPrefs, savePrefs
│   │   ├── tenantMembersService.js — list, invite, remove, updateRole, acceptInvitation (Fase 5)
│   │   ├── aiService.js           — generateReply, getAiConfig, saveAiConfig, logInteraction, getUsage (Fase 3)
│   │   ├── knowledgeBaseService.js — CRUD + search + searchRelevant() RAG (Fase 3)
│   │   ├── workflowsService.js    — CRUD + evaluateWorkflows() + cache TTL 60s (Fase 3)
│   │   ├── tagsService.js         — CRUD tags + conversation_tags (Fase 4)
│   │   ├── assignmentService.js   — autoAssign, agentLoad, updateAgentStatus (Fase 4)
│   │   └── pqrService.js          — CRUD tickets PQR + radicado + SLA (Fase 4)
│   ├── routes/
│   │   ├── authRoutes.js          — /api/auth (rate-limited; switch-tenant; invitations/accept)
│   │   ├── chatRoutes.js          — /api/chat (usa [auth, resolveTenant])
│   │   ├── contactsRoutes.js      — /api/contacts (usa [auth, resolveTenant])
│   │   ├── crmContactsRoutes.js   — /api/contacts CRM extensiones (usa [auth, resolveTenant])
│   │   ├── whatsappRoutes.js      — /api/whatsapp
│   │   ├── telegramRoutes.js      — /api/telegram
│   │   ├── channelsRoutes.js      — /api/channels (Fase 2)
│   │   ├── reportsRoutes.js       — /api/reports (usa [auth, resolveTenant])
│   │   ├── analyticsRoutes.js     — /api/analytics (usa [auth, resolveTenant]) — Bloque 5
│   │   ├── notificationsRoutes.js — /api/notifications
│   │   ├── tenantMembersRoutes.js — /api/tenants — CRUD miembros (Fase 5)
│   │   ├── aiRoutes.js            — /api/ai (Fase 3)
│   │   ├── knowledgeBaseRoutes.js — /api/knowledge-base (Fase 3)
│   │   ├── workflowsRoutes.js     — /api/workflows (Fase 3)
│   │   ├── tagsRoutes.js          — /api/tags (Fase 4)
│   │   ├── assignmentRoutes.js    — /api/tenants assignment + /api/agent/status (Fase 4)
│   │   ├── pqrRoutes.js           — /api/pqr (Fase 4)
│   │   ├── exportRoutes.js        — /api/chat/conversations/export (Fase 2)
│   │   ├── usersRoutes.js         — /api/users (perfil propio)
│   │   ├── apiTokensRoutes.js     — /api/tokens (Fase 5)
│   │   └── agentRoutes.js         — /api/agents (lista de agentes legacy)
│   ├── middleware/
│   │   ├── auth.js                — jwt.verify → request.user = { sub, email, role, tenantId, tenantRole }
│   │   ├── resolveTenant.js       — verifica tenantId del JWT → request.tenantId (Fase 5)
│   │   ├── requireRole.js         — requireRole(['owner','admin']) → preHandler factory (Fase 5)
│   │   ├── authApiToken.js        — autenticación por API token Bearer para clientes externos (Fase 5)
│   │   ├── checkUsageLimits.js    — verifica billing limits antes de enviar mensajes (Fase 5)
│   │   └── errorHandler.js        — Fastify setErrorHandler centralizado
│   ├── config/
│   │   └── constants.js           — DEFAULT_TENANT_ID y otras constantes globales
│   ├── jobs/
│   │   └── slaBreachChecker.js    — setInterval que detecta tickets PQR con SLA vencido y emite alerta
│   ├── db/
│   │   ├── sqlServer.js           — exports: { connect, mssql, config, isConfigured }
│   │   ├── initDb.js              — CREATE TABLE IF NOT EXISTS para todas las tablas (26+)
│   │   ├── seed.js                — popula usuarios de prueba (7 usuarios)
│   │   └── testConnection.js      — script de diagnóstico de conexión
│   └── utils/
│       ├── response.js            — sendSuccess(reply, data, status), sendError(reply, msg, status)
│       ├── webhookHelper.js       — emitToRoom(), emitBroadcast() (Fase 2)
│       ├── channelBase.js         — normalizeIncomingMessage(), findOrCreateConversationByParticipant(), retryWithBackoff() (Fase 2)
│       ├── webhookQueue.js        — enqueue(), getQueueDepth(), isProcessing() (Fase 2)
│       ├── aiPipeline.js          — runPipeline() — orquesta workflows→KB→sentimiento→Claude (Fase 3)
│       ├── sentimentAnalyzer.js   — analyze() — clasificación sentiment via Claude (Fase 3)
│       └── embeddingHelper.js     — generateEmbedding() — embeddings para RAG semántico (Fase 3)
└── test/
    └── (19+ suites — 229/229 tests)
```

---

## Environment Variables

| Variable | Obligatoria | Default | Descripción |
|----------|-------------|---------|-------------|
| `JWT_SECRET` | **SÍ** | — | El servidor NO arranca sin esto |
| `PORT` | No | `4000` | Puerto Fastify |
| `HOST` | No | `127.0.0.1` | Host de escucha |
| `NODE_ENV` | No | `development` | Modo de ejecución |
| `CORS_ORIGIN` | No | `http://localhost:5173` | Origen del frontend |
| `MSSQL_SERVER` | No | — | Sin esto: fallback in-memory |
| `MSSQL_DATABASE` | No | `connex_dev` | Nombre de la DB |
| `MSSQL_USER` | No | — | Usuario SQL Server |
| `MSSQL_PASSWORD` | No | — | Contraseña SQL Server |
| `MSSQL_PORT` | No | `1433` | Puerto SQL Server |
| `MSSQL_TRUST_CERT` | No | `true` | `false` en producción |
| `ANTHROPIC_API_KEY` | No | — | Claude API para IA. Sin esto: modo demo (Fase 3) |
| `OPENAI_API_KEY` | No | — | Solo si un tenant usa provider='openai' (Fase 3) |
| `AI_DEFAULT_MODEL` | No | `claude-sonnet-4-6` | Modelo Claude. Opciones: claude-haiku-4-5 / claude-sonnet-4-6 |
| `REDIS_URL` | No | — | BullMQ. Sin esto: cola in-process |
| `MULTI_TENANT_STRICT` | No | `false` | `true` en multi-tenant real (Fase 5) |

---

## Scripts

```bash
npm run dev        # nodemon src/index.js — hot-reload para desarrollo
npm start          # node src/index.js — producción
npm run db:init    # crear/actualizar tablas en SQL Server (idempotente)
npm run seed       # poblar usuarios de prueba
npm test           # node --test (19+ suites — 229/229 casos)
```

---

## How to Add a New Endpoint

### Paso 1 — Service

Crea `backend/src/services/nuevoModuloService.js`:

```js
const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');

const MAX_ITEMS_PAGE = 50;

// In-memory fallback
let inMemoryItems = [];

const getAll = async () => {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .query('SELECT id, name, status, createdAt FROM dbo.nuevo_modulo ORDER BY createdAt DESC');
      return result.recordset;
    } catch (err) {
      console.warn('DB getAll failed, falling back to memory:', err.message);
    }
  }
  return inMemoryItems;
};

const getById = async (id) => {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('id', db.mssql.NVarChar(50), id)
        .query('SELECT id, name, status, createdAt FROM dbo.nuevo_modulo WHERE id = @id');
      return result.recordset[0] || null;
    } catch (err) {
      console.warn('DB getById failed, falling back to memory:', err.message);
    }
  }
  return inMemoryItems.find(i => i.id === id) || null;
};

const create = async (payload) => {
  const item = {
    id: uuidv4(),
    name: payload.name,
    status: 'active',
    createdAt: new Date().toISOString(),
  };

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await pool.request()
        .input('id', db.mssql.NVarChar(50), item.id)
        .input('name', db.mssql.NVarChar(200), item.name)
        .input('status', db.mssql.NVarChar(20), item.status)
        .query(`
          INSERT INTO dbo.nuevo_modulo (id, name, status, createdAt)
          VALUES (@id, @name, @status, SYSUTCDATETIME())
        `);
      return item;
    } catch (err) {
      console.warn('DB create failed, falling back to memory:', err.message);
    }
  }

  inMemoryItems.push(item);
  return item;
};

module.exports = { getAll, getById, create };
```

### Paso 2 — Controller

Crea `backend/src/controllers/nuevoModuloController.js`:

```js
const { sendSuccess, sendError } = require('../utils/response');
const nuevoModuloService = require('../services/nuevoModuloService');

exports.getAll = async (request, reply) => {
  try {
    const items = await nuevoModuloService.getAll();
    return sendSuccess(reply, items);
  } catch (err) {
    console.error('getAll error:', err);
    return sendError(reply, 'Error al obtener items', 500);
  }
};

exports.getById = async (request, reply) => {
  try {
    const { id } = request.params;
    const item = await nuevoModuloService.getById(id);
    if (!item) return sendError(reply, 'Item no encontrado', 404);
    return sendSuccess(reply, item);
  } catch (err) {
    console.error('getById error:', err);
    return sendError(reply, 'Error al obtener item', 500);
  }
};

exports.create = async (request, reply) => {
  try {
    const { name } = request.body || {};
    if (!name) return sendError(reply, 'name es requerido', 400);

    const item = await nuevoModuloService.create({ name });
    return sendSuccess(reply, item, 201);
  } catch (err) {
    console.error('create error:', err);
    return sendError(reply, 'Error al crear item', 500);
  }
};
```

### Paso 3 — Routes

Crea `backend/src/routes/nuevoModuloRoutes.js`:

```js
const auth = require('../middleware/auth');
const { getAll, getById, create } = require('../controllers/nuevoModuloController');

async function nuevoModuloRoutes(fastify) {
  fastify.get('/',    { preHandler: auth }, getAll);
  fastify.get('/:id', { preHandler: auth }, getById);
  fastify.post('/',   { preHandler: auth }, create);
}

module.exports = nuevoModuloRoutes;
```

### Paso 4 — Registrar en index.js

```js
// backend/src/index.js
const nuevoModuloRoutes = require('./routes/nuevoModuloRoutes');
fastify.register(nuevoModuloRoutes, { prefix: '/api/nuevo-modulo' });
```

### Paso 5 — Tabla en initDb.js (si usa DB)

```js
// backend/src/db/initDb.js — agregar función:
async function createNuevoModuloTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects 
                   WHERE object_id = OBJECT_ID(N'[dbo].[nuevo_modulo]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[nuevo_modulo] (
        id        NVARCHAR(50)  PRIMARY KEY,
        name      NVARCHAR(200) NOT NULL,
        status    NVARCHAR(20)  DEFAULT 'active',
        createdAt DATETIME2     DEFAULT SYSUTCDATETIME()
      )
    END
  `);
  console.log('✓ Table [nuevo_modulo] ready');
}

// En la función initDb() agregar al final del try:
await createNuevoModuloTable(pool);
```

### Paso 6 — Test de verificación

```bash
# Crear item
curl -X POST http://localhost:4000/api/nuevo-modulo \
  -H "Authorization: Bearer TU_JWT" \
  -H "Content-Type: application/json" \
  -d '{"name":"Test Item"}'

# Listar
curl http://localhost:4000/api/nuevo-modulo \
  -H "Authorization: Bearer TU_JWT"
```

---

## Service Pattern (Dual DB)

Este patrón es **obligatorio** en todos los services. Nunca omitir el fallback.

```js
const metodoCualquiera = async (param) => {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      // ... query SQL
      return result;
    } catch (err) {
      // SIEMPRE console.warn (no error) — el fallback es comportamiento esperado
      console.warn('DB método failed, falling back to memory:', err.message);
      // Continúa al fallback — NO hacer return aquí
    }
  }

  // Fallback: operación equivalente con array JS
  return inMemoryOperation(param);
};
```

**`db.isConfigured`** es `true` si `mssql` está instalado Y al menos una variable `MSSQL_*` está en el entorno.

---

## Controller Pattern

```js
exports.metodo = async (request, reply) => {
  try {
    // 1. Extraer y validar params/body
    const { campo } = request.body || {};
    const { id } = request.params;
    if (!campo) return sendError(reply, 'campo requerido', 400);

    // 2. Obtener userId si es necesario
    const userId = request.user?.sub;

    // 3. Llamar al service
    const result = await miService.metodo(id, { campo, userId });

    // 4. Manejar not found
    if (!result) return sendError(reply, 'Recurso no encontrado', 404);

    // 5. Responder
    return sendSuccess(reply, result, 200);
  } catch (err) {
    console.error('metodo error:', err);
    return sendError(reply, 'Error interno', 500);
  }
};
```

---

## Route Pattern

```js
// routes/miModuloRoutes.js
const auth = require('../middleware/auth');
const controller = require('../controllers/miModuloController');

async function miModuloRoutes(fastify) {
  // Ruta pública
  fastify.get('/public', controller.getPublic);

  // Ruta privada (requiere JWT)
  fastify.get('/', { preHandler: auth }, controller.getAll);
  fastify.get('/:id', { preHandler: auth }, controller.getById);
  fastify.post('/', { preHandler: auth }, controller.create);
  fastify.put('/:id', { preHandler: auth }, controller.update);
  fastify.delete('/:id', { preHandler: auth }, controller.remove);

  // Con rate limiting
  fastify.post('/accion-sensible', {
    preHandler: auth,
    config: { rateLimit: { max: 5, timeWindow: '15 minutes' } },
  }, controller.accionSensible);
}

module.exports = miModuloRoutes;
```

---

## Database Migrations

### Agregar tabla nueva (patrón idempotente):

```js
async function createMiTabla(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects 
                   WHERE object_id = OBJECT_ID(N'[dbo].[mi_tabla]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[mi_tabla] (
        id        NVARCHAR(50)  PRIMARY KEY,
        nombre    NVARCHAR(200) NOT NULL,
        tenantId  NVARCHAR(50)  NOT NULL DEFAULT 'default',
        isActive  BIT           DEFAULT 1,
        createdAt DATETIME2     DEFAULT SYSUTCDATETIME(),
        updatedAt DATETIME2     DEFAULT SYSUTCDATETIME()
      )
    END
  `);
  console.log('✓ Table [mi_tabla] ready');
}
```

### Agregar columna a tabla existente:

```js
async function migrateMiTabla(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.columns 
                   WHERE object_id = OBJECT_ID('dbo.mi_tabla') AND name = 'nuevaColumna')
      ALTER TABLE dbo.mi_tabla ADD nuevaColumna NVARCHAR(200) NULL
  `);
  console.log('✓ Table [mi_tabla] nuevaColumna ready');
}
```

---

## Authentication Middleware

`auth.js` verifica el JWT. Lee primero la cookie HttpOnly `connex_access`; si no está presente, usa el header `Authorization: Bearer TOKEN` como fallback (para curl en tests).

```js
// Lo que hace auth.js:
// 1. Lee request.cookies.connex_access (preferido — enviado automáticamente por el navegador)
// 2. Fallback: extrae Authorization: Bearer TOKEN del header (para tests con curl)
// 3. jwt.verify(token, JWT_SECRET)
// 4. Si válido: request.user = decoded = { sub, email, role, iat, exp }
// 5. Si expirado: sendError(reply, { success: false, error: 'Token expired', code: 'TOKEN_EXPIRED' }, 401)
// 6. Si inválido: sendError(reply, 'Unauthorized', 401) y detiene el request
```

**Acceder al usuario en un controller:**
```js
const userId = request.user.sub;      // UUID del usuario
const userRole = request.user.role;   // 'admin' | 'subadmin' | 'tester' | 'user'
const userEmail = request.user.email;
```

### resolveTenant.js (Fase 5)

Para rutas multi-tenant, usar `[auth, resolveTenant]` como `preHandler`:

```js
const auth = require('../middleware/auth');
const resolveTenant = require('../middleware/resolveTenant');
// En la ruta:
fastify.get('/recurso', { preHandler: [auth, resolveTenant] }, controller.method);
// En el controller: const tenantId = request.tenantId;
```

### requireRole.js (Fase 5)

Para rutas que requieren un rol mínimo de tenant:

```js
const requireRole = require('../middleware/requireRole');
fastify.post('/admin', { preHandler: [auth, resolveTenant, requireRole(['owner','admin'])] }, controller.method);
```

---

## Socket.IO Integration

Socket.IO se inicializa una sola vez en `index.js`. Se accede desde los controllers via `request.server.io`.

```js
// Emitir a un room específico (conversación):
request.server?.io?.to(`conversation:${conversationId}`).emit('message', {
  conversationId,
  message: newMessage,
});

// Emitir a todos los clientes conectados:
request.server?.io?.emit('newWhatsAppMessage', { conversation });

// El ?. es importante — io puede no estar disponible si Socket.IO falló al inicializar
```

**Rooms disponibles:**
- `conversation:{conversationId}` — clientes que están viendo esa conversación

**Eventos disponibles:** Ver `docs/API_REFERENCE.md` → sección Socket.IO Events.

---

## Error Handling

El error handler centralizado está en `middleware/errorHandler.js`. Es registrado con `fastify.setErrorHandler()`.

Para errores esperados del negocio, usa `sendError()`:
```js
return sendError(reply, 'Mensaje descriptivo', 400);
```

Para errores inesperados, lanza o deja que el try/catch los capture:
```js
// El errorHandler central los captura
throw new AppError('Error específico', 500);
```

---

## Response Utilities

```js
const { sendSuccess, sendError } = require('../utils/response');

// Éxito
sendSuccess(reply, payload)           // HTTP 200
sendSuccess(reply, payload, 201)      // HTTP 201 Created

// Error
sendError(reply, 'mensaje', 400)      // HTTP 400 Bad Request
sendError(reply, 'mensaje', 401)      // HTTP 401 Unauthorized
sendError(reply, 'mensaje', 404)      // HTTP 404 Not Found
sendError(reply, 'mensaje', 500)      // HTTP 500 Internal Server Error
```

**Formato de respuesta:**
```json
// Éxito
{ "success": true, "data": { ... } }

// Error
{ "success": false, "message": "Descripción del error" }
```

---

## SQL Types Reference

Siempre usar el tipo correcto. Mezclar tipos puede causar errores en mssql 9.x:

```js
db.mssql.NVarChar(50)         // IDs, strings cortos
db.mssql.NVarChar(100)        // Emails, usernames
db.mssql.NVarChar(200)        // Nombres, descripciones
db.mssql.NVarChar(500)        // URLs, tokens largos
db.mssql.NVarChar(db.mssql.MAX)  // Contenido de mensajes, notas, JSON
db.mssql.Bit                  // Booleanos (0/1)
db.mssql.Int                  // Enteros
db.mssql.DateTime2            // Fechas
```

---

## Code Quality Rules

| Regla | Detalle |
|-------|---------|
| Max 30 líneas por función | Si es más larga, dividir en funciones auxiliares con nombres descriptivos |
| IDs siempre con `uuidv4()` | `const { v4: uuidv4 } = require('uuid')` |
| Fechas siempre ISO string | `new Date().toISOString()` |
| Sin magic numbers | `const MAX_PAGE_SIZE = 100` en lugar de `if (pageSize > 100)` |
| SQL: siempre parámetros | `.input('id', db.mssql.NVarChar(50), id)` |
| SQL: nunca SELECT * | Especificar columnas siempre |
| Sin hardcoded credentials | Todo en variables de entorno |
| `body || {}` siempre | `const { campo } = request.body || {}` |
| console.warn para fallbacks | `console.warn('DB failed, falling back...')` |
| console.error para errores reales | Solo en catch de errores inesperados |

---

## Common Pitfalls

### 1. Olvidar el fallback in-memory

```js
// MAL — solo SQL Server, no funciona sin DB
const create = async (payload) => {
  const pool = await db.connect();
  await pool.request()...
};

// BIEN — siempre con fallback
const create = async (payload) => {
  const item = buildItem(payload);
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      // ... query
      return item;
    } catch (err) {
      console.warn('DB create failed, falling back to memory:', err.message);
    }
  }
  inMemoryItems.push(item);
  return item;
};
```

### 2. Usar tipos SQL incorrectos

```js
// MAL — tipo string directamente
.input('name', 'string', value)

// BIEN — tipo mssql correcto
.input('name', db.mssql.NVarChar(200), value)
```

### 3. Emitir Socket.IO desde el service

```js
// MAL — el service no debe conocer Socket.IO
const chatService = { addMessage: async (...) => { io.emit(...) } }

// BIEN — el controller emite después de que el service guarda
exports.postMessage = async (request, reply) => {
  const message = await chatService.addMessage(...);
  request.server?.io?.to(room).emit('message', message);
  return sendSuccess(reply, message, 201);
};
```

### 4. Olvidar `preHandler: auth` en rutas privadas

```js
// MAL — ruta sin protección
fastify.get('/datos-privados', controller.getDatos);

// BIEN
fastify.get('/datos-privados', { preHandler: auth }, controller.getDatos);
```

### 5. SELECT * en queries

```js
// MAL
.query('SELECT * FROM dbo.users WHERE id = @id')

// BIEN — solo las columnas necesarias
.query('SELECT id, username, email, role FROM dbo.users WHERE id = @id')
```
