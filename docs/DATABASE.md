# CONNEX — Database Reference

> **Version:** 1.4  
> **Last updated:** 2026-06-02 — Auditoría de documentación: nota DB-01 en tabla `agents` actualizada (RESUELTO — assignedToMember activo en Fase 2); nota de deuda en tabla `conversations` actualizada para reflejar que chatService.js ya usa assignedToMember.  
> **Engine:** SQL Server (mssql 9.x) con fallback in-memory  
> **Database name (dev):** `connex_dev`  
> **Init script:** `backend/src/db/initDb.js`

---

## Table of Contents

- [Overview](#overview)
- [In-Memory Fallback](#in-memory-fallback)
- [Entity Relationship Diagram](#entity-relationship-diagram)
- [Table Reference](#table-reference)
  - [tenants](#tenants)
  - [users](#users)
  - [agents](#agents)
  - [tenant_members](#tenant_members)
  - [conversations](#conversations)
  - [messages](#messages)
  - [whatsapp_channels](#whatsapp_channels)
  - [telegram_channels](#telegram_channels)
  - [contacts](#contacts)
  - [notification_prefs](#notification_prefs)
  - [conversation_audit](#conversation_audit)
  - [roles](#roles)
  - [tenant_invitations](#tenant_invitations)
  - [api_tokens](#api_tokens)
- [Indexes](#indexes)
- [SQL Type Conventions](#sql-type-conventions)
- [Migration Strategy](#migration-strategy)
- [Sensitive Fields Policy](#sensitive-fields-policy)
- [Planned Tables (Roadmap)](#planned-tables-roadmap)

---

## Overview

CONNEX usa un patrón dual: si SQL Server está disponible lo usa; si no, usa arrays JavaScript en memoria. Esto permite desarrollar sin infraestructura.

**Modo SQL Server activo cuando:**
- `mssql` está instalado (siempre en el proyecto)
- Al menos una variable `MSSQL_*` está definida en `.env`

**Inicializar la base de datos:**
```bash
cd backend
npm run db:init      # Crea todas las tablas con IF NOT EXISTS (idempotente)
```

**Poblar datos iniciales:**
```bash
npm run seed         # Inserta 7 usuarios de prueba
```

---

## In-Memory Fallback

Cada service tiene su propio array de fallback. Los datos son transitorios (se pierden al reiniciar el servidor).

| Service | Variable | Datos pre-poblados |
|---------|----------|--------------------|
| authController.js | `inMemoryUsers[]` | 7 usuarios por seed.js |
| chatService.js | `conversations[]` | 1 conversación demo |
| agentService.js | `agents[]` | 2-3 agentes demo |
| contactsService.js | `contacts[]` | vacío |
| whatsappService.js | `channelConfig` | objeto vacío |
| telegramService.js | `channelConfig` | objeto vacío |
| notificationsService.js | `inMemoryPrefs[]` | vacío |
| reportsService.js | — | datos estáticos de demo |

**Prefijos de IDs en memoria:**
- Conversaciones: `conv-{uuid}`
- Mensajes: `m-{uuid}`

---

## Entity Relationship Diagram

```
┌──────────────┐         ┌──────────────────┐
│   tenants    │         │      users       │
│─────────────-│         │──────────────────│
│ id (PK)      │◄────────│ id (PK)          │
│ name         │  via    │ username UNIQUE   │
│ slug UNIQUE  │  tenant_│ email            │
│ plan         │  members│ passwordHash     │
│ maxAgents    │         │ role             │
│ isActive     │         │ isActive         │
└──────────────┘         └────────┬─────────┘
       │                          │
       │ FK                       │ FK
       ▼                          ▼
┌──────────────────────────────────────────┐
│              tenant_members              │
│──────────────────────────────────────────│
│ id (PK)                                  │
│ tenantId (FK→tenants.id)                 │
│ userId   (FK→users.id)                   │
│ role                                     │
│ permissions (JSON)                       │
│ UNIQUE(tenantId, userId)                 │
└──────────────────────────────────────────┘

                         ┌──────────────────────────┐
                         │    notification_prefs    │
                         │──────────────────────────│
                         │ id (PK)                  │
                         │ userId (FK→users.id)     │
                         │ emailAlerts              │
                         │ newConversation          │
                         │ messageReceived          │
                         │ agentAssigned            │
                         │ UNIQUE(userId)           │
                         └──────────────────────────┘

┌──────────────┐
│    agents    │
│──────────────│
│ id (PK)      │◄─────────────────┐
│ name         │                  │ FK assignedTo
│ email        │                  │
│ status       │         ┌────────┴────────┐
└──────────────┘         │  conversations  │
                         │─────────────────│
                         │ id (PK)         │
                         │ name            │
                         │ participantId   │
                         │ channel         │
                         │ lastMessage     │
                         │ status          │
                         │ assignedTo→agents│
                         │ assignedToMember│ (sin FK aún — Fase 2)
                         │ tenantId        │
                         │ priority        │
                         │ slaDeadline     │
                         └────────┬────────┘
                                  │ FK conversationId
                                  ▼
                         ┌────────────────┐
                         │    messages    │
                         │────────────────│
                         │ id (PK)        │
                         │ conversationId │
                         │ senderId       │
                         │ content        │
                         │ messageType    │
                         │ deliveryStatus │
                         │ tenantId       │
                         └────────────────┘

                ┌──────────────────────────┐
                │    conversation_audit    │
                │──────────────────────────│
                │ id (PK)                  │
                │ conversationId (FK→conv) │
                │ userId NULL              │
                │ action                   │
                │ oldValue / newValue      │
                └──────────────────────────┘

┌─────────────────────┐     ┌──────────────────────┐
│  whatsapp_channels  │     │   telegram_channels   │
│─────────────────────│     │──────────────────────│
│ id (PK)             │     │ id (PK)               │
│ tenantId            │     │ tenantId              │
│ phoneNumberId       │     │ botUsername           │
│ accessToken ⚠️ NEVER │     │ botToken ⚠️ NEVER      │
│ verifyToken         │     │ webhookUrl            │
│ appSecret           │     │ secretToken           │
│ isConnected         │     │ isConnected           │
│ lastMessageAt       │     │ lastMessageAt         │
│ lastError           │     │ lastError             │
└─────────────────────┘     └──────────────────────┘

┌──────────────────────────────────────┐
│               contacts               │
│──────────────────────────────────────│
│ id (PK)                              │
│ tenantId (FK→tenants.id)             │
│ name                                 │
│ email / phone / whatsappPhone        │
│ telegramId / webIdentifier           │
│ channel / channelUserId              │ ← T15 delta
│ company / notes / tags / customFields│
│ status                               │
│ lastInteractionAt                    │
│ UQ_Contacts_ChannelIdentity (idx)    │
└──────────────────────────────────────┘

┌──────────────┐  ┌──────────────────────────┐  ┌─────────────────────┐
│    roles     │  │   tenant_invitations     │  │     api_tokens      │
│──────────────│  │──────────────────────────│  │─────────────────────│
│ id (PK)      │  │ id (PK)                  │  │ id (PK)             │
│ tenantId↑    │  │ tenantId↑                │  │ tenantId↑           │
│ name UNIQUE  │  │ email                    │  │ name                │
│ permissions  │  │ role                     │  │ tokenHash ⚠️ NEVER   │
│ isSystem     │  │ token UNIQUE             │  │ lastUsedAt          │
└──────────────┘  │ expiresAt / acceptedAt   │  │ expiresAt / isActive│
                  │ createdBy                │  │ createdBy           │
                  └──────────────────────────┘  └─────────────────────┘
```

---

## Table Reference

### tenants

Tabla raíz del modelo multi-tenant. Cada empresa/organización es un tenant.

| Columna | Tipo SQL | Constraints | Default | Descripción |
|---------|----------|-------------|---------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY | — | UUID del tenant |
| name | NVARCHAR(200) | NOT NULL | — | Nombre de la organización |
| slug | NVARCHAR(100) | NOT NULL UNIQUE | — | URL-friendly: `mi-empresa` |
| subscriptionPlan | NVARCHAR(50) | NOT NULL | `'free'` | `free` \| `starter` \| `pro` \| `enterprise` |
| maxAgents | INT | — | `5` | Límite de agentes concurrentes |
| maxConversations | INT | — | `100` | Límite mensual de conversaciones |
| isActive | BIT | — | `1` | Si el tenant está activo |
| createdAt | DATETIME2 | — | SYSUTCDATETIME() | Fecha de creación |
| updatedAt | DATETIME2 | — | SYSUTCDATETIME() | Última modificación |
| deletedAt | DATETIME2 | NULL | — | Soft delete timestamp |

**Dato inicial:** El script `initDb.js` inserta automáticamente `id='default'` si no existe.

---

### users

Usuarios del sistema (agentes, admins, etc.). Se autentica con JWT.

| Columna | Tipo SQL | Constraints | Default | Descripción |
|---------|----------|-------------|---------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY | — | UUID del usuario |
| username | NVARCHAR(100) | NOT NULL UNIQUE | — | Nombre de usuario |
| email | NVARCHAR(100) | NULL | — | Email de login |
| passwordHash | NVARCHAR(200) | NOT NULL | — | bcrypt 10 rounds — **nunca exponer** |
| role | NVARCHAR(20) | NOT NULL | `'user'` | `admin` \| `subadmin` \| `tester` \| `user` |
| lastLoginAt | DATETIME2 | NULL | — | Último acceso |
| isActive | BIT | — | `1` | Estado del usuario |
| createdAt | DATETIME2 | — | SYSUTCDATETIME() | Fecha de creación |

**Roles:**
- `admin` — acceso total
- `subadmin` — gestión de agentes y configuración
- `tester` — acceso de pruebas
- `user` — agente de atención al cliente

---

### agents

Agentes de atención al cliente que pueden ser asignados a conversaciones.

| Columna | Tipo SQL | Constraints | Default | Descripción |
|---------|----------|-------------|---------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY | — | UUID del agente |
| name | NVARCHAR(100) | NOT NULL | — | Nombre visible |
| email | NVARCHAR(100) | NULL | — | Email del agente |
| status | NVARCHAR(20) | — | `'available'` | `available` \| `busy` \| `offline` |
| createdAt | DATETIME2 | — | SYSUTCDATETIME() | Fecha de creación |

> **Nota:** La tabla `agents` es tabla legacy (mantener por compatibilidad retroactiva). La asignación activa usa `assignedToMember` → `tenant_members` via `PATCH /api/chat/conversations/:id/assign` — implementado en Fase 2 (DB-01 RESUELTO 2026-06-02). `assignedTo` (FK→agents) se mantiene como campo legacy hasta que se complete la migración multi-tenant.

---

### tenant_members

Tabla de unión many-to-many entre `tenants` y `users`. Gestiona qué usuarios pertenecen a qué tenant y con qué rol.

| Columna | Tipo SQL | Constraints | Default | Descripción |
|---------|----------|-------------|---------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY | — | UUID de la membresía |
| tenantId | NVARCHAR(50) | NOT NULL, FK→tenants.id | — | Tenant al que pertenece |
| userId | NVARCHAR(50) | NOT NULL, FK→users.id | — | Usuario miembro |
| role | NVARCHAR(50) | NOT NULL | `'agent'` | Rol específico en este tenant |
| permissions | NVARCHAR(MAX) | NULL | — | JSON de permisos granulares |
| isActive | BIT | — | `1` | Estado de la membresía |
| joinedAt | DATETIME2 | — | SYSUTCDATETIME() | Fecha de unión |
| removedAt | DATETIME2 | NULL | — | Soft delete de membresía |

**Constraints:**
- `FK_TenantMembers_Tenants`: tenantId → tenants.id
- `FK_TenantMembers_Users`: userId → users.id
- `UQ_TenantMember`: UNIQUE(tenantId, userId)

---

### conversations

Conversaciones con clientes, agrupando mensajes por canal y participante.

| Columna | Tipo SQL | Constraints | Default | Descripción |
|---------|----------|-------------|---------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY | — | UUID con prefijo `conv-` |
| name | NVARCHAR(200) | NULL | — | Nombre/alias del cliente |
| participantId | NVARCHAR(100) | NULL | — | ID del cliente en el canal (chatId, teléfono, etc.) |
| channel | NVARCHAR(50) | NULL | — | `web` \| `whatsapp` \| `telegram` \| `facebook` \| `email` |
| lastMessage | NVARCHAR(MAX) | NULL | — | Texto del último mensaje (desnormalizado para performance) |
| assignedTo | NVARCHAR(50) | NULL, FK→agents.id | — | Agente asignado (legacy — ver DB-01) |
| status | NVARCHAR(20) | — | `'open'` | `open` \| `resolved` \| `waiting` |
| assignedAt | DATETIME2 | NULL | — | Timestamp de asignación |
| tenantId | NVARCHAR(50) | NOT NULL | `'default'` | Tenant owner |
| primaryContactId | NVARCHAR(50) | NULL | — | FK futuro a contacts.id |
| updatedAt | DATETIME2 | — | SYSUTCDATETIME() | Última actualización |
| priority | NVARCHAR(20) | — | `'normal'` | `normal` \| `high` \| `urgent` |
| slaDeadline | DATETIME2 | NULL | — | Deadline de SLA |
| closedAt | DATETIME2 | NULL | — | Timestamp de cierre |
| closedBy | NVARCHAR(50) | NULL | — | userId que cerró la conversación |
| assignedToMember | NVARCHAR(50) | NULL | — | FK futuro a tenant_members.id — reemplaza assignedTo en Fase 2 |
| createdAt | DATETIME2 | — | SYSUTCDATETIME() | Fecha de creación |

**Constraints:**
- `FK_Conversations_Agents`: assignedTo → agents.id (legacy — mantener hasta Fase 2)

**DB-01 RESUELTO (2026-06-02):** `assignedTo` → `dbo.agents` (legacy, se mantiene por compatibilidad). `assignedToMember` → `dbo.tenant_members` (activo — usado por `PATCH /api/chat/conversations/:id/assign`). `chatService.js` y `chatController.js` ya usan `assignedToMember`. No se agregó FK a `assignedToMember` para migración zero-downtime.

---

### messages

Mensajes individuales dentro de una conversación.

| Columna | Tipo SQL | Constraints | Default | Descripción |
|---------|----------|-------------|---------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY | — | UUID con prefijo `m-` |
| conversationId | NVARCHAR(50) | NOT NULL, FK→conversations.id | — | Conversación a la que pertenece |
| senderId | NVARCHAR(100) | NULL | — | userId \| `'agent'` \| chatId externo \| `'system'` |
| content | NVARCHAR(MAX) | NULL | — | Contenido del mensaje |
| tenantId | NVARCHAR(50) | NOT NULL | `'default'` | Tenant owner |
| messageType | NVARCHAR(20) | — | `'text'` | `text` \| `image` \| `file` \| `audio` \| `video` |
| deliveryStatus | NVARCHAR(20) | — | `'sent'` | `sent` \| `delivered` \| `read` \| `failed` |
| readAt | DATETIME2 | NULL | — | Timestamp de lectura |
| metadata | NVARCHAR(MAX) | NULL | — | JSON con metadatos del mensaje externo |
| attachmentUrl | NVARCHAR(500) | NULL | — | URL del archivo adjunto |
| createdAt | DATETIME2 | — | SYSUTCDATETIME() | Fecha de creación |

**Constraint:** `FK_Messages_Conversations`: conversationId → conversations.id

---

### whatsapp_channels

Configuración del canal WhatsApp Business Cloud API por tenant.

| Columna | Tipo SQL | Constraints | Default | Descripción |
|---------|----------|-------------|---------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY | — | `'default'` o UUID por tenant |
| tenantId | NVARCHAR(50) | NOT NULL | `'default'` | Tenant owner |
| phoneNumberId | NVARCHAR(200) | NULL | — | ID del número en Meta Business |
| businessAccountId | NVARCHAR(200) | NULL | — | ID de la cuenta Business de Meta |
| accessToken | NVARCHAR(500) | NULL | — | ⚠️ Token de Meta — **NUNCA devolver en GET** |
| verifyToken | NVARCHAR(200) | NULL | — | Token de verificación del webhook |
| appSecret | NVARCHAR(200) | NULL | — | ⚠️ App Secret para HMAC-SHA256 (SEC-06) — **NUNCA devolver en GET** |
| isConnected | BIT | — | `0` | Estado de la conexión |
| lastMessageAt | DATETIME2 | NULL | — | Timestamp del último webhook recibido con éxito — actualizado en `processIncomingWebhook` |
| lastError | NVARCHAR(500) | NULL | — | Mensaje del último error de envío tras agotar reintentos |
| createdAt | DATETIME2 | — | SYSUTCDATETIME() | Fecha de creación |
| updatedAt | DATETIME2 | — | SYSUTCDATETIME() | Última actualización |

---

### telegram_channels

Configuración del bot de Telegram por tenant.

| Columna | Tipo SQL | Constraints | Default | Descripción |
|---------|----------|-------------|---------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY | — | `'default'` o UUID por tenant |
| tenantId | NVARCHAR(50) | NOT NULL | `'default'` | Tenant owner |
| botToken | NVARCHAR(500) | NULL | — | ⚠️ Token de @BotFather — **NUNCA devolver en GET** |
| botUsername | NVARCHAR(100) | NULL | — | Username del bot (ej: `mi_bot`) |
| webhookUrl | NVARCHAR(500) | NULL | — | URL donde Telegram envía updates |
| secretToken | NVARCHAR(200) | NULL | — | Token validado en header `x-telegram-bot-api-secret-token` |
| isConnected | BIT | — | `0` | Estado de la conexión |
| lastMessageAt | DATETIME2 | NULL | — | Timestamp del último webhook recibido con éxito — actualizado en `processIncomingWebhook` |
| lastError | NVARCHAR(500) | NULL | — | Mensaje del último error de envío tras agotar reintentos |
| createdAt | DATETIME2 | — | SYSUTCDATETIME() | Fecha de creación |
| updatedAt | DATETIME2 | — | SYSUTCDATETIME() | Última actualización |

---

### contacts

CRM básico de contactos/clientes unificado por canal.

| Columna | Tipo SQL | Constraints | Default | Descripción |
|---------|----------|-------------|---------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY | — | UUID |
| tenantId | NVARCHAR(50) | NOT NULL, FK→tenants.id | `'default'` | Tenant owner |
| name | NVARCHAR(200) | NOT NULL | — | Nombre del contacto |
| email | NVARCHAR(100) | NULL | — | Email principal |
| phone | NVARCHAR(50) | NULL | — | Teléfono genérico |
| whatsappPhone | NVARCHAR(20) | NULL | — | Número WhatsApp (formato E.164: `573001234567`) |
| telegramId | NVARCHAR(50) | NULL | — | chatId de Telegram |
| webIdentifier | NVARCHAR(100) | NULL | — | Identificador para canal web |
| company | NVARCHAR(200) | NULL | — | Empresa u organización |
| notes | NVARCHAR(MAX) | NULL | — | Notas libres del agente |
| tags | NVARCHAR(MAX) | NULL | — | JSON array de tags: `["vip","colombia"]` |
| customFields | NVARCHAR(MAX) | NULL | — | JSON object de campos personalizados |
| lastInteractionAt | DATETIME2 | NULL | — | Última interacción registrada |
| status | NVARCHAR(50) | — | `'lead'` | `lead` \| `customer` \| `churned` \| `blocked` |
| channel | NVARCHAR(50) | NULL | — | Canal de origen: `whatsapp` \| `telegram` \| `web` |
| channelUserId | NVARCHAR(200) | NULL | — | ID del contacto en el canal (teléfono E.164, chatId, etc.) |
| createdAt | DATETIME2 | — | SYSUTCDATETIME() | Fecha de creación |
| updatedAt | DATETIME2 | — | SYSUTCDATETIME() | Última actualización |

**Constraints:**
- `FK_Contacts_Tenants`: tenantId → tenants.id
- `UQ_Contacts_ChannelIdentity`: UNIQUE INDEX filtrado en `(tenantId, channel, channelUserId) WHERE channel IS NOT NULL AND channelUserId IS NOT NULL` — evita duplicados por canal sin restringir registros sin canal

---

### notification_prefs

Preferencias de notificación por usuario. Creada con upsert — un registro por usuario.

| Columna | Tipo SQL | Constraints | Default | Descripción |
|---------|----------|-------------|---------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY | — | UUID |
| userId | NVARCHAR(50) | NOT NULL, FK→users.id | — | Usuario al que pertenecen las prefs |
| emailAlerts | BIT | NOT NULL | `1` | Alertas por email activadas |
| newConversation | BIT | NOT NULL | `1` | Notificación al recibir conversación nueva |
| messageReceived | BIT | NOT NULL | `1` | Notificación al recibir mensaje nuevo |
| agentAssigned | BIT | NOT NULL | `1` | Notificación al ser asignado a conversación |
| createdAt | DATETIME2 | — | SYSUTCDATETIME() | Fecha de creación |
| updatedAt | DATETIME2 | — | SYSUTCDATETIME() | Última actualización |

**Constraints:**
- `FK_NotificationPrefs_Users`: userId → users.id
- `UQ_NotificationPrefs_User`: UNIQUE(userId) — un registro por usuario

**Endpoint:** `GET /api/notifications/prefs` y `PUT /api/notifications/prefs`

---

### conversation_audit

Registro inmutable de cambios de estado en conversaciones. Permite auditar quién cambió qué y cuándo.

| Columna | Tipo SQL | Constraints | Default | Descripción |
|---------|----------|-------------|---------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY | — | UUID del registro de auditoría |
| conversationId | NVARCHAR(50) | NOT NULL, FK→conversations.id | — | Conversación auditada |
| userId | NVARCHAR(50) | NULL | — | Usuario que realizó la acción (NULL = sistema) |
| action | NVARCHAR(50) | NOT NULL | — | Tipo de acción: `status_changed` \| `assigned` \| `priority_changed` \| `closed` \| `reopened` |
| oldValue | NVARCHAR(200) | NULL | — | Valor anterior del campo cambiado |
| newValue | NVARCHAR(200) | NULL | — | Valor nuevo del campo cambiado |
| createdAt | DATETIME2 | — | SYSUTCDATETIME() | Timestamp del cambio |

**Constraint:** `FK_ConvAudit_Conversations`: conversationId → conversations.id

**Uso previsto:** Insertar un registro cada vez que `chatService.js` cambie el `status`, `assignedTo`, o `priority` de una conversación. Implementar escritura en Fase 2 cuando se agreguen los endpoints de gestión avanzada de conversaciones.

---

### roles

Conjuntos de permisos nombrados por tenant. Los roles con `isSystem = 1` son pre-definidos y no pueden eliminarse (owner, admin, agent, viewer).

| Columna | Tipo SQL | Constraints | Default | Descripción |
|---------|----------|-------------|---------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY | — | UUID del rol |
| tenantId | NVARCHAR(50) | NOT NULL, FK→tenants.id | — | Tenant owner |
| name | NVARCHAR(100) | NOT NULL | — | Nombre del rol: `owner` \| `admin` \| `agent` \| `viewer` |
| permissions | NVARCHAR(MAX) | NULL | — | JSON object de permisos granulares |
| isSystem | BIT | — | `0` | `1` = rol del sistema (no eliminable) |
| createdAt | DATETIME2 | — | SYSUTCDATETIME() | Fecha de creación |

**Constraints:**
- `FK_Roles_Tenants`: tenantId → tenants.id
- `UQ_Role_TenantName`: UNIQUE(tenantId, name)

---

### tenant_invitations

Invitaciones pendientes por email para unirse a un tenant. El `token` se envía en el link de invitación y es de un solo uso. Una vez aceptada, `acceptedAt` registra el timestamp.

| Columna | Tipo SQL | Constraints | Default | Descripción |
|---------|----------|-------------|---------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY | — | UUID de la invitación |
| tenantId | NVARCHAR(50) | NOT NULL, FK→tenants.id | — | Tenant que extiende la invitación |
| email | NVARCHAR(100) | NOT NULL | — | Email del invitado |
| role | NVARCHAR(50) | NOT NULL | `'agent'` | Rol que se asignará al aceptar |
| token | NVARCHAR(200) | NOT NULL UNIQUE | — | UUID de un solo uso enviado en el link |
| expiresAt | DATETIME2 | NOT NULL | — | Fecha de expiración del link |
| acceptedAt | DATETIME2 | NULL | — | Timestamp de aceptación (NULL = pendiente) |
| createdBy | NVARCHAR(50) | NULL | — | userId del miembro que invitó |
| createdAt | DATETIME2 | — | SYSUTCDATETIME() | Fecha de creación |

**Constraint:** `FK_TenantInvitations_Tenants`: tenantId → tenants.id

---

### api_tokens

Tokens de API para acceso machine-to-machine por tenant. Solo se almacena el hash del token (bcrypt) — el token raw se muestra una única vez al crearlo.

| Columna | Tipo SQL | Constraints | Default | Descripción |
|---------|----------|-------------|---------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY | — | UUID del token |
| tenantId | NVARCHAR(50) | NOT NULL, FK→tenants.id | — | Tenant owner |
| name | NVARCHAR(200) | NOT NULL | — | Nombre descriptivo del token |
| tokenHash | NVARCHAR(200) | NOT NULL | — | Hash bcrypt del token — **nunca devolver en GET** |
| lastUsedAt | DATETIME2 | NULL | — | Último uso del token |
| expiresAt | DATETIME2 | NULL | — | Expiración (NULL = no expira) |
| createdBy | NVARCHAR(50) | NULL | — | userId que creó el token |
| isActive | BIT | — | `1` | Estado del token |
| createdAt | DATETIME2 | — | SYSUTCDATETIME() | Fecha de creación |

**Constraints:**
- `FK_ApiTokens_Tenants`: tenantId → tenants.id
- `IX_ApiTokens_Tenant`: INDEX en (tenantId, isActive)

> **Nota de seguridad:** `tokenHash` aplica la misma política que `passwordHash` en users — nunca exponer en respuestas GET.

---

## Indexes

| Índice | Tabla | Columnas | Propósito |
|--------|-------|----------|-----------|
| IX_Conversations_Tenant | conversations | (tenantId, status, createdAt) | Acelerar filtrado por tenant y estado |
| IX_Messages_Tenant | messages | (tenantId, conversationId, createdAt) | Acelerar carga de mensajes por conversación |
| IX_ConvAudit_Conversation | conversation_audit | (conversationId, createdAt) | Acelerar consultas de historial por conversación |
| UQ_Contacts_ChannelIdentity | contacts | (tenantId, channel, channelUserId) WHERE NOT NULL | Evitar duplicados de contacto por canal dentro del mismo tenant |
| IX_ApiTokens_Tenant | api_tokens | (tenantId, isActive) | Acelerar lookup de tokens activos por tenant |

---

## SQL Type Conventions

Convención de tipos SQL del proyecto (no mezclar):

| Uso | Tipo SQL | Ejemplo de columna |
|-----|----------|-------------------|
| IDs y strings cortos | `NVARCHAR(50)` | id, tenantId, userId |
| Nombres y descripciones | `NVARCHAR(200)` | name, title |
| Tokens y URLs largas | `NVARCHAR(500)` | accessToken, webhookUrl |
| Textos ilimitados | `NVARCHAR(MAX)` | content, notes, metadata |
| Booleanos | `BIT` | isActive, isConnected |
| Fechas UTC | `DATETIME2` con `DEFAULT SYSUTCDATETIME()` | createdAt, updatedAt |
| Enteros | `INT` | maxAgents, maxConversations |

---

## Migration Strategy

Las migraciones son **idempotentes** — seguras de correr múltiples veces.

**Patrón para tabla nueva:**
```sql
IF NOT EXISTS (SELECT * FROM sys.objects 
               WHERE object_id = OBJECT_ID(N'[dbo].[nueva_tabla]') AND type = N'U')
BEGIN
  CREATE TABLE [dbo].[nueva_tabla] (
    id        NVARCHAR(50)  PRIMARY KEY,
    -- columnas...
    createdAt DATETIME2     DEFAULT SYSUTCDATETIME()
  )
END
```

**Patrón para columna nueva en tabla existente:**
```sql
IF NOT EXISTS (SELECT * FROM sys.columns 
               WHERE object_id = OBJECT_ID('dbo.tabla') AND name = 'nueva_columna')
  ALTER TABLE dbo.tabla ADD nueva_columna NVARCHAR(200) NULL
```

**Orden de ejecución en initDb.js** (respeta dependencias FK):
1. `tenants`
2. `users` + migraciones de columnas
3. `agents`
4. `tenant_members`
5. `conversations` + migraciones core + migraciones audit + migración `assignedToMember`
6. `messages` + migraciones core + migraciones media
7. `whatsapp_channels`
8. `telegram_channels`
9. Migración de `appSecret` en whatsapp_channels
10. Migración de `tenantId` en canales
11. Migración de `lastMessageAt` + `lastError` en ambos canales (Fase 2 — `migrateChannelStatusColumns`)
12. `contacts` + migraciones de canales + migraciones CRM + migración `channel`/`channelUserId` + índice `UQ_Contacts_ChannelIdentity`
13. `notification_prefs`
14. `conversation_audit` + índice `IX_ConvAudit_Conversation`
15. `roles` (FK → tenants)
16. `tenant_invitations` (FK → tenants)
17. `api_tokens` (FK → tenants) + índice `IX_ApiTokens_Tenant`

> **Regla:** Si agregas una tabla nueva, agrégala también al `initDb.js` y llámala en la función `initDb()` en el orden correcto.

---

## Sensitive Fields Policy

Los siguientes campos **nunca** se devuelven en respuestas de la API:

| Tabla | Columna | Razón |
|-------|---------|-------|
| users | passwordHash | Credencial de autenticación |
| whatsapp_channels | accessToken | Token de Meta con permisos amplios |
| whatsapp_channels | appSecret | Secret para verificar firma HMAC |
| telegram_channels | botToken | Token del bot con control total |
| api_tokens | tokenHash | Hash bcrypt del token de API — misma política que passwordHash |

---

## Planned Tables (Roadmap)

Tablas planeadas para fases futuras (no existen todavía en initDb.js):

| Tabla | Fase | Columnas principales |
|-------|------|---------------------|
| `workflows` | Fase 3 | id, name, trigger, conditions, actions, isActive, tenantId |
| `knowledge_base` | Fase 3 | id, title, content, embedding (VARBINARY), tenantId |
| `billing_plans` | Fase 5 | id, name, price, maxAgents, maxConversations, features |

> **Nota:** `roles`, `tenant_invitations` y `api_tokens` (antes en Fase 5) ya fueron creadas como parte del sprint de DB Fase 3 preparatorio (2026-06-01). `api_keys` fue renombrado a `api_tokens` con diseño actualizado.
