# CONNEX — API Reference

> **Version:** 1.4  
> **Last updated:** 2026-06-04 — Fase 3 CERRADA: agregados endpoints `/api/ai`, `/api/workflows`, `/api/knowledge-base`. Fase 4 CERRADA: documentados en API_REFERENCE los endpoints de tags, asignación automática, CRM 360°, PQR. Ver commits `c507027` y `9d84326` para detalles.  
> **Base URL (dev):** `http://localhost:4000`  
> **Content-Type:** `application/json`  
> **Auth:** Cookie HttpOnly `connex_access` (preferido) o Bearer JWT en header `Authorization` (fallback para tests y clientes externos)

---

## Table of Contents

- [Response Format](#response-format)
- [Error Codes](#error-codes)
- [Authentication — /api/auth](#authentication)
- [Health — /api/health](#health)
- [Chat — /api/chat](#chat)
- [Contacts — /api/contacts](#contacts)
- [WhatsApp — /api/whatsapp](#whatsapp)
- [Telegram — /api/telegram](#telegram)
- [Reports — /api/reports](#reports)
- [Notifications — /api/notifications](#notifications)
- [Channels — /api/channels](#channels)
- [AI — /api/ai](#ai)
- [Workflows — /api/workflows](#workflows)
- [Knowledge Base — /api/knowledge-base](#knowledge-base)
- [Socket.IO Events](#socketio-events)
- [Rate Limiting](#rate-limiting)

---

## Response Format

Todas las respuestas siguen este envelope:

**Éxito:**
```json
{ "success": true, "data": { ... } }
```

**Error:**
```json
{ "success": false, "message": "Descripción del error" }
```

---

## Error Codes

| Código | Significado |
|--------|-------------|
| 400 | Bad Request — campos faltantes o inválidos |
| 401 | Unauthorized — JWT inválido, expirado, o credenciales incorrectas |
| 403 | Forbidden — autenticado pero sin permiso |
| 404 | Not Found — recurso no existe |
| 409 | Conflict — recurso ya existe (ej: email duplicado) |
| 429 | Too Many Requests — rate limit alcanzado |
| 500 | Internal Server Error |

---

## Authentication

**Prefijo:** `/api/auth`  
**Rate limit:** 5 solicitudes por IP cada 15 minutos en `login`, `register` y `refresh`

---

### POST /api/auth/register

Registra un usuario nuevo. No requiere autenticación.  
**Side effects:** Establece cookies HttpOnly `connex_access` (15 min) y `connex_refresh` (7 días) en la respuesta.

**Request:**
```json
{
  "email": "usuario@ejemplo.com",
  "password": "minimo6chars",
  "name": "Nombre Opcional"
}
```

**Response 201:**
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "email": "usuario@ejemplo.com",
      "name": "Nombre Opcional",
      "role": "user"
    }
  }
}
```

**Set-Cookie (en headers de respuesta):**
```
connex_access=<access_token>; HttpOnly; SameSite=Strict; Path=/
connex_refresh=<refresh_token>; HttpOnly; SameSite=Strict; Path=/
```

**Errores:**
| Código | Mensaje |
|--------|---------|
| 400 | "email y password requeridos" |
| 409 | "Usuario ya existe" |

```bash
curl -X POST http://localhost:4000/api/auth/register \
  -H "Content-Type: application/json" \
  -c cookies.txt \
  -d '{"email":"nuevo@test.com","password":"pass123","name":"Test User"}'
```

---

### POST /api/auth/login

Inicia sesión. No requiere autenticación.  
**Side effects:** Establece cookies HttpOnly `connex_access` (15 min) y `connex_refresh` (7 días). El body de la respuesta ya **no** incluye el token — el cliente no necesita guardarlo.

**Request:**
```json
{
  "email": "usuario@ejemplo.com",
  "password": "minimo6chars"
}
```

**Response 200:**
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "email": "usuario@ejemplo.com",
      "name": "Admin User",
      "role": "admin"
    }
  }
}
```

**Set-Cookie (en headers de respuesta):**
```
connex_access=<access_token>; HttpOnly; SameSite=Strict; Path=/
connex_refresh=<refresh_token>; HttpOnly; SameSite=Strict; Path=/
```

> **Nota sobre Secure:** En `NODE_ENV=production`, ambas cookies incluyen la flag `Secure` (solo HTTPS). En desarrollo, la flag está ausente para permitir HTTP local.

**Errores:**
| Código | Mensaje |
|--------|---------|
| 400 | "email y password requeridos" |
| 401 | "Credenciales inválidas" (siempre genérico — previene enumeración) |

```bash
curl -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -c cookies.txt \
  -d '{"email":"admin@connex.io","password":"TU_PASSWORD"}'
```

---

### POST /api/auth/change-password

Cambia la contraseña del usuario autenticado. **Requiere JWT.**

**Request:**
```json
{
  "currentPassword": "passwordActual",
  "newPassword": "nuevaPassword"
}
```

**Response 200:**
```json
{
  "success": true,
  "data": { "message": "Contraseña actualizada correctamente" }
}
```

**Errores:**
| Código | Mensaje |
|--------|---------|
| 400 | "currentPassword y newPassword son requeridos" |
| 400 | "La nueva contraseña debe tener al menos 6 caracteres" |
| 401 | "La contraseña actual es incorrecta" |
| 404 | "Usuario no encontrado" |

```bash
curl -X POST http://localhost:4000/api/auth/change-password \
  -H "Authorization: Bearer TU_JWT" \
  -H "Content-Type: application/json" \
  -d '{"currentPassword":"actual123","newPassword":"nueva123"}'
```

---

### POST /api/auth/refresh

Rota el access token usando el refresh token guardado en cookie. No requiere JWT en header.  
**Rate limit:** 5 solicitudes por IP cada 15 minutos.

**Credencial:** Cookie `connex_refresh` enviada automáticamente por el navegador (o con `--cookie` en curl).

**Request:** Sin body.

**Response 200:**
```json
{
  "success": true,
  "data": {}
}
```

**Set-Cookie (en headers de respuesta):**
```
connex_access=<nuevo_access_token>; HttpOnly; SameSite=Strict; Path=/
```

> El refresh token **no** rota — solo se emite un nuevo access token. El refresh token sigue siendo el mismo hasta que el usuario hace logout.

**Errores:**
| Código | Mensaje |
|--------|---------|
| 401 | "Invalid refresh token" — cookie ausente, token expirado, o token no coincide con el almacenado en servidor |

```bash
# Requiere la cookie connex_refresh guardada en cookies.txt (obtenida al hacer login)
curl -X POST http://localhost:4000/api/auth/refresh \
  -b cookies.txt \
  -c cookies.txt
```

> **Nota para el frontend:** El interceptor de `api.js` llama a este endpoint automáticamente cuando recibe un 401 con `code: 'TOKEN_EXPIRED'`. El desarrollador no necesita llamarlo manualmente.

---

### POST /api/auth/logout

Cierra la sesión del usuario. Invalida el refresh token en el servidor y borra las cookies del cliente.  
No requiere JWT — usa la cookie `connex_refresh` para identificar la sesión a invalidar.

**Request:** Sin body.

**Response 200:**
```json
{
  "success": true,
  "data": {}
}
```

**Set-Cookie (en headers de respuesta — expiran inmediatamente):**
```
connex_access=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0
connex_refresh=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0
```

> Si el refresh token ya estaba expirado o era inválido, el endpoint igualmente responde 200 y limpia las cookies. No se expone información sobre el estado del token.

```bash
curl -X POST http://localhost:4000/api/auth/logout \
  -b cookies.txt
```

---

## Health

### GET /api/health

Verifica el estado del servidor. No requiere autenticación.

**Response 200:**
```json
{
  "status": "OK",
  "service": "CONNEX Backend",
  "timestamp": "2026-06-01T12:00:00.000Z",
  "environment": "development"
}
```

```bash
curl http://localhost:4000/api/health
```

---

## Chat

**Prefijo:** `/api/chat`  
Todos los endpoints **requieren JWT**.

---

### GET /api/chat/conversations

Lista conversaciones con paginación y filtros opcionales.

**Query params:**
| Param | Tipo | Default | Descripción |
|-------|------|---------|-------------|
| search | string | — | Filtra por name, participantId, o lastMessage |
| status | string | — | `open` \| `resolved` \| `waiting` |
| page | number | 0 | Número de página (base 0) |
| pageSize | number | 20 | Tamaño de página. Máximo: 100 |

**Response 200:**
```json
{
  "success": true,
  "data": {
    "total": 42,
    "items": [
      {
        "id": "conv-uuid",
        "name": "Cliente WhatsApp",
        "participantId": "573001234567",
        "channel": "whatsapp",
        "lastMessage": "Hola, necesito ayuda",
        "status": "open",
        "assignedTo": null,
        "assignedAt": null,
        "tenantId": "default",
        "createdAt": "2026-06-01T10:00:00.000Z"
      }
    ],
    "page": 0,
    "pageSize": 20
  }
}
```

```bash
curl "http://localhost:4000/api/chat/conversations?status=open&page=0&pageSize=20" \
  -H "Authorization: Bearer TU_JWT"

# Con búsqueda
curl "http://localhost:4000/api/chat/conversations?search=cliente&status=open" \
  -H "Authorization: Bearer TU_JWT"
```

---

### GET /api/chat/conversations/:id

Obtiene una conversación con todos sus mensajes ordenados cronológicamente.

**Response 200:**
```json
{
  "success": true,
  "data": {
    "id": "conv-uuid",
    "name": "Demo Conversation",
    "channel": "web",
    "status": "open",
    "messages": [
      {
        "id": "m-uuid",
        "conversationId": "conv-uuid",
        "senderId": "user-id",
        "content": "Hola, necesito ayuda",
        "messageType": "text",
        "deliveryStatus": "sent",
        "createdAt": "2026-06-01T10:00:00.000Z"
      }
    ]
  }
}
```

**Errores:**
| Código | Mensaje |
|--------|---------|
| 404 | "Conversation not found" |

```bash
curl http://localhost:4000/api/chat/conversations/conv-uuid \
  -H "Authorization: Bearer TU_JWT"
```

---

### POST /api/chat/conversations

Crea una conversación nueva.

**Request:**
```json
{
  "name": "Cliente Nuevo",
  "participantId": "573001234567",
  "channel": "whatsapp"
}
```

Valores válidos para `channel`: `web`, `whatsapp`, `telegram`, `facebook`, `email`

**Response 201:**
```json
{
  "success": true,
  "data": {
    "id": "conv-uuid",
    "name": "Cliente Nuevo",
    "participantId": "573001234567",
    "channel": "whatsapp",
    "lastMessage": null,
    "status": "open",
    "assignedTo": null,
    "createdAt": "2026-06-01T10:00:00.000Z"
  }
}
```

```bash
curl -X POST http://localhost:4000/api/chat/conversations \
  -H "Authorization: Bearer TU_JWT" \
  -H "Content-Type: application/json" \
  -d '{"name":"Cliente Nuevo","participantId":"573001234567","channel":"web"}'
```

---

### POST /api/chat/conversations/:id/messages

Envía un mensaje a una conversación.  
**Side effect:** Emite evento Socket.IO `message` al room `conversation:{id}`.

**Request:**
```json
{
  "content": "Hola, ¿en qué puedo ayudarte?",
  "senderId": "agent-id"
}
```

`senderId` es opcional — puede ser userId, `'agent'`, chatId externo, o `'system'`.

**Response 201:**
```json
{
  "success": true,
  "data": {
    "id": "m-uuid",
    "conversationId": "conv-uuid",
    "senderId": "agent-id",
    "content": "Hola, ¿en qué puedo ayudarte?",
    "messageType": "text",
    "deliveryStatus": "sent",
    "createdAt": "2026-06-01T10:05:00.000Z"
  }
}
```

**Errores:**
| Código | Mensaje |
|--------|---------|
| 400 | "content is required" |
| 404 | "Conversation not found" |

```bash
curl -X POST http://localhost:4000/api/chat/conversations/conv-uuid/messages \
  -H "Authorization: Bearer TU_JWT" \
  -H "Content-Type: application/json" \
  -d '{"content":"Hola, en qué te puedo ayudar?","senderId":"agent"}'
```

---

### PUT /api/chat/conversations/:id/assign

Asigna un agente a la conversación.  
**Side effect:** Emite evento Socket.IO `agentAssigned` al room.

**Request:**
```json
{ "agentId": "agent-uuid" }
```

**Response 200:**
```json
{
  "success": true,
  "data": {
    "id": "conv-uuid",
    "assignedTo": "agent-uuid",
    "assignedAt": "2026-06-01T10:10:00.000Z"
  }
}
```

**Errores:**
| Código | Mensaje |
|--------|---------|
| 404 | "Conversation not found" o "Agent not found" |

```bash
curl -X PUT http://localhost:4000/api/chat/conversations/conv-uuid/assign \
  -H "Authorization: Bearer TU_JWT" \
  -H "Content-Type: application/json" \
  -d '{"agentId":"agent-uuid"}'
```

---

### PUT /api/chat/conversations/:id/status

Actualiza el estado de una conversación.

**Request:**
```json
{ "status": "resolved" }
```

Valores válidos: `open`, `resolved`, `waiting`

**Response 200:**
```json
{ "success": true, "data": { "success": true } }
```

```bash
curl -X PUT http://localhost:4000/api/chat/conversations/conv-uuid/status \
  -H "Authorization: Bearer TU_JWT" \
  -H "Content-Type: application/json" \
  -d '{"status":"resolved"}'
```

---

## Contacts

**Prefijo:** `/api/contacts`  
Todos los endpoints **requieren JWT**.

---

### GET /api/contacts

Lista todos los contactos del tenant.

**Response 200:**
```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "name": "Juan Pérez",
      "email": "juan@empresa.com",
      "phone": "+573001234567",
      "company": "Empresa S.A.",
      "status": "customer",
      "createdAt": "2026-06-01T09:00:00.000Z"
    }
  ]
}
```

```bash
curl http://localhost:4000/api/contacts \
  -H "Authorization: Bearer TU_JWT"
```

---

### GET /api/contacts/:id

Obtiene un contacto por ID.

**Response 200:** Contact completo  
**Error 404:** "Contact not found"

```bash
curl http://localhost:4000/api/contacts/contact-uuid \
  -H "Authorization: Bearer TU_JWT"
```

---

### POST /api/contacts

Crea un contacto nuevo.

**Request:**
```json
{
  "name": "Juan Pérez",
  "email": "juan@empresa.com",
  "phone": "+573001234567",
  "whatsappPhone": "573001234567",
  "company": "Empresa S.A.",
  "notes": "Cliente VIP"
}
```

**Response 201:** Contact creado

```bash
curl -X POST http://localhost:4000/api/contacts \
  -H "Authorization: Bearer TU_JWT" \
  -H "Content-Type: application/json" \
  -d '{"name":"Juan Pérez","email":"juan@test.com","phone":"+573001234567"}'
```

---

### PUT /api/contacts/:id

Actualiza un contacto existente.

**Request:** Cualquier subconjunto de campos del contacto  
**Response 200:** Contact actualizado  
**Error 404:** "Contact not found"

```bash
curl -X PUT http://localhost:4000/api/contacts/contact-uuid \
  -H "Authorization: Bearer TU_JWT" \
  -H "Content-Type: application/json" \
  -d '{"status":"customer","notes":"Actualizado"}'
```

---

### DELETE /api/contacts/:id

Elimina un contacto.

**Response 200:**
```json
{ "success": true, "data": { "success": true } }
```

```bash
curl -X DELETE http://localhost:4000/api/contacts/contact-uuid \
  -H "Authorization: Bearer TU_JWT"
```

---

## WhatsApp

**Prefijo:** `/api/whatsapp`

---

### GET /api/whatsapp/webhook *(público)*

Verificación de webhook de Meta. Meta llama a este endpoint al registrar el webhook.

**Query params requeridos por Meta:**
- `hub.mode=subscribe`
- `hub.verify_token=TU_VERIFY_TOKEN`
- `hub.challenge=CHALLENGE_STRING`

**Response 200:** Devuelve el valor de `hub.challenge` si el `verify_token` coincide con el configurado.

---

### POST /api/whatsapp/webhook *(público)*

Recibe mensajes entrantes de Meta Business.  
**Nota:** Siempre responde 200 primero — Meta reintenta si recibe 5xx.  
**Seguridad:** Verifica firma HMAC-SHA256 con `appSecret` (SEC-06).  
**Side effects:** Crea/busca conversación, crea mensaje, emite `newWhatsAppMessage` y `message` via Socket.IO.

```bash
# Meta llama automáticamente — no se llama manualmente en producción
```

---

### GET /api/whatsapp/config *(requiere JWT)*

Obtiene la configuración del canal WhatsApp.  
**Nota de seguridad:** El campo `accessToken` nunca se devuelve en respuestas GET.

**Response 200:**
```json
{
  "success": true,
  "data": {
    "id": "default",
    "phoneNumberId": "123456789",
    "businessAccountId": "987654321",
    "verifyToken": "mi_verify_token",
    "isConnected": true
  }
}
```

```bash
curl http://localhost:4000/api/whatsapp/config \
  -H "Authorization: Bearer TU_JWT"
```

---

### PUT /api/whatsapp/config *(requiere JWT)*

Guarda o actualiza la configuración del canal WhatsApp.

**Request:**
```json
{
  "phoneNumberId": "123456789",
  "businessAccountId": "987654321",
  "accessToken": "EAAxxxxx...",
  "verifyToken": "mi_verify_token",
  "appSecret": "mi_app_secret"
}
```

**Response 200:** Config guardada

```bash
curl -X PUT http://localhost:4000/api/whatsapp/config \
  -H "Authorization: Bearer TU_JWT" \
  -H "Content-Type: application/json" \
  -d '{"phoneNumberId":"123456789","businessAccountId":"987654321","accessToken":"EAA...","verifyToken":"mi_token","appSecret":"mi_secret"}'
```

---

### POST /api/whatsapp/send *(requiere JWT)*

Envía un mensaje proactivo por WhatsApp.

**Request:**
```json
{
  "to": "573001234567",
  "message": "Hola, te contactamos desde CONNEX"
}
```

**Response 200:** Resultado del envío de Meta API

```bash
curl -X POST http://localhost:4000/api/whatsapp/send \
  -H "Authorization: Bearer TU_JWT" \
  -H "Content-Type: application/json" \
  -d '{"to":"573001234567","message":"Hola!"}'
```

---

## Telegram

**Prefijo:** `/api/telegram`

---

### POST /api/telegram/webhook *(público)*

Recibe updates de Telegram.  
**Validación:** Header `x-telegram-bot-api-secret-token` debe coincidir con el `secretToken` configurado (SEC-07).  
**Side effects:** Crea/busca conversación, crea mensaje, emite `newTelegramMessage` y `message` via Socket.IO.

---

### GET /api/telegram/config *(requiere JWT)*

Obtiene la configuración del bot de Telegram.  
**Nota de seguridad:** El campo `botToken` nunca se devuelve.

**Response 200:**
```json
{
  "success": true,
  "data": {
    "id": "default",
    "botUsername": "mi_bot",
    "webhookUrl": "https://mi-dominio.com/api/telegram/webhook",
    "isConnected": true
  }
}
```

```bash
curl http://localhost:4000/api/telegram/config \
  -H "Authorization: Bearer TU_JWT"
```

---

### PUT /api/telegram/config *(requiere JWT)*

Guarda la config del bot. Valida el token con Telegram `getMe()` y registra el webhook automáticamente.

**Request:**
```json
{
  "botToken": "1234567890:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw",
  "webhookUrl": "https://mi-dominio.com/api/telegram/webhook"
}
```

**Response 200:**
```json
{
  "success": true,
  "data": {
    "config": { "id": "default", "botUsername": "mi_bot", "isConnected": true },
    "botInfo": { "id": 123456, "first_name": "Mi Bot", "username": "mi_bot" }
  }
}
```

```bash
curl -X PUT http://localhost:4000/api/telegram/config \
  -H "Authorization: Bearer TU_JWT" \
  -H "Content-Type: application/json" \
  -d '{"botToken":"1234567890:AAH...","webhookUrl":"https://mi-dominio.com/api/telegram/webhook"}'
```

---

### GET /api/telegram/info *(requiere JWT)*

Obtiene información del bot conectado desde la API de Telegram.

**Response 200:** `botInfo` de la Telegram Bot API

```bash
curl http://localhost:4000/api/telegram/info \
  -H "Authorization: Bearer TU_JWT"
```

---

### POST /api/telegram/send *(requiere JWT)*

Envía un mensaje por Telegram.

**Request:**
```json
{
  "chatId": "123456789",
  "message": "Hola desde CONNEX"
}
```

**Response 200:** Resultado de la Telegram Bot API

```bash
curl -X POST http://localhost:4000/api/telegram/send \
  -H "Authorization: Bearer TU_JWT" \
  -H "Content-Type: application/json" \
  -d '{"chatId":"123456789","message":"Hola!"}'
```

---

## Reports

**Prefijo:** `/api/reports`  
Todos los endpoints **requieren JWT**.

---

### GET /api/reports/stats

Obtiene métricas de conversaciones para el período indicado.

**Query params:**
| Param | Tipo | Default | Valores válidos |
|-------|------|---------|----------------|
| range | string | `week` | `day` \| `week` \| `month` \| `year` |

Los rangos corresponden a: `day`=1 día, `week`=7 días, `month`=30 días, `year`=365 días.

**Response 200:**
```json
{
  "success": true,
  "data": {
    "totals": {
      "conversations": 42,
      "open": 15,
      "resolved": 24,
      "waiting": 3
    },
    "byChannel": [
      { "channel": "whatsapp", "count": 20, "percentage": 48 },
      { "channel": "telegram", "count": 12, "percentage": 29 },
      { "channel": "web", "count": 10, "percentage": 23 }
    ],
    "byDay": [
      { "day": "2026-05-26", "count": 5 },
      { "day": "2026-05-27", "count": 8 }
    ]
  }
}
```

**Fallback:** Si SQL Server no está disponible, devuelve datos estáticos de demostración (totales: 12 convs, byChannel con WhatsApp/Telegram/web/Email, byDay con counts en 0).

```bash
# Rango semanal (default)
curl "http://localhost:4000/api/reports/stats" \
  -H "Authorization: Bearer TU_JWT"

# Rango mensual
curl "http://localhost:4000/api/reports/stats?range=month" \
  -H "Authorization: Bearer TU_JWT"

# Rango diario
curl "http://localhost:4000/api/reports/stats?range=day" \
  -H "Authorization: Bearer TU_JWT"
```

---

## Notifications

**Prefijo:** `/api/notifications`  
Todos los endpoints **requieren JWT**.

---

### GET /api/notifications/prefs

Obtiene las preferencias de notificación del usuario autenticado.  
Si el usuario no tiene preferencias guardadas, devuelve los valores por defecto (todos activados).

**Response 200:**
```json
{
  "success": true,
  "data": {
    "id": "pref-uuid",
    "userId": "user-uuid",
    "emailAlerts": true,
    "newConversation": true,
    "messageReceived": true,
    "agentAssigned": true
  }
}
```

```bash
curl http://localhost:4000/api/notifications/prefs \
  -H "Authorization: Bearer TU_JWT"
```

---

### PUT /api/notifications/prefs

Guarda las preferencias de notificación del usuario autenticado.  
Hace upsert: crea si no existen, actualiza si ya existen.

**Request:**
```json
{
  "emailAlerts": true,
  "newConversation": false,
  "messageReceived": true,
  "agentAssigned": true
}
```

Todos los campos son opcionales — solo se actualizan los que se envían.

**Response 200:**
```json
{
  "success": true,
  "data": {
    "id": "pref-uuid",
    "userId": "user-uuid",
    "emailAlerts": true,
    "newConversation": false,
    "messageReceived": true,
    "agentAssigned": true
  }
}
```

```bash
curl -X PUT http://localhost:4000/api/notifications/prefs \
  -H "Authorization: Bearer TU_JWT" \
  -H "Content-Type: application/json" \
  -d '{"emailAlerts":true,"newConversation":false,"messageReceived":true,"agentAssigned":true}'
```

---

## Channels

**Prefijo:** `/api/channels`  
Todos los endpoints **requieren JWT**.

---

### GET /api/channels/status

Devuelve el estado de conexión de todos los canales configurados: WhatsApp y Telegram.  
Incluye el timestamp del último mensaje recibido, el último error de envío y la profundidad de la cola in-process.

**Response 200:**
```json
{
  "success": true,
  "channels": [
    {
      "name": "whatsapp",
      "isConnected": true,
      "lastMessageAt": "2026-06-01T10:00:00.000Z",
      "lastError": null,
      "queueDepth": 0
    },
    {
      "name": "telegram",
      "isConnected": false,
      "lastMessageAt": null,
      "lastError": "Invalid bot token",
      "queueDepth": 0
    }
  ],
  "timestamp": "2026-06-01T10:05:00.000Z"
}
```

**Nota:** A diferencia de otros endpoints, `channels` aparece en el nivel raíz del body (no anidado bajo `data`) porque `sendSuccess` hace spread del payload.

**Campos:**

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `name` | string | Identificador del canal: `whatsapp` \| `telegram` |
| `isConnected` | boolean | `true` si el canal tiene config guardada y `isConnected = 1` |
| `lastMessageAt` | string \| null | ISO 8601 del último webhook procesado con éxito |
| `lastError` | string \| null | Mensaje del último error de envío tras agotar reintentos |
| `queueDepth` | number | Número de jobs pendientes en la cola in-process |

**Fallback:** Si SQL Server no está disponible, usa el estado en memoria. Los valores reflejan la sesión actual del proceso.

```bash
curl http://localhost:4000/api/channels/status \
  -H "Authorization: Bearer TU_JWT"
```

**Error 401:** Sin JWT o JWT inválido.

---

## Socket.IO Events

**URL de conexión:** `http://localhost:4000` (mismo servidor)

### Eventos del cliente → servidor

| Evento | Payload | Descripción |
|--------|---------|-------------|
| `joinConversation` | `{ conversationId: string }` | Unirse al room de una conversación |
| `leaveConversation` | `{ conversationId: string }` | Salir del room |
| `sendMessage` | `{ conversationId: string, content: string, senderId?: string }` | Broadcast P2P alternativo al REST |

### Eventos del servidor → cliente

| Evento | Destino | Payload | Descripción |
|--------|---------|---------|-------------|
| `message` | room `conversation:{id}` | `{ conversationId, message }` | Nuevo mensaje en conversación |
| `agentAssigned` | room `conversation:{id}` | `{ conversationId, agentId }` | Agente asignado |
| `newWhatsAppMessage` | broadcast (todos) | `{ conversation }` | Nueva conversación WhatsApp |
| `newTelegramMessage` | broadcast (todos) | `{ conversation }` | Nueva conversación Telegram |

### Ejemplo de conexión (frontend):
```js
import { io } from 'socket.io-client';

const socket = io('http://localhost:4000');

// Unirse a una conversación
socket.emit('joinConversation', { conversationId: 'conv-uuid' });

// Escuchar mensajes
socket.on('message', (data) => {
  console.log('Nuevo mensaje:', data.message);
});

// Salir al desmontar el componente
socket.emit('leaveConversation', { conversationId: 'conv-uuid' });
socket.disconnect();
```

---

## AI

**Prefijo:** `/api/ai`  
**Auth:** JWT requerido en todos los endpoints  
**Descripción:** Configuración y métricas de uso de la integración de IA (Claude API). La clave `ANTHROPIC_API_KEY` nunca se expone en ninguna respuesta GET.

---

### GET /api/ai/config

Devuelve la configuración de IA del tenant. El campo `apiKeyConfigured` indica si `ANTHROPIC_API_KEY` está definida en el servidor sin exponer su valor.

**Response 200:**
```json
{
  "success": true,
  "data": {
    "config": {
      "id": "uuid",
      "tenantId": "default",
      "isEnabled": false,
      "provider": "claude",
      "modelName": "claude-sonnet-4-6",
      "systemPrompt": null,
      "autoReplyEnabled": false,
      "escalationEnabled": true,
      "escalationKeywords": [],
      "monthlyTokenLimit": 100000,
      "apiKeyConfigured": false,
      "createdAt": "2026-06-04T00:00:00.000Z",
      "updatedAt": "2026-06-04T00:00:00.000Z"
    }
  }
}
```

```bash
curl -s -b "connex_access=<token>" http://localhost:4000/api/ai/config
```

---

### PUT /api/ai/config

Actualiza la configuración de IA del tenant (upsert). Solo acepta campos del whitelist: `isEnabled`, `autoReplyEnabled`, `escalationEnabled`, `escalationKeywords`, `systemPrompt`, `monthlyTokenLimit`. El campo `provider` es inmutable.

**Request:**
```json
{
  "isEnabled": true,
  "autoReplyEnabled": true,
  "systemPrompt": "Eres un asistente de soporte al cliente. Sé conciso y amable.",
  "escalationEnabled": true,
  "escalationKeywords": ["urgente", "cancelar", "reembolso"],
  "monthlyTokenLimit": 50000
}
```

**Response 200:**
```json
{
  "success": true,
  "data": {
    "config": { "...mismos campos que GET..." }
  }
}
```

**Errores:**
| Código | Mensaje |
|--------|---------|
| 400 | "No se proporcionaron campos válidos para actualizar" |

```bash
curl -s -X PUT -b "connex_access=<token>" \
  -H "Content-Type: application/json" \
  -d '{"isEnabled":true,"autoReplyEnabled":true}' \
  http://localhost:4000/api/ai/config
```

---

### GET /api/ai/usage

Devuelve el consumo de tokens del mes en curso para el tenant.

**Response 200:**
```json
{
  "success": true,
  "data": {
    "tokensUsed": 12450,
    "limit": 100000,
    "percentage": 12,
    "resetDate": "2026-07-01T00:00:00.000Z"
  }
}
```

```bash
curl -s -b "connex_access=<token>" http://localhost:4000/api/ai/usage
```

---

## Workflows

**Prefijo:** `/api/workflows`  
**Auth:** JWT requerido en todos los endpoints  
**Descripción:** CRUD de automatizaciones de tipo "si trigger X entonces acción Y". Máximo 20 workflows activos por tenant.

**TriggerTypes válidos:** `keyword` | `channel` | `all`  
**ActionTypes válidos:** `auto_reply` | `assign` | `tag`

---

### GET /api/workflows

Lista todos los workflows del tenant.

**Response 200:**
```json
{
  "success": true,
  "data": {
    "workflows": [
      {
        "id": "uuid",
        "tenantId": "default",
        "name": "Respuesta precio",
        "triggerType": "keyword",
        "triggerValue": "precio",
        "actionType": "auto_reply",
        "actionValue": "Nuestros precios están en el catálogo. ¿En qué puedo ayudarte?",
        "isActive": true,
        "createdAt": "2026-06-04T00:00:00.000Z",
        "updatedAt": "2026-06-04T00:00:00.000Z"
      }
    ],
    "total": 1
  }
}
```

```bash
curl -s -b "connex_access=<token>" http://localhost:4000/api/workflows
```

---

### GET /api/workflows/:id

Devuelve un workflow por ID.

**Response 404:** `{ "success": false, "message": "Workflow no encontrado" }`

```bash
curl -s -b "connex_access=<token>" http://localhost:4000/api/workflows/<id>
```

---

### POST /api/workflows

Crea un nuevo workflow.

**Request:**
```json
{
  "name": "Respuesta precio",
  "triggerType": "keyword",
  "triggerValue": "precio",
  "actionType": "auto_reply",
  "actionValue": "Nuestros precios están en el catálogo.",
  "isActive": true
}
```

**Response 201:**
```json
{
  "success": true,
  "data": { "workflow": { "...campos del workflow..." } }
}
```

**Errores:**
| Código | Mensaje |
|--------|---------|
| 400 | "El campo name es obligatorio" |
| 400 | "El campo triggerType es obligatorio" |
| 400 | "triggerType inválido: X. Valores: keyword, channel, all" |
| 400 | "Límite de 20 workflows activos por tenant alcanzado" |

```bash
curl -s -X POST -b "connex_access=<token>" \
  -H "Content-Type: application/json" \
  -d '{"name":"Respuesta precio","triggerType":"keyword","triggerValue":"precio","actionType":"auto_reply","actionValue":"Ver catálogo en /precios"}' \
  http://localhost:4000/api/workflows
```

---

### PUT /api/workflows/:id

Actualiza un workflow existente. Todos los campos son opcionales (merge parcial).

**Response 200:** `{ "success": true, "data": { "workflow": { ... } } }`  
**Response 404:** `{ "success": false, "message": "Workflow no encontrado" }`

```bash
curl -s -X PUT -b "connex_access=<token>" \
  -H "Content-Type: application/json" \
  -d '{"name":"Nuevo nombre","isActive":false}' \
  http://localhost:4000/api/workflows/<id>
```

---

### PATCH /api/workflows/:id/toggle

Invierte el estado `isActive` del workflow (activo ↔ inactivo).

**Response 200:** `{ "success": true, "data": { "workflow": { "isActive": false, ... } } }`  
**Response 404:** `{ "success": false, "message": "Workflow no encontrado" }`

```bash
curl -s -X PATCH -b "connex_access=<token>" http://localhost:4000/api/workflows/<id>/toggle
```

---

### DELETE /api/workflows/:id

Elimina un workflow permanentemente.

**Response 200:** `{ "success": true, "data": { "message": "Workflow eliminado correctamente" } }`  
**Response 404:** `{ "success": false, "message": "Workflow no encontrado" }`

```bash
curl -s -X DELETE -b "connex_access=<token>" http://localhost:4000/api/workflows/<id>
```

---

## Knowledge Base

**Prefijo:** `/api/knowledge-base`  
**Auth:** JWT requerido en todos los endpoints  
**Descripción:** CRUD de artículos de la base de conocimiento del tenant. El pipeline de IA usa estos artículos para construir contexto RAG antes de generar respuestas. Los registros eliminados son soft-deleted (`isActive = 0`).

---

### GET /api/knowledge-base

Lista artículos activos del tenant con paginación.

**Query params:** `page` (default: 0), `limit` (default: 20, max: 100)

**Response 200:**
```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "uuid",
        "tenantId": "default",
        "title": "Política de devoluciones",
        "content": "Tienes 30 días para devolver cualquier producto...",
        "category": "políticas",
        "isActive": true,
        "createdAt": "2026-06-04T00:00:00.000Z",
        "updatedAt": "2026-06-04T00:00:00.000Z"
      }
    ],
    "total": 1,
    "page": 0,
    "pageSize": 20
  }
}
```

```bash
curl -s -b "connex_access=<token>" "http://localhost:4000/api/knowledge-base?page=0&limit=20"
```

---

### GET /api/knowledge-base/:id

Devuelve un artículo por ID.

**Response 200:** `{ "success": true, "data": { "article": { ... } } }`  
**Response 404:** `{ "success": false, "message": "Artículo no encontrado" }`

```bash
curl -s -b "connex_access=<token>" http://localhost:4000/api/knowledge-base/<id>
```

---

### POST /api/knowledge-base

Crea un nuevo artículo. `title` y `content` son obligatorios.

**Request:**
```json
{
  "title": "Política de devoluciones",
  "content": "Tienes 30 días para devolver cualquier producto en perfecto estado.",
  "category": "políticas"
}
```

**Response 201:**
```json
{
  "success": true,
  "data": { "article": { "...campos del artículo..." } }
}
```

**Errores:**
| Código | Mensaje |
|--------|---------|
| 400 | "El campo title es obligatorio" |
| 400 | "El campo content es obligatorio" |

```bash
curl -s -X POST -b "connex_access=<token>" \
  -H "Content-Type: application/json" \
  -d '{"title":"Política de devoluciones","content":"Tienes 30 días...","category":"políticas"}' \
  http://localhost:4000/api/knowledge-base
```

---

### PUT /api/knowledge-base/:id

Actualiza un artículo. Todos los campos son opcionales (merge parcial).

**Response 200:** `{ "success": true, "data": { "article": { ... } } }`  
**Response 404:** `{ "success": false, "message": "Artículo no encontrado" }`

```bash
curl -s -X PUT -b "connex_access=<token>" \
  -H "Content-Type: application/json" \
  -d '{"content":"Tienes 45 días para devolver..."}' \
  http://localhost:4000/api/knowledge-base/<id>
```

---

### DELETE /api/knowledge-base/:id

Soft-delete del artículo (`isActive = 0`). No se elimina físicamente de la base de datos.

**Response 200:** `{ "success": true, "data": { "message": "Artículo eliminado correctamente" } }`  
**Response 404:** `{ "success": false, "message": "Artículo no encontrado" }`

```bash
curl -s -X DELETE -b "connex_access=<token>" http://localhost:4000/api/knowledge-base/<id>
```

---

### POST /api/knowledge-base/search

Busca artículos por texto en `title` y `content` (LIKE en SQL, case-insensitive en memoria). Máximo 20 resultados.

**Request:**
```json
{ "query": "devolución" }
```

**Response 200:**
```json
{
  "success": true,
  "data": {
    "articles": [ { "...campos del artículo..." } ],
    "total": 1
  }
}
```

**Errores:**
| Código | Mensaje |
|--------|---------|
| 400 | "El campo query es obligatorio" |

```bash
curl -s -X POST -b "connex_access=<token>" \
  -H "Content-Type: application/json" \
  -d '{"query":"devolución"}' \
  http://localhost:4000/api/knowledge-base/search
```

---

## Rate Limiting

| Endpoint | Límite | Ventana |
|----------|--------|---------|
| POST /api/auth/login | 5 solicitudes por IP | 15 minutos |
| POST /api/auth/register | 5 solicitudes por IP | 15 minutos |
| POST /api/auth/refresh | 5 solicitudes por IP | 15 minutos |
| Todos los demás | Sin límite configurado actualmente | — |

Respuesta al superar el límite:
```json
{
  "statusCode": 429,
  "error": "Too Many Requests",
  "message": "Rate limit exceeded, retry in N seconds"
}
```

---

## Data Types Reference

### Conversation

```typescript
{
  id: string;              // UUID con prefijo "conv-"
  name: string | null;
  participantId: string | null;
  channel: 'web' | 'whatsapp' | 'telegram' | 'facebook' | 'email';
  lastMessage: string | null;
  status: 'open' | 'resolved' | 'waiting';
  assignedTo: string | null;   // agentId (legacy)
  assignedAt: string | null;   // ISO 8601
  assignedToMember: string | null; // tenant_members.id (Fase 2)
  tenantId: string;
  priority: 'normal' | 'high' | 'urgent';
  createdAt: string;           // ISO 8601
  messages?: Message[];        // solo en GET /:id
}
```

### Message

```typescript
{
  id: string;              // UUID con prefijo "m-"
  conversationId: string;
  senderId: string;        // userId | 'agent' | chatId externo | 'system'
  content: string;
  messageType: 'text' | 'image' | 'file' | 'audio' | 'video';
  deliveryStatus: 'sent' | 'delivered' | 'read' | 'failed';
  readAt: string | null;   // ISO 8601
  metadata: string | null; // JSON string
  attachmentUrl: string | null;
  createdAt: string;       // ISO 8601
}
```

### Contact

```typescript
{
  id: string;
  tenantId: string;
  name: string;
  email: string | null;
  phone: string | null;
  whatsappPhone: string | null;  // formato E.164 recomendado
  telegramId: string | null;     // chatId de Telegram
  webIdentifier: string | null;
  company: string | null;
  notes: string | null;
  tags: string | null;           // JSON array como string
  customFields: string | null;   // JSON object como string
  status: 'lead' | 'customer' | 'churned' | 'blocked';
  lastInteractionAt: string | null;  // ISO 8601
  createdAt: string;
  updatedAt: string;
}
```

### User (JWT payload)

El access token (`connex_access`) tiene vida de **15 minutos**. El refresh token (`connex_refresh`) dura **7 días**.

```typescript
// Access token payload (connex_access)
{
  sub: string;    // userId
  email: string;
  role: 'admin' | 'subadmin' | 'tester' | 'user';
  iat: number;    // issued at (unix timestamp)
  exp: number;    // expiration — 15 min después de iat
}

// Refresh token payload (connex_refresh)
{
  sub: string;    // userId — solo el sub, sin email ni role
  iat: number;
  exp: number;    // expiration — 7 días después de iat
}
```

### ReportsStats

```typescript
{
  totals: {
    conversations: number;
    open: number;
    resolved: number;
    waiting: number;
  };
  byChannel: Array<{
    channel: string;
    count: number;
    percentage: number;
  }>;
  byDay: Array<{
    day: string;    // ISO 8601 date: "2026-06-01"
    count: number;
  }>;
}
```

### NotificationPrefs

```typescript
{
  id: string;
  userId: string;
  emailAlerts: boolean;
  newConversation: boolean;
  messageReceived: boolean;
  agentAssigned: boolean;
}
```
