# CONNEX — API Reference

> **Version:** 2.5  
> **Last updated:** 2026-07-07 — Contrato de `/api/kb/*` actualizado (`SEC-KB-01`): las rutas de escritura (`POST`/`PUT`/`DELETE` de documentos y agentes) ahora requieren rol `owner`/`admin` vía `requireRole`, documentado el `403` correspondiente en cada endpoint. Anteriormente (2026-06-29): correcciones de auditoría: room naming Socket.IO corregido de `conversation:{id}` a `tenant:{tenantId}:conversation:{id}` en todos los eventos. Rate limiting global documentado (100 req/IP/min para endpoints autenticados, 1000/min para webhooks). Eventos nuevos de Fase 6 agregados (newFacebookMessage, newInstagramMessage, conversationEscalated, conversationDeleted, conversationAssigned).  
> **Base URL (dev):** `http://localhost:4000`  
> **Content-Type:** `application/json`  
> **Auth:** Cookie HttpOnly `connex_access` (preferido) o Bearer JWT en header `Authorization` (fallback para tests y clientes externos)

---

## Table of Contents

- [Response Format](#response-format)
- [Error Codes](#error-codes)
- [Authentication — /api/auth](#authentication) *(incluye GET /tenants)*
- [Health — /api/health](#health)
- [Chat — /api/chat](#chat)
- [Contacts — /api/contacts](#contacts)
- [WhatsApp — /api/whatsapp](#whatsapp)
- [Telegram — /api/telegram](#telegram)
- [Reports — /api/reports](#reports)
- [Jobs — /api/jobs](#jobs)
- [Analytics — /api/analytics](#analytics)
- [Notifications — /api/notifications](#notifications)
- [Channels — /api/channels](#channels)
- [AI — /api/ai](#ai)
- [Workflows — /api/workflows](#workflows)
- [Knowledge Base — /api/knowledge-base](#knowledge-base)
- [Tags — /api/tags](#tags)
- [PQR — /api/pqr](#pqr)
- [CRM 360° — /api/contacts (extensiones)](#crm-360)
- [Asignación Automática — /api/tenants](#asignacion-automatica)
- [Users — /api/users](#users)
- [Agent Status — /api/agent](#agent-status)
- [Tenant Members — /api/tenants](#tenant-members) *(incluye PATCH role, POST invitations/accept)*
- [Knowledge Base Entrenable — /api/kb](#knowledge-base-entrenable)
- [Facebook Messenger — /api/facebook](#facebook-messenger)
- [Email — /api/channels/email](#email)
- [Campañas Bulk WhatsApp — /api/campaigns](#campanas-bulk-whatsapp)
- [Búsqueda Full-Text — /api/search](#busqueda-full-text)
- [Notas Internas — /api/chat/conversations/:id/comments](#notas-internas-en-conversaciones)
- [Resumen IA de Conversación](#resumen-ia-de-conversacion)
- [Web Push — /api/push](#web-push)
- [Billing — /api/billing](#billing)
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
**Rate limit:** 5 solicitudes/IP/15min en `login` y `register`. 15 solicitudes/IP/15min en `refresh`.

---

### POST /api/auth/register

Registra un usuario nuevo. No requiere autenticación.  
**Side effects:** Establece cookies HttpOnly `connex_access` (15 min) y `connex_refresh` (7 días) en la respuesta.

**Request:**
```json
{
  "email": "usuario@ejemplo.com",
  "password": "MiPassword1!",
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
| 400 | "La contraseña debe tener al menos 8 caracteres" |
| 400 | "La contraseña debe incluir al menos un número" |
| 400 | "La contraseña debe incluir al menos una letra mayúscula" |
| 400 | "La contraseña debe incluir al menos un carácter especial" |
| 409 | "Usuario ya existe" |

> **AUDIT-SEC-06 (2026-07-08):** `register()` ahora aplica la misma política de contraseña que `changePassword` (`validatePasswordPolicy()`, ver `docs/COMPLETED.md`) — antes se podían crear cuentas con contraseñas de 1 solo carácter.

```bash
curl -X POST http://localhost:4000/api/auth/register \
  -H "Content-Type: application/json" \
  -c cookies.txt \
  -d '{"email":"nuevo@test.com","password":"Test1234!","name":"Test User"}'
```

---

### POST /api/auth/login

Inicia sesión. No requiere autenticación.  
**Side effects:** Establece cookies HttpOnly `connex_access` (15 min) y `connex_refresh` (7 días). El body de la respuesta ya **no** incluye el token — el cliente no necesita guardarlo.

**Request:**
```json
{
  "email": "usuario@ejemplo.com",
  "password": "MiPassword1!"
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
| 400 | "La contraseña debe tener al menos 8 caracteres" |
| 400 | "La contraseña debe incluir al menos un número" |
| 400 | "La contraseña debe incluir al menos una letra mayúscula" |
| 400 | "La contraseña debe incluir al menos un carácter especial" |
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
**Rate limit:** 15 solicitudes por IP cada 15 minutos (configurado en `authRoutes.js`).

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

### POST /api/auth/switch-tenant

Cambia el tenant activo del usuario autenticado sin hacer logout. El servidor emite nuevas cookies con el `tenantId` seleccionado en el JWT. **Requiere JWT.**

**Request:**
```json
{ "tenantId": "uuid-del-tenant" }
```

**Response 200:**
```json
{
  "success": true,
  "data": { "tenantId": "uuid-del-tenant", "tenantRole": "agent" }
}
```

**Errores:**
| Código | Mensaje |
|--------|---------|
| 400 | "tenantId requerido" |
| 403 | "No tienes acceso a este tenant" |

```bash
curl -X POST http://localhost:4000/api/auth/switch-tenant \
  -H "Authorization: Bearer TU_JWT" \
  -H "Content-Type: application/json" \
  -d '{"tenantId":"otro-tenant-uuid"}'
```

---

### GET /api/auth/tenants

Devuelve todos los tenants activos a los que pertenece el usuario autenticado. **Requiere JWT.**  
Usado por `TenantSwitcher.jsx` para construir el dropdown de cambio de tenant.

**Request:** Sin body.

**Response 200:**
```json
{
  "success": true,
  "data": {
    "tenants": [
      {
        "id": "member-uuid",
        "tenantId": "default",
        "tenantName": "Default Tenant",
        "role": "agent"
      }
    ]
  }
}
```

`id` es el UUID del registro de membresía en `tenant_members`. `tenantId` es el UUID del tenant.

**Errores:**
| Código | Mensaje |
|--------|---------|
| 401 | Sin cookie `connex_access` o JWT expirado/inválido |
| 500 | "Error al obtener tenants" |

```bash
curl http://localhost:4000/api/auth/tenants \
  -b "connex_access=TU_ACCESS_TOKEN"
```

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
| filter | string | — | `mine` = asignadas al usuario autenticado \| `unassigned` = sin asignar. Sin este param devuelve todas. |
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
**Side effect:** Emite evento Socket.IO `message` al room `tenant:{tenantId}:conversation:{id}`.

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

Asigna un agente legacy (tabla `agents`) a la conversación.  
**Side effect:** Emite evento Socket.IO `agentAssigned` al room.  
> **Nota:** Este endpoint es legacy. Para asignar miembros del tenant usar `PATCH /assign` a continuación.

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

```bash
curl -X PUT http://localhost:4000/api/chat/conversations/conv-uuid/assign \
  -H "Authorization: Bearer TU_JWT" \
  -H "Content-Type: application/json" \
  -d '{"agentId":"agent-uuid"}'
```

---

### POST /api/chat/conversations/:conversationId/assign-agent

Asigna un miembro del tenant a la conversación (reemplaza el PUT legacy).  
**Side effect:** Emite evento Socket.IO `conversationAssigned` al room con `{ conversationId, memberId }`.

> **Nota de ruta:** El prefix registrado en `index.js` es `/api/chat` y el método es `POST`. El path usa `:conversationId` (no `:id`). Documentación anterior incorrecta como `PATCH /api/chat/conversations/:id/assign`.

**Request:**
```json
{ "memberId": "tenant-member-uuid" }
```

**Response 200:**
```json
{
  "success": true,
  "data": { "id": "conv-uuid", "assignedToMember": "tenant-member-uuid" }
}
```

**Errores:**
| Código | Mensaje |
|--------|---------|
| 400 | "memberId requerido" |
| 404 | "Conversation not found" |

```bash
curl -X PATCH http://localhost:4000/api/chat/conversations/conv-uuid/assign \
  -H "Authorization: Bearer TU_JWT" \
  -H "Content-Type: application/json" \
  -d '{"memberId":"member-uuid"}'
```

---

### GET /api/chat/conversations/export

Exporta conversaciones en formato CSV con BOM UTF-8 (compatible con Excel).

**Query params opcionales:**
| Param | Tipo | Descripción |
|-------|------|-------------|
| from | ISO 8601 | Fecha inicio (e.g. `2026-06-01`) |
| to | ISO 8601 | Fecha fin |
| channel | string | `whatsapp` \| `telegram` \| `web` \| ... |
| status | string | `open` \| `resolved` \| `waiting` |

**Response 200:**
- Content-Type: `text/csv; charset=utf-8`
- Content-Disposition: `attachment; filename="conversaciones-YYYY-MM-DD.csv"`
- Columnas: `id,channel,status,participantName,participantId,assignedAgentName,messageCount,createdAt,updatedAt,lastMessage`

```bash
curl "http://localhost:4000/api/chat/conversations/export?channel=whatsapp&status=resolved" \
  -H "Authorization: Bearer TU_JWT" \
  --output conversaciones.csv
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

### PATCH /api/chat/conversations/:id/status

Asigna un estado personalizado (`statusId`) a una conversación. Independiente del campo `status` legacy (open/resolved/waiting).  
**Requiere JWT.** Introducido en Fase 6A.

**Request:**
```json
{ "statusId": "uuid-del-estado" }
```

`statusId` debe ser el `id` de un registro en `conversation_statuses` del mismo tenant. Enviar `null` limpia el estado personalizado.

**Response 200:**
```json
{
  "success": true,
  "data": { "id": "conv-uuid", "statusId": "uuid-del-estado" }
}
```

**Errores:**
| Código | Mensaje |
|--------|---------|
| 404 | "Conversation not found" |

```bash
curl -X PATCH http://localhost:4000/api/chat/conversations/conv-uuid/status \
  -H "Authorization: Bearer TU_JWT" \
  -H "Content-Type: application/json" \
  -d '{"statusId":"estado-uuid"}'
```

---

## Quick Replies

**Prefijo:** `/api/chat/quick-replies`  
Todos los endpoints **requieren JWT**.  
**Descripción:** Frases pre-guardadas por el administrador del tenant. El agente las inserta en el campo de texto escribiendo `/` para activar el menú de búsqueda. Introducido en Fase 6A.

---

### GET /api/chat/quick-replies

Lista todas las quick replies del tenant.

**Response 200:**
```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "tenantId": "default",
      "shortcut": "saludo",
      "content": "Hola, gracias por contactarnos. ¿En qué te puedo ayudar?",
      "createdAt": "2026-06-17T10:00:00.000Z"
    }
  ]
}
```

```bash
curl http://localhost:4000/api/chat/quick-replies \
  -H "Authorization: Bearer TU_JWT"
```

---

### POST /api/chat/quick-replies

Crea una quick reply nueva.

**Request:**
```json
{
  "shortcut": "horario",
  "content": "Atendemos de lunes a viernes de 8am a 6pm hora Colombia."
}
```

Ambos campos son obligatorios. `shortcut` identifica la respuesta en el menú (máx. 50 chars). `content` es el texto que se inserta.

**Response 201:**
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "tenantId": "default",
    "shortcut": "horario",
    "content": "Atendemos de lunes a viernes de 8am a 6pm hora Colombia.",
    "createdAt": "2026-06-17T10:00:00.000Z"
  }
}
```

**Errores:**
| Código | Mensaje |
|--------|---------|
| 400 | "shortcut y content son requeridos" |

```bash
curl -X POST http://localhost:4000/api/chat/quick-replies \
  -H "Authorization: Bearer TU_JWT" \
  -H "Content-Type: application/json" \
  -d '{"shortcut":"horario","content":"Atendemos de lunes a viernes de 8am a 6pm."}'
```

---

### DELETE /api/chat/quick-replies/:id

Elimina una quick reply permanentemente.

**Response 200:**
```json
{ "success": true, "data": { "message": "Quick reply eliminada correctamente" } }
```

**Errores:**
| Código | Mensaje |
|--------|---------|
| 404 | "Quick reply not found" |

```bash
curl -X DELETE http://localhost:4000/api/chat/quick-replies/uuid \
  -H "Authorization: Bearer TU_JWT"
```

---

## Conversation Statuses

**Prefijo:** `/api/chat/conversation-statuses`  
Todos los endpoints **requieren JWT**.  
**Descripción:** Estados de conversación configurables con color hexadecimal por tenant. Se muestran como indicadores de color en la lista del Inbox y como selector en el header de la conversación. El administrador los gestiona en Ajustes → Estados de Conversación. Introducido en Fase 6A.

---

### GET /api/chat/conversation-statuses

Lista todos los estados del tenant ordenados por `sortOrder`.

**Response 200:**
```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "tenantId": "default",
      "name": "Abierta",
      "color": "#3B82F6",
      "isDefault": true,
      "sortOrder": 0,
      "createdAt": "2026-06-17T10:00:00.000Z"
    },
    {
      "id": "uuid-2",
      "tenantId": "default",
      "name": "En progreso",
      "color": "#8B5CF6",
      "isDefault": false,
      "sortOrder": 1,
      "createdAt": "2026-06-17T10:00:00.000Z"
    }
  ]
}
```

```bash
curl http://localhost:4000/api/chat/conversation-statuses \
  -H "Authorization: Bearer TU_JWT"
```

---

### POST /api/chat/conversation-statuses

Crea un estado nuevo para el tenant.

**Request:**
```json
{
  "name": "En revisión",
  "color": "#F59E0B"
}
```

`name` y `color` son obligatorios. `color` debe ser un valor hexadecimal de 7 caracteres (ej. `#F59E0B`).

**Response 201:**
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "tenantId": "default",
    "name": "En revisión",
    "color": "#F59E0B",
    "isDefault": false,
    "sortOrder": 0,
    "createdAt": "2026-06-17T10:00:00.000Z"
  }
}
```

**Errores:**
| Código | Mensaje |
|--------|---------|
| 400 | "name y color son requeridos" |

```bash
curl -X POST http://localhost:4000/api/chat/conversation-statuses \
  -H "Authorization: Bearer TU_JWT" \
  -H "Content-Type: application/json" \
  -d '{"name":"En revisión","color":"#F59E0B"}'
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

Guarda la config del bot. Acepta solo `{ botToken }` — el backend auto-genera `secretToken` con `crypto.randomUUID()` (reutiliza el existente si ya había config) y auto-construye `webhookUrl` = `${APP_URL}/api/telegram/webhook`. Si `APP_URL` no está definida en el entorno, guarda el token pero no registra el webhook con Telegram (emite log warn).

**Comportamiento de desconexión:** Si `botToken` es una cadena formada solo por espacios (ej. `"   "`), el controller interpreta esto como solicitud de desconexión — limpia todos los campos de la config (`botToken`, `botUsername`, `webhookUrl`, `secretToken`) y devuelve `isConnected: false`. El frontend usa este mecanismo cuando el usuario pulsa "Desconectar".

**Timeouts:** La llamada a la API de Telegram (`getMe` + `setWebhook`) tiene timeout de 25s en el backend. El frontend aplica timeout de 30s en la llamada axios a este endpoint.

**Request (conectar):**
```json
{
  "botToken": "1234567890:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw"
}
```

**Request (desconectar — desde el botón "Desconectar" del UI):**
```json
{
  "botToken": "   "
}
```

**Variables de entorno:**
- `APP_URL` — URL pública del backend (ej. `https://tu-ngrok.io`). Sin ella el webhook no se registra en Telegram. En desarrollo, `index.js` la auto-detecta desde ngrok al arrancar.

**Response 200 (conectado):**
```json
{
  "success": true,
  "data": {
    "config": { "id": "default", "botUsername": "mi_bot", "webhookUrl": "https://tu-ngrok.io/api/telegram/webhook", "isConnected": true },
    "botInfo": { "id": 123456, "first_name": "Mi Bot", "username": "mi_bot" }
  }
}
```

**Response 200 (desconectado):**
```json
{
  "success": true,
  "data": {
    "config": { "id": "default", "botUsername": "", "webhookUrl": "", "isConnected": false },
    "botInfo": null
  }
}
```

```bash
curl -X PUT http://localhost:4000/api/telegram/config \
  -H "Authorization: Bearer TU_JWT" \
  -H "Content-Type: application/json" \
  -d '{"botToken":"1234567890:AAH..."}'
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

## Instagram

**Prefijo:** `/api/instagram`

---

### GET /api/instagram/webhook *(público)*

Verificación de webhook Meta. Meta llama a este endpoint al registrar el webhook de Instagram.

**Auth:** Ninguna (endpoint público de webhook)

---

### POST /api/instagram/webhook *(público)*

Recibe mensajes entrantes de Instagram Direct.  
**Seguridad:** Valida firma HMAC-SHA256 en header `x-hub-signature-256` con `appSecret`.  
**Side effects:** Crea/busca conversación, crea mensaje, emite eventos Socket.IO.

**Eventos Socket.IO emitidos:**
- `newInstagramMessage` en room `tenant:{tenantId}:conversation:{id}`
- Broadcast a `tenant:{tenantId}`

---

### GET /api/instagram/config *(requiere JWT)*

Obtiene la configuración del canal Instagram.  
**Nota de seguridad:** Los campos `pageAccessToken` y `appSecret` nunca se devuelven en respuestas GET.

---

### PUT /api/instagram/config *(requiere JWT)*

Guarda o actualiza la configuración del canal Instagram.

**Request:**
```json
{
  "pageId": "123456789",
  "pageAccessToken": "EAAxxxxx...",
  "appSecret": "mi_app_secret",
  "verifyToken": "mi_verify_token"
}
```

**Response 200:** Config guardada

---

### POST /api/instagram/send *(requiere JWT)*

Envía un mensaje por Instagram Direct.

**Request:**
```json
{
  "recipientId": "instagram_user_id",
  "message": "Hola desde CONNEX",
  "conversationId": "conv-uuid"
}
```

**Response 200:** Resultado del envío

---

## API Tokens

**Prefijo:** `/api/tokens`  
**Auth:** JWT requerido  
**Descripción:** CRUD de tokens de API para acceso machine-to-machine. El raw token se devuelve solo una vez al crear. Solo se almacena el hash.

> **Nota de ruta:** El prefix registrado en `index.js` es `/api/tokens`. No usar `/api/tenants/:id/api-tokens` (ruta incorrecta).

### GET /api/tokens

Lista los tokens de API activos del tenant.

**Response 200:** `{ "success": true, "tokens": [ { "id", "name", "lastUsedAt", "expiresAt", "isActive", "createdAt" } ] }`

### POST /api/tokens

Crea un token nuevo. El `rawToken` se devuelve **una sola vez** en la respuesta.

**Request:** `{ "name": "Token CI/CD" }`

**Response 201:** `{ "success": true, "rawToken": "cnx_xxxxx", "tokenId": "uuid", "name": "Token CI/CD" }`

### DELETE /api/tokens/:id

Revoca (desactiva) un token de API.

**Response 200:** `{ "success": true, "data": { "revoked": true } }`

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

### POST /api/reports/generate

Encola la generación de un reporte en background. Responde `202 Accepted` inmediatamente con un `jobId` para consultar el estado. El trabajo se procesa de forma asíncrona a través de `jobQueue.js`.

**Auth requerida:** Sí (JWT)

**Response 202:**
```json
{
  "success": true,
  "jobId": "550e8400-e29b-41d4-a716-446655440000"
}
```

```bash
curl -X POST http://localhost:4000/api/reports/generate \
  -H "Authorization: Bearer TU_JWT"
```

> El `jobId` retornado se usa en `GET /api/jobs/:jobId/status` para consultar el resultado.

---

## Jobs

**Prefijo:** `/api/jobs`  
Todos los endpoints **requieren JWT**.

Endpoints para consultar el estado de trabajos asíncronos encolados via `jobQueue.js`.

---

### GET /api/jobs/:jobId/status

Consulta el estado de un job asíncrono por su ID.

**Auth requerida:** Sí (JWT)

**Params:**
| Param | Tipo | Descripción |
|-------|------|-------------|
| jobId | string (UUID) | ID del job retornado por el endpoint que lo creó |

**Response 200:**
```json
{
  "success": true,
  "data": {
    "jobId": "550e8400-e29b-41d4-a716-446655440000",
    "type": "report:generate",
    "status": "completed",
    "createdAt": "2026-06-29T10:00:00.000Z",
    "completedAt": "2026-06-29T10:00:05.123Z",
    "result": { "generated": true },
    "error": null
  }
}
```

**Valores de `status`:** `pending` | `processing` | `completed` | `failed`

**Response 404:** `{ "success": false, "message": "Job no encontrado" }`

```bash
# Consultar estado del job
curl "http://localhost:4000/api/jobs/550e8400-e29b-41d4-a716-446655440000/status" \
  -H "Authorization: Bearer TU_JWT"
```

**Flujo típico de uso:**
```bash
# 1. Encolar el trabajo
JOB_ID=$(curl -s -X POST http://localhost:4000/api/reports/generate \
  -H "Authorization: Bearer TU_JWT" | jq -r '.jobId')

# 2. Consultar hasta que status sea completed o failed
curl "http://localhost:4000/api/jobs/$JOB_ID/status" \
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

### GET /api/notifications

Lista las notificaciones del usuario autenticado ordenadas por fecha descendente.

**Query params:** `?limit=30` (default 30)

**Response 200:**
```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "type": "new_conversation",
      "title": "Nueva conversación",
      "message": "Llegó un mensaje de WhatsApp",
      "isRead": false,
      "createdAt": "2026-06-23T10:00:00.000Z"
    }
  ]
}
```

```bash
curl http://localhost:4000/api/notifications \
  -H "Authorization: Bearer TU_JWT"
```

---

### PATCH /api/notifications/:id/read

Marca una notificación individual como leída.

**Response 200:**
```json
{ "success": true, "data": { "id": "uuid", "isRead": true } }
```

```bash
curl -X PATCH http://localhost:4000/api/notifications/uuid/read \
  -H "Authorization: Bearer TU_JWT"
```

---

### PATCH /api/notifications/read-all

Marca todas las notificaciones del usuario autenticado como leídas.

**Response 200:**
```json
{ "success": true, "data": { "updated": 5 } }
```

```bash
curl -X PATCH http://localhost:4000/api/notifications/read-all \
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

**Nota:** El campo `channels` aparece en el nivel raíz del body (no anidado bajo `data`). Excepción documentada al envelope estándar — `sendSuccess` hace spread del payload en lugar de anidarlo bajo `data`.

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

> **Room naming:** El servidor usa rooms tenant-scoped con el formato `tenant:{tenantId}:conversation:{conversationId}`. El formato legacy `conversation:{id}` fue eliminado en Fase 2 (BUG-CRITICO-RT-02). El cliente envía solo el `conversationId` y el servidor construye el room name completo.

### Eventos del cliente → servidor

| Evento | Payload | Descripción |
|--------|---------|-------------|
| `joinConversation` | `{ conversationId: string }` | Unirse al room de una conversación (el servidor construye `tenant:{tenantId}:conversation:{conversationId}`) |
| `leaveConversation` | `{ conversationId: string }` | Salir del room |
| `sendMessage` | `{ conversationId: string, content: string, senderId?: string }` | Broadcast P2P alternativo al REST |

### Eventos del servidor → cliente

| Evento | Destino | Payload | Descripción |
|--------|---------|---------|-------------|
| `message` | room `tenant:{tenantId}:conversation:{id}` | `{ conversationId, message }` | Nuevo mensaje en conversación |
| `agentAssigned` | room `tenant:{tenantId}:conversation:{id}` | `{ conversationId, agentId }` | Agente asignado (legacy PUT /assign) |
| `conversationAssigned` | room `tenant:{tenantId}:conversation:{id}` | `{ conversationId, memberId }` | Miembro del tenant asignado (POST /assign-agent) |
| `newWhatsAppMessage` | broadcast `tenant:{tenantId}` | `{ conversation }` | Nueva conversación WhatsApp |
| `newTelegramMessage` | broadcast `tenant:{tenantId}` | `{ conversation }` | Nueva conversación Telegram |
| `newFacebookMessage` | broadcast `tenant:{tenantId}` | `{ conversation }` | Nueva conversación Facebook Messenger |
| `newInstagramMessage` | broadcast `tenant:{tenantId}` | `{ conversation }` | Nueva conversación Instagram Direct |
| `conversationEscalated` | broadcast `tenant:{tenantId}` | `{ conversationId }` | Pipeline IA detectó escalación |
| `conversationDeleted` | broadcast `tenant:{tenantId}` | `{ conversationId }` | Conversación eliminada |

### Ejemplo de conexión (frontend):
```js
import { io } from 'socket.io-client';

const socket = io('http://localhost:4000', { withCredentials: true });

// Unirse a una conversación (el servidor construye el room tenant-scoped)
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

Devuelve la configuración de IA del tenant. El campo `apiKeyConfigured` indica si `ANTHROPIC_API_KEY` está definida en el servidor. El campo `hasCustomKey` indica si el tenant tiene su propia API key BYOK configurada. Ninguno de los dos campos expone valores de key en texto plano.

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
      "hasCustomKey": false,
      "createdAt": "2026-06-04T00:00:00.000Z",
      "updatedAt": "2026-06-04T00:00:00.000Z"
    }
  }
}
```

> **Seguridad:** `customApiKey` (ciphertext) nunca se incluye en la respuesta. Solo se expone el booleano `hasCustomKey`.

```bash
curl -s -b "connex_access=<token>" http://localhost:4000/api/ai/config
```

---

### PUT /api/ai/config

Actualiza la configuración de IA del tenant (upsert). Acepta campos del whitelist: `isEnabled`, `autoReplyEnabled`, `escalationEnabled`, `escalationKeywords`, `systemPrompt`, `monthlyTokenLimit`, `customApiKey`. El campo `provider` es inmutable.

**Comportamiento del campo `customApiKey`:**

| Valor enviado | Efecto |
|--------------|--------|
| Campo omitido (`undefined`) | No toca el campo `customApiKey` existente |
| `null` o `""` (string vacío) | Borra la key del tenant (guarda NULL en DB) |
| String no vacío | Valida que `plan='enterprise'`, cifra con AES-256-CBC y guarda en DB |

**Request (configuración base):**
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

**Request (guardar BYOK — solo plan Enterprise):**
```json
{
  "customApiKey": "sk-ant-api03-..."
}
```

**Request (eliminar BYOK):**
```json
{
  "customApiKey": null
}
```

**Response 200:**
```json
{
  "success": true,
  "data": {
    "config": { "...mismos campos que GET, con hasCustomKey actualizado..." }
  }
}
```

**Errores:**
| Código | Mensaje |
|--------|---------|
| 400 | "No se proporcionaron campos válidos para actualizar" |
| 403 | "Requiere plan Enterprise" — cuando `customApiKey` es string y el tenant no es plan enterprise |
| 500 | Error interno — cuando `ENCRYPTION_KEY` no está definida en el servidor |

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

## Pipeline de Ventas

**Prefijo:** `/api/pipeline`  
**Auth:** JWT + resolveTenant requerido. POST/PUT/DELETE de stages requieren rol `admin` u `owner`.

El pipeline de ventas es ortogonal al soporte. El campo `pipelineStageId` en una conversación puede ser `null` (conversación fuera del pipeline) o un UUID de etapa válida del tenant.

---

### GET /api/pipeline/stages

Lista todas las etapas del pipeline del tenant autenticado, ordenadas por `sortOrder` ASC.

**Auth:** JWT + resolveTenant  
**Response 200:**
```json
{
  "success": true,
  "data": {
    "stages": [
      {
        "id": "uuid",
        "tenantId": "uuid",
        "name": "Prospecto",
        "color": "#6B7280",
        "sortOrder": 0,
        "isDefault": false,
        "createdAt": "2026-06-01T00:00:00.000Z"
      }
    ]
  }
}
```

---

### POST /api/pipeline/stages

Crea una nueva etapa del pipeline. Requiere rol `admin` u `owner`.

**Auth:** JWT + resolveTenant + requireRole([admin, owner])  
**Body:**
```json
{
  "name": "Calificado",
  "color": "#3B82F6",
  "sortOrder": 1,
  "isDefault": false
}
```

> `name` es obligatorio. `color` default `#6B7280`. `sortOrder` default `0`. `isDefault` default `false`.

**Response 201:**
```json
{
  "success": true,
  "data": {
    "stage": { "id": "uuid", "name": "Calificado", "color": "#3B82F6", "sortOrder": 1, "isDefault": false, "createdAt": "..." }
  }
}
```

---

### PUT /api/pipeline/stages/:id

Actualiza una etapa existente. Requiere rol `admin` u `owner`.

**Auth:** JWT + resolveTenant + requireRole([admin, owner])  
**Body:** mismos campos que POST — `name` es obligatorio.

**Response 200:** `{ "success": true, "data": { "stage": { ...campos actualizados... } } }`  
**Response 404:** etapa no encontrada o pertenece a otro tenant.

---

### DELETE /api/pipeline/stages/:id

Elimina una etapa. Requiere rol `admin` u `owner`.

**Auth:** JWT + resolveTenant + requireRole([admin, owner])

**Response 200:** `{ "success": true, "data": { "id": "uuid" } }`  
**Response 404:** etapa no encontrada.  
**Response 409:** la etapa tiene conversaciones asignadas — moverlas a otra etapa primero.

---

### PATCH /api/pipeline/conversations/:id/stage

Mueve una conversación a una etapa del pipeline, o la quita del pipeline enviando `stageId: null`.

**Auth:** JWT + resolveTenant  
**Body:**
```json
{ "stageId": "uuid-de-etapa" }
```

> Enviar `stageId: null` elimina la conversación del pipeline sin borrar la conversación.

**Response 200:**
```json
{
  "success": true,
  "data": { "conversationId": "uuid", "stageId": "uuid-de-etapa" }
}
```

---

### POST /api/pipeline/contacts/:contactId/move

Mueve un contacto a una etapa del pipeline (upsert — un contacto solo puede estar en una etapa a la vez por tenant).

**Auth:** JWT + resolveTenant  
**Body:**
```json
{ "stageId": "uuid-de-etapa", "notes": "Cliente interesado en plan Pro" }
```

> `stageId` es obligatorio. `notes` es opcional.

**Response 200:** `{ "success": true, "data": { "record": { ...pipeline_contacts row... } } }`

---

### GET /api/pipeline/board

Devuelve el tablero Kanban completo: todas las etapas del tenant con sus contactos asignados.

**Auth:** JWT + resolveTenant  
**Response 200:**
```json
{
  "success": true,
  "data": {
    "stages": [
      {
        "id": "uuid",
        "name": "Prospecto",
        "color": "#6B7280",
        "sortOrder": 0,
        "contacts": [
          { "contactId": "uuid", "name": "Juan Pérez", "notes": "..." }
        ]
      }
    ]
  }
}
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

## Analytics

**Prefijo:** `/api/analytics`  
**Auth:** JWT requerido en todos los endpoints  
**Descripción:** Métricas avanzadas de rendimiento y SLA por tenant. Todos los endpoints admiten el query param `?range=day|week|month|year` (default: `week`).

---

### GET /api/analytics/volume

Volumen de conversaciones por día y desglose por canal.

**Response 200:**
```json
{
  "success": true,
  "data": {
    "byDay": [ { "day": "2026-06-01", "count": 12 } ],
    "byChannel": [ { "channel": "whatsapp", "count": 30, "percentage": 60 } ],
    "total": 50,
    "range": "week"
  }
}
```

```bash
curl -s -b "connex_access=<token>" "http://localhost:4000/api/analytics/volume?range=month"
```

---

### GET /api/analytics/response-time

Tiempo promedio de primera respuesta: global y desglose por agente.

**Response 200:**
```json
{
  "success": true,
  "data": {
    "avgMinutes": 4.5,
    "byAgent": [ { "agentId": "uuid", "agentName": "Ana López", "avgMinutes": 3.2, "conversations": 15 } ],
    "range": "week"
  }
}
```

```bash
curl -s -b "connex_access=<token>" http://localhost:4000/api/analytics/response-time
```

---

### GET /api/analytics/agent-perf

Rendimiento por agente: asignadas, resueltas, pendientes y tasa de resolución.

**Response 200:**
```json
{
  "success": true,
  "data": {
    "agents": [
      {
        "agentId": "uuid",
        "agentName": "Ana López",
        "assigned": 20,
        "resolved": 18,
        "pending": 2,
        "resolutionRate": 90
      }
    ],
    "range": "week"
  }
}
```

```bash
curl -s -b "connex_access=<token>" http://localhost:4000/api/analytics/agent-perf
```

---

### GET /api/analytics/messages

Total de mensajes enviados y recibidos con desglose por canal.

**Response 200:**
```json
{
  "success": true,
  "data": {
    "total": { "sent": 120, "received": 95, "grand": 215 },
    "byChannel": [ { "channel": "whatsapp", "sent": 80, "received": 60 } ],
    "range": "week"
  }
}
```

```bash
curl -s -b "connex_access=<token>" http://localhost:4000/api/analytics/messages
```

---

## Tags

**Prefijo:** `/api/tags` y `/api/chat/conversations/:id/tags`  
**Auth:** JWT requerido en todos los endpoints  
**Descripción:** Etiquetas de color por tenant para categorizar conversaciones.

---

### GET /api/tags

Lista todas las etiquetas del tenant.

**Response 200:**
```json
{
  "success": true,
  "data": [ { "id": "uuid", "tenantId": "default", "name": "VIP", "color": "#F59E0B" } ]
}
```

```bash
curl -s -b "connex_access=<token>" http://localhost:4000/api/tags
```

---

### POST /api/tags

Crea una etiqueta nueva.

**Request:** `{ "name": "Urgente", "color": "#EF4444" }`  
`color` es opcional — default `#6B7280` (gris).

**Response 201:** `{ "success": true, "data": { "id": "uuid", "name": "Urgente", "color": "#EF4444" } }`

**Errores:** 400 si `name` está vacío.

```bash
curl -s -X POST -b "connex_access=<token>" \
  -H "Content-Type: application/json" \
  -d '{"name":"VIP","color":"#F59E0B"}' \
  http://localhost:4000/api/tags
```

---

### PUT /api/tags/:id

Actualiza nombre y/o color de una etiqueta.

**Request:** `{ "name": "Muy Urgente", "color": "#DC2626" }` (campos opcionales)  
**Response 200:** Tag actualizado | **404:** "Tag no encontrado"

---

### DELETE /api/tags/:id

Elimina la etiqueta y todas sus asociaciones con conversaciones.

**Response 200:** `{ "success": true, "data": { "message": "Tag eliminado correctamente" } }`

---

### GET /api/tags/:id/conversations

Lista las conversaciones asociadas a esta etiqueta.

**Response 200:** `{ "success": true, "data": [ { ...conversation } ] }`

---

### GET /api/chat/conversations/:id/tags

Lista las etiquetas de una conversación.

**Response 200:** `{ "success": true, "data": [ { "id", "name", "color" } ] }`

---

### POST /api/chat/conversations/:id/tags

Asocia una etiqueta a una conversación.

**Request:** `{ "tagId": "tag-uuid" }`  
**Response 201:** Asociación creada | **409:** ya existe | **404:** conversación o tag no existe

```bash
curl -s -X POST -b "connex_access=<token>" \
  -H "Content-Type: application/json" \
  -d '{"tagId":"tag-uuid"}' \
  http://localhost:4000/api/chat/conversations/conv-uuid/tags
```

---

### DELETE /api/chat/conversations/:id/tags/:tagId

Desasocia una etiqueta de una conversación.

**Response 200:** `{ "success": true, "data": { "message": "Tag desasociado correctamente" } }`

---

## PQR

**Prefijo:** `/api/pqr`  
**Descripción:** Registro de Peticiones, Quejas y Reclamos según normativa colombiana. Radicado único por año/tenant/secuencia. SLA: petición 30 días, queja 15, reclamo 10 (días hábiles, sin fines de semana).

---

### POST /api/pqr

Crea un ticket PQR. **Requiere JWT.**

**Request:**
```json
{
  "type": "queja",
  "subject": "Producto defectuoso",
  "description": "El producto llegó con embalaje roto y sin accesorios.",
  "contactId": "contact-uuid",
  "channel": "whatsapp"
}
```

`type` válidos: `peticion` | `queja` | `reclamo`  
`contactId` y `channel` son opcionales.

**Response 201:**
```json
{
  "success": true,
  "ticket": {
    "id": "uuid",
    "radicado": "PQR-2026-DEFA-00001",
    "type": "queja",
    "subject": "Producto defectuoso",
    "description": "El producto llegó con embalaje roto.",
    "status": "recibido",
    "priority": "media",
    "slaDeadline": "2026-06-28T00:00:00.000Z",
    "slaBreached": false,
    "resolution": null,
    "resolvedAt": null,
    "closedAt": null,
    "createdAt": "2026-06-07T00:00:00.000Z",
    "updatedAt": "2026-06-07T00:00:00.000Z"
  },
  "timestamp": "2026-06-07T00:00:00.000Z"
}
```

```bash
curl -s -X POST -b "connex_access=<token>" \
  -H "Content-Type: application/json" \
  -d '{"type":"queja","subject":"Producto defectuoso","description":"Descripción detallada"}' \
  http://localhost:4000/api/pqr
```

---

### GET /api/pqr

Lista tickets del tenant con filtros opcionales. **Requiere JWT.**

**Query params:** `?status=recibido|en_proceso|resuelto|cerrado&page=1&pageSize=20`

> `page` es base-1 (primera página = 1). El controller convierte internamente a base-0 antes de pasar al servicio.

**Response 200:**
```json
{
  "success": true,
  "total": 42,
  "items": [
    {
      "id": "uuid",
      "radicado": "PQR-2026-DEFA-00001",
      "type": "queja",
      "subject": "Producto defectuoso",
      "description": "El producto llegó con embalaje roto.",
      "status": "recibido",
      "priority": "media",
      "channel": "whatsapp",
      "assignedTo": null,
      "slaDeadline": "2026-06-28T00:00:00.000Z",
      "slaBreached": false,
      "resolution": null,
      "resolvedAt": null,
      "closedAt": null,
      "createdAt": "2026-06-07T00:00:00.000Z",
      "updatedAt": "2026-06-07T00:00:00.000Z"
    }
  ],
  "page": 0,
  "pageSize": 20,
  "timestamp": "2026-06-07T00:00:00.000Z"
}
```

---

### GET /api/pqr/:radicado *(público — sin auth)*

Consulta el estado de un ticket por su radicado. Endpoint público para ciudadanos.

```bash
curl http://localhost:4000/api/pqr/PQR-2026-DEFA-00001
```

**Response 200:**
```json
{
  "success": true,
  "radicado": "PQR-2026-DEFA-00001",
  "type": "queja",
  "subject": "Producto defectuoso",
  "status": "en_proceso",
  "slaDeadline": "2026-06-28T00:00:00.000Z",
  "slaBreached": false,
  "resolvedAt": null,
  "createdAt": "2026-06-07T00:00:00.000Z",
  "updatedAt": "2026-06-07T00:00:00.000Z",
  "timestamp": "2026-06-07T00:00:00.000Z"
}
```

> Endpoint público — devuelve solo los campos necesarios para que el ciudadano verifique su radicado. No expone `description`, `contactId` ni notas internas.

---

### GET /api/pqr/:id/notes

Lista las notas internas de un ticket. **Requiere JWT.**

- Auth: JWT requerido [auth, resolveTenant]
- Response 200: `{ "success": true, "data": { "notes": [] } }`
- Cada nota incluye: `id`, `ticketId`, `tenantId`, `authorId`, `authorName`, `content`, `isInternal`, `createdAt`
- 404 si el ticket no existe en el tenant

```bash
curl http://localhost:4000/api/pqr/ticket-uuid/notes \
  -b "connex_access=TU_ACCESS_TOKEN"
```

---

### POST /api/pqr/:id/notes

Agrega una nota interna a un ticket. **Requiere JWT.**

- Auth: JWT requerido [auth, resolveTenant]
- Body: `{ "content": "string (requerido)", "isInternal": boolean (opcional, default true) }`
- Response 201: `{ "success": true, "data": { "note": {} } }`
- 400 si `content` esta vacio
- 404 si el ticket no existe en el tenant

```bash
curl -X POST http://localhost:4000/api/pqr/ticket-uuid/notes \
  -b "connex_access=TU_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"content":"El cliente llamo por telefono confirmando el reclamo","isInternal":true}'
```

---

### PATCH /api/pqr/:id/status

Cambia el estado de un ticket. **Requiere JWT.**

**Request:**
```json
{ "status": "resuelto", "resolution": "Se realizó devolución total del valor pagado." }
```

`status` válidos: `recibido` | `en_proceso` | `resuelto` | `cerrado`  
`resolution` es obligatorio cuando `status = resuelto` o `status = cerrado`.

**Response 200:**
```json
{
  "success": true,
  "ticket": {
    "id": "uuid",
    "radicado": "PQR-2026-DEFA-00001",
    "type": "queja",
    "subject": "Producto defectuoso",
    "description": "El producto llegó con embalaje roto.",
    "status": "resuelto",
    "resolution": "Se realizó devolución total del valor pagado.",
    "resolvedAt": "2026-06-17T10:00:00.000Z",
    "closedAt": null,
    "slaDeadline": "2026-06-28T00:00:00.000Z",
    "slaBreached": false,
    "updatedAt": "2026-06-17T10:00:00.000Z"
  },
  "timestamp": "2026-06-17T10:00:00.000Z"
}
```

> `resolvedAt` se setea automáticamente cuando `status = resuelto`. `closedAt` cuando `status = cerrado`.

---

## CRM 360°

**Prefijo:** `/api/contacts/:id` (extensiones del CRM básico)  
**Auth:** JWT requerido en todos los endpoints  
**Descripción:** Vista unificada del contacto a través de todos los canales de comunicación.

---

### GET /api/contacts/:id/channels

Lista los canales de comunicación registrados para el contacto.

**Response 200:**
```json
{
  "success": true,
  "channels": [
    { "id": "uuid", "channel": "whatsapp", "channelUserId": "573001234567", "isPrimary": true, "isActive": true }
  ]
}
```

---

### POST /api/contacts/:id/channels

Vincula un canal adicional al contacto.

**Request:** `{ "channel": "telegram", "channelUserId": "987654321", "channelUserName": "usuario_tg" }`  
**Response 201:** Canal vinculado | **409:** canal/channelUserId ya existe para este tenant

---

### DELETE /api/contacts/:id/channels/:channelId

Desvincula un canal del contacto (soft-delete `isActive=0`).

---

### GET /api/contacts/:id/conversations

Historial paginado de conversaciones del contacto a través de todos sus canales.

**Query params:** `?page=0&limit=20&status=open`

**Response 200:** `{ "success": true, "conversations": [ { "id", "channel", "status", "lastMessage", "createdAt", "priority", "assignedAgentName" } ] }`

---

### GET /api/contacts/:id/stats

Métricas calculadas del contacto.

**Response 200:**
```json
{
  "success": true,
  "data": {
    "stats": {
      "totalConversations": 12,
      "resolvedConversations": 10,
      "channelBreakdown": [ { "channel": "whatsapp", "count": 8 } ],
      "dominantChannel": "whatsapp",
      "avgResponseTimeMinutes": 3.4
    }
  }
}
```

---

### GET /api/tenants/:id/contact-fields

Lista las definiciones de campos personalizados del tenant.

**Response 200:** `{ "success": true, "fieldDefinitions": [ { "fieldKey", "label", "fieldType", "isRequired" } ] }`

---

### POST /api/tenants/:id/contact-fields

Crea un campo personalizado para contactos del tenant.

**Request:**
```json
{
  "fieldKey": "nit_empresa",
  "label": "NIT de la empresa",
  "fieldType": "text",
  "isRequired": false,
  "displayOrder": 1
}
```

`fieldType` válidos: `text` | `number` | `date` | `boolean` | `select`

**Response 201:** Campo creado | **409:** `fieldKey` ya existe en este tenant

---

### PUT /api/tenants/:id/contact-fields/:fieldId

Actualiza un campo personalizado existente.

---

## Asignación Automática

**Prefijo:** `/api/tenants/:id/`  
**Auth:** JWT requerido  
**Descripción:** Motor least-loaded de asignación automática de conversaciones por carga de agente.

---

### GET /api/tenants/:id/assignment-config

Devuelve la configuración de asignación del tenant, incluyendo los campos de horario comercial.

**Response 200:**
```json
{
  "success": true,
  "data": {
    "config": {
      "assignmentMode": "manual",
      "defaultMaxConcurrent": 5,
      "maxQueueSize": 50,
      "queueTimeoutMinutes": 30,
      "overflowMessage": "Todos los agentes están ocupados. Te atenderemos pronto.",
      "afterHoursMessage": "Estamos fuera de horario. Te atendemos de lunes a viernes de 08:00 a 18:00.",
      "businessHours": "{\"monday\":{\"open\":\"08:00\",\"close\":\"18:00\",\"enabled\":true},\"tuesday\":{\"open\":\"08:00\",\"close\":\"18:00\",\"enabled\":true},\"wednesday\":{\"open\":\"08:00\",\"close\":\"18:00\",\"enabled\":true},\"thursday\":{\"open\":\"08:00\",\"close\":\"18:00\",\"enabled\":true},\"friday\":{\"open\":\"08:00\",\"close\":\"18:00\",\"enabled\":true},\"saturday\":{\"open\":\"08:00\",\"close\":\"18:00\",\"enabled\":false},\"sunday\":{\"open\":\"08:00\",\"close\":\"18:00\",\"enabled\":false}}",
      "timezone": "America/Bogota"
    }
  }
}
```

**Notas:**
- `businessHours` se devuelve como string JSON serializado (columna NVARCHAR en DB). El cliente debe hacer `JSON.parse()` antes de usarlo. Devuelve `null` cuando el tenant opera en modo 24/7.
- `timezone`: identificador IANA (ej. `"America/Bogota"`, `"America/New_York"`).
- `afterHoursMessage`: texto que se envía automáticamente cuando llega un mensaje fuera del horario configurado. `null` o cadena vacía deshabilita la respuesta automática.

---

### PUT /api/tenants/:id/assignment-config

Actualiza la configuración de asignación. Todos los campos son opcionales (merge parcial).

**Request — campos generales:**
```json
{
  "assignmentMode": "automatic",
  "defaultMaxConcurrent": 8,
  "overflowMessage": "Todos los agentes están en línea. Tiempo de espera estimado: 5 minutos."
}
```

**Request — campos de horario comercial (Sprint 4):**
```json
{
  "businessHours": "{\"monday\":{\"open\":\"08:00\",\"close\":\"18:00\",\"enabled\":true},\"tuesday\":{\"open\":\"08:00\",\"close\":\"18:00\",\"enabled\":true},\"wednesday\":{\"open\":\"08:00\",\"close\":\"18:00\",\"enabled\":true},\"thursday\":{\"open\":\"08:00\",\"close\":\"18:00\",\"enabled\":true},\"friday\":{\"open\":\"08:00\",\"close\":\"18:00\",\"enabled\":true},\"saturday\":{\"open\":\"08:00\",\"close\":\"18:00\",\"enabled\":false},\"sunday\":{\"open\":\"08:00\",\"close\":\"18:00\",\"enabled\":false}}",
  "timezone": "America/Bogota",
  "afterHoursMessage": "Estamos fuera de horario. Te atendemos de lunes a viernes de 08:00 a 18:00."
}
```

**Campos de horario comercial — detalle:**

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `businessHours` | string (JSON serializado) | Mapa de días en minúsculas (`monday`…`sunday`) → `{ open: "HH:MM", close: "HH:MM", enabled: boolean }`. Enviar `null` activa modo 24/7. Las keys deben estar en minúsculas — el backend usa `Intl.DateTimeFormat` que devuelve el nombre del día en minúsculas. |
| `timezone` | string IANA | Zona horaria del tenant (ej. `"America/Bogota"`, `"America/New_York"`, `"UTC"`). El backend usa `Intl.DateTimeFormat` para evaluar la hora actual en esta zona. |
| `afterHoursMessage` | string | Texto enviado automáticamente cuando llega un mensaje fuera del horario. Máximo 500 caracteres recomendado. Cadena vacía o `null` deshabilita la respuesta automática. |

**Comportamiento del auto-reply (Sprint 4):** cuando llega un webhook de WhatsApp o Telegram y `isWithinBusinessHours()` retorna `false` y `afterHoursMessage` es no vacío, el controller:
1. Envía `afterHoursMessage` al canal como respuesta inmediata.
2. Persiste el mensaje con `senderId: 'bot'`.
3. Emite el mensaje por Socket.IO al room del tenant.
4. Detiene el procesamiento — el pipeline de IA no se ejecuta.

Si la evaluación de horario falla por error interno, el sistema continúa normalmente (fail-open).

```bash
# Ejemplo: configurar horario L-V 09:00-17:00 en zona Colombia
curl -s -X PUT -b "connex_access=<token>" \
  -H "Content-Type: application/json" \
  -d '{
    "businessHours": "{\"monday\":{\"open\":\"09:00\",\"close\":\"17:00\",\"enabled\":true},\"tuesday\":{\"open\":\"09:00\",\"close\":\"17:00\",\"enabled\":true},\"wednesday\":{\"open\":\"09:00\",\"close\":\"17:00\",\"enabled\":true},\"thursday\":{\"open\":\"09:00\",\"close\":\"17:00\",\"enabled\":true},\"friday\":{\"open\":\"09:00\",\"close\":\"17:00\",\"enabled\":true},\"saturday\":{\"open\":\"09:00\",\"close\":\"17:00\",\"enabled\":false},\"sunday\":{\"open\":\"09:00\",\"close\":\"17:00\",\"enabled\":false}}",
    "timezone": "America/Bogota",
    "afterHoursMessage": "Nuestro horario de atención es L-V de 9am a 5pm (hora Colombia). Te responderemos pronto."
  }' \
  http://localhost:4000/api/tenants/default/assignment-config
```

`assignmentMode`: `manual` | `automatic`

---

### GET /api/tenants/:id/agent-load

Snapshot de la carga activa de todos los agentes del tenant.

**Response 200:**
```json
{
  "success": true,
  "data": {
    "agents": [
      {
        "memberId": "uuid",
        "currentStatus": "online",
        "activeConversations": 3,
        "maxConcurrentConversations": 5,
        "loadPercentage": 60
      }
    ],
    "queueSize": 2
  }
}
```

---

## Users

**Prefijo:** `/api/users`  
**Auth:** JWT requerido

---

### PATCH /api/users/me

Actualiza el perfil del usuario autenticado. Solo `name` y `email` son actualizables.

**Request:**
```json
{ "name": "Nuevo Nombre", "email": "nuevo@email.com" }
```

**Response 200:**
```json
{
  "success": true,
  "data": { "user": { "id": "uuid", "name": "Nuevo Nombre", "email": "nuevo@email.com" } }
}
```

```bash
curl -s -X PATCH -b "connex_access=<token>" \
  -H "Content-Type: application/json" \
  -d '{"name":"Nuevo Nombre"}' \
  http://localhost:4000/api/users/me
```

---

## Agent Status

**Prefijo:** `/api/agent`  
**Auth:** JWT requerido

---

### GET /api/agent/status

Obtiene el estado actual del agente autenticado.

**Response 200:**
```json
{
  "success": true,
  "data": {
    "status": "online",
    "activeConversations": 3,
    "lastAssignedAt": "2026-06-23T10:00:00.000Z"
  }
}
```

```bash
curl http://localhost:4000/api/agent/status \
  -H "Authorization: Bearer TU_JWT"
```

---

### PUT /api/agent/status

El agente actualiza su propio estado de disponibilidad. Afecta la asignación automática de conversaciones.

**Request:**
```json
{ "status": "away" }
```

`status` válidos: `online` | `away` | `offline`

**Response 200:**
```json
{
  "success": true,
  "data": { "status": "away", "updatedAt": "2026-06-07T10:00:00.000Z" }
}
```

```bash
curl -s -X PUT -b "connex_access=<token>" \
  -H "Content-Type: application/json" \
  -d '{"status":"away"}' \
  http://localhost:4000/api/agent/status
```

---

## Tenant Members

**Prefijo:** `/api/tenants/:id/`  
**Auth:** JWT requerido  
**Descripción:** CRUD de membresías del tenant. Roles disponibles: `owner` | `admin` | `agent` | `viewer`.

---

### GET /api/tenants/:tenantId/members

Lista los miembros activos del tenant.

**Response 200:**
```json
{
  "success": true,
  "data": [
    { "id": "uuid", "userId": "user-uuid", "email": "user@email.com", "role": "agent", "joinedAt": "2026-06-01T00:00:00.000Z" }
  ]
}
```

---

### POST /api/tenants/:tenantId/members

Agrega un miembro al tenant.

**Request:** `{ "userId": "user-uuid", "role": "agent" }`  
**Response 201:** Membresía creada | **409:** El usuario ya es miembro de este tenant

---

### PATCH /api/tenants/:tenantId/members/:membId/role

Cambia el rol de un miembro activo del tenant. **Requiere JWT** y que el tenant del JWT coincida con `:tenantId` (validado por `resolveTenant`).

> **Nota:** El parámetro en la URL es `:membId` (no `:memberId`) — corresponde al `id` del registro en `tenant_members`, no al `userId`.

**Request:**
```json
{ "role": "admin" }
```

`role` válidos: `owner` | `admin` | `agent` | `viewer`

**Response 200:**
```json
{ "success": true, "data": { "updated": true } }
```

**Errores:**
| Código | Mensaje |
|--------|---------|
| 400 | "role requerido" — body vacío o campo ausente |
| 400 | "Invalid role: X. Valid roles: owner, admin, agent, viewer" |
| 403 | "Acceso denegado al tenant" — el `tenantId` del JWT no coincide con el de la URL |

```bash
curl -X PATCH http://localhost:4000/api/tenants/default/members/MEMB-UUID/role \
  -b "connex_access=TU_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"role":"admin"}'
```

---

### POST /api/tenants/invitations/accept

Acepta una invitación para unirse a un tenant. **Requiere JWT** — el usuario debe estar autenticado; la invitación determina a qué tenant se une.  
El token de invitación es un UUID de un solo uso generado por `POST /api/tenants/:tenantId/members/invite`. Expira a las 72 horas de creado.

**Request:**
```json
{ "token": "uuid-del-token-de-invitacion" }
```

**Response 200:**
```json
{
  "success": true,
  "data": {
    "membership": {
      "id": "member-uuid",
      "tenantId": "tenant-uuid",
      "userId": "user-uuid",
      "role": "agent",
      "permissions": null,
      "isActive": true,
      "joinedAt": "2026-06-11T10:00:00.000Z",
      "removedAt": null
    }
  }
}
```

**Errores:**
| Código | Mensaje |
|--------|---------|
| 400 | "token requerido" — body vacío o campo ausente |
| 401 | Sin cookie `connex_access` o JWT expirado/inválido |
| 404 | "Invitación inválida, expirada o ya aceptada" |
| 500 | "Error al aceptar invitación" |

```bash
curl -X POST http://localhost:4000/api/tenants/invitations/accept \
  -b "connex_access=TU_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"token":"uuid-token-de-invitacion"}'
```

---

### DELETE /api/tenants/:tenantId/members/:membId

Elimina un miembro del tenant (soft-delete `isActive=0`).

**Response 200:** `{ "success": true, "data": { "removed": true } }`

---

## Knowledge Base Entrenable — /api/kb

**Prefijo:** `/api/kb`  
Todos los endpoints **requieren JWT + resolveTenant**. Las rutas de escritura (crear/editar/eliminar documentos y agentes) además **requieren rol `owner` o `admin`** vía `requireRole(['owner', 'admin'])` (`SEC-KB-01`, cerrado 2026-07-07) — un `viewer`/`agent` que las llame recibe `403`. Los `GET` quedan abiertos a cualquier rol del tenant, mismo criterio que `/api/knowledge-base` y `/api/workflows` (ver `docs/architecture/ROLES_AND_PERMISSIONS.md` §3.8).  
Se diferencia de `/api/knowledge-base` (artículos manuales de Fase 3) en que estos documentos son fragmentados en chunks para RAG semántico.

> **Nota de producto:** los "Agentes IA" (`/api/kb/agents`) no están conectados todavía a ningún motor de ejecución de IA real — el frontend los muestra con un banner de vista previa no cerrable. Los documentos KB (`/api/kb/documents`) sí tienen efecto inmediato: se inyectan en el prompt de IA vía `appendDocumentChunkContext` en `aiService.js`.

---

### GET /api/kb/documents

Lista todos los documentos KB del tenant autenticado.

**Response 200:** `{ "success": true, "data": { "documents": [...], "total": N } }`

```bash
curl -b "connex_access=<token>" http://localhost:4000/api/kb/documents
```

---

### POST /api/kb/documents

Agrega un documento con chunking automático. El servicio divide el `content` en fragmentos y los guarda en `document_chunks`.

**Body:**
```json
{
  "title": "Manual de producto",
  "sourceType": "text",
  "content": "Contenido completo del documento...",
  "sourceUrl": null
}
```

- `sourceType`: `text` | `url` | `pdf`
- `sourceUrl`: requerido si `sourceType` es `url`

**Response 201:** `{ "success": true, "data": { "document": { id, title, sourceType, createdAt } } }`

**Response 400:** campo `title` o `content` faltante, o `sourceType` inválido.

**Response 403:** el rol del usuario autenticado no es `owner` ni `admin` (`SEC-KB-01`).

```bash
curl -X POST http://localhost:4000/api/kb/documents \
  -b "connex_access=<token>" \
  -H "Content-Type: application/json" \
  -d '{"title":"FAQ","sourceType":"text","content":"Pregunta 1: ..."}'
```

---

### DELETE /api/kb/documents/:id

Elimina el documento y todos sus chunks (CASCADE).

**Response 200:** `{ "success": true, "data": { "message": "Documento eliminado correctamente" } }`  
**Response 403:** el rol del usuario autenticado no es `owner` ni `admin` (`SEC-KB-01`).  
**Response 404:** documento no encontrado (o pertenece a otro tenant — `deleteDocument` verifica `tenantId` antes de borrar).

---

### GET /api/kb/agents

Lista los agentes IA configurados para el tenant.

**Response 200:** `{ "success": true, "data": { "agents": [...] } }`

---

### POST /api/kb/agents

Crea un agente IA con su systemPrompt.

**Body:**
```json
{
  "name": "Agente de Soporte",
  "systemPrompt": "Eres un asistente de soporte técnico...",
  "isActive": true
}
```

**Response 201:** `{ "success": true, "data": { "agent": { id, name, systemPrompt, isActive } } }`  
**Response 403:** el rol del usuario autenticado no es `owner` ni `admin` (`SEC-KB-01`).

---

### PUT /api/kb/agents/:id

Actualiza un agente IA. Acepta campos parciales.

**Response 200:** `{ "success": true, "data": { "agent": { ... } } }`  
**Response 403:** el rol del usuario autenticado no es `owner` ni `admin` (`SEC-KB-01`).  
**Response 404:** agente no encontrado.

---

### DELETE /api/kb/agents/:id

Elimina un agente IA del tenant.

**Response 200:** `{ "success": true, "data": { "message": "Agente eliminado" } }`  
**Response 403:** el rol del usuario autenticado no es `owner` ni `admin` (`SEC-KB-01`).

---

## Facebook Messenger — /api/facebook

**Prefijo:** `/api/facebook`  
El webhook (GET + POST) es público. Config y send requieren JWT.  
El body parser de este plugin captura el raw Buffer para verificar la firma HMAC-SHA256.

---

### GET /api/facebook/webhook

Verificación del webhook por Meta. Responde al `hub.challenge` si `hub.verify_token` coincide con el configurado.

**Response 200:** texto plano con el valor de `hub.challenge`.

---

### POST /api/facebook/webhook

Recibe mensajes entrantes de Facebook Messenger. HMAC-SHA256 verificado con `appSecret`.

**Response 200:** `{ "status": "ok" }` — se devuelve inmediatamente; el procesamiento es asincrónico (webhookQueue).

---

### GET /api/facebook/config

Devuelve la configuración del canal con campos sensibles omitidos.

**Auth:** JWT  
**Response 200:**
```json
{
  "success": true,
  "data": {
    "config": {
      "pageId": "123456789",
      "isConnected": true,
      "lastMessageAt": "2026-06-27T10:00:00.000Z",
      "lastError": null
    }
  }
}
```

Campos omitidos: `pageAccessToken`, `appSecret`, `verifyToken`.

---

### PUT /api/facebook/config

Guarda o actualiza la configuración del canal Facebook Messenger.

**Auth:** JWT + resolveTenant  
**Body:**
```json
{
  "pageId": "123456789",
  "pageAccessToken": "EAABwzLixnjY...",
  "appSecret": "abc123def456...",
  "verifyToken": "mi_verify_token_secreto"
}
```

**Response 200:** `{ "success": true, "data": { "config": { pageId, isConnected } } }`

```bash
curl -X PUT http://localhost:4000/api/facebook/config \
  -b "connex_access=<token>" \
  -H "Content-Type: application/json" \
  -d '{"pageId":"123","pageAccessToken":"EAA...","verifyToken":"secreto"}'
```

---

### POST /api/facebook/send

Envía un mensaje por Facebook Messenger.

**Auth:** JWT + resolveTenant + checkUsageLimits  
**Body:**
```json
{
  "recipientId": "psid_del_usuario_de_facebook",
  "message": "Hola, en qué te puedo ayudar?"
}
```

**Response 200:** `{ "success": true, "data": { "sent": true } }`

---

## Email — /api/channels/email

**Prefijo:** `/api/channels/email`  
Registrado como subrutas dentro del prefijo `/api/channels`.  
Todos los endpoints **requieren JWT + resolveTenant**.

---

### GET /api/channels/email/config

Devuelve la configuración SMTP/IMAP del tenant con credenciales omitidas.

**Response 200:**
```json
{
  "success": true,
  "data": {
    "config": {
      "id": "3f1c2a9e-...-uuid",
      "tenantId": "tenant-uuid",
      "smtpHost": "smtp.gmail.com",
      "smtpPort": 587,
      "smtpUser": "noreply@empresa.com",
      "imapHost": "imap.gmail.com",
      "imapPort": 993,
      "imapUser": "soporte@empresa.com",
      "fromName": "CONNEX",
      "fromEmail": "noreply@empresa.com",
      "isActive": true
    }
  }
}
```

- `fromName` (string): nombre remitente usado en los emails salientes. Default `"CONNEX"` cuando no hay config guardada (fallback a `EMAIL_FROM_NAME`).
- `fromEmail` (string): email remitente usado en los emails salientes. Default `""` (fallback a `EMAIL_FROM_EMAIL`) cuando no hay config guardada.
- `isActive` (boolean): si el canal de email está activo para el tenant. Default `true` en el fallback de `.env`.
- `id` / `tenantId`: solo presentes cuando existe una fila persistida en `dbo.email_configs` (DB o memoria). Si el tenant nunca guardó configuración, el servicio devuelve el fallback de variables de entorno (`EMAIL_SMTP_*`, `EMAIL_IMAP_*`) sin estas dos claves.

Campos omitidos siempre: `smtpPass`, `imapPass` (nunca se devuelven, ni siquiera cifrados).

> Fuente: `emailController.getConfig` → `emailService.fetchChannelConfig(tenantId)` → `getFullConfig` + `buildSafeConfig` (`backend/src/services/emailService.js`). `buildSafeConfig` elimina `SENSITIVE_FIELDS = ['smtpPass', 'imapPass']` del objeto antes de responder.

---

### POST /api/channels/email/config

Guarda la configuración SMTP/IMAP del tenant.

**Body:**
```json
{
  "smtpHost": "smtp.gmail.com",
  "smtpPort": 587,
  "smtpUser": "noreply@empresa.com",
  "smtpPass": "contraseña_o_app_password",
  "imapHost": "imap.gmail.com",
  "imapPort": 993,
  "imapUser": "soporte@empresa.com",
  "imapPass": "contraseña_o_app_password"
}
```

**Response 200:** `{ "success": true, "data": { "saved": true } }`

---

### POST /api/channels/email/send

Envía un email saliente vía SMTP.

**Body:**
```json
{
  "to": "cliente@ejemplo.com",
  "subject": "Respuesta a tu solicitud",
  "text": "Hola, te respondemos...",
  "html": "<p>Hola, te respondemos...</p>"
}
```

**Response 200:** `{ "success": true, "data": { "sent": true } }`

---

## Campañas Bulk WhatsApp — /api/campaigns

**Prefijo:** `/api/campaigns`  
Todos los endpoints **requieren JWT + resolveTenant**.  
Las campañas se envían en lotes de 10 contactos con delay de 300ms entre lotes para respetar los límites de la API de Meta.

---

### GET /api/campaigns

Lista las campañas del tenant, ordenadas por fecha de creación descendente.

**Response 200:** `{ "success": true, "data": { "campaigns": [...] } }`

---

### POST /api/campaigns

Crea un borrador de campaña.

**Body:**
```json
{
  "name": "Promoción Junio",
  "message": "Hola {{name}}, tenemos una oferta especial para ti.",
  "channel": "whatsapp",
  "scheduledAt": "2026-07-01T09:00:00.000Z"
}
```

- `channel`: opcional, default `whatsapp`
- `scheduledAt`: opcional, ISO string

**Response 201:** `{ "success": true, "data": { "campaign": { id, name, status: "draft", ... } } }`

---

### POST /api/campaigns/:id/send

Despacha el envío de la campaña en background. Retorna inmediatamente mientras el envío continúa en un `setImmediate`.

**Response 200:** `{ "success": true, "data": { "started": true, "recipientCount": 150 } }`  
**Response 400:** campaña no está en estado `draft` (ya fue enviada o completada).  
**Response 404:** campaña no encontrada.

> `recipientCount` refleja el número de destinatarios con teléfono válido que serán procesados. El envío ocurre en batches de 10 con 300 ms de pausa entre mensajes.

---

### GET /api/campaigns/:id/stats

Devuelve estadísticas agregadas del envío.

**Response 200:**
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "name": "Promo Julio",
    "status": "completed",
    "recipientCount": 150,
    "sentCount": 143,
    "failedCount": 7,
    "sentAt": "2026-07-01T10:00:00.000Z",
    "createdAt": "2026-06-30T09:00:00.000Z"
  }
}
```

> Los campos se devuelven directamente en `data` sin ningún wrapper `stats{}`. `status` puede ser `draft`, `sending`, `completed` o `failed`.

---

### DELETE /api/campaigns/:id

Elimina un borrador. Solo funciona si la campaña está en estado `draft`.

**Response 200:** `{ "success": true, "data": { "deleted": true } }`  
**Response 409:** campaña activa o completada no puede eliminarse.

---

### PATCH /api/campaigns/:id/cancel

Cancela una campaña en curso. Solo funciona si la campaña está en estado `sending`.

**Auth:** JWT + resolveTenant  
**Response 200:** `{ "success": true, "data": { "cancelled": true } }`  
**Response 409:** campaña no está en estado `sending`.

---

## Anti-spam — Campañas WhatsApp

Endpoints para gestionar las protecciones anti-spam de campañas: rate limiting por hora, opt-outs y monitoreo de tasa de bloqueo.

**Prefijo:** `/api/campaigns`  
Todos los endpoints **requieren JWT + resolveTenant**.

---

### GET /api/campaigns/anti-spam-config

Devuelve la configuración de rate limiting de campañas del tenant.

**Auth:** JWT + resolveTenant  
**Response 200:**
```json
{
  "success": true,
  "data": { "hourlyRateLimit": 1000 }
}
```

`hourlyRateLimit`: máximo de mensajes por hora por campaña (default: 1000).

```bash
curl -b "connex_access=<token>" http://localhost:4000/api/campaigns/anti-spam-config
```

---

### PUT /api/campaigns/anti-spam-config

Actualiza el límite de velocidad por hora para campañas del tenant.

**Auth:** JWT + resolveTenant  
**Body:**
```json
{ "hourlyRateLimit": 500 }
```

- `hourlyRateLimit`: entero entre 1 y 5000.

**Response 200:**
```json
{
  "success": true,
  "data": { "hourlyRateLimit": 500 }
}
```

**Errores:**
| Código | Mensaje |
|--------|---------|
| 400 | "hourlyRateLimit debe ser un número entre 1 y 5000" |

```bash
curl -X PUT http://localhost:4000/api/campaigns/anti-spam-config \
  -b "connex_access=<token>" \
  -H "Content-Type: application/json" \
  -d '{"hourlyRateLimit":500}'
```

---

### GET /api/campaigns/optouts

Lista los números en la lista de exclusión (opt-out) del tenant.

**Auth:** JWT + resolveTenant  
**Response 200:**
```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "tenantId": "default",
      "phone": "573001234567",
      "optedOutAt": "2026-07-01T10:00:00.000Z",
      "reason": "user_request"
    }
  ]
}
```

`reason`: `user_request` | `meta_error_131026` | `manual`

```bash
curl -b "connex_access=<token>" http://localhost:4000/api/campaigns/optouts
```

---

### DELETE /api/campaigns/optouts/:phone

Elimina un número de la lista de exclusión (re-permite enviarle campañas).

**Auth:** JWT + resolveTenant  
**Param:** `phone` — número de teléfono URL-encoded (ej. `573001234567`)

**Response 200:**
```json
{
  "success": true,
  "data": { "deleted": true }
}
```

**Errores:**
| Código | Mensaje |
|--------|---------|
| 404 | "Opt-out no encontrado para este número en el tenant" |

```bash
curl -X DELETE http://localhost:4000/api/campaigns/optouts/573001234567 \
  -b "connex_access=<token>"
```

---

## Onboarding — /api/onboarding

**Prefijo:** `/api/onboarding`  
Todos los endpoints **requieren JWT + resolveTenant**.

---

### GET /api/onboarding/status

Devuelve el estado de completitud del wizard de onboarding del tenant. El frontend usa este endpoint al arrancar (doble check con localStorage) para decidir si mostrar el wizard.

**Auth:** JWT + resolveTenant  
**Response 200:**
```json
{
  "success": true,
  "data": {
    "channelConnected": true,
    "teamMemberInvited": false,
    "quickReplyCreated": false,
    "isComplete": false
  }
}
```

- `channelConnected`: `true` si al menos un canal (WhatsApp, Telegram, Facebook, Instagram, Email) tiene `isConnected = true`.
- `teamMemberInvited`: `true` si el tenant tiene al menos 2 miembros activos (el owner + uno más).
- `quickReplyCreated`: `true` si el tenant tiene al menos una quick reply creada.
- `isComplete`: `true` solo cuando los 3 pasos anteriores son `true`.

```bash
curl -b "connex_access=<token>" http://localhost:4000/api/onboarding/status
```

---

## Búsqueda Full-Text — /api/search

**Prefijo:** `/api/search`  
**Auth:** JWT + resolveTenant  
Requiere `MEILISEARCH_URL` en `.env`. Si no está definida, el endpoint retorna resultados vacíos (no-op) sin error.

---

### GET /api/search

Busca en el índice especificado. Soporta tolerancia a errores tipográficos y ranking por relevancia.

**Query params:**
- `q` (string, requerido): término de búsqueda
- `index` (string, opcional): índice a buscar — default `kb_articles`

**Response 200:**
```json
{
  "success": true,
  "data": {
    "results": [
      { "id": "uuid", "title": "Artículo relevante", "content": "..." }
    ],
    "query": "configuracion",
    "index": "kb_articles",
    "processingTimeMs": 2
  }
}
```

- `results` (array): `hits` devueltos por Meilisearch para la query (`result.hits || []`).
- `query` (string): término de búsqueda ya normalizado (`q.trim()`), eco de lo recibido.
- `index` (string): índice de Meilisearch efectivamente consultado (`kb_articles`, `contacts` o `conversations` — el mismo valor recibido en el query param, ya validado contra el allowlist).
- `processingTimeMs` (number): tiempo que Meilisearch reportó haber tardado en resolver la búsqueda (campo nativo de la respuesta de Meilisearch, reenviado tal cual).

> No existe un campo `total` en la respuesta real.

**Sin `MEILISEARCH_URL` configurada:** `searchService.search` es no-op y no llega a golpear Meilisearch — devuelve `{ hits: [], query, error: 'Search not configured' }`. El controller igual responde **200** con `results: []`, `query` e `index` ecoados, pero **sin la clave `processingTimeMs`** (queda `undefined` y Fastify la omite del JSON serializado). El mismo no-op de `processingTimeMs` ausente ocurre si Meilisearch responde con error HTTP (`result.error` se ignora en el controller — nunca se propaga como error 5xx al cliente).

```bash
curl -b "connex_access=<token>" \
  "http://localhost:4000/api/search?q=configuracion&index=kb_articles"
```

---

## Notas Internas en Conversaciones — /api/chat/conversations/:id/comments

Parte del prefijo `/api/chat`. Auth: JWT + resolveTenant.

---

### GET /api/chat/conversations/:conversationId/comments

Lista las notas internas de una conversación. Visibles solo para agentes del tenant.

**Response 200:** `{ "success": true, "data": { "comments": [...] } }`

---

### POST /api/chat/conversations/:conversationId/comments

Agrega una nota interna.

**Body:**
```json
{
  "content": "El cliente tiene un historial de reclamos previos.",
  "mentions": ["userId1", "userId2"]
}
```

- `content`: requerido, máximo 5000 caracteres
- `mentions`: opcional, array de userId de agentes a mencionar

**Response 201:** `{ "success": true, "data": { "comment": { id, content, authorId, mentions, createdAt } } }`

---

### DELETE /api/chat/conversations/:conversationId/comments/:commentId

Elimina una nota interna. Solo el autor puede eliminar sus propias notas.

**Response 200:** `{ "success": true, "data": { "deleted": true } }`  
**Response 403:** el usuario autenticado no es el autor de la nota.

---

## Resumen IA de Conversación

### GET /api/chat/conversations/:id/summary

Devuelve el resumen IA de la conversación generado automáticamente al cerrarla.

**Auth:** JWT  
**Response 200:**
```json
{
  "success": true,
  "data": {
    "summary": "El cliente consultó sobre el estado de su pedido #12345..."
  }
}
```

**Response 200 (sin resumen):** `{ "success": true, "data": { "summary": null } }` — cuando la conversación no ha sido cerrada o el resumen aún no se generó.

---

## Billing — /api/billing

**Prefijo:** `/api/billing`  
La mayoría de endpoints requieren JWT + resolveTenant. Los webhooks (Stripe y Wompi) son públicos — la verificación ocurre por firma en el servicio.

---

### GET /api/billing/trial-status

Estado del período de prueba del tenant.

**Auth:** JWT + resolveTenant  
**Response 200:**
```json
{
  "success": true,
  "data": {
    "active": true,
    "daysRemaining": 7,
    "expired": false,
    "trialEndsAt": "2026-07-04T00:00:00.000Z"
  }
}
```

> `active` es `true` mientras el trial no ha vencido y el plan sigue siendo `"trial"`. `expired` es `true` cuando el período terminó. Cuando el plan ya no es `"trial"` (e.g. pasó a `"pro"`), ambos campos son `false`.

---

### POST /api/billing/checkout

Crea una sesión de pago Stripe y devuelve la URL de la página de pago.

**Auth:** JWT + resolveTenant  
**Body:**
```json
{
  "plan": "pro",
  "successUrl": "https://app.connex.co/billing/success",
  "cancelUrl": "https://app.connex.co/billing/cancel"
}
```

**Response 200:** `{ "success": true, "data": { "url": "https://checkout.stripe.com/...", "sessionId": "cs_live_..." } }`

---

### GET /api/billing/subscription

Estado actual de la suscripción Stripe del tenant. **Sin consumidor desde el frontend hoy** — expuesto solo por API.

**Auth:** JWT + resolveTenant  
**Response 200:**
```json
{
  "success": true,
  "data": {
    "plan": "pro",
    "customerId": "cus_abc123",
    "subscriptionId": "sub_xyz789",
    "isActive": true
  }
}
```

- `plan` (string): `tenants.plan` en DB, o `"trial"` si es `null`/no hay fila.
- `customerId` (string|null): ID del customer de Stripe (`tenants.stripeCustomerId`), o `null` si el tenant nunca inició checkout.
- `subscriptionId` (string|null): ID de la suscripción activa de Stripe (`tenants.stripeSubscriptionId`), o `null` si no hay suscripción.
- `isActive` (boolean): `true` únicamente si `subscriptionId` no es `null`.

**Response 503:** `{ "success": false, "message": "Stripe not configured" }` cuando `STRIPE_SECRET_KEY` no está definida en el entorno.

> Fuente: `billingController.getSubscriptionStatus` → `stripeService.getSubscriptionStatus(tenantId)` → `buildSubscriptionStatus(row)` (`backend/src/services/stripeService.js`). `buildSubscriptionStatus` normaliza tanto filas de DB (`stripeCustomerId`/`stripeSubscriptionId`) como el fallback en memoria (`customerId`/`subscriptionId`) al mismo shape de salida.

---

### POST /api/billing/webhook

Webhook público de Stripe. Verifica la firma con `STRIPE_WEBHOOK_SECRET` y procesa eventos `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`.

**Response 200:** `{ "received": true }`  
**Response 400:** firma inválida.

---

### POST /api/billing/wompi/link

Crea un link de pago Wompi para tenants colombianos.

**Auth:** JWT + resolveTenant  
**Body:**
```json
{
  "plan": "pro",
  "amountInCents": 9900000,
  "currency": "COP"
}
```

**Response 200:** `{ "success": true, "data": { "paymentUrl": "https://checkout.wompi.co/...", "reference": "CONNEX-abc123" } }`

---

### POST /api/billing/wompi/webhook

Webhook público de Wompi. Verifica `X-Event-Checksum` HMAC-SHA256 y procesa `transaction.updated`.

**Response 200:** `{ "received": true }`

---

### GET /api/billing/plans

Catálogo de planes con el plan activo del tenant autenticado.

**Auth:** JWT + resolveTenant  
**Response 200:**
```json
{
  "success": true,
  "data": {
    "plans": [
      { "key": "free", "name": "Free", "price": 0, "features": [...] },
      { "key": "pro", "name": "Pro", "price": 49, "features": [...] },
      { "key": "enterprise", "name": "Enterprise", "price": 199, "features": [...] }
    ],
    "currentPlan": "pro"
  }
}
```

---

### POST /api/billing/cancel

Cancela la suscripción Stripe activa al final del período corriente.

**Auth:** JWT + resolveTenant  
**Response 200:** `{ "success": true, "data": { "cancelled": true, "subscriptionId": "sub_..." } }`  
**Response 400:** sin suscripción activa.

---

## Web Push — /api/push

Notificaciones push nativas del browser usando el protocolo Web Push (VAPID). Requiere generar claves VAPID con `npx web-push generate-vapid-keys` y definir `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` y `VAPID_SUBJECT` en `.env`.

**Dependencia backend:** `web-push`  
**Variables de entorno:** `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`

---

### GET /api/push/vapid-public-key

Devuelve la clave pública VAPID que el browser necesita para crear una `PushSubscription`. Este endpoint es **público** — la clave pública no es un secreto.

**Auth:** ninguna  
**Response 200:**
```json
{ "success": true, "data": { "vapidPublicKey": "BExampleBase64UrlEncodedKey..." } }
```
**Response 503:** `{ "success": false, "message": "Web Push no está configurado en este servidor" }` — si `VAPID_PUBLIC_KEY` no está definida en `.env`.

```bash
curl http://localhost:4000/api/push/vapid-public-key
```

---

### POST /api/push/subscribe

Guarda o actualiza una suscripción Web Push para el usuario autenticado. Se llama después de que el browser llama a `serviceWorkerRegistration.pushManager.subscribe()`.

**Auth:** JWT + resolveTenant  
**Body:**
```json
{
  "subscription": {
    "endpoint": "https://fcm.googleapis.com/fcm/send/...",
    "keys": {
      "p256dh": "BExampleP256DHKey...",
      "auth": "ExampleAuthKey..."
    }
  }
}
```
**Response 201:** `{ "success": true, "data": { "subscribed": true } }`  
**Response 400:** si `subscription` es inválido (falta `endpoint` o `keys`).

```bash
curl -X POST http://localhost:4000/api/push/subscribe \
  -b "connex_access=<token>" \
  -H "Content-Type: application/json" \
  -d '{"subscription":{"endpoint":"https://fcm...","keys":{"p256dh":"B...","auth":"A..."}}}'
```

---

### DELETE /api/push/unsubscribe

Elimina una suscripción push específica (identificada por `endpoint`). Se llama cuando el usuario desactiva notificaciones push en Settings.

**Auth:** JWT + resolveTenant  
**Body:** `{ "endpoint": "https://fcm.googleapis.com/fcm/send/..." }`  
**Response 200:** `{ "success": true, "data": { "unsubscribed": true } }`  
**Response 400:** si `endpoint` no se envía en el body.

```bash
curl -X DELETE http://localhost:4000/api/push/unsubscribe \
  -b "connex_access=<token>" \
  -H "Content-Type: application/json" \
  -d '{"endpoint":"https://fcm.googleapis.com/fcm/send/..."}'
```

---

## Rate Limiting

| Endpoint | Límite | Ventana |
|----------|--------|---------|
| POST /api/auth/login | 5 req/IP | 15 minutos |
| POST /api/auth/register | 5 req/IP | 15 minutos |
| POST /api/auth/refresh | 15 req/IP | 15 minutos |
| Webhooks de canales (WhatsApp, Telegram, Instagram, Facebook) | 1000 req/IP | 1 minuto |
| Webhooks de billing (Stripe, Wompi) | 1000 req/IP | 1 minuto |
| GET /api/health | Sin límite | — |
| **Todos los demás endpoints autenticados** | **100 req/IP** | **1 minuto** |

> Rate limiting global implementado con `@fastify/rate-limit 10.x` configurado con `global: true`. Activo desde Sprint Escalabilidad 2026-06-29.

Respuesta al superar el límite:
```json
{
  "statusCode": 429,
  "error": "Too Many Requests",
  "message": "Demasiadas solicitudes. Intenta de nuevo en un momento."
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
