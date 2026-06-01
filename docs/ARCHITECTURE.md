# CONNEX — Arquitectura del Sistema

## Visión General

CONNEX es una plataforma omnichannel de atención al cliente. Su arquitectura está diseñada para escalar de un proyecto personal a un SaaS multi-tenant empresarial, manteniendo el fallback en memoria para facilitar el desarrollo sin infraestructura.

---

## Diagrama de Capas

```
┌─────────────────────────────────────────────────────────────┐
│                        FRONTEND (React + Vite)              │
│  Landing → Login → Dashboard [Inbox | Contacts | Reports | Settings] │
│  services/ (api.js, chatService, telegramService, whatsappService)   │
│  hooks/ (useConversations)                                  │
└────────────────────────┬────────────────────────────────────┘
                         │ HTTP (Axios) + WebSocket (Socket.IO)
                         │ Bearer JWT en header Authorization
┌────────────────────────▼────────────────────────────────────┐
│                      BACKEND (Fastify 4)                     │
│  routes/ → controllers/ → services/ → db/                   │
│  middleware/ (auth.js, errorHandler.js)                     │
│  utils/ (response.js, AppError.js)                          │
└────────────────────────┬────────────────────────────────────┘
                         │ mssql pool (máx 10 conexiones)
              ┌──────────▼──────────┐
              │   SQL Server        │  ← si MSSQL_SERVER está definido
              │   (connex_dev)      │
              └─────────────────────┘
              ┌─────────────────────┐
              │   In-Memory Store   │  ← si SQL Server no está disponible
              │   (arrays JS)       │
              └─────────────────────┘
```

---

## Flujo de una Petición HTTP

```
Request HTTP
  │
  ▼
Fastify router (routes/*.js)
  │  ← preHandler: auth.js verifica JWT si la ruta es privada
  ▼
Controller (controllers/*.js)
  │  ← valida body, extrae params, llama al service
  ▼
Service (services/*.js)
  │  ← lógica de negocio
  │  ├─ db.isConfigured? → SQL Server → pool.request().query()
  │  └─ else / catch  → In-memory array
  ▼
sendSuccess(reply, data, statusCode)  ← utils/response.js
  │
  ▼
Response JSON { success: true, data: {...} }
```

---

## Flujo de Autenticación

```
POST /api/auth/login
  │
  ▼
authController.login()
  ├─ SQL Server disponible?
  │     YES → SELECT id, username, email, passwordHash, role WHERE email = ?
  │             bcrypt.compare(password, passwordHash)
  │             jwt.sign({ sub, email, role }, JWT_SECRET, { expiresIn: '7d' })
  │
  └─ NO (fallback) → busca en inMemoryUsers[]
                      bcrypt.compare → jwt.sign

Response: { token: "eyJ...", user: { id, email, name, role } }

Frontend:
  localStorage.setItem('connex_token', token)
  isAuthenticated = true → render Dashboard

Cada request subsecuente:
  Axios interceptor → config.headers.Authorization = `Bearer ${token}`
  auth.js middleware → jwt.verify(token, secret) → ok o 401
```

---

## Flujo de Mensajería en Tiempo Real

### Agente envía mensaje desde el dashboard

```
Inbox.jsx → chatService.sendMessage(conversationId, { content })
  │
  ▼ POST /api/chat/conversations/:id/messages (JWT requerido)
  │
  ▼ chatController.postMessage()
  │   chatService.addMessage() → INSERT messages + UPDATE conversations.lastMessage
  │   request.server.io.to('conversation:{id}').emit('message', { conversationId, message })
  │
  ▼ Response 201 { message: { id, content, senderId, createdAt } }
  │
  ▼ Todos los clientes en el room 'conversation:{id}' reciben el evento 'message'
```

### WhatsApp recibe mensaje entrante

```
Meta llama → POST /api/whatsapp/webhook
  │
  ▼ whatsappController.receiveWebhook()
  │   reply.status(200).send() ← SIEMPRE 200 primero (Meta reintenta si ve 5xx)
  │   whatsappService.processIncomingWebhook(body)
  │     → crea/busca conversación en chatService
  │     → crea mensaje en chatService
  │   io.to('conversation:{id}').emit('message', ...)
  │   io.emit('newWhatsAppMessage', { conversation }) ← para badges en sidebar
```

### Telegram recibe mensaje entrante

