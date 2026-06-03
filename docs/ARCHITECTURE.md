# CONNEX — System Architecture

> **Version:** 2.4  
> **Last updated:** 2026-06-02 — Auditoría de documentación: tests actualizados a 52 casos; sección Multi-Tenant corregida de "Fase 3 en adelante" a "Fase 5" para alinear con el roadmap aprobado.  
> **Status:** Fase 2 CERRADA — Fase 3 (IA y Automatización) pendiente de inicio  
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

**Estado actual:** Fase 2 (Canales) — CERRADA y completa. Fase 1 también completamente cerrada. El flujo completo Login → Dashboard → Chat en tiempo real + WhatsApp + Telegram está operativo.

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
│                      BACKEND (Fastify 4)                                │
│                      http://localhost:4000                              │
│                                                                         │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │                         Plugins Layer                             │  │
│  │  @fastify/cors  │  @fastify/rate-limit  │  Socket.IO Server       │  │
│  └──────────────────────────────────────────────────────────────────┘  │
│                                                                         │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │                          Routes Layer                             │  │
│  │  /api/auth  │  /api/chat  │  /api/contacts  │  /api/whatsapp     │  │
│  │  /api/telegram  │  /api/reports  │  /api/notifications           │  │
│  │  /api/channels  │  /api/health                                   │  │
│  └──────────────────────────────────────────────────────────────────┘  │
│                                                                         │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │                       Middleware Layer                            │  │
│  │  auth.js (JWT verify)  │  errorHandler.js (centralized errors)   │  │
│  └──────────────────────────────────────────────────────────────────┘  │
│                                                                         │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │                      Controllers Layer                            │  │
│  │  authController  │  chatController  │  contactsController        │  │
│  │  whatsappController  │  telegramController                       │  │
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
| Node.js | >= 16.x | Runtime | Ecosistema maduro, async nativo |
| Fastify | 4.24 | HTTP Server | 2-3x más rápido que Express, schema validation built-in |
| Socket.IO | 4.7 | Real-time | Compatible con proxies y load balancers (no WebSockets puros) |
| mssql | 9.x | DB client | Driver oficial para SQL Server |
| jsonwebtoken | 9.x | JWT | Estándar de la industria |
| bcryptjs | 2.4.3 | Password hash | Brute-force resistant, pure JS (sin binarios nativos) |
| @fastify/rate-limit | 9.x | Rate limiting | Integrado con Fastify, configuración por ruta |
| @fastify/cors | 8.x | CORS | Control de orígenes permitidos |
| uuid | 9.x | ID generation | UUID v4 — seguro para multi-tenant |
| dotenv | 16.x | Config | Variables de entorno desde `.env` |

### Frontend

| Tecnología | Versión | Rol | Razón de elección |
|-----------|---------|-----|-------------------|
| React | 18.2 | UI framework | Ecosistema, team familiarity |
| Vite | 4.3 | Build tool | HMR ultrarrápido, zero config |
| Tailwind CSS | 3.3 | Styling | Utility-first, dark theme nativo |
| React Router | 6.14 | Routing | Estándar de facto para SPA React |
| axios | 1.4 | HTTP client | Interceptors para JWT, mejor DX que fetch |
| socket.io-client | 4.8.3 | WebSocket | Pair con servidor Socket.IO |
| lucide-react | 0.575 | Icons | Ligero, consistente, tree-shakeable |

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
├── index.js          — Bootstrap, plugins, routes, Socket.IO init
├── controllers/      — HTTP layer: extraer params, validar, llamar service
├── services/         — Business logic: SQL o fallback in-memory
├── routes/           — Route declarations con preHandlers
├── middleware/
│   ├── auth.js       — JWT verification → request.user
│   └── errorHandler.js — Fastify setErrorHandler centralizado
├── db/
│   ├── sqlServer.js  — Pool mssql, exports: { connect, mssql, config, isConfigured }
│   ├── initDb.js     — Idempotent table creation (IF NOT EXISTS)
│   └── seed.js       — Pre-populate in-memory users
└── utils/
    ├── response.js      — sendSuccess(), sendError()
    ├── webhookHelper.js — emitToRoom(), emitBroadcast() — Fase 2
    ├── channelBase.js   — normalizeIncomingMessage(), findOrCreateConversationByParticipant(), retryWithBackoff() — Fase 2
    └── webhookQueue.js  — enqueue(), getQueueDepth(), isProcessing() — Fase 2
