# AUDITORÍA DE BASE DE DATOS — CONNEX

> Fecha de auditoría: 2026-05-31
> Motor: SQL Server (mssql 9.x) con fallback en memoria
> Estado del proyecto: Fase 1 — Estabilización

---

## RESUMEN GENERAL

El esquema actual tiene 6 tablas que cubren el MVP básico, pero presenta problemas estructurales que bloquean el escalado a multi-tenant. La más crítica: la tabla `agents` existe separada de `users` sin FK entre ellas, y ninguna tabla tiene `tenantId` — lo que hace imposible aislar datos entre empresas.

---

## 1. TABLAS ACTUALES — ANÁLISIS

### `users`
| Campo | Tipo | Problemas |
|---|---|---|
| `id` | NVARCHAR(50) PK | ✅ |
| `username` | NVARCHAR(100) | ⚠️ No tiene UNIQUE constraint |
| `email` | NVARCHAR(100) UNIQUE | ✅ |
| `passwordHash` | NVARCHAR(MAX) | ✅ |
| `role` | NVARCHAR(50) | ✅ |
| `createdAt` | DATETIME2 | ✅ |

**Falta:** `lastLoginAt`, `isActive` (soft delete), `tenantId`.
**Producción:** Parcialmente OK — necesita campos de auditoría y multi-tenant.

---

### `agents`
| Campo | Tipo | Problemas |
|---|---|---|
| `id` | NVARCHAR(50) PK | ✅ |
| `name` | NVARCHAR(200) | ✅ |
| `email` | NVARCHAR(100) | ⚠️ Sin UNIQUE |
| `status` | NVARCHAR(50) | ✅ |
| `createdAt` | DATETIME2 | ✅ |

**Problema crítico:** Un agente ES un usuario del sistema. Esta tabla existe separada de `users` sin FK, creando duplicación de entidades. No tiene `updatedAt`, `tenantId`, ni relación con `users.id`.

**Decisión de arquitectura:** Esta tabla debe **eliminarse** y reemplazarse por `tenant_members(userId, role='agent')`.

---

### `conversations`
| Campo | Tipo | Problemas |
|---|---|---|
| `id` | NVARCHAR(50) PK | ✅ |
| `name` | NVARCHAR(200) | ✅ |
| `participantId` | NVARCHAR(200) | ⚠️ String genérico sin normalizar |
| `channel` | NVARCHAR(50) | ✅ |
| `lastMessage` | NVARCHAR(MAX) | ✅ |
| `assignedTo` | NVARCHAR(50) FK→agents | ⚠️ FK a tabla que debe eliminarse |
| `status` | NVARCHAR(50) | ✅ |
| `createdAt` | DATETIME2 | ✅ |
| `assignedAt` | DATETIME2 | ✅ |

**Falta:** `tenantId`, `primaryContactId` (FK→contacts), `priority`, `slaDeadline`, `closedAt`, `closedBy`, `updatedAt`.
**Problema:** `participantId` puede ser un teléfono, un email o un ID de Telegram — sin normalizar. Debe ser FK a `contacts.id`.

---

### `messages`
| Campo | Tipo | Problemas |
|---|---|---|
| `id` | NVARCHAR(50) PK | ✅ |
| `conversationId` | NVARCHAR(50) FK→conversations | ✅ |
| `senderId` | NVARCHAR(100) | ⚠️ String sin FK a users |
| `content` | NVARCHAR(MAX) | ✅ |
| `createdAt` | DATETIME2 | ✅ |

**Falta:** `tenantId`, `messageType` (text/image/file/audio), `deliveryStatus` (sent/delivered/failed), `readAt`, `metadata` (JSON para archivos adjuntos, reacciones, etc.).
**Esta tabla es muy básica** — bloqueará features futuras como adjuntos, estados de entrega y notas internas.

---

