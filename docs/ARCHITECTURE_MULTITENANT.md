# CONNEX — Multi-Tenant Architecture

> **Version:** 1.0  
> **Fecha de aprobación:** 2026-06-01  
> **Estado:** DISEÑO APROBADO — Implementación pendiente (Fase 3 en adelante)  
> **Owner:** product-owner--architect-superior--connex · arquitecto--connex  
> **PM:** PM Orchestrator CONNEX  
>
> Este documento es el contrato de implementación para el sistema multi-tenant de CONNEX.
> Ningún código de implementación multi-tenant debe escribirse sin referencia a este documento.
> Cualquier desviación del diseño aquí descrito debe ser aprobada por el arquitecto antes de codificar.

---

## Table of Contents

1. [Estado Actual del Sistema](#1-estado-actual-del-sistema)
2. [Decisiones de Negocio](#2-decisiones-de-negocio)
3. [Modelo de Datos](#3-modelo-de-datos)
4. [Autenticación y JWT Multi-Tenant](#4-autenticación-y-jwt-multi-tenant)
5. [Middleware resolveTenant](#5-middleware-resolvetenant)
6. [Flujo de Request con Multi-Tenant](#6-flujo-de-request-con-multi-tenant)
7. [Webhook Público con Multi-Tenant](#7-webhook-público-con-multi-tenant)
8. [Socket.IO Multi-Tenant](#8-socketio-multi-tenant)
9. [Fallback In-Memory con Multi-Tenant](#9-fallback-in-memory-con-multi-tenant)
10. [Impacto en Archivos Existentes](#10-impacto-en-archivos-existentes)
11. [Impacto en el Frontend](#11-impacto-en-el-frontend)
12. [Compatibilidad con Fases 3-5](#12-compatibilidad-con-fases-3-5)
13. [Migraciones de Base de Datos](#13-migraciones-de-base-de-datos)
14. [Plan de Implementación Priorizado](#14-plan-de-implementación-priorizado)
15. [Restricciones No Negociables](#15-restricciones-no-negociables)
16. [Decisiones de Trade-off](#16-decisiones-de-trade-off)

---

## 1. Estado Actual del Sistema

CONNEX ya tiene la infraestructura base de multi-tenant. El sistema opera en modo **single-tenant encubierto**: toda la lógica existe pero apunta a un tenant fijo llamado `'default'`.

### Qué ya existe (NO hay que crear):

| Componente | Estado |
|-----------|--------|
| Tabla `tenants` | Existe. Tiene `id='default'` pre-insertado. |
| Columna `tenantId` en `conversations` | Existe. Hardcodeada a `'default'`. |
| Columna `tenantId` en `messages` | Existe. Hardcodeada a `'default'`. |
| Columna `tenantId` en `contacts` | Existe. Hardcodeada a `'default'`. |
| Columna `tenantId` en `whatsapp_channels` | Existe. Hardcodeada a `'default'`. |
| Columna `tenantId` en `telegram_channels` | Existe. Hardcodeada a `'default'`. |
| Tabla `tenant_members` | Existe. Con campos: id, tenantId, userId, role, permissions, isActive, joinedAt, removedAt. |
| Servicio `tenantMembersService.js` | Existe en backend/src/services/. |

### Qué hay que activar (la implementación real):

1. El JWT debe incluir `tenantId` y `tenantRole`
2. Un middleware `resolveTenant` debe validar la membresía en cada request
3. Todos los services deben aceptar `tenantId` como parámetro (en lugar de hardcodear `'default'`)
4. El login debe asignar un tenant activo al JWT
5. Un endpoint `switch-tenant` para usuarios con múltiples membresías

---

## 2. Decisiones de Negocio

### 2.1 Definición de Tenant

Un **tenant** es una **empresa u organización** que contrata el servicio CONNEX. Es la unidad de facturación y de aislamiento de datos. Cada empresa tiene exactamente un tenant.

### 2.2 Usuarios y Membresías

- Un usuario puede pertenecer a **múltiples tenants** simultáneamente.
- La membresía y el rol son **locales al tenant** — el mismo usuario puede ser `owner` en el Tenant A y `agent` en el Tenant B.
- La tabla `users` es global (identidad única). La tabla `tenant_members` gestiona las pertenencias.

### 2.3 Canales por Tenant

Un tenant puede tener **múltiples canales del mismo tipo**:
- N números de WhatsApp Business (uno para ventas, otro para soporte, etc.)
- N bots de Telegram

Las tablas `whatsapp_channels` y `telegram_channels` ya soportan esto con el campo `tenantId`. La restricción `id='default'` del singleton debe eliminarse — cada canal tiene su propio UUID.

### 2.4 Roles Dentro de un Tenant

Cuatro roles por tenant (campo `role` en `tenant_members`):

| Rol | Capacidades |
|-----|------------|
| `owner` | Control total: canales, billing, members, eliminar tenant, reportes. Único rol que puede remover a otros owners. |
| `admin` | Gestionar members (no al owner), configurar canales, asignar conversaciones, ver reportes completos. |
| `agent` | Ver y responder conversaciones asignadas, gestionar contactos propios, cambiar estado de conversaciones. |
| `viewer` | Solo lectura: conversaciones, contactos, reportes. No puede responder ni configurar nada. |

### 2.5 Superadmin de Plataforma

El rol global `admin` en la tabla `users` (columna `role`) corresponde al superadmin de la plataforma CONNEX. Este usuario:
- **Puede ver:** número de tenants, estado de la plataforma, billing global, métricas de uso.
- **No puede ver:** conversaciones, mensajes, contactos ni configuraciones de ningún tenant.

Esta restricción es **no negociable** por privacidad y compliance (Colombia — Ley 1581 de Habeas Data).

### 2.6 Sesión y Cambio de Tenant

- El `tenantId` va **dentro del JWT**.
- Si un usuario pertenece a múltiples tenants, el cambio de tenant se hace mediante `POST /api/auth/switch-tenant` que retorna un nuevo JWT con el nuevo `tenantId`.
- No se requiere logout. El frontend actualiza el token en localStorage.

### 2.7 Estructura de URLs

Las URLs son **path-neutral** (no por subdominio):
- Correcto: `/app/inbox`, `/app/contacts`
- El tenant activo se determina por el JWT, no por la URL.

Los subdominios (`empresa.connex.app`) se evalúan en Fase 5 cuando haya infraestructura de DNS wildcard.

### 2.8 Workspaces

Un tenant tiene **exactamente un workspace**. No hay sub-workspaces. La separación departamental se logra con roles y etiquetas en conversaciones.

### 2.9 Límites por Plan

Los límites se aplican **por tenant**. La tabla `tenants` tiene `maxAgents`, `maxConversations`, `maxMessagesPerMonth` (Fase 3).

Cuando un tenant supera su límite:
- La acción que causaría el exceso retorna **HTTP 429** con mensaje claro.
- No se cobra extra automáticamente.
- El owner recibe notificación para upgradar el plan.

### 2.10 Eliminación de Tenant

- **Soft delete obligatorio:** se marca `deletedAt` en la tabla `tenants`.
- **Retención:** 90 días (requisito legal Colombia — Ley 1581).
- **Hard delete:** después de 90 días, eliminación en cascada de todos los datos del tenant.
- **Usuarios:** si el usuario pertenece a otros tenants, su cuenta en `users` no se elimina — solo su membresía en el tenant eliminado (`tenant_members.removedAt` se marca).

### 2.11 Estrategia de Aislamiento de DB

**Columna `tenantId` en todas las tablas (Row-Level Security).** No se usa schema separado por tenant.

Razones:
1. Incompatibilidad con el fallback in-memory (arquitectura fundamental del proyecto).
2. El DDL dinámico por tenant añade complejidad operacional sin beneficio real en la escala objetivo.
3. Los índices en `tenantId` son suficientes para el rendimiento hasta ~1000 tenants PYME.

---

## 3. Modelo de Datos

### 3.1 JWT Payload Futuro

**JWT actual:**
```json
{ "sub": "userId", "email": "user@mail.com", "role": "admin", "iat": 123, "exp": 456 }
```

**JWT con multi-tenant (Fase 3 en adelante):**
```json
{
  "sub": "userId",
  "email": "user@mail.com",
  "role": "admin",
  "tenantId": "uuid-del-tenant",
  "tenantRole": "agent",
  "iat": 123,
  "exp": 456
}
```

- `role` — rol global del usuario en la plataforma (campo de tabla `users`)
- `tenantId` — el tenant activo en esta sesión
- `tenantRole` — el rol del usuario DENTRO del tenant activo (campo de tabla `tenant_members`)

### 3.2 Tablas Afectadas

#### Tabla `tenants` — columnas a agregar

```sql
-- Migración idempotente para agregar columnas de Fase 3:
IF NOT EXISTS (SELECT * FROM sys.columns 
               WHERE object_id = OBJECT_ID('dbo.tenants') AND name = 'maxMessagesPerMonth')
  ALTER TABLE dbo.tenants ADD maxMessagesPerMonth INT DEFAULT 10000

IF NOT EXISTS (SELECT * FROM sys.columns 
               WHERE object_id = OBJECT_ID('dbo.tenants') AND name = 'maxKnowledgeBaseItems')
  ALTER TABLE dbo.tenants ADD maxKnowledgeBaseItems INT DEFAULT 100

IF NOT EXISTS (SELECT * FROM sys.columns 
               WHERE object_id = OBJECT_ID('dbo.tenants') AND name = 'currentMonthMessages')
  ALTER TABLE dbo.tenants ADD currentMonthMessages INT DEFAULT 0

IF NOT EXISTS (SELECT * FROM sys.columns 
               WHERE object_id = OBJECT_ID('dbo.tenants') AND name = 'billingCycleResetAt')
  ALTER TABLE dbo.tenants ADD billingCycleResetAt DATETIME2 NULL
```

#### Tabla `tenant_members` — roles válidos

Sin cambios al schema. Los valores válidos del campo `role` son: `owner`, `admin`, `agent`, `viewer`.

#### Índices adicionales para performance

```sql
-- Canales: filtrar por tenant
IF NOT EXISTS (SELECT * FROM sys.indexes 
               WHERE name = 'IX_WhatsappChannels_Tenant' 
               AND object_id = OBJECT_ID('dbo.whatsapp_channels'))
  CREATE INDEX IX_WhatsappChannels_Tenant ON dbo.whatsapp_channels(tenantId)

IF NOT EXISTS (SELECT * FROM sys.indexes 
               WHERE name = 'IX_TelegramChannels_Tenant' 
               AND object_id = OBJECT_ID('dbo.telegram_channels'))
  CREATE INDEX IX_TelegramChannels_Tenant ON dbo.telegram_channels(tenantId)

-- Contactos: filtrar por tenant
IF NOT EXISTS (SELECT * FROM sys.indexes 
               WHERE name = 'IX_Contacts_Tenant' 
               AND object_id = OBJECT_ID('dbo.contacts'))
  CREATE INDEX IX_Contacts_Tenant ON dbo.contacts(tenantId, status, createdAt)

-- tenant_members: buscar membresías de un usuario (¿a qué tenants pertenece?)
IF NOT EXISTS (SELECT * FROM sys.indexes 
               WHERE name = 'IX_TenantMembers_User' 
               AND object_id = OBJECT_ID('dbo.tenant_members'))
  CREATE INDEX IX_TenantMembers_User ON dbo.tenant_members(userId, isActive)
```

#### Tabla nueva: `tenant_invitations` (DDL listo, implementación en Fase 5)

```sql
IF NOT EXISTS (SELECT * FROM sys.objects 
               WHERE object_id = OBJECT_ID(N'[dbo].[tenant_invitations]') AND type = N'U')
BEGIN
  CREATE TABLE [dbo].[tenant_invitations] (
    id          NVARCHAR(50)  PRIMARY KEY,
    tenantId    NVARCHAR(50)  NOT NULL,
    email       NVARCHAR(100) NOT NULL,
    role        NVARCHAR(50)  NOT NULL DEFAULT 'agent',
    token       NVARCHAR(200) NOT NULL UNIQUE,
    invitedBy   NVARCHAR(50)  NULL,
    acceptedAt  DATETIME2     NULL,
    expiresAt   DATETIME2     NOT NULL,
    createdAt   DATETIME2     DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_TenantInvitations_Tenants
      FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id)
  )
END
```

#### Tablas de Fases Futuras (schema mínimo, se amplía en cada fase)

```sql
-- Fase 3: knowledge_base
-- id, tenantId NOT NULL, title, content, embedding VARBINARY(MAX), createdAt

-- Fase 3: workflows
-- id, tenantId NOT NULL, name, trigger, conditions NVARCHAR(MAX), actions NVARCHAR(MAX),
-- isActive BIT, createdAt, updatedAt

-- Fase 5: api_keys
-- id, tenantId NOT NULL, keyHash NVARCHAR(200), permissions NVARCHAR(MAX),
-- lastUsed DATETIME2, expiresAt DATETIME2, createdAt

-- Fase 5: billing_plans (tabla global, SIN tenantId)
-- id, name, price INT, maxAgents INT, maxConversations INT,
-- maxMessagesPerMonth INT, features NVARCHAR(MAX)
```

---

## 4. Autenticación y JWT Multi-Tenant

### 4.1 Flujo de Login con Multi-Tenant

```
POST /api/auth/login
  { email, password }
        │
        ▼ Validar credenciales (bcrypt)
        │
        ▼ Obtener membresías activas del usuario:
          SELECT * FROM tenant_members
          WHERE userId = @userId AND isActive = 1
        │
        ├── Sin membresías → usuario sin tenant → error 403
        │   "El usuario no pertenece a ningún tenant activo"
        │
        ├── Una membresía → usar ese tenantId automáticamente
        │
        └── Múltiples membresías → usar la primera / pedir al frontend
            que llame a POST /api/auth/switch-tenant con elección del usuario
        │
        ▼ jwt.sign({
            sub: userId,
            email,
            role: user.role,
            tenantId: membership.tenantId,
            tenantRole: membership.role
          }, JWT_SECRET, { expiresIn: '7d' })
        │
        ▼ Response: { token, user: { id, email, name, role, tenantId, tenantRole } }
```

### 4.2 Endpoint Switch-Tenant

```
POST /api/auth/switch-tenant
  preHandler: auth (requiere JWT válido)
  Body: { tenantId: "uuid-del-nuevo-tenant" }
        │
        ▼ Verificar que el usuario tiene membresía activa en ese tenant:
          tenantMembersService.getMembership(tenantId, request.user.sub)
        │
        ├── Sin membresía activa → 403
        └── Con membresía activa:
              jwt.sign({
                sub: userId,
                email,
                role: user.role,
                tenantId: nuevoTenantId,
                tenantRole: nuevaMembresía.role
              }, JWT_SECRET, { expiresIn: '7d' })
        │
        ▼ Response: { token, tenantId, tenantRole }
```

### 4.3 Retrocompatibilidad durante la Migración

Durante la transición (cuando el código actual todavía usa `'default'`), el login puede emitir `tenantId: 'default'` si el usuario no tiene membresías explícitas. El middleware `resolveTenant` tendrá un modo de compatibilidad durante esta fase.

---

## 5. Middleware resolveTenant

### 5.1 Ubicación

`backend/src/middleware/resolveTenant.js` — archivo nuevo.

### 5.2 Pseudocódigo

```js
// backend/src/middleware/resolveTenant.js
// Execute AFTER auth.js middleware. Validates that the JWT tenant is active.

const { getMembership } = require('../services/tenantMembersService');
const { sendError } = require('../utils/response');

const resolveTenant = async (request, reply) => {
  const tenantId = request.user.tenantId;

  // JWT without tenantId — user never switched tenant
  if (!tenantId) {
    return sendError(reply, 'Tenant no seleccionado. Usa POST /api/auth/switch-tenant.', 400);
  }

  // Verify tenant membership is still active
  // (covers: tenant deleted, membership removed, membership deactivated)
  const membership = await getMembership(tenantId, request.user.sub);

  // JWT has a tenantId this user does not belong to — possible token tampering
  if (!membership || !membership.isActive) {
    return sendError(reply, 'Acceso denegado al tenant', 403);
  }

  // Inject into request for use in controllers and services
  request.tenantId = tenantId;
  request.tenantRole = membership.role;
  request.tenantMembership = membership; // full object for permission checks
};

module.exports = resolveTenant;
```

### 5.3 Aplicación en Rutas

Las rutas que requieren tenant usan `[auth, resolveTenant]` como preHandlers:

```js
const auth = require('../middleware/auth');
const resolveTenant = require('../middleware/resolveTenant');

// Ruta con tenant
fastify.get('/conversations', {
  preHandler: [auth, resolveTenant]
}, chatController.getConversations);

// Ruta solo con auth (sin tenant) — ej: switch-tenant, perfil de usuario
fastify.post('/switch-tenant', {
  preHandler: auth
}, authController.switchTenant);
```

### 5.4 Rutas que NO usan resolveTenant

| Ruta | Razón |
|------|-------|
| `POST /api/auth/login` | Pública |
| `POST /api/auth/register` | Pública |
| `POST /api/auth/switch-tenant` | Solo necesita auth, resuelve el tenant |
| `GET /api/health` | Pública |
| `GET /api/whatsapp/webhook` | Verificación Meta (pública) |
| `POST /api/whatsapp/webhook` | Webhook entrante (público, resuelve tenant por verifyToken) |
| `POST /api/telegram/webhook` | Webhook entrante (público, resuelve tenant por secretToken) |

---

## 6. Flujo de Request con Multi-Tenant

```
HTTP Request: GET /api/chat/conversations
       │
       ▼ CORS check + Rate limit (si aplica)
       │
       ▼ preHandler[0]: auth.js
             jwt.verify(token, JWT_SECRET)
             → OK: request.user = { sub, email, role, tenantId, tenantRole }
             → FAIL: 401 Unauthorized
       │
       ▼ preHandler[1]: resolveTenant.js
             tenantMembersService.getMembership(tenantId, userId)
             → OK: request.tenantId, request.tenantRole inyectados
             → FAIL (no membresía activa): 403 Forbidden
       │
       ▼ Controller: chatController.getConversations(request, reply)
             const { tenantId } = request;  // del middleware
             const conversations = await chatService.getConversations(tenantId)
       │
       ▼ Service: chatService.getConversations(tenantId)
             if (db.isConfigured) {
               pool.request()
                 .input('tenantId', db.mssql.NVarChar(50), tenantId)
                 .query(`
                   SELECT * FROM conversations
                   WHERE tenantId = @tenantId
                   ORDER BY updatedAt DESC
                 `)
             }
             // fallback: conversations.filter(c => c.tenantId === tenantId)
       │
       ▼ sendSuccess(reply, { conversations }, 200)
```

---

## 7. Webhook Público con Multi-Tenant

Los endpoints de webhook son públicos (sin JWT). Cuando hay múltiples tenants, el sistema identifica el tenant por los identificadores únicos del canal.

### 7.1 WhatsApp Webhook

El payload de Meta incluye el `phoneNumberId` del número de destino. El sistema busca el canal por ese ID:

```
POST /api/whatsapp/webhook
        │
        ▼ Extraer phoneNumberId del payload de Meta
        │
        ▼ whatsappService.getChannelByPhoneNumberId(phoneNumberId)
          → SELECT * FROM whatsapp_channels WHERE phoneNumberId = @phoneNumberId AND tenantId != NULL
        │
        ├── No encontrado → responder 200 (nunca fallar con Meta) + log warn
        └── Encontrado: tenantId = channel.tenantId
        │
        ▼ Validar firma HMAC con channel.appSecret (SEC-06)
        │
        ▼ reply.status(200).send()
        │
        ▼ webhookQueue.enqueue(async () => {
              result = await whatsappService.processIncomingWebhook(body, tenantId)
              // El tenantId se propaga a findOrCreateConversation y addMessage
          })
```

### 7.2 Telegram Webhook

El header `x-telegram-bot-api-secret-token` identifica al canal:

```
POST /api/telegram/webhook
        │
        ▼ Leer header x-telegram-bot-api-secret-token
        │
        ▼ telegramService.getChannelBySecretToken(secretToken)
          → SELECT * FROM telegram_channels WHERE secretToken = @secretToken
        │
        ├── No encontrado → 403
        └── Encontrado: tenantId = channel.tenantId
        │
        ▼ reply.status(200).send()
        │
        ▼ webhookQueue.enqueue(async () => {
              result = await telegramService.processIncomingWebhook(body, tenantId)
          })
```

### 7.3 Actualización en channelBase.js

```js
// La función debe recibir tenantId como parámetro:
const findOrCreateConversationByParticipant = async (
  participantId, displayName, channel, tenantId  // tenantId agregado
) => {
  // En SQL: WHERE participantId = @participantId AND tenantId = @tenantId
  // En memoria: conversations.find(c => c.participantId === participantId && c.tenantId === tenantId)
};
```

---

## 8. Socket.IO Multi-Tenant

### 8.1 Room Naming Convention Actualizada

| Room actual | Room con multi-tenant |
|------------|----------------------|
| `conversation:{conversationId}` | `tenant:{tenantId}:conversation:{conversationId}` |

### 8.2 Validación en el Servidor

En `index.js`, el handler de `joinConversation` debe verificar que el cliente tiene acceso al tenant de la conversación:

```js
// Pseudocódigo del handler joinConversation actualizado:
socket.on('joinConversation', async ({ conversationId, tenantId }) => {
  // Verificar que el tenantId del socket (del JWT) coincide con el tenantId solicitado
  if (socket.tenantId !== tenantId) {
    socket.emit('error', { message: 'Acceso denegado' });
    return;
  }
  const room = `tenant:${tenantId}:conversation:${conversationId}`;
  socket.join(room);
});
```

### 8.3 Decorar el Socket con tenantId

Al conectar el socket, extraer el tenantId del JWT que el cliente envía:

```js
// En index.js, handler de conexión de Socket.IO:
io.on('connection', (socket) => {
  const token = socket.handshake.auth.token;
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    socket.tenantId = decoded.tenantId;
    socket.userId = decoded.sub;
  } catch (err) {
    socket.disconnect(true); // Token inválido — desconectar
    return;
  }
  // ... resto de los handlers
});
```

### 8.4 Impacto en webhookHelper.js

`emitToRoom` y `emitBroadcast` no cambian su firma — reciben el room name como string. Solo cambia qué string se construye al llamarlas:

```js
// chatController.js — antes:
emitToRoom(request.server, `conversation:${conversationId}`, 'message', data);

// chatController.js — después:
const room = `tenant:${tenantId}:conversation:${conversationId}`;
emitToRoom(request.server, room, 'message', data);
```

---

## 9. Fallback In-Memory con Multi-Tenant

Los arrays in-memory deben filtrarse por `tenantId` en todas las operaciones:

### 9.1 Patrón de Lectura

```js
// Antes (single-tenant):
return conversations.find(c => c.id === id);

// Después (multi-tenant):
return conversations.find(c => c.id === id && c.tenantId === tenantId);
```

### 9.2 Patrón de Escritura

```js
// Antes (single-tenant):
const newConversation = { id: uuidv4(), name, channel, /* ... */ tenantId: 'default' };

// Después (multi-tenant):
const newConversation = { id: uuidv4(), name, channel, /* ... */ tenantId };
// tenantId viene como parámetro, no hardcodeado
```

### 9.3 Invariante del Fallback

**El fallback in-memory NUNCA debe romperse.** Todo cambio en los services que agrega `tenantId` como parámetro debe actualizar también el bloque de fallback con el mismo filtro.

---

## 10. Impacto en Archivos Existentes

### 10.1 Lista Priorizada por Orden de Implementación

| Prioridad | Archivo | Tipo de cambio | Complejidad |
|-----------|---------|---------------|-------------|
| 1 | `backend/src/db/initDb.js` | Agregar migraciones de columnas e índices nuevos | Baja |
| 2 | `backend/src/controllers/authController.js` | login() incluye tenantId en JWT; nueva función switchTenant() | Media |
| 3 | `backend/src/routes/authRoutes.js` | Agregar POST /switch-tenant con preHandler auth | Baja |
| 4 | `backend/src/middleware/resolveTenant.js` | **ARCHIVO NUEVO** — lógica del middleware | Media |
| 5 | `backend/src/services/chatService.js` | Agregar tenantId como parámetro a todas las funciones; eliminar 'default' hardcodeado | Alta |
| 6 | `backend/src/services/contactsService.js` | Mismo patrón que chatService | Media |
| 7 | `backend/src/services/whatsappService.js` | getFullConfig(tenantId), saveConfig(tenantId, payload); nueva getChannelByPhoneNumberId(phoneNumberId) | Media |
| 8 | `backend/src/services/telegramService.js` | Mismo patrón; nueva getChannelBySecretToken(secretToken) | Media |
| 9 | `backend/src/services/reportsService.js` | getStats(tenantId, range) — filtrar por tenant | Media |
| 10 | `backend/src/controllers/chatController.js` | Extraer tenantId de request.tenantId; pasar a service | Baja |
| 11 | `backend/src/controllers/contactsController.js` | Mismo patrón | Baja |
| 12 | `backend/src/controllers/whatsappController.js` | Resolver tenantId por phoneNumberId en webhook público | Media |
| 13 | `backend/src/controllers/telegramController.js` | Resolver tenantId por secretToken en webhook público | Media |
| 14 | `backend/src/utils/channelBase.js` | Agregar tenantId a findOrCreateConversationByParticipant | Baja |
| 15 | `backend/src/routes/chatRoutes.js` | Agregar resolveTenant a las rutas existentes | Baja |
| 16 | `backend/src/routes/contactsRoutes.js` | Agregar resolveTenant a las rutas existentes | Baja |
| 17 | `backend/src/index.js` | Actualizar handler joinConversation de Socket.IO; decorar socket con tenantId | Media |

### 10.2 Archivos que NO cambian

- `backend/src/middleware/auth.js` — el JWT verify ya extrae el payload completo; `request.user` incluirá automáticamente `tenantId` y `tenantRole` cuando el JWT los incluya
- `backend/src/utils/webhookHelper.js` — la firma no cambia; solo cambia el string del room al llamarla
- `backend/src/utils/webhookQueue.js` — no cambia; el job ya tendrá tenantId en su contexto
- `backend/src/utils/response.js` — no cambia
- `backend/src/db/sqlServer.js` — no cambia

---

## 11. Impacto en el Frontend

### 11.1 `frontend/src/services/authService.js`

Agregar la función `switchTenant(tenantId)`:

```js
// Nueva función:
const switchTenant = async (tenantId) => {
  const res = await apiClient.post('/api/auth/switch-tenant', { tenantId });
  const { token } = res.data.data;
  localStorage.setItem('connex_token', token);
  return token;
};
```

### 11.2 `frontend/src/services/api.js`

Sin cambios. El interceptor ya adjunta el token automáticamente. El token nuevo incluirá `tenantId` de forma transparente.

### 11.3 `frontend/src/App.jsx`

Leer el `tenantId` del token decodificado para mostrarlo en contexto:

```js
// Al leer el token almacenado, decodificar el payload para extraer tenantId:
import { jwtDecode } from 'jwt-decode'; // o implementar manualmente
const token = localStorage.getItem('connex_token');
if (token) {
  const payload = JSON.parse(atob(token.split('.')[1]));
  setActiveTenant({ id: payload.tenantId, role: payload.tenantRole });
}
```

### 11.4 Componente `TenantSwitcher` (nuevo, Fase 3)

Componente en el Header para cambiar de tenant:
- Se muestra solo si el usuario tiene más de una membresía activa
- Al seleccionar un tenant llama a `authService.switchTenant(tenantId)`
- Después del switch, recarga el estado de la aplicación (reset de caché, refetch de conversaciones)

### 11.5 `frontend/src/services/socketService.js`

Al conectar el socket, enviar el token en el handshake:

```js
// Asegurarse de que el token se envía en el handshake:
const socket = io(SOCKET_URL, {
  auth: { token: localStorage.getItem('connex_token') }
});
```

Al emitir `joinConversation`, incluir `tenantId`:

```js
socket.emit('joinConversation', { conversationId, tenantId: activeTenantId });
```

---

## 12. Compatibilidad con Fases 3-5

### Fase 3 — IA y Automatización

- **RAG por empresa:** La tabla `knowledge_base` tendrá `tenantId NOT NULL`. Los embeddings son privados por empresa. No hay cross-tenant leakage en el contexto de IA.
- **Workflows:** La tabla `workflows` tendrá `tenantId NOT NULL`. Un workflow solo se activa para mensajes del tenant al que pertenece.
- **Cola de mensajes:** Los jobs de `webhookQueue` ya incluirán `tenantId` como parte de los datos que procesan. Si se migra a BullMQ, el tenantId va en el payload del job.
- **Claude API / OpenAI:** El contexto de tenant se pasa como parte del system prompt o como metadata de la sesión para aislar el contexto por empresa.

### Fase 4 — CRM Avanzado

- **Contactos 360°:** La tabla `contacts` ya tiene `tenantId`. El historial unificado por canal filtra siempre por tenant.
- **Exportación de datos:** El endpoint de exportación filtrar por `tenantId = request.tenantId`. Un tenant nunca puede exportar datos de otro.

### Fase 5 — Empresarial / SaaS

- **API Pública:** Las `api_keys` serán por tenant. Cada request con API key se resuelve al `tenantId` del key, usando un middleware alternativo a JWT para esa ruta.
- **Billing:** La tabla `billing_plans` es global (sin `tenantId`). La relación tenant↔plan se almacena en la tabla `tenants.subscriptionPlan`.
- **Invitaciones:** La tabla `tenant_invitations` ya está definida en este documento.
- **Subdominios:** Si se implementan, son un alias de routing que resuelve al mismo backend. El `tenantId` se extrae del subdominio en un middleware de resolución, antes del middleware `auth`.
- **Escalabilidad:** El diseño por columna `tenantId` con índices escala hasta ~1000 tenants PYME. En rangos de decenas de miles de tenants se evalúa particionado de SQL Server (PARTITION BY RANGE en `tenantId`) sin cambiar la arquitectura de la aplicación.

---

## 13. Migraciones de Base de Datos

### 13.1 Migraciones a Agregar en `initDb.js`

Las siguientes funciones deben agregarse a `initDb.js` y llamarse en la función `initDb()` en el orden correcto.

```
Orden actual de initDb:
  1. tenants
  2. users + migraciones
  3. agents
  4. tenant_members
  5. conversations + migraciones
  6. messages + migraciones
  7. whatsapp_channels
  8. telegram_channels
  9. appSecret migration
  10. tenantId en canales migration
  11. lastMessageAt + lastError migration (Fase 2)
  12. contacts
  13. notification_prefs
  14. conversation_audit

Nuevas migraciones a agregar (Fase 3):
  15. migrateTenantLimits()         — columnas en tenants
  16. migrateChannelIndexes()       — índices en whatsapp/telegram_channels
  17. migrateContactsIndex()        — índice en contacts
  18. migrateTenantMembersIndex()   — índice en tenant_members
  19. createTenantInvitationsTable()— tabla nueva (sin datos iniciales)
```

### 13.2 Script de Verificación

Antes de activar el multi-tenant en producción, ejecutar:

```sql
-- Verificar que no hay registros sin tenantId:
SELECT COUNT(*) FROM dbo.conversations WHERE tenantId IS NULL OR tenantId = ''
SELECT COUNT(*) FROM dbo.messages WHERE tenantId IS NULL OR tenantId = ''
SELECT COUNT(*) FROM dbo.contacts WHERE tenantId IS NULL OR tenantId = ''

-- Verificar que el tenant 'default' existe:
SELECT * FROM dbo.tenants WHERE id = 'default'

-- Verificar que todos los usuarios tienen al menos una membresía:
SELECT u.id, u.email, COUNT(tm.id) as memberships
FROM dbo.users u
LEFT JOIN dbo.tenant_members tm ON tm.userId = u.id AND tm.isActive = 1
GROUP BY u.id, u.email
HAVING COUNT(tm.id) = 0
-- Este query debe devolver 0 filas antes de activar multi-tenant
```

---

## 14. Plan de Implementación Priorizado

Las primeras 5 tareas de implementación, en orden de dependencia:

### Tarea MT-01: Migraciones de DB y resolveTenant middleware

**Agente:** `db--admin--connex` + `backend--dev--connex`  
**Prerequisito:** Ninguno.  
**Entregable:**
- `initDb.js` con las 5 nuevas migraciones idempotentes
- `backend/src/middleware/resolveTenant.js` creado
- `npm test` pasa 40/40

**Criterio de éxito:** `npm run db:init` corre sin errores. El middleware existe y está importable.

---

### Tarea MT-02: authController — tenantId en JWT y endpoint switch-tenant

**Agente:** `backend--dev--connex`  
**Prerequisito:** MT-01  
**Entregable:**
- `authController.login()` incluye `tenantId` y `tenantRole` en el JWT
- `authController.switchTenant()` implementado
- `authRoutes.js` registra `POST /switch-tenant`
- Tests: login devuelve token con tenantId; switch-tenant devuelve token nuevo

**Criterio de éxito:** `curl POST /api/auth/login` devuelve token decodificable con `tenantId` presente.

---

### Tarea MT-03: Services — tenantId como parámetro real

**Agente:** `backend--dev--connex`  
**Prerequisito:** MT-02  
**Entregable:**
- `chatService.js` — todas las funciones reciben `tenantId`, eliminan `'default'` hardcodeado, fallback filtra por tenantId
- `contactsService.js` — mismo patrón
- `reportsService.js` — `getStats(tenantId, range)`
- `channelBase.js` — `findOrCreateConversationByParticipant` recibe `tenantId`

**Criterio de éxito:** `npm test` pasa. Las queries SQL tienen `WHERE tenantId = @tenantId`. El fallback filtra por tenantId.

---

### Tarea MT-04: Controllers y Routes — usar resolveTenant

**Agente:** `backend--dev--connex`  
**Prerequisito:** MT-03  
**Entregable:**
- `chatController.js`, `contactsController.js`, `reportsController.js` extraen `request.tenantId`
- `chatRoutes.js`, `contactsRoutes.js`, `reportsRoutes.js` usan `preHandler: [auth, resolveTenant]`
- `whatsappController.js` y `telegramController.js` resuelven tenantId por phoneNumberId/secretToken en webhooks públicos

**Criterio de éxito:** `curl GET /api/chat/conversations` sin tenantId en JWT devuelve 400. Con JWT de tenant válido devuelve solo las conversaciones de ese tenant.

---

### Tarea MT-05: Socket.IO + Frontend base

**Agente:** `backend--dev--connex` + `frontend--dev--connex`  
**Prerequisito:** MT-04  
**Entregable:**
- `index.js` Socket.IO decora socket con tenantId del JWT; `joinConversation` valida tenant
- Room names actualizados a `tenant:{tenantId}:conversation:{conversationId}`
- `socketService.js` frontend envía token en handshake
- `authService.js` frontend agrega función `switchTenant()`

**Criterio de éxito:** Un cliente de Tenant A que intenta hacer join a una room de Tenant B recibe error. Los mensajes de Tenant A no aparecen en Tenant B.

---

### Tareas siguientes (MT-06 a MT-10):

- **MT-06:** `tenantMembersService.js` — endpoints CRUD para gestionar miembros de un tenant
- **MT-07:** UI TenantSwitcher en Header
- **MT-08:** Tests de integración multi-tenant (mínimo 1 test por flujo crítico)
- **MT-09:** `code--reviewer--connex` — revisar toda la implementación antes de marcar como completa
- **MT-10:** `tech--writer--connex` — actualizar API_REFERENCE, DATABASE, AGENTS_QUICK_REF

---

## 15. Restricciones No Negociables

Estas reglas **nunca** pueden violarse en ninguna implementación:

1. **Un request autenticado NUNCA puede acceder a datos de un tenant al que el usuario no pertenece.** El middleware `resolveTenant` valida esto en cada request privado — no es responsabilidad del developer del controller verificarlo.

2. **La columna `tenantId` es obligatoria en toda tabla de datos de Fase 3 en adelante.** Ninguna tabla nueva se crea sin `tenantId NOT NULL`. Sin excepciones.

3. **El superadmin de plataforma (role='admin' en tabla users) NO puede leer conversaciones, mensajes ni contactos de ningún tenant.** Solo puede ver metadata de la plataforma.

4. **Los tokens sensibles (WhatsApp accessToken, Telegram botToken) son siempre por tenant y nunca se reutilizan entre tenants.**

5. **Soft delete obligatorio para tenants.** El hard delete solo ocurre después de 90 días. Nunca se hace DELETE directo sin pasar por el período de retención.

6. **El fallback in-memory siempre filtra por tenantId.** Ningún cambio en los services puede devolver datos de todos los tenants en el fallback.

7. **El JWT siempre incluye tenantId cuando el usuario tiene una sesión de tenant activa.** No se puede omitir el tenantId del token alegando "simplificación".

---

## 16. Decisiones de Trade-off

| Trade-off | Decisión | Justificación |
|-----------|----------|---------------|
| `tenantId` en JWT vs resolución en cada request | **En JWT** | Sin round-trips extra a DB en cada request. El riesgo de token con tenantId desactivado se mitiga con `resolveTenant` que valida membresía activa. |
| Schema separado por tenant vs columna tenantId | **Columna tenantId** | Fundamental para mantener fallback in-memory. DDL dinámico por tenant es incompatible con la arquitectura del proyecto. |
| URLs por subdominio vs path neutro | **Path neutro** | Evita infraestructura prematura (wildcard DNS, certificados). Agregar subdominios en Fase 5 es no destructivo. |
| Cambio de tenant con logout vs endpoint switch-tenant | **Endpoint switch-tenant** | JWT stateless puro. UX transparente: el usuario no percibe el cambio de token. |
| Rooms Socket.IO con tenantId en nombre | **Sí** | Costo: cambiar el string del room en 2 lugares. Beneficio: aislamiento total de eventos entre tenants. |
| Webhook público multi-tenant: URL por tenant vs lookup por identifier | **Lookup por identifier** | URL única por canal simplifica la configuración en Meta y Telegram. El overhead de 1 query adicional por webhook es aceptable (< 5ms). |
| Roles en tenant: 4 roles fijos vs permisos granulares desde el inicio | **4 roles fijos + campo permissions para futuro** | Los 4 roles cubren el 95% de casos de uso. Los permisos granulares se activan en Fase 5 usando el campo `permissions` JSON existente en `tenant_members`. |