```

### Registro de rutas en index.js

```js
fastify.register(authRoutes,          { prefix: '/api/auth' });
fastify.register(chatRoutes,          { prefix: '/api/chat' });
fastify.register(contactsRoutes,      { prefix: '/api/contacts' });
fastify.register(whatsappRoutes,      { prefix: '/api/whatsapp' });
fastify.register(telegramRoutes,      { prefix: '/api/telegram' });
fastify.register(reportsRoutes,       { prefix: '/api/reports' });
fastify.register(notificationsRoutes, { prefix: '/api/notifications' });
fastify.register(channelsRoutes,      { prefix: '/api/channels' });   // Fase 2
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
| authController.js | `inMemoryUsers[]` | 7 usuarios (por seed.js) |
| chatService.js | `conversations[]` | 1 conversación demo |
| agentService.js | `agents[]` | Agentes demo |
| contactsService.js | `contacts[]` | Vacío |
| whatsappService.js | `channelConfig` | Objeto vacío |
| telegramService.js | `channelConfig` | Objeto vacío |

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
   jwt.sign({ sub, email, role }, JWT_SECRET, { expiresIn: '15m' })  ← access token
   jwt.sign({ sub }, JWT_SECRET, { expiresIn: '7d' })                ← refresh token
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
   │   request.user = { sub, email, role, iat, exp }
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
| `MIN_PASSWORD_LENGTH` | `6` | authController.js |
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
| Conversación | `conversation:{conversationId}` | Agentes que tienen abierta esa conversación |
| Broadcast | (sin room) | Todos los clientes conectados |

### Event catalog

| Evento | Dirección | Room destino | Trigger |
|--------|-----------|-------------|---------|
| `joinConversation` | client→server | — | Cliente abre una conversación |
| `leaveConversation` | client→server | — | Cliente cierra una conversación |
| `sendMessage` | client→server | — | P2P alternativo al REST |
| `message` | server→room | `conversation:{id}` | REST POST /messages o webhook |
| `agentAssigned` | server→room | `conversation:{id}` | PUT /assign |
| `newWhatsAppMessage` | server→all | broadcast | Webhook WhatsApp recibido |
| `newTelegramMessage` | server→all | broadcast | Webhook Telegram recibido |

### Flujo de mensaje en tiempo real

```
Agente escribe mensaje en Inbox.jsx
    │
    ▼ POST /api/chat/conversations/:id/messages
    │
    ▼ chatController.postMessage()
    │   chatService.addMessage() → INSERT + UPDATE lastMessage
    │
    ▼ request.server.io.to('conversation:{id}').emit('message', {
    │     conversationId,
    │     message: { id, content, senderId, createdAt }
    │   })
    │
    ▼ Todos los sockets en room 'conversation:{id}' reciben el evento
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

| Tabla | Propósito | Filas estimadas |
|-------|-----------|----------------|
| tenants | Organizaciones/clientes del SaaS | Baja (una por empresa) |
| users | Usuarios del sistema | Media (decenas por tenant) |
| agents | Agentes de atención (legacy) | Media (decenas por tenant) |
| tenant_members | Relación user↔tenant | Media |
| conversations | Conversaciones con clientes | Alta (miles/mes) |
| messages | Mensajes individuales | Muy alta (decenas de miles/mes) |
| whatsapp_channels | Configuración de canal WA | Una por tenant |
| telegram_channels | Configuración de canal TG | Una por tenant |
| contacts | CRM de clientes | Alta (cientos/miles por tenant) |
| notification_prefs | Preferencias de notificación por usuario | Una por usuario |
| conversation_audit | Registro inmutable de cambios de estado | Alta (una fila por cambio) |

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

### Estado actual (preparación)

CONNEX ya tiene los fundamentos de multi-tenant sin haberlos activado completamente:

1. **Tabla `tenants`** existe con `id='default'` pre-insertado
2. **Columna `tenantId`** en todas las tablas de datos (conversations, messages, contacts, canales)
3. **Tabla `tenant_members`** con FK a tenants y users

### Diseño objetivo (Fase 5 — ver PENDING.md tareas MT-01 a MT-10)

```
JWT payload futuro:
{ sub: userId, email, role, tenantId }
                              ↑ inyectado por middleware