### `whatsapp_channels`
| Campo | Estado |
|---|---|
| `id` = `'default'` hardcodeado | ❌ No escala a multi-tenant |
| `phoneNumberId`, `businessAccountId`, `accessToken`, `verifyToken` | ✅ |
| `isConnected`, `createdAt`, `updatedAt` | ✅ |

**Falta:** `tenantId` — con `id='default'` solo puede existir un canal de WhatsApp en todo el sistema.

---

### `telegram_channels`
Mismos problemas que `whatsapp_channels`. `id='default'` hardcodeado.

---

## 2. TABLAS FALTANTES CRÍTICAS — Implementar ya

Estas tablas bloquean funcionalidad básica del negocio y deben existir antes de pasar a staging.

---

### A. `tenants` — Base del multi-tenant

```sql
CREATE TABLE [dbo].[tenants] (
  id              NVARCHAR(50)  PRIMARY KEY,
  name            NVARCHAR(200) NOT NULL,
  slug            NVARCHAR(100) NOT NULL UNIQUE,
  subscriptionPlan NVARCHAR(50) NOT NULL DEFAULT 'free',
  maxAgents       INT           DEFAULT 5,
  maxConversations INT          DEFAULT 100,
  isActive        BIT           DEFAULT 1,
  createdAt       DATETIME2     DEFAULT SYSUTCDATETIME(),
  updatedAt       DATETIME2     DEFAULT SYSUTCDATETIME(),
  deletedAt       DATETIME2     NULL
);
```

**Por qué ahora:** Sin `tenants`, todos los datos están mezclados en un solo espacio. Multi-tenant es imposible. Cada empresa necesita su propio `tenantId` como raíz de toda la segregación.

---

### B. `tenant_members` — Reemplaza la tabla `agents`

```sql
CREATE TABLE [dbo].[tenant_members] (
  id         NVARCHAR(50) PRIMARY KEY,
  tenantId   NVARCHAR(50) NOT NULL,
  userId     NVARCHAR(50) NOT NULL,
  role       NVARCHAR(50) NOT NULL DEFAULT 'agent',
  permissions NVARCHAR(MAX) NULL,
  isActive   BIT           DEFAULT 1,
  joinedAt   DATETIME2     DEFAULT SYSUTCDATETIME(),
  removedAt  DATETIME2     NULL,
  CONSTRAINT FK_TenantMembers_Tenants FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id),
  CONSTRAINT FK_TenantMembers_Users   FOREIGN KEY (userId)   REFERENCES dbo.users(id),
  CONSTRAINT UQ_TenantMember          UNIQUE (tenantId, userId)
);
```

**Por qué ahora:** Un agente es un `user` con rol `agent` dentro de un tenant, no una entidad separada. Esta tabla elimina la duplicación actual.

---

### C. `contacts` — CRM unificado por canal

```sql
CREATE TABLE [dbo].[contacts] (
  id               NVARCHAR(50)  PRIMARY KEY,
  tenantId         NVARCHAR(50)  NOT NULL,
  name             NVARCHAR(200) NOT NULL,
  email            NVARCHAR(100) NULL,
  phone            NVARCHAR(20)  NULL,
  whatsappPhone    NVARCHAR(20)  NULL,
  telegramId       NVARCHAR(50)  NULL,
  webIdentifier    NVARCHAR(100) NULL,
  company          NVARCHAR(200) NULL,
  tags             NVARCHAR(MAX) NULL,
  customFields     NVARCHAR(MAX) NULL,
  lastInteractionAt DATETIME2    NULL,
  status           NVARCHAR(50)  DEFAULT 'lead',
  createdAt        DATETIME2     DEFAULT SYSUTCDATETIME(),
  updatedAt        DATETIME2     DEFAULT SYSUTCDATETIME(),
  CONSTRAINT FK_Contacts_Tenants     FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id),
  CONSTRAINT UQ_Contact_WA           UNIQUE (tenantId, whatsappPhone),
  CONSTRAINT UQ_Contact_TG           UNIQUE (tenantId, telegramId)
);
```

