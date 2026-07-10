# CONNEX — Database Reference

> **Version:** 2.2  
> **Last updated:** 2026-06-29 — AUD-03/AUD-04: documentadas columnas `plan`, `wompiReference`, `wompiTransactionId` en `tenants`; conteo corregido a 42 tablas. Total: 42 tablas documentadas.  
> **Engine:** SQL Server (mssql 12.x) con fallback in-memory  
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
  - [ai_configs](#ai_configs)
  - [ai_interactions](#ai_interactions)
  - [workflows](#workflows)
  - [knowledge_base](#knowledge_base)
  - [billing_events](#billing_events)
  - [notifications](#notifications)
  - [ai_agents](#ai_agents)
  - [kb_documents](#kb_documents)
  - [document_chunks](#document_chunks)
  - [facebook_channels](#facebook_channels)
  - [contact_pipeline](#contact_pipeline)
  - [conversation_comments](#conversation_comments)
- [Columnas nuevas en tablas existentes (Sprint 6B-6E)](#columnas-nuevas-en-tablas-existentes-sprint-6b-6e)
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
- Conversaciones: UUID v4 puro (DEMO_CONVERSATION_ID constante estable)
- Mensajes: UUID v4 puro (generado con uuidv4())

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

── Fase 3 — IA y Automatización ────────────────────────────────────────────

┌─────────────────────────┐  ┌─────────────────────────────────────────────┐
│       ai_configs        │  │              ai_interactions                │
│─────────────────────────│  │─────────────────────────────────────────────│
│ id (PK)                 │  │ id (PK)                                     │
│ tenantId UNIQUE         │  │ tenantId                                    │
│ isEnabled BIT           │  │ conversationId (ref conversations.id)       │
│ provider                │  │ messageId NULL                              │
│ modelName               │  │ prompt NVARCHAR(MAX)                        │
│ systemPrompt            │  │ response NVARCHAR(MAX)                      │
│ autoReplyEnabled BIT    │  │ tokensUsed INT                              │
│ escalationEnabled BIT   │  │ modelUsed                                   │
│ escalationKeywords JSON │  │ latencyMs INT                               │
│ monthlyTokenLimit INT   │  │ wasEscalated BIT                            │
└─────────────────────────┘  └─────────────────────────────────────────────┘

┌─────────────────────────┐  ┌─────────────────────────────────────────────┐
│        workflows        │  │              knowledge_base                 │
│─────────────────────────│  │─────────────────────────────────────────────│
│ id (PK)                 │  │ id (PK)                                     │
│ tenantId                │  │ tenantId                                    │
│ name                    │  │ title NVARCHAR(200)                         │
│ triggerType             │  │ content NVARCHAR(MAX)                       │
│ triggerValue            │  │ embedding NVARCHAR(MAX) NULL (Fase 4)       │
│ actionType              │  │ category NULL                               │
│ actionValue             │  │ isActive BIT                                │
│ isActive BIT            │  └─────────────────────────────────────────────┘
└─────────────────────────┘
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

**Columnas de billing (Fase 5 — agregadas por `migrateTenantLimits()` en `initDb.js`):**

| Columna | Tipo | Default | Descripción |
|---------|------|---------|-------------|
| maxMessagesPerMonth | INT | 10000 | Límite mensual de mensajes por plan |
| maxKnowledgeBaseItems | INT | 100 | Límite de artículos KB por plan |
| currentMonthMessages | INT | 0 | Contador acumulado del ciclo activo |
| billingCycleResetAt | DATETIME2 | NULL | Fecha UTC del próximo reset del contador |
| subscriptionPlan | NVARCHAR(50) | 'free' | Plan activo: free / pro / enterprise |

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
| lastName | NVARCHAR(200) | NULL | — | Apellido (CRM 360°) |
| jobTitle | NVARCHAR(200) | NULL | — | Cargo o título profesional |
| industry | NVARCHAR(100) | NULL | — | Industria o sector |
| address | NVARCHAR(500) | NULL | — | Dirección física |
| city | NVARCHAR(100) | NULL | — | Ciudad |
| country | NVARCHAR(100) | NULL | `'Colombia'` | País |
| leadScore | INT | NULL | — | Puntuación de calificación del lead (0–100) |
| customerValue | INT | NULL | — | Valor estimado del cliente |
| sourceChannel | NVARCHAR(50) | NULL | — | Canal por el que llegó el contacto originalmente |
| primaryContactId | NVARCHAR(50) | NULL | — | FK lógica al contacto principal en caso de merge |
| mergedAt | DATETIME2 | NULL | — | Fecha en que fue fusionado con otro contacto |
| mergedBy | NVARCHAR(50) | NULL | — | userId que ejecutó el merge |
| deletedAt | DATETIME2 | NULL | — | Soft-delete: si no es NULL el contacto está archivado |
| createdAt | DATETIME2 | — | SYSUTCDATETIME() | Fecha de creación |
| updatedAt | DATETIME2 | — | SYSUTCDATETIME() | Última actualización |

**Constraints:**
- `FK_Contacts_Tenants`: tenantId → tenants.id
- `UQ_Contacts_ChannelIdentity`: UNIQUE INDEX filtrado en `(tenantId, channel, channelUserId) WHERE channel IS NOT NULL AND channelUserId IS NOT NULL` — evita duplicados por canal sin restringir registros sin canal
- `IX_Contacts_Tenant_Status_Created`: INDEX en `(tenantId, status, createdAt) WHERE deletedAt IS NULL` — acelera búsquedas paginadas excluyendo contactos archivados
- `IX_Conversations_Contact`: INDEX en `conversations(tenantId, primaryContactId, createdAt) WHERE primaryContactId IS NOT NULL` — acelera historial 360° de conversaciones por contacto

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

### ai_configs

Configuración del módulo de IA por tenant. Un registro por tenant (garantizado por `UQ_AiConfigs_Tenant`). Controla qué features de IA están activas y con qué parámetros.

| Columna | Tipo SQL | Constraints | Default | Descripción |
|---------|----------|-------------|---------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY | — | UUID del registro |
| tenantId | NVARCHAR(50) | NOT NULL, UNIQUE | `'default'` | Tenant al que pertenece esta config |
| isEnabled | BIT | NOT NULL | `0` | Activa o desactiva todo el módulo IA |
| provider | NVARCHAR(50) | NOT NULL | `'claude'` | Proveedor de IA: `claude` |
| modelName | NVARCHAR(100) | NOT NULL | `'claude-sonnet-4-6'` | Modelo a usar (override de `AI_DEFAULT_MODEL`) |
| systemPrompt | NVARCHAR(MAX) | NULL | — | System prompt del tenant para el LLM |
| autoReplyEnabled | BIT | NOT NULL | `0` | Activa respuestas automáticas del LLM |
| escalationEnabled | BIT | NOT NULL | `1` | Activa escalado a agente humano por keywords o sentimiento |
| escalationKeywords | NVARCHAR(MAX) | NULL | — | JSON array: `["urgente","cancelar","queja"]` |
| monthlyTokenLimit | INT | NOT NULL | `100000` | Límite mensual de tokens de output; alerta al 80%, silencia al 100% |
| customApiKey | NVARCHAR(500) | NULL | — | API key del tenant cifrada con AES-256-CBC (BYOK). Formato: `iv_hex:ciphertext_hex`. Nunca se devuelve en GET — solo se expone `hasCustomKey: boolean`. Requiere `ENCRYPTION_KEY` en `.env`. |
| createdAt | DATETIME2 | NOT NULL | SYSUTCDATETIME() | Fecha de creación |
| updatedAt | DATETIME2 | NOT NULL | SYSUTCDATETIME() | Última actualización |

**Constraints:**
- `UQ_AiConfigs_Tenant`: UNIQUE(tenantId) — exactamente un registro por tenant

**Migración:** `migrateAiConfigsCustomApiKey(pool)` en `initDb.js` agrega la columna con `IF NOT EXISTS` (zero-downtime). Se ejecuta automáticamente en cada arranque del servidor.

**Fallback in-memory:** `DEFAULT_AI_CONFIG` en `aiService.js` con `isEnabled: false` y `customApiKey: null` — garantiza que sin DB el módulo IA está inactivo.

**Endpoints:** `GET /api/ai/config` · `PUT /api/ai/config`

---

### ai_interactions

Log de auditoría de cada llamada al LLM. Usado por `GET /api/ai/usage` para calcular tokens consumidos en el mes corriente. También registra interacciones escaladas para análisis posterior.

| Columna | Tipo SQL | Constraints | Default | Descripción |
|---------|----------|-------------|---------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY | — | UUID del registro |
| tenantId | NVARCHAR(50) | NOT NULL | `'default'` | Tenant que consumió tokens |
| conversationId | NVARCHAR(50) | NOT NULL | — | Conversación en contexto |
| messageId | NVARCHAR(50) | NULL | — | Mensaje del cliente que disparó la respuesta (NULL si es escalado) |
| prompt | NVARCHAR(MAX) | NOT NULL | — | Prompt completo enviado al LLM (historial + KB context + query) |
| response | NVARCHAR(MAX) | NULL | — | Respuesta del LLM; NULL si fue escalado sin responder |
| tokensUsed | INT | NOT NULL | `0` | Tokens de input + output consumidos en esta llamada |
| modelUsed | NVARCHAR(100) | NOT NULL | — | Modelo real usado (ej: `claude-sonnet-4-6`) |
| latencyMs | INT | NOT NULL | `0` | Latencia de la llamada a la API en milisegundos |
| wasEscalated | BIT | NOT NULL | `0` | `1` si la conversación fue escalada a agente humano |
| createdAt | DATETIME2 | NOT NULL | SYSUTCDATETIME() | Timestamp de la interacción |

**Indexes:**
- `IX_AiInteractions_Tenant`: (tenantId, createdAt) — acelera `SUM(tokensUsed)` del mes
- `IX_AiInteractions_Conversation`: (conversationId) — acelera consultas por conversación

**Endpoint:** `GET /api/ai/usage`

---

### workflows

Reglas de automatización evaluadas en cada mensaje entrante. Prioridad absoluta sobre respuestas de IA. Máximo 20 activos por tenant (validado en `workflowsService.js`).

| Columna | Tipo SQL | Constraints | Default | Descripción |
|---------|----------|-------------|---------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY | — | UUID del workflow |
| tenantId | NVARCHAR(50) | NOT NULL | `'default'` | Tenant owner |
| name | NVARCHAR(200) | NOT NULL | — | Nombre descriptivo del workflow |
| triggerType | NVARCHAR(50) | NOT NULL | — | `keyword` \| `channel` \| `all` |
| triggerValue | NVARCHAR(MAX) | NULL | — | Para `keyword`: texto a buscar; para `channel`: `whatsapp`\|`telegram`; para `all`: NULL |
| actionType | NVARCHAR(50) | NOT NULL | — | `auto_reply` \| `assign` \| `tag` |
| actionValue | NVARCHAR(MAX) | NULL | — | Para `auto_reply`: texto; para `assign`: memberId; para `tag`: nombre del tag |
| isActive | BIT | NOT NULL | `1` | Solo los activos se evalúan (caché TTL 60s en el service) |
| createdAt | DATETIME2 | NOT NULL | SYSUTCDATETIME() | Fecha de creación |
| updatedAt | DATETIME2 | NOT NULL | SYSUTCDATETIME() | Última actualización |

**Constraint:** `IX_Workflows_Tenant`: INDEX en (tenantId, isActive) — acelera carga de workflows activos del tenant

**Endpoints:** `GET /api/workflows` · `POST /api/workflows` · `PUT /api/workflows/:id` · `DELETE /api/workflows/:id` · `PATCH /api/workflows/:id/toggle`

---

### knowledge_base

Artículos de conocimiento por tenant usados como contexto RAG en las respuestas del LLM. En Fase 3 la búsqueda es LIKE sobre `title` y `content`. En Fase 4 se activarán embeddings reales.

| Columna | Tipo SQL | Constraints | Default | Descripción |
|---------|----------|-------------|---------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY | — | UUID del artículo |
| tenantId | NVARCHAR(50) | NOT NULL | `'default'` | Tenant owner |
| title | NVARCHAR(200) | NOT NULL | — | Título del artículo (también buscable) |
| content | NVARCHAR(MAX) | NOT NULL | — | Contenido completo del artículo |
| embedding | NVARCHAR(MAX) | NULL | — | JSON array de floats para búsqueda semántica (NULL hasta Fase 4) |
| category | NVARCHAR(100) | NULL | — | Categoría opcional para filtrado (ej: `precios`, `soporte`) |
| isActive | BIT | NOT NULL | `1` | Solo los activos se incluyen en búsquedas |
| createdAt | DATETIME2 | NOT NULL | SYSUTCDATETIME() | Fecha de creación |
| updatedAt | DATETIME2 | NOT NULL | SYSUTCDATETIME() | Última actualización |

**Constraint:** `IX_KnowledgeBase_Tenant`: INDEX en (tenantId, isActive) — acelera búsquedas del tenant

**Endpoints:** `GET /api/knowledge-base` · `POST /api/knowledge-base` · `PUT /api/knowledge-base/:id` · `DELETE /api/knowledge-base/:id` · `GET /api/knowledge-base/search?q=`

---

### tags

Etiquetas de colores creadas por tenant para clasificar conversaciones. Los valores se almacenan en `conversation_tags` (tabla N:M separada).

| Columna | Tipo SQL | Constraints | Default | Descripción |
|---------|----------|-------------|---------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY | — | UUID |
| tenantId | NVARCHAR(50) | NOT NULL, FK→tenants.id | `'default'` | Tenant owner |
| name | NVARCHAR(100) | NOT NULL | — | Nombre de la etiqueta (ej: `urgente`, `vip`) |
| color | NVARCHAR(20) | NOT NULL | `'#6B7280'` | Hex color para renderizado en UI |
| createdAt | DATETIME2 | NOT NULL | SYSUTCDATETIME() | Fecha de creación |
| updatedAt | DATETIME2 | NOT NULL | SYSUTCDATETIME() | Última actualización |

**Constraints:**
- `FK_Tags_Tenants`: tenantId → tenants.id
- `IX_Tags_Tenant`: INDEX en `(tenantId)`

**Endpoints:** `GET /api/tags` · `POST /api/tags` · `PUT /api/tags/:id` · `DELETE /api/tags/:id`

---

### conversation_tags

Relación N:M entre conversaciones y etiquetas. El índice UNIQUE previene duplicados de `(conversationId, tagId)` dentro del mismo tenant.

| Columna | Tipo SQL | Constraints | Default | Descripción |
|---------|----------|-------------|---------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY | — | UUID |
| conversationId | NVARCHAR(50) | NOT NULL, FK→conversations.id | — | Conversación etiquetada |
| tagId | NVARCHAR(50) | NOT NULL, FK→tags.id | — | Etiqueta aplicada |
| tenantId | NVARCHAR(50) | NOT NULL | `'default'` | Tenant owner (desnormalizado para queries rápidas) |
| createdAt | DATETIME2 | NOT NULL | SYSUTCDATETIME() | Fecha en que se aplicó la etiqueta |

**Constraints:**
- `FK_ConvTags_Conversations`: conversationId → conversations.id
- `FK_ConvTags_Tags`: tagId → tags.id
- `UQ_ConvTags`: UNIQUE en `(conversationId, tagId)` — previene duplicados

---

### pqr_tickets

Peticiones, Quejas y Reclamos — obligatorio para empresas de servicios en Colombia. El campo `radicado` es el número de referencia único legible enviado al cliente. `slaBreached` es un flag desnormalizado actualizado por un job de background cuando `slaDeadline` vence.

| Columna | Tipo SQL | Constraints | Default | Descripción |
|---------|----------|-------------|---------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY | — | UUID |
| radicado | NVARCHAR(30) | NOT NULL, UNIQUE | — | Número de radicado legible (ej: `PQR-20260601-001`) |
| tenantId | NVARCHAR(50) | NOT NULL | `'default'` | Tenant owner |
| contactId | NVARCHAR(50) | NULL | — | Contacto que generó el PQR (FK lógica a contacts.id) |
| type | NVARCHAR(20) | NOT NULL | — | `'peticion'` \| `'queja'` \| `'reclamo'` |
| subject | NVARCHAR(500) | NOT NULL | — | Asunto del PQR |
| description | NVARCHAR(MAX) | NOT NULL | — | Descripción completa del caso |
| status | NVARCHAR(30) | NOT NULL | `'recibido'` | `recibido` \| `en_proceso` \| `resuelto` \| `cerrado` |
| priority | NVARCHAR(20) | NOT NULL | `'media'` | `baja` \| `media` \| `alta` \| `critica` |
| channel | NVARCHAR(50) | NULL | — | Canal de origen: `whatsapp` \| `telegram` \| `web` |
| assignedTo | NVARCHAR(50) | NULL | — | memberId del agente asignado |
| resolvedAt | DATETIME2 | NULL | — | Fecha de resolución |
| closedAt | DATETIME2 | NULL | — | Fecha de cierre |
| slaDeadline | DATETIME2 | NOT NULL | — | Fecha límite SLA |
| slaBreached | BIT | NOT NULL | `0` | `1` si el SLA fue incumplido |
| resolution | NVARCHAR(MAX) | NULL | — | Texto de resolución / respuesta al cliente |
| createdAt | DATETIME2 | NOT NULL | SYSUTCDATETIME() | Fecha de creación |
| updatedAt | DATETIME2 | NOT NULL | SYSUTCDATETIME() | Última actualización |

**Constraints:**
- `IX_PqrTickets_Tenant_Status`: INDEX en `(tenantId, status, createdAt)`

**Endpoints:** `GET /api/pqr` · `POST /api/pqr` · `GET /api/pqr/:id` · `PATCH /api/pqr/:id` · `DELETE /api/pqr/:id`

---

### agent_capacity

Disponibilidad operacional por miembro del tenant (relación 1:1 con `tenant_members`). Separada de `tenant_members` para evitar actualizar la tabla de membresías con datos de alta frecuencia operacional. `currentStatus` es calculado automáticamente por el motor de asignación.

| Columna | Tipo SQL | Constraints | Default | Descripción |
|---------|----------|-------------|---------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY | — | UUID |
| memberId | NVARCHAR(50) | NOT NULL, FK→tenant_members.id | — | Miembro del tenant (1:1) |
| tenantId | NVARCHAR(50) | NOT NULL, FK→tenants.id | — | Tenant owner |
| currentStatus | NVARCHAR(20) | NOT NULL | `'offline'` | `online` \| `busy` \| `offline` |
| activeConversations | INT | NOT NULL | `0` | Conversaciones activas actualmente asignadas |
| maxConcurrentConversations | INT | NULL | — | Límite individual; si NULL usa el default del tenant |
| avgResponseTimeSeconds | INT | NULL | — | Promedio de tiempo de respuesta (calculado por el motor) |
| lastAssignedAt | DATETIME2 | NULL | — | Timestamp de la última asignación recibida |
| lastStatusChangeAt | DATETIME2 | NULL | SYSUTCDATETIME() | Último cambio de estado |
| createdAt | DATETIME2 | NOT NULL | SYSUTCDATETIME() | Fecha de creación |
| updatedAt | DATETIME2 | NOT NULL | SYSUTCDATETIME() | Última actualización |

**Constraints:**
- `FK_AgentCapacity_TenantMembers`: memberId → tenant_members.id
- `FK_AgentCapacity_Tenants`: tenantId → tenants.id
- `UQ_AgentCapacity_Member`: UNIQUE en `(memberId)` — garantiza 1:1 con tenant_members
- `IX_AgentCapacity_Tenant_Status_Load`: INDEX en `(tenantId, currentStatus, activeConversations, lastAssignedAt)` — usado por el motor de asignación automática

---

### tenant_assignment_config

Un registro por tenant que configura cómo se distribuyen las conversaciones a los agentes. Soporta modo manual y automático, configuración de overflow, mensajes fuera de horario y SLA. Se inserta un registro seed para el tenant `'default'` al inicializar la DB.

| Columna | Tipo SQL | Constraints | Default | Descripción |
|---------|----------|-------------|---------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY | — | UUID |
| tenantId | NVARCHAR(50) | NOT NULL, UNIQUE, FK→tenants.id | — | Tenant (1:1) |
| assignmentMode | NVARCHAR(20) | NOT NULL | `'manual'` | `'manual'` \| `'automatic'` |
| defaultMaxConcurrent | INT | NOT NULL | `10` | Conversaciones simultáneas máximas por agente (default del tenant) |
| maxQueueSize | INT | NOT NULL | `50` | Máximo de conversaciones en cola de espera |
| queueTimeoutMinutes | INT | NOT NULL | `60` | Minutos antes de marcar la cola como expirada |
| overflowMessage | NVARCHAR(500) | NULL | — | Mensaje automático cuando la cola está llena |
| afterHoursMessage | NVARCHAR(500) | NULL | — | Mensaje fuera de horario de atención |
| queueTimeoutMessage | NVARCHAR(500) | NULL | — | Mensaje cuando una conversación expira en cola |
| businessHours | NVARCHAR(MAX) | NULL | — | JSON con horario de atención por día de semana |
| timezone | NVARCHAR(100) | NOT NULL | `'America/Bogota'` | Zona horaria para evaluar `businessHours` |
| createdAt | DATETIME2 | NOT NULL | SYSUTCDATETIME() | Fecha de creación |
| updatedAt | DATETIME2 | NOT NULL | SYSUTCDATETIME() | Última actualización |

**Constraints:**
- `FK_TenantAssignmentConfig_Tenants`: tenantId → tenants.id

**Endpoints:** `GET /api/tenants/assignment-config` · `PATCH /api/tenants/assignment-config`

---

### contact_channels

Identidades multi-canal de un contacto. Un mismo contacto puede tener identidades en WhatsApp, Telegram y web. El índice UNIQUE filtrado previene que la misma `(canal, channelUserId)` pertenezca a dos contactos distintos dentro del mismo tenant.

| Columna | Tipo SQL | Constraints | Default | Descripción |
|---------|----------|-------------|---------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY | — | UUID |
| contactId | NVARCHAR(50) | NOT NULL, FK→contacts.id | — | Contacto al que pertenece esta identidad |
| tenantId | NVARCHAR(50) | NOT NULL, FK→tenants.id | — | Tenant owner |
| channel | NVARCHAR(50) | NOT NULL | — | `'whatsapp'` \| `'telegram'` \| `'web'` |
| channelUserId | NVARCHAR(200) | NOT NULL | — | ID del usuario en el canal (E.164 para WhatsApp, chatId para Telegram) |
| channelUserName | NVARCHAR(200) | NULL | — | Nombre o alias del usuario en el canal |
| isPrimary | BIT | NOT NULL | `0` | `1` si es la identidad principal del contacto en ese canal |
| isActive | BIT | NOT NULL | `1` | `0` si el canal fue desvinculado |
| firstContactAt | DATETIME2 | NULL | — | Primera vez que se recibió un mensaje por este canal |
| lastContactAt | DATETIME2 | NULL | — | Último mensaje recibido por este canal |
| createdAt | DATETIME2 | NOT NULL | SYSUTCDATETIME() | Fecha de creación |
| updatedAt | DATETIME2 | NOT NULL | SYSUTCDATETIME() | Última actualización |

**Constraints:**
- `FK_ContactChannels_Contacts`: contactId → contacts.id
- `FK_ContactChannels_Tenants`: tenantId → tenants.id
- `UQ_ContactChannels_TenantChannelUser`: UNIQUE INDEX filtrado en `(tenantId, channel, channelUserId) WHERE isActive = 1`
- `IX_ContactChannels_Contact`: INDEX en `(contactId, isActive)`

---

### contact_custom_field_definitions

Esquema de campos dinámicos del CRM por tenant. Los valores reales se guardan como JSON en `contacts.customFields`. Permite que cada empresa defina sus propios campos sin cambiar el schema.

| Columna | Tipo SQL | Constraints | Default | Descripción |
|---------|----------|-------------|---------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY | — | UUID |
| tenantId | NVARCHAR(50) | NOT NULL, FK→tenants.id | — | Tenant owner |
| fieldKey | NVARCHAR(100) | NOT NULL | — | Clave del campo en `contacts.customFields` (ej: `rut`, `segmento`) |
| label | NVARCHAR(200) | NOT NULL | — | Etiqueta visible al agente en la UI |
| fieldType | NVARCHAR(50) | NOT NULL | `'text'` | `'text'` \| `'number'` \| `'date'` \| `'select'` \| `'boolean'` |
| options | NVARCHAR(MAX) | NULL | — | JSON array de opciones para `fieldType = 'select'` |
| isRequired | BIT | NOT NULL | `0` | `1` si el campo es obligatorio al crear/editar un contacto |
| displayOrder | INT | NOT NULL | `0` | Orden de aparición en la UI |
| isActive | BIT | NOT NULL | `1` | `0` si el campo fue archivado (no se muestra en UI) |
| createdAt | DATETIME2 | NOT NULL | SYSUTCDATETIME() | Fecha de creación |
| updatedAt | DATETIME2 | NOT NULL | SYSUTCDATETIME() | Última actualización |

**Constraints:**
- `FK_ContactCustomFieldDefs_Tenants`: tenantId → tenants.id
- `UQ_ContactCustomField_TenantKey`: UNIQUE en `(tenantId, fieldKey)` — evita claves duplicadas por tenant

---

### pqr_notes

Notas internas de agentes sobre un ticket PQR. Se eliminan en cascada cuando se borra el ticket padre. `isInternal = 1` indica que la nota no se muestra al ciudadano.

| Columna | Tipo SQL | Constraints | Default | Descripcion |
|---------|----------|-------------|---------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY NOT NULL | — | UUID de la nota |
| ticketId | NVARCHAR(50) | NOT NULL, FK→pqr_tickets.id ON DELETE CASCADE | — | Ticket al que pertenece la nota |
| tenantId | NVARCHAR(50) | NOT NULL | — | Tenant owner |
| authorId | NVARCHAR(50) | NOT NULL | — | userId del agente que escribio la nota |
| authorName | NVARCHAR(200) | NOT NULL | — | Nombre del agente al momento de escribir (desnormalizado) |
| content | NVARCHAR(MAX) | NOT NULL | — | Contenido de la nota |
| isInternal | BIT | NOT NULL | `1` | `1` = nota interna (solo agentes); `0` = nota visible al cliente |
| createdAt | DATETIME2 | NOT NULL | SYSUTCDATETIME() | Fecha de creacion |

**Constraints:**
- `FK_PqrNotes_Ticket`: ticketId → pqr_tickets.id ON DELETE CASCADE
- `IX_PqrNotes_Ticket`: INDEX en `(ticketId, createdAt)` — carga todas las notas de un ticket ordenadas cronologicamente

**Endpoints:** `GET /api/pqr/:id/notes` · `POST /api/pqr/:id/notes`

---

### notifications

Notificaciones individuales mostradas en el icono de campana del header. Distinta de `notification_prefs` (toggles booleanos por usuario). Una notificacion por evento; se marcan como leidas individualmente o en bloque.

| Columna | Tipo SQL | Constraints | Default | Descripcion |
|---------|----------|-------------|---------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY NOT NULL | — | UUID de la notificacion |
| tenantId | NVARCHAR(50) | NOT NULL, FK→tenants.id | — | Tenant owner |
| userId | NVARCHAR(50) | NOT NULL, FK→users.id | — | Usuario destinatario |
| type | NVARCHAR(50) | NOT NULL | — | Tipo de evento: `new_conversation`, `message_received`, `agent_assigned`, etc. |
| title | NVARCHAR(200) | NOT NULL | — | Titulo breve de la notificacion |
| body | NVARCHAR(500) | NOT NULL | — | Texto descriptivo del evento |
| isRead | BIT | NOT NULL | `0` | `0` = no leida; `1` = leida |
| metadata | NVARCHAR(MAX) | NULL | — | JSON con datos extra del evento (conversationId, ticketId, etc.) |
| createdAt | DATETIME2 | NOT NULL | SYSUTCDATETIME() | Timestamp del evento |

**Constraints:**
- `FK_Notifications_Tenants`: tenantId → tenants.id
- `FK_Notifications_Users`: userId → users.id
- `IX_Notifications_User_Read`: INDEX en `(userId, isRead, createdAt DESC)` — carga rapida del badge de no leidas y la lista del dropdown
- `IX_Notifications_Tenant`: INDEX en `(tenantId, createdAt DESC)` — consultas administrativas por tenant

**Nota:** Las columnas `resourceId` y `resourceType` NO existen en el schema actual de `initDb.js`. El campo `metadata` (NVARCHAR MAX, JSON) cumple esa funcion almacenando datos del recurso relacionado.

**Endpoints:** `GET /api/notifications` · `PATCH /api/notifications/:id/read` · `PATCH /api/notifications/read-all`

---

### ai_agents

Agentes IA configurables por tenant. Cada agente tiene su propio systemPrompt y puede activarse/desactivarse sin borrar la configuración.

| Columna | Tipo SQL | Constraints | Default | Descripción |
|---------|----------|-------------|---------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY NOT NULL | — | UUID generado con uuidv4() |
| tenantId | NVARCHAR(50) | NOT NULL, FK→tenants.id | — | Tenant owner |
| name | NVARCHAR(100) | NOT NULL | — | Nombre del agente IA |
| systemPrompt | NVARCHAR(MAX) | NOT NULL | — | Prompt del sistema que guía el comportamiento del agente |
| isActive | BIT | NOT NULL | `1` | 1 = activo; 0 = desactivado |
| createdAt | DATETIME2 | NOT NULL | SYSUTCDATETIME() | Timestamp de creación |

**Relaciones:**
- `ai_agents.tenantId` → `tenants.id`

**Endpoints:** `GET /api/kb/agents` · `POST /api/kb/agents` · `PUT /api/kb/agents/:id` · `DELETE /api/kb/agents/:id`

---

### kb_documents

Documentos de la Knowledge Base entrenada por el tenant (Fase 6B). Se diferencia de `knowledge_base` (artículos manuales de Fase 3) en que estos documentos se fragmentan automáticamente en chunks para RAG semántico y son gestionados por el pipeline de IA.

| Columna | Tipo SQL | Constraints | Default | Descripción |
|---------|----------|-------------|---------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY NOT NULL | — | UUID generado con uuidv4() |
| tenantId | NVARCHAR(50) | NOT NULL, FK→tenants.id | — | Tenant owner |
| title | NVARCHAR(200) | NOT NULL | — | Título del documento |
| sourceType | NVARCHAR(20) | NOT NULL | — | Origen: `text` / `url` / `pdf` |
| sourceUrl | NVARCHAR(500) | NULL | — | URL de origen si sourceType es `url` |
| content | NVARCHAR(MAX) | NOT NULL | — | Contenido completo del documento |
| createdAt | DATETIME2 | NOT NULL | SYSUTCDATETIME() | Timestamp de creación |

**Relaciones:**
- `kb_documents.tenantId` → `tenants.id`
- `kb_documents.id` ← `document_chunks.documentId` (ON DELETE CASCADE)

**Endpoints:** `GET /api/kb/documents` · `POST /api/kb/documents` · `DELETE /api/kb/documents/:id`

---

### document_chunks

Fragmentos de `kb_documents` generados automáticamente al crear un documento. Son la unidad mínima de búsqueda semántica para RAG.

| Columna | Tipo SQL | Constraints | Default | Descripción |
|---------|----------|-------------|---------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY NOT NULL | — | UUID generado con uuidv4() |
| documentId | NVARCHAR(50) | NOT NULL, FK→kb_documents.id | — | Documento origen |
| tenantId | NVARCHAR(50) | NOT NULL, FK→tenants.id | — | Tenant owner (denormalizado para consultas rápidas sin JOIN) |
| chunkIndex | INT | NOT NULL | — | Posición del chunk dentro del documento (base 0) |
| content | NVARCHAR(MAX) | NOT NULL | — | Texto del fragmento |
| createdAt | DATETIME2 | NOT NULL | SYSUTCDATETIME() | Timestamp de creación |

**Relaciones:**
- `document_chunks.documentId` → `kb_documents.id` (ON DELETE CASCADE — al eliminar el documento se eliminan todos sus chunks)
- `document_chunks.tenantId` → `tenants.id`

**Nota:** Los chunks son de solo lectura desde la API. Se crean y eliminan exclusivamente vía `knowledgeBaseDocumentService.js`.

---

### facebook_channels

Configuración del canal Facebook Messenger por tenant. Sigue el mismo patrón de seguridad que `whatsapp_channels` e `instagram_channels`.

| Columna | Tipo SQL | Constraints | Default | Descripción |
|---------|----------|-------------|---------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY NOT NULL | — | UUID generado con uuidv4() |
| tenantId | NVARCHAR(50) | NOT NULL, FK→tenants.id | — | Tenant owner |
| pageId | NVARCHAR(100) | NULL | — | ID de la Página de Facebook |
| pageAccessToken | NVARCHAR(500) | NULL | — | Token de acceso a la Página — **NUNCA en GET** |
| appSecret | NVARCHAR(200) | NULL | — | App Secret de Meta — usado para verificar firma HMAC-SHA256 — **NUNCA en GET** |
| verifyToken | NVARCHAR(200) | NULL | — | Token de verificación del webhook — **NUNCA en GET** |
| isConnected | BIT | NOT NULL | `0` | 1 = canal activo con credenciales reales |
| lastMessageAt | DATETIME2 | NULL | — | Timestamp del último mensaje procesado |
| lastError | NVARCHAR(500) | NULL | — | Último error registrado en el canal |
| createdAt | DATETIME2 | NOT NULL | SYSUTCDATETIME() | Timestamp de creación |

**Relaciones:**
- `facebook_channels.tenantId` → `tenants.id`

**Notas de seguridad:** `pageAccessToken`, `appSecret` y `verifyToken` NUNCA se devuelven en respuestas GET. La firma HMAC-SHA256 del header `x-hub-signature-256` se verifica con `appSecret` en `facebookController.receiveWebhook`.

**Endpoints:** `GET /api/facebook/webhook` · `POST /api/facebook/webhook` · `GET /api/facebook/config` · `PUT /api/facebook/config` · `POST /api/facebook/send`

---

### contact_pipeline

Asociación entre un contacto y una etapa del pipeline CRM. UNIQUE(tenantId, contactId) garantiza que un contacto solo puede estar en una etapa a la vez por tenant.

| Columna | Tipo SQL | Constraints | Default | Descripción |
|---------|----------|-------------|---------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY NOT NULL | — | UUID generado con uuidv4() |
| tenantId | NVARCHAR(50) | NOT NULL, FK→tenants.id | — | Tenant owner |
| contactId | NVARCHAR(50) | NOT NULL, FK→contacts.id | — | Contacto en el pipeline |
| stageId | NVARCHAR(50) | NOT NULL, FK→pipeline_stages.id | — | Etapa actual |
| notes | NVARCHAR(MAX) | NULL | — | Notas del agente sobre el contacto en esta etapa |
| movedAt | DATETIME2 | NOT NULL | SYSUTCDATETIME() | Timestamp del último movimiento de etapa |
| createdAt | DATETIME2 | NOT NULL | SYSUTCDATETIME() | Timestamp de entrada al pipeline |

**Constraints:**
- `UQ_ContactPipeline_TenantContact`: UNIQUE(tenantId, contactId) — un contacto por etapa

**Relaciones:**
- `contact_pipeline.tenantId` → `tenants.id`
- `contact_pipeline.contactId` → `contacts.id`
- `contact_pipeline.stageId` → `pipeline_stages.id`

---

### conversation_comments

Notas internas de agentes sobre conversaciones. Visibles solo para el equipo de agentes — no se envían al cliente. Soporta menciones de otros agentes por userId.

| Columna | Tipo SQL | Constraints | Default | Descripción |
|---------|----------|-------------|---------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY NOT NULL | — | UUID generado con uuidv4() |
| tenantId | NVARCHAR(50) | NOT NULL, FK→tenants.id | — | Tenant owner |
| conversationId | NVARCHAR(50) | NOT NULL, FK→conversations.id | — | Conversación a la que pertenece la nota |
| authorId | NVARCHAR(50) | NOT NULL, FK→users.id | — | Agente que creó la nota |
| content | NVARCHAR(MAX) | NOT NULL | — | Texto de la nota (máx 5000 chars validados en schema de ruta) |
| mentions | NVARCHAR(MAX) | NULL | — | JSON array de userId de agentes mencionados |
| createdAt | DATETIME2 | NOT NULL | SYSUTCDATETIME() | Timestamp de creación |

**Relaciones:**
- `conversation_comments.tenantId` → `tenants.id` (FK implementada — `FK_ConvComments_Tenants`)
- `conversation_comments.conversationId` → `conversations.id` (FK lógica, no implementada — backfill risk en producción con filas existentes)
- `conversation_comments.authorId` → `users.id` (FK lógica, no implementada — backfill risk en producción con filas existentes)

**Endpoints:** `GET /api/chat/conversations/:id/comments` · `POST /api/chat/conversations/:id/comments` · `DELETE /api/chat/conversations/:id/comments/:commentId`

---

## Columnas nuevas en tablas existentes (Sprint 6B-6E)

### conversations.aiSummary

| Columna | Tipo SQL | Constraints | Default | Descripción |
|---------|----------|-------------|---------|-------------|
| aiSummary | NVARCHAR(MAX) | NULL | — | Resumen IA generado por `conversationSummaryService.js` al cerrar la conversación. Fire-and-forget: si falla, no afecta el flujo de cierre. |

**Endpoint:** `GET /api/chat/conversations/:id/summary`

### tenants — columnas de billing

| Columna | Tipo SQL | Constraints | Default | Descripción |
|---------|----------|-------------|---------|-------------|
| stripeCustomerId | NVARCHAR(100) | NULL | — | Customer ID en Stripe — se asigna al crear el primer checkout session |
| stripeSubscriptionId | NVARCHAR(100) | NULL | — | Subscription ID de Stripe activa |
| trialEndsAt | DATETIME2 | NULL | — | Fecha/hora de fin del período de prueba gratuito |
| plan | NVARCHAR(50) | NULL | `'trial'` | Plan activo del tenant: `trial`, `starter`, `pro`, `enterprise` |
| wompiReference | NVARCHAR(200) | NULL | — | Referencia única enviada en cada payment link Wompi; se usa para correlacionar eventos del webhook de pago con el tenant |
| wompiTransactionId | NVARCHAR(200) | NULL | — | ID de transacción Wompi recibido en eventos `transaction.updated APPROVED`; almacenado solo para auditoría y resolución de disputas |

**Nota:** Los campos de Stripe se actualizan automáticamente vía los webhooks de Stripe (`/api/billing/webhook`). Los campos `wompiReference` y `wompiTransactionId` se actualizan vía webhooks de Wompi (`/api/billing/wompi/webhook`).

---

## Indexes

| Índice | Tabla | Columnas | Propósito |
|--------|-------|----------|-----------|
| IX_Conversations_Tenant | conversations | (tenantId, status, createdAt) | Acelerar filtrado por tenant y estado |
| IX_Messages_Tenant | messages | (tenantId, conversationId, createdAt) | Acelerar carga de mensajes por conversación |
| IX_ConvAudit_Conversation | conversation_audit | (conversationId, createdAt) | Acelerar consultas de historial por conversación |
| UQ_Contacts_ChannelIdentity | contacts | (tenantId, channel, channelUserId) WHERE NOT NULL | Evitar duplicados de contacto por canal dentro del mismo tenant |
| IX_ApiTokens_Tenant | api_tokens | (tenantId, isActive) | Acelerar lookup de tokens activos por tenant |
| UQ_AiConfigs_Tenant | ai_configs | (tenantId) UNIQUE | Garantiza exactamente un registro de config IA por tenant |
| IX_AiInteractions_Tenant | ai_interactions | (tenantId, createdAt) | Acelerar `SUM(tokensUsed)` para el cálculo de uso mensual |
| IX_AiInteractions_Conversation | ai_interactions | (conversationId) | Acelerar consultas de interacciones por conversación |
| IX_Workflows_Tenant | workflows | (tenantId, isActive) | Acelerar carga de workflows activos del tenant (caché TTL 60s) |
| IX_KnowledgeBase_Tenant | knowledge_base | (tenantId, isActive) | Acelerar búsquedas de artículos activos por tenant |
| IX_Tags_Tenant | tags | (tenantId) | Acelerar listado de etiquetas por tenant |
| UQ_ConvTags | conversation_tags | (conversationId, tagId) UNIQUE | Prevenir etiquetas duplicadas en una conversación |
| IX_PqrTickets_Tenant_Status | pqr_tickets | (tenantId, status, createdAt) | Acelerar consultas de PQR filtradas por estado |
| UQ_AgentCapacity_Member | agent_capacity | (memberId) UNIQUE | Garantiza relación 1:1 con tenant_members |
| IX_AgentCapacity_Tenant_Status_Load | agent_capacity | (tenantId, currentStatus, activeConversations, lastAssignedAt) | Motor de asignación automática — elige al agente menos cargado |
| UQ_ContactChannels_TenantChannelUser | contact_channels | (tenantId, channel, channelUserId) WHERE isActive=1 UNIQUE | Evita que el mismo canal+userId pertenezca a dos contactos distintos |
| IX_ContactChannels_Contact | contact_channels | (contactId, isActive) | Acelerar carga de todos los canales de un contacto |
| IX_Contacts_Tenant_Status_Created | contacts | (tenantId, status, createdAt) WHERE deletedAt IS NULL | Búsquedas paginadas de contactos activos |
| IX_Conversations_Contact | conversations | (tenantId, primaryContactId, createdAt) WHERE primaryContactId IS NOT NULL | Historial 360° de conversaciones por contacto |
| IX_PqrNotes_Ticket | pqr_notes | (ticketId, createdAt) | Carga de notas de un ticket ordenadas cronologicamente |
| IX_Notifications_User_Read | notifications | (userId, isRead, createdAt DESC) | Badge de no leidas y lista del dropdown |
| IX_Notifications_Tenant | notifications | (tenantId, createdAt DESC) | Consultas administrativas por tenant |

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
18. `ai_configs` + índice `UQ_AiConfigs_Tenant` — Fase 3
19. `ai_interactions` + índices `IX_AiInteractions_Tenant` + `IX_AiInteractions_Conversation` — Fase 3
20. `workflows` + índice `IX_Workflows_Tenant` — Fase 3
21. `knowledge_base` + índice `IX_KnowledgeBase_Tenant` — Fase 3
22. Migraciones Fase 4 en `contacts` (13 columnas nuevas + índice `IX_Conversations_Contact` + `IX_Contacts_Tenant_Status_Created`)
23. `tags` (FK → tenants) — Fase 4
24. `conversation_tags` (FK → conversations + tags) — Fase 4
25. `pqr_tickets` (FK lógica a contacts) — Fase 4
26. `contact_channels` (FK → contacts + tenants) — Fase 4
27. `contact_custom_field_definitions` (FK → tenants) — Fase 4
28. `agent_capacity` (FK → tenant_members + tenants) — Fase 4
29. `tenant_assignment_config` (FK → tenants, seed 'default') — Fase 4
30. `runMigrations()` — aplica migraciones versionadas de `backend/src/db/migrations/` (si las hay)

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

### billing_events

| Columna | Tipo | Requerido | Descripción |
|---------|------|-----------|-------------|
| id | NVARCHAR(50) PK | SÍ | UUID v4 |
| tenantId | NVARCHAR(50) FK→tenants | SÍ | Tenant propietario |
| eventType | NVARCHAR(50) | SÍ | message_sent / cycle_reset / limit_reached / plan_changed |
| messageCount | INT DEFAULT 0 | No | Snapshot del contador al momento del evento |
| metadata | NVARCHAR(MAX) | No | JSON libre con contexto adicional |
| createdAt | DATETIME2 DEFAULT SYSUTCDATETIME() | No | Timestamp UTC (inmutable — tabla append-only) |

**Índice:** `IX_BillingEvents_Tenant_Date (tenantId, createdAt)`  
**Nota:** Tabla de auditoría inmutable. No se eliminan registros. Ver `docs/business/BILLING.md` para detalle del modelo de facturación.

---

---

### quick_replies

Frases pre-guardadas por tenant para inserción rápida en el campo de texto del Inbox con el trigger `/`.

| Columna | Tipo | Constraints | Descripción |
|---------|------|-------------|-------------|
| id | NVARCHAR(36) | PK NOT NULL | Generado con NEWID() en SQL Server |
| tenantId | NVARCHAR(50) | NOT NULL | Tenant owner |
| title | NVARCHAR(200) | NULL | Título descriptivo de la respuesta |
| shortcut | NVARCHAR(50) | NOT NULL | Atajo de búsqueda (ej: `saludo`, `horario`) |
| content | NVARCHAR(MAX) | NOT NULL | Texto completo que se inserta al seleccionar |
| createdAt | DATETIME2 | DEFAULT SYSUTCDATETIME() | Fecha de creación |

**Índices:**
- `IX_QuickReplies_Tenant`: INDEX en `(tenantId, shortcut)` — acelera búsqueda por atajo dentro del tenant

**Constraints:**
- `UQ_QuickReplies_TenantShortcut`: UNIQUE `(tenantId, shortcut)` — evita atajos duplicados por tenant

**Nota:** Los IDs se generan con `NEWID()` en el servidor SQL (diverge de la convención `uuidv4()` del service layer — deuda técnica pendiente de normalizar a NVARCHAR(50) con UUID v4 generado en service layer).

---

### conversation_statuses

Estados de conversación configurables con color hexadecimal por tenant. Se muestran como indicadores de color en la lista del Inbox y como selector en el header de la conversación.

| Columna | Tipo | Constraints | Descripción |
|---------|------|-------------|-------------|
| id | NVARCHAR(36) | PK NOT NULL | Generado con NEWID() en SQL Server |
| tenantId | NVARCHAR(50) | NOT NULL | Tenant owner |
| name | NVARCHAR(100) | NOT NULL | Nombre del estado (ej: `Abierta`, `En progreso`) |
| color | NVARCHAR(20) | NOT NULL | Color hexadecimal (ej: `#3B82F6`) |
| isDefault | BIT | DEFAULT 0 | `1` si es el estado por defecto al crear conversaciones |
| sortOrder | INT | DEFAULT 0 | Orden de aparición en la UI |
| createdAt | DATETIME2 | DEFAULT SYSUTCDATETIME() | Fecha de creación |

**Índices:**
- `IX_ConvStatuses_Tenant`: INDEX en `(tenantId, sortOrder)` — acelera listado ordenado por tenant

**Constraints:**
- `UQ_ConvStatuses_TenantName`: UNIQUE `(tenantId, name)` — evita nombres de estado duplicados por tenant

**Nota:** FK lógica a `conversations.statusId` no tiene constraint declarado en DB — deuda documentada por migración zero-downtime.

---

### instagram_channels

Configuración del canal Instagram (Direct Messages) por tenant. Sigue el mismo patrón de seguridad que `whatsapp_channels` y `facebook_channels`.

| Columna | Tipo | Constraints | Descripción |
|---------|------|-------------|-------------|
| id | NVARCHAR(50) | PRIMARY KEY NOT NULL | UUID generado con uuidv4() |
| tenantId | NVARCHAR(50) | NOT NULL | Tenant owner (default: `'default'`) |
| pageId | NVARCHAR(100) | NULL | ID de la página de Facebook/Instagram |
| pageAccessToken | NVARCHAR(500) | NULL | ⚠️ Token de acceso a la página — **NUNCA devolver en GET** |
| appSecret | NVARCHAR(255) | NULL | ⚠️ App Secret para validación HMAC-SHA256 — **NUNCA devolver en GET** |
| verifyToken | NVARCHAR(255) | NULL | Token de verificación del webhook |
| isConnected | BIT | DEFAULT 0 | Estado de la conexión |
| lastMessageAt | DATETIME2 | NULL | Timestamp del último mensaje procesado |
| lastError | NVARCHAR(500) | NULL | Último error registrado en el canal |
| createdAt | DATETIME2 | DEFAULT SYSUTCDATETIME() | Fecha de creación |

**Índices:**
- `IX_InstagramChannels_Tenant`: INDEX en `(tenantId)` — acelera lookups por tenant

**Notas de seguridad:** `pageAccessToken`, `appSecret` y `verifyToken` NUNCA se devuelven en respuestas GET. La firma HMAC-SHA256 del header `x-hub-signature-256` se verifica con `appSecret` en `instagramController.receiveWebhook`.

---

### pipeline_stages

Etapas del pipeline de ventas Kanban por tenant. Las conversaciones se mueven entre etapas arrastrando tarjetas en `Pipeline.jsx`.

| Columna | Tipo | Constraints | Descripción |
|---------|------|-------------|-------------|
| id | NVARCHAR(36) | PK NOT NULL | UUID del stage |
| tenantId | NVARCHAR(50) | NOT NULL | Tenant owner |
| name | NVARCHAR(100) | NOT NULL | Nombre de la etapa (ej: `Lead`, `Propuesta`) |
| color | NVARCHAR(20) | NULL | Color hexadecimal para la columna Kanban |
| description | NVARCHAR(500) | NULL | Descripción opcional de la etapa |
| sortOrder | INT | DEFAULT 0 | Orden de columnas de izquierda a derecha |
| createdAt | DATETIME2 | DEFAULT SYSUTCDATETIME() | Fecha de creación |
| updatedAt | DATETIME2 | DEFAULT SYSUTCDATETIME() | Última actualización |

**Índices:**
- `IX_PipelineStages_Tenant`: INDEX en `(tenantId, sortOrder)` — acelera listado ordenado por tenant

**Constraints:**
- `UQ_PipelineStages_TenantName`: UNIQUE `(tenantId, name)` — evita nombres de etapa duplicados por tenant

**FK lógica:** `conversations.pipelineStageId → pipeline_stages.id` (sin constraint declarado en DB — deuda documentada para migración zero-downtime).

**Seed:** El script `initDb.js` inserta 6 etapas predeterminadas para `tenantId='default'`: Lead, Calificado, Propuesta, Negociación, Ganado, Perdido.

---

### Índices de performance (ya implementados)

Los siguientes índices fueron creados por `migratePerformanceIndexes()` en `initDb.js` (resueltos en Sprint Escalabilidad 2026-06-29):

| Índice | Tabla | Columnas | Propósito |
|--------|-------|----------|-----------|
| IX_Conversations_ParticipantChannel | conversations | (tenantId, channel, participantId, status) | `findOpenConversationByParticipant` — ejecutado en cada webhook entrante |
| IX_Users_RefreshToken | users | (refreshToken) WHERE NOT NULL | Lookup de refresh token sin full scan |
| IX_Conversations_AssignedToMember | conversations | (assignedToMember) | Filtros `filter=mine` y `filter=unassigned` en Inbox |
| IX_Conversations_PipelineStageId | conversations | (pipelineStageId) | `deleteStage` valida conversaciones asignadas |

---

### push_subscriptions

Suscripciones Web Push (VAPID) por usuario y dispositivo. Un usuario puede tener múltiples suscripciones (teléfono, tablet, desktop). `p256dhKey` y `authKey` son las claves de cifrado devueltas por `PushSubscription.toJSON().keys` del browser — requeridas por `web-push` para cifrar payloads. `userAgent` se almacena solo para debugging, nunca se expone en respuestas.

| Columna | Tipo | Constraints | Descripción |
|---------|------|-------------|-------------|
| id | NVARCHAR(36) | PK NOT NULL | UUID |
| tenantId | NVARCHAR(36) | NOT NULL | Tenant owner |
| userId | NVARCHAR(36) | NOT NULL | Usuario propietario de la suscripción |
| endpoint | NVARCHAR(MAX) | NOT NULL | URL única de push generada por el browser |
| p256dhKey | NVARCHAR(MAX) | NOT NULL | Clave de cifrado ECDH P-256 |
| authKey | NVARCHAR(MAX) | NOT NULL | Clave de autenticación HMAC |
| userAgent | NVARCHAR(500) | NULL | Identificación del dispositivo — nunca en respuestas |
| createdAt | DATETIME2 | DEFAULT SYSUTCDATETIME() | Fecha de registro |

**Índices:**
- `IX_PushSubscriptions_User`: INDEX en `(tenantId, userId)` — carga rápida de todas las suscripciones de un usuario

**Nota de seguridad:** `p256dhKey` y `authKey` son material criptográfico — nunca se loguean ni se devuelven en respuestas GET.

---

### email_configs

Configuración SMTP/IMAP del canal Email por tenant. Un tenant tiene como máximo una fila (UNIQUE tenantId). Las contraseñas (`smtpPass`, `imapPass`) nunca se devuelven en GET.

> **Cifrado en reposo (desde 2026-07-05):** `smtpPass`/`imapPass` se cifran con AES-256-CBC (`backend/src/utils/cryptoUtils.js`, misma `ENCRYPTION_KEY` que protege otros secretos) antes de escribirse, tanto en SQL Server como en el fallback en memoria. Se descifran solo en el momento de abrir la conexión real (nodemailer/imapflow). Un valor que no tiene el formato `iv:ciphertext` se trata como no cifrado (compatibilidad hacia atrás). **Filas existentes previas a este cambio siguen en texto plano** hasta correr `backend/src/scripts/backfillEmailConfigEncryption.js` (escrito y testeado, no ejecutado contra datos reales — requiere aprobación humana antes del deploy, ver `docs/PENDING.md`).

| Columna | Tipo | Constraints | Descripción |
|---------|------|-------------|-------------|
| id | NVARCHAR(36) | PK NOT NULL | UUID |
| tenantId | NVARCHAR(36) | NOT NULL UNIQUE | Tenant owner (1 fila por tenant) |
| smtpHost | NVARCHAR(200) | NULL | Host del servidor SMTP |
| smtpPort | INT | DEFAULT 587 | Puerto SMTP (587 = STARTTLS, 465 = TLS implícito) |
| smtpUser | NVARCHAR(200) | NULL | Usuario SMTP (generalmente el email remitente) |
| smtpPass | NVARCHAR(MAX) | NULL | Contraseña SMTP, cifrada AES-256-CBC — **NUNCA en GET** |
| imapHost | NVARCHAR(200) | NULL | Host del servidor IMAP |
| imapPort | INT | DEFAULT 993 | Puerto IMAP (993 = TLS) |
| imapUser | NVARCHAR(200) | NULL | Usuario IMAP |
| imapPass | NVARCHAR(MAX) | NULL | Contraseña IMAP, cifrada AES-256-CBC — **NUNCA en GET** |
| fromName | NVARCHAR(200) | NULL | Nombre visible en campo "De:" de emails salientes |
| fromEmail | NVARCHAR(200) | NULL | Dirección email en campo "De:" |
| isActive | BIT | DEFAULT 1 | Si el canal email está habilitado |
| createdAt | DATETIME2 | DEFAULT SYSUTCDATETIME() | |
| updatedAt | DATETIME2 | DEFAULT SYSUTCDATETIME() | |

**Índices:**
- `IX_EmailConfigs_Tenant`: UNIQUE INDEX en `tenantId`

---

### campaigns

Campañas de mensajes masivos por canal. El campo `status` controla la máquina de estados: `draft → running → completed | failed`. `sentCount` + `failedCount` se actualizan en tiempo real durante el envío (un lote de 10 contactos cada 300ms).

| Columna | Tipo | Constraints | Descripción |
|---------|------|-------------|-------------|
| id | NVARCHAR(36) | PK NOT NULL | UUID |
| tenantId | NVARCHAR(36) | NOT NULL FK | Tenant owner |
| name | NVARCHAR(300) | NOT NULL | Nombre descriptivo de la campaña |
| message | NVARCHAR(MAX) | NOT NULL | Texto del mensaje a enviar |
| channel | NVARCHAR(50) | DEFAULT 'whatsapp' | Canal de envío (actualmente solo `whatsapp`) |
| status | NVARCHAR(50) | DEFAULT 'draft' | `draft`, `running`, `completed`, `failed` |
| scheduledAt | DATETIME2 | NULL | Fecha de envío programado (NULL = inmediato) |
| sentAt | DATETIME2 | NULL | Momento en que se inició el envío real |
| recipientCount | INT | DEFAULT 0 | Total de destinatarios registrados |
| sentCount | INT | DEFAULT 0 | Mensajes enviados exitosamente |
| failedCount | INT | DEFAULT 0 | Mensajes con error |
| createdAt | DATETIME2 | DEFAULT SYSUTCDATETIME() | |

**FK:** `campaigns.tenantId → tenants.id`

**Índices:**
- `IX_Campaigns_Tenant_Status`: INDEX en `(tenantId, status, createdAt)` — listado paginado de campañas por estado

---

### campaign_recipients

Un registro por contacto por campaña. El estado pasa de `pending` a `sent` o `failed`. El campo `phone` es un snapshot del teléfono al momento de la inclusión (el contacto podría cambiar su número después). `ON DELETE CASCADE` desde `campaigns` limpia automáticamente los destinatarios al eliminar la campaña.

| Columna | Tipo | Constraints | Descripción |
|---------|------|-------------|-------------|
| id | NVARCHAR(36) | PK NOT NULL | UUID |
| campaignId | NVARCHAR(36) | NOT NULL FK CASCADE | Campaña padre |
| contactId | NVARCHAR(36) | NOT NULL | Contacto destinatario |
| phone | NVARCHAR(50) | NULL | Teléfono al momento del envío (snapshot) |
| status | NVARCHAR(50) | DEFAULT 'pending' | `pending`, `sent`, `failed` |
| sentAt | DATETIME2 | NULL | Momento del envío exitoso |
| error | NVARCHAR(500) | NULL | Detalle del error si `status = 'failed'` |

**FK:** `campaign_recipients.campaignId → campaigns.id ON DELETE CASCADE`

**Índices:**
- `IX_CampaignRecipients_Campaign`: INDEX en `(campaignId, status)` — stats de campaña (`sentCount`, `failedCount`)

---

### job_dead_letters

Ledger de jobs en curso/fallidos de `jobQueue.js` (cola in-process usada cuando `REDIS_URL` no está configurado). Una fila por intento de ejecución: se escribe en `running` antes de correr el handler, se borra si el job termina bien (`markResolved`), y se marca `failed` si falla permanentemente o si queda huérfana tras un reinicio del proceso (`recoverOrphanedJobs()` al arrancar). Agregada por la migración `007_job_dead_letters.sql` (no ejecutada contra datos reales — staged para revisión humana, ver `docs/PENDING.md`). Con SQL Server no configurado, `jobDeadLetterStore.js` mantiene el mismo ledger en un `Map` en memoria.

| Columna | Tipo | Constraints | Descripción |
|---------|------|-------------|-------------|
| id | NVARCHAR(50) | PK NOT NULL | UUID de la fila del ledger |
| jobId | NVARCHAR(50) | NOT NULL | Id del job en `jobQueue.js` |
| jobType | NVARCHAR(100) | NOT NULL | Tipo de job (nombre del handler registrado) |
| tenantId | NVARCHAR(50) | NULL | Tenant asociado, si aplica |
| payload | NVARCHAR(MAX) | NULL | Payload del job serializado a JSON |
| status | NVARCHAR(20) | DEFAULT 'running' | `running` o `failed` |
| errorMessage | NVARCHAR(500) | NULL | Mensaje de error si `status = 'failed'` |
| createdAt | DATETIME2 | DEFAULT SYSUTCDATETIME() | |
| failedAt | DATETIME2 | NULL | Momento en que se marcó `failed` |

**Índices:**
- `IX_JobDeadLetters_JobId`: INDEX en `(jobId)` — lookup usado por `markResolved`/`markFailed`/`getDeadLetter`
- `IX_JobDeadLetters_Status`: INDEX en `(status)` — escaneo de filas `running` huérfanas en `recoverOrphanedJobs()`

---

> **Nota:** Todas las tablas de Fases 1 a 6E más `job_dead_letters` (Auditoría Integral 2026-07-03/05) están implementadas en `initDb.js`/migraciones versionadas y documentadas en este archivo.