Middleware multi-tenant (futuro):
const tenantMiddleware = (request, reply, done) => {
  request.tenantId = request.user.tenantId;
  done();
};

Services actualizados:
WHERE tenantId = @tenantId  ← en cada query

Aislamiento:
Tenant A solo ve SUS conversaciones, contactos, configuraciones
```

### Impacto en código actual

El código actual usa `tenantId = 'default'` como hardcoded en los INSERT. Cuando se active multi-tenant, solo hay que:
1. Agregar `tenantId` al JWT payload en login
2. Agregar middleware que inyecta `request.tenantId`
3. Cambiar `'default'` por `request.tenantId` en los services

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

## 13. Technical Debt Register

| ID | Severidad | Área | Descripción | Impacto | Plan |
|----|-----------|------|-------------|---------|------|
| ~~TD-01~~ | ~~🔴 Alto~~ | ~~Seguridad~~ | ~~JWT_SECRET en historial de git~~ | **CERRADO** — credenciales rotadas. `.env` nunca commiteado. | — |
| ~~TD-02~~ | ~~🟡 Medio~~ | ~~Auth~~ | ~~No hay refresh token~~ | **CERRADO** — access 15min + refresh 7d con cookies HttpOnly (SEC-08/SEC-14 resueltos) | — |
| TD-03 | 🟡 Medio | DB | `trustServerCertificate: true` hardcodeado | Inseguro en producción | Leer de env var, `false` en producción |
| TD-06 | 🟠 Bajo | Testing | No hay CI/CD configurado | Deploy manual propenso a errores | GitHub Actions básico en Fase 3 |
| TD-07 | 🟠 Bajo | DB | No hay migrations versionadas (solo IF NOT EXISTS) | Difícil rastrear evolución del schema | Evaluar Flyway o Liquibase en Fase 3 |
| TD-08 | 🟠 Bajo | Backend | Logger no estructurado | Logs de producción difíciles de indexar | Evaluar pino logger (ya incluido en Fastify) en Fase 3 |
| TD-10 | 🟠 Bajo | Backend | No hay helmet/CSP headers | Sin protección básica de headers HTTP | Agregar @fastify/helmet en Fase 3 |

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

### Fase 3 — IA y Automatización

- Integración Claude API / OpenAI para respuestas automáticas
- Sistema RAG con base de conocimiento por empresa
- Workflows visuales: "si X entonces Y"
- Análisis de sentimiento para escalar a agente humano

### Fase 4 — CRM Avanzado

- Contactos con historial 360° por canal
- PQR colombiano automatizado
- Etiquetas y segmentación
- Exportación CSV/Excel

### Fase 5 — Empresarial / SaaS

- Multi-tenant completo: cada empresa aislada
- Roles y permisos granulares por tenant
- API pública (REST + Swagger/OpenAPI)
- Facturación y planes (Stripe)
- Analytics avanzado + SLA + métricas de tiempo de respuesta
- Mobile app (React Native o PWA)