**Por qué ahora:** Un cliente puede escribir por WhatsApp, por Telegram y por web. Sin esta tabla, aparecen como 3 contactos distintos. Es la base del CRM.

---

### D. `conversation_audit` — Historial de cambios

```sql
CREATE TABLE [dbo].[conversation_audit] (
  id             NVARCHAR(50) PRIMARY KEY,
  conversationId NVARCHAR(50) NOT NULL,
  tenantId       NVARCHAR(50) NOT NULL,
  action         NVARCHAR(50) NOT NULL,
  changedBy      NVARCHAR(50) NULL,
  changes        NVARCHAR(MAX) NULL,
  createdAt      DATETIME2    DEFAULT SYSUTCDATETIME(),
  CONSTRAINT FK_ConvAudit_Conversations FOREIGN KEY (conversationId) REFERENCES dbo.conversations(id),
  CONSTRAINT FK_ConvAudit_Tenants       FOREIGN KEY (tenantId)       REFERENCES dbo.tenants(id)
);
```

**Por qué ahora:** Quién asignó a quién, cuándo se cerró, quién reabrió. Necesario para debugging y cumplimiento legal (Colombia: PQR).

---

### E. Columnas críticas a agregar a tablas existentes

```sql
-- conversations
ALTER TABLE dbo.conversations ADD
  tenantId         NVARCHAR(50)  NOT NULL DEFAULT 'default',
  primaryContactId NVARCHAR(50)  NULL,
  priority         NVARCHAR(20)  DEFAULT 'normal',
  slaDeadline      DATETIME2     NULL,
  closedAt         DATETIME2     NULL,
  closedBy         NVARCHAR(50)  NULL,
  updatedAt        DATETIME2     DEFAULT SYSUTCDATETIME();

CREATE INDEX IX_Conversations_Tenant  ON dbo.conversations(tenantId, status, createdAt DESC);
CREATE INDEX IX_Conversations_Contact ON dbo.conversations(primaryContactId);

-- messages
ALTER TABLE dbo.messages ADD
  tenantId        NVARCHAR(50)  NOT NULL DEFAULT 'default',
  messageType     NVARCHAR(20)  DEFAULT 'text',
  deliveryStatus  NVARCHAR(20)  DEFAULT 'sent',
  readAt          DATETIME2     NULL,
  metadata        NVARCHAR(MAX) NULL,
  attachmentUrl   NVARCHAR(500) NULL;

CREATE INDEX IX_Messages_Tenant ON dbo.messages(tenantId, conversationId, createdAt DESC);

-- users
ALTER TABLE dbo.users ADD
  lastLoginAt DATETIME2 NULL,
  isActive    BIT       DEFAULT 1;
```

---

## 3. TABLAS PARA FASE MULTI-TENANT

Implementar en Sprint 2–3, no bloquean el MVP.

### `roles` — RBAC personalizado por tenant
```sql
CREATE TABLE [dbo].[roles] (
  id          NVARCHAR(50)  PRIMARY KEY,
  tenantId    NVARCHAR(50)  NOT NULL,
  name        NVARCHAR(100) NOT NULL,
  permissions NVARCHAR(MAX) NOT NULL,
  isSystem    BIT           DEFAULT 0,
  createdAt   DATETIME2     DEFAULT SYSUTCDATETIME(),
  CONSTRAINT FK_Roles_Tenants FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id),
  CONSTRAINT UQ_RoleName      UNIQUE (tenantId, name)
);
```