```
Telegram llama → POST /api/telegram/webhook
  │
  ▼ telegramController.receiveWebhook()
  │   Valida header 'x-telegram-bot-api-secret-token' contra config.secretToken
  │   telegramService.processIncomingWebhook(body)
  │     → crea/busca conversación en chatService
  │     → crea mensaje en chatService
  │   io.to('conversation:{id}').emit('message', ...)
  │   io.emit('newTelegramMessage', { conversation })
```

---

## Esquema de Base de Datos

### Relaciones

```
agents
  id (PK)
  name, email, status ['available','busy','offline']
  createdAt

users
  id (PK)
  username, email
  passwordHash (bcrypt)
  role ['admin','subadmin','tester','user']
  createdAt

conversations
  id (PK)
  name, participantId
  channel ['web','whatsapp','telegram','facebook','email']
  lastMessage
  assignedTo (FK → agents.id)  ← NULL si no asignada
  assignedAt
  status ['open','resolved','waiting']
  createdAt

messages
  id (PK)
  conversationId (FK → conversations.id)
  senderId       ← userId, 'agent', o chatId externo
  content
  createdAt

whatsapp_channels
  id (PK)           ← 'default' hasta implementar multi-tenant
  phoneNumberId
  businessAccountId
  accessToken       ← nunca se devuelve en GET
  verifyToken
  isConnected (BIT)
  createdAt, updatedAt

telegram_channels
  id (PK)           ← 'default' hasta implementar multi-tenant
  botToken          ← nunca se devuelve en GET
  botUsername
  webhookUrl
  secretToken
  isConnected (BIT)
  createdAt, updatedAt
```

### Diagrama ER simplificado

```
users ────────────────────────────────────────────────────────
                                                              │
agents ──────────────┐                                        │
                     │ assignedTo                             │
                     ▼                                        │
conversations ───────┤                                        │
                     │ id                                     │
                     ▼                                        │
messages (conversationId FK)                                  │
                                                              │
whatsapp_channels  (independiente — config por tenant)        │
telegram_channels  (independiente — config por tenant) ───────┘
```

---

## Patrón Dual SQL Server / In-Memory

Todos los services siguen este patrón exacto:

```js
if (db.isConfigured) {
  try {
    const pool = await db.connect();
    // ... query SQL con parámetros nombrados
    return result;
  } catch (err) {
    console.warn('DB failed, falling back to memory:', err.message);
  }
}
// fallback en array JS
```

`db.isConfigured` es `true` si el paquete `mssql` está instalado Y al menos una variable `MSSQL_*` está definida en `.env`.

---

## Módulo de Autenticación Detallado

### authController.js

| Función | Responsabilidad |
|---------|----------------|
| `register` | Crea usuario nuevo, hashea password, devuelve JWT |
| `login` | Verifica credenciales, devuelve JWT |
| `inMemoryUsers` (export) | Array compartido con seed.js para pre-poblar sin DB |

### Variables de seguridad

| Constante | Valor | Propósito |
|-----------|-------|-----------|
| `JWT_SECRET` | `process.env.JWT_SECRET` | Firma los tokens |
| `FALLBACK_SECRET` | `'dev_key_only_for_development'` | Solo si `NODE_ENV !== production` |
| `TOKEN_EXPIRES` | `'7d'` | Expiración del token |
| `BCRYPT_ROUNDS` | `10` | Rounds de hash |
| `GENERIC_AUTH_ERROR` | `'Credenciales inválidas'` | Error genérico anti-enumeración |

---

## Módulo de Chat Detallado

### chatService.js — Funciones

| Función | Descripción |
|---------|-------------|
| `fetchConversations({ search, status, page, pageSize })` | Paginación + filtros. SQL usa OFFSET/FETCH. |
| `getConversationById(id)` | Devuelve conversación + mensajes ordenados ASC |
| `createConversation({ name, participantId, channel })` | Inserta en DB o array |
| `addMessage(conversationId, { content, senderId })` | Inserta mensaje + actualiza `lastMessage` |
| `assignConversationToAgent(conversationId, agentId, agentService)` | Verifica que conv y agente existan, asigna |
| `updateConversationStatus(conversationId, status)` | Actualiza estado de la conversación |

### Límites de paginación

```js
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
```

---

## Módulo de Canales Detallado

### WhatsApp (Meta Business Cloud API)