### `tenant_invitations` — Invitar usuarios al tenant
```sql
CREATE TABLE [dbo].[tenant_invitations] (
  id           NVARCHAR(50)  PRIMARY KEY,
  tenantId     NVARCHAR(50)  NOT NULL,
  invitedEmail NVARCHAR(100) NOT NULL,
  invitedRole  NVARCHAR(50)  NOT NULL,
  invitedBy    NVARCHAR(50)  NOT NULL,
  token        NVARCHAR(500) NOT NULL UNIQUE,
  expiresAt    DATETIME2     NOT NULL,
  acceptedAt   DATETIME2     NULL,
  createdAt    DATETIME2     DEFAULT SYSUTCDATETIME(),
  CONSTRAINT FK_Invitations_Tenants FOREIGN KEY (tenantId)   REFERENCES dbo.tenants(id),
  CONSTRAINT FK_Invitations_Users   FOREIGN KEY (invitedBy)  REFERENCES dbo.users(id)
);
```

### `api_tokens` — Autenticación para integraciones externas
```sql
CREATE TABLE [dbo].[api_tokens] (
  id         NVARCHAR(50)  PRIMARY KEY,
  tenantId   NVARCHAR(50)  NOT NULL,
  userId     NVARCHAR(50)  NULL,
  name       NVARCHAR(100) NOT NULL,
  token      NVARCHAR(500) NOT NULL UNIQUE,
  lastUsedAt DATETIME2     NULL,
  expiresAt  DATETIME2     NULL,
  isActive   BIT           DEFAULT 1,
  createdAt  DATETIME2     DEFAULT SYSUTCDATETIME(),
  CONSTRAINT FK_Tokens_Tenants FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id)
);
```

---

## 4. TABLAS PARA CRM Y ANALYTICS

### `conversation_metrics` — SLA y KPIs por conversación
```sql
CREATE TABLE [dbo].[conversation_metrics] (
  id                  NVARCHAR(50)   PRIMARY KEY,
  conversationId      NVARCHAR(50)   NOT NULL,
  tenantId            NVARCHAR(50)   NOT NULL,
  firstResponseTimeMs INT            NULL,
  resolutionTimeMs    INT            NULL,
  messageCount        INT            DEFAULT 0,
  satisfactionScore   INT            NULL,
  slaMet              BIT            NULL,
  createdAt           DATETIME2      DEFAULT SYSUTCDATETIME(),
  updatedAt           DATETIME2      DEFAULT SYSUTCDATETIME(),
  CONSTRAINT FK_ConvMetrics_Conversations FOREIGN KEY (conversationId) REFERENCES dbo.conversations(id),
  CONSTRAINT FK_ConvMetrics_Tenants       FOREIGN KEY (tenantId)       REFERENCES dbo.tenants(id)
);
```

### `agent_daily_stats` — Métricas diarias por agente
```sql
CREATE TABLE [dbo].[agent_daily_stats] (
  id                     NVARCHAR(50)   PRIMARY KEY,
  agentId                NVARCHAR(50)   NOT NULL,
  tenantId               NVARCHAR(50)   NOT NULL,
  date                   DATE           NOT NULL,
  conversationsHandled   INT            DEFAULT 0,
  averageResponseTimeMs  INT            NULL,
  averageResolutionTimeMs INT           NULL,
  satisfactionScore      DECIMAL(3,1)   NULL,
  createdAt              DATETIME2      DEFAULT SYSUTCDATETIME(),
  CONSTRAINT FK_AgentStats_Users   FOREIGN KEY (agentId)  REFERENCES dbo.users(id),
  CONSTRAINT FK_AgentStats_Tenants FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id),
  CONSTRAINT UQ_AgentDailyStats    UNIQUE (agentId, tenantId, date)
);
```

### `tenant_audit_log` — Auditoría completa a nivel tenant
```sql
CREATE TABLE [dbo].[tenant_audit_log] (
  id         NVARCHAR(50)  PRIMARY KEY,
  tenantId   NVARCHAR(50)  NOT NULL,
  userId     NVARCHAR(50)  NULL,
  entityType NVARCHAR(50)  NOT NULL,
  entityId   NVARCHAR(50)  NOT NULL,
  action     NVARCHAR(50)  NOT NULL,
  oldValues  NVARCHAR(MAX) NULL,
  newValues  NVARCHAR(MAX) NULL,
  ipAddress  NVARCHAR(50)  NULL,
  createdAt  DATETIME2     DEFAULT SYSUTCDATETIME(),
  CONSTRAINT FK_AuditLog_Tenants FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id)
);
```

---

## 5. PROBLEMAS EN EL ESQUEMA ACTUAL

| Problema | Severidad | Solución |
|---|---|---|
| `agents` separada de `users` sin FK | 🔴 Crítico | Eliminar; usar `tenant_members(userId, role='agent')` |
| Sin `tenantId` en ninguna tabla | 🔴 Crítico | Agregar a `conversations`, `messages`, `whatsapp_channels`, `telegram_channels` |
| `participantId` es string genérico | 🟠 Alto | Reemplazar con FK a `contacts.id` |
| Sin FK en `messages.senderId` | 🟠 Alto | Agregar FK a `users.id` |
| `id='default'` en channels | 🟠 Alto | Usar `tenantId` como parte del identificador |
| Sin índices en columnas de búsqueda | 🟠 Alto | Crear índices compuestos `(tenantId, status, createdAt DESC)` |
| Sin `updatedAt` en `conversations` | 🟡 Medio | Agregar campo |
| Sin `soft delete` (`deletedAt`) | 🟡 Medio | Agregar a tablas críticas |
| Sin `messageType` en `messages` | 🟡 Medio | Agregar campo para soportar adjuntos y audio |
| `username` sin UNIQUE en `users` | 🟡 Medio | Agregar constraint UNIQUE |

---

## 6. DIAGRAMA RELACIONAL

```
USUARIOS Y TENANTS
──────────────────
USERS ──N:M──► TENANT_MEMBERS ◄──── TENANTS
                    │                   │
                    │ role=agent         │ 1:N
                    ▼                   ▼
              (actúa como agente)     ROLES
                                      TENANT_INVITATIONS
                                      API_TOKENS

CONTACTOS Y CONVERSACIONES
──────────────────────────
TENANTS ──1:N──► CONTACTS
                    │
                    │ N:M
                    ▼
CONVERSATIONS ◄──────────────── (primaryContactId)
    │
    │ 1:N
    ▼
MESSAGES
    │
    ├──► CONVERSATION_AUDIT
    └──► CONVERSATION_METRICS

CANALES
───────
TENANTS ──1:N──► WHATSAPP_CHANNELS
         ──1:N──► TELEGRAM_CHANNELS
         ──1:N──► API_TOKENS

ANALYTICS
─────────
USERS ──1:N──► AGENT_DAILY_STATS
TENANTS ──1:N──► TENANT_AUDIT_LOG
```

---

## ORDEN DE ATENCIÓN

```
🔴 URGENTE AHORA (bloquean el escalado):
   1. Crear tabla tenants e insertar tenant 'default' para datos existentes
   2. Crear tabla tenant_members — reemplaza agents
   3. Crear tabla contacts — base del CRM
   4. Agregar tenantId a conversations, messages, whatsapp_channels, telegram_channels
   5. Crear conversation_audit — auditoría legal
   6. Crear índices compuestos en conversations y messages

🟠 ESTA SEMANA (normalización del esquema):
   7. Migrar datos de agents a tenant_members y eliminar tabla agents
   8. Agregar FK primaryContactId a conversations
   9. Agregar messageType, deliveryStatus, metadata a messages
   10. Agregar lastLoginAt, isActive a users

🟡 PRÓXIMAS 2 SEMANAS (multi-tenant completo):
   11. Crear tabla roles (RBAC por tenant)
   12. Crear tenant_invitations
   13. Crear api_tokens

🟢 PARA ANALYTICS Y CRM AVANZADO:
   14. Crear conversation_metrics (SLA, tiempo de respuesta)
   15. Crear agent_daily_stats
   16. Crear tenant_audit_log
   17. Crear contact_interaction_history
```