| Archivo | Responsabilidad |
|---------|----------------|
| `whatsappController.js` | HTTP handlers — delega a service |
| `whatsappService.js` | processIncomingWebhook, sendWhatsAppMessage, fetchChannelConfig, persistChannelConfig |
| `whatsappRoutes.js` | Monta rutas en `/api/whatsapp` |
| `frontend/services/whatsappService.js` | getConfig, saveConfig, sendReply |
| `Settings.jsx` (tab Integraciones) | UI de configuración — WhatsApp placeholder |

**Flujo de configuración WhatsApp:**
1. Agente entra a Settings → Integraciones → WhatsApp
2. Completa phoneNumberId, accessToken, verifyToken → PUT /api/whatsapp/config
3. Meta verifica webhook → GET /api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=...
4. Meta envía mensajes → POST /api/whatsapp/webhook

### Telegram (Bot API)

| Archivo | Responsabilidad |
|---------|----------------|
| `telegramController.js` | HTTP handlers — delega a service |
| `telegramService.js` | processIncomingWebhook, sendTelegramMessage, getBotInfo, setWebhook, fetchChannelConfig, persistChannelConfig |
| `telegramRoutes.js` | Monta rutas en `/api/telegram` |
| `frontend/services/telegramService.js` | getConfig, saveConfig, sendReply |
| `Settings.jsx → TelegramPanel` | UI funcional de configuración |

**Flujo de configuración Telegram:**
1. Agente crea bot con @BotFather → obtiene botToken
2. Expone el backend con ngrok (desarrollo) o dominio real (producción)
3. Settings → Integraciones → Telegram → rellena botToken + webhookUrl → Guardar
4. saveConfig verifica el token con Telegram getMe() → registra el webhook automáticamente
5. Telegram envía updates → POST /api/telegram/webhook (validado con secretToken header)

---

## Frontend — Flujo de Navegación

```
/ (Landing)
  ├─ /login               ← Login + Registro
  ├─ /caracteristicas     ← Página de características
  ├─ /precios             ← Página de precios
  ├─ /seguridad           ← Página de seguridad
  ├─ /acerca              ← Acerca de
  ├─ /blog                ← Blog
  ├─ /contacto            ← Contacto
  ├─ /terminos            ← Términos y condiciones
  └─ /privacidad          ← Política de privacidad

[Autenticado] → Dashboard (fuera del router, estado isAuthenticated)
  ├─ inbox      → Inbox.jsx      ← Lista conversaciones + chat
  ├─ contacts   → Contacts.jsx   ← Gestión de contactos (UI)
  ├─ reports    → Reports.jsx    ← Métricas (UI)
  └─ settings   → Settings.jsx   ← Configuración por tabs
```

---

## Socket.IO — Eventos

| Evento | Dirección | Descripción |
|--------|-----------|-------------|
| `joinConversation` | cliente → server | Unirse al room de una conversación |
| `leaveConversation` | cliente → server | Salir del room |
| `sendMessage` | cliente → server | Broadcast P2P (alternativo al REST) |
| `message` | server → room | Nuevo mensaje en la conversación |
| `agentAssigned` | server → room | Agente asignado a la conversación |
| `newWhatsAppMessage` | server → todos | Nueva conversación de WhatsApp (para badges) |
| `newTelegramMessage` | server → todos | Nueva conversación de Telegram (para badges) |

---

## Decisiones de Arquitectura

| Decisión | Alternativa descartada | Razón |
|----------|----------------------|-------|
| Fastify | Express | Mejor performance, schema validation built-in |
| SQL Server | MongoDB | Requerimiento del cliente/proyecto |
| Fallback in-memory | Docker SQL Server obligatorio | DX sin fricción para desarrollo |
| JWT stateless | Sesiones en DB | Escala horizontalmente sin sticky sessions |
| Socket.IO | WebSockets puros | Compatible con proxies y load balancers |
| React + Vite | Next.js | Simplicidad; no necesitamos SSR en esta fase |
| uuid v4 | IDs incrementales | Seguro para multi-tenant; no expone conteos |

---

## Convenciones de Código

- Patrón: `routes → controllers → services → db`
- IDs: siempre `uuidv4()`
- Fechas: siempre `new Date().toISOString()`
- Queries SQL: siempre parámetros nombrados con `.input()` (previene SQL injection)
- Funciones: máximo 30 líneas
- Errores de auth: siempre genéricos
- Logs: nunca incluir passwords, tokens ni datos personales
