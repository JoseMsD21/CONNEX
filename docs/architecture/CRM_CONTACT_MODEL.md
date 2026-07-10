# CONNEX — Modelo de Datos CRM Contactos 360°

> **Version:** 1.0
> **Fecha:** 2026-06-01
> **Estado:** IMPLEMENTADO Y COMPLETO — F4-2 CRM Contactos 360° completado. crmContactsService.js y contact_channels, contact_custom_field_definitions operativos con 11 tests.
> **Owner:** product-owner--architect-superior--connex
> **Tarea:** T23
>
> Este documento es el contrato de diseño para el módulo CRM de contactos unificados.
> La tabla `contacts` ya existe con un schema base. Este documento lo extiende y define
> el modelo completo: unificación por canal, historial 360°, campos personalizados e índices.
> Ningún código de implementación debe escribirse sin referencia a este documento.

---

## Table of Contents

1. [Contexto y Estado Actual](#1-contexto-y-estado-actual)
2. [Schema Completo de la Tabla contacts](#2-schema-completo-de-la-tabla-contacts)
3. [Modelo de Unificación por Canal](#3-modelo-de-unificación-por-canal)
4. [Historial Unificado 360°](#4-historial-unificado-360)
5. [Campos Personalizados por Tenant](#5-campos-personalizados-por-tenant)
6. [Índices Recomendados](#6-índices-recomendados)
7. [Migraciones SQL desde el Schema Actual](#7-migraciones-sql-desde-el-schema-actual)
8. [Contrato de Service: contactsService.js](#8-contrato-de-service-contactsservicejs)
9. [Decisiones de Trade-off](#9-decisiones-de-trade-off)
10. [Compatibilidad con Arquitectura Existente](#10-compatibilidad-con-arquitectura-existente)

---

## 1. Contexto y Estado Actual

### 1.1 Schema actual (ya en producción — docs/reference/DATABASE.md)

La tabla `contacts` ya existe con las siguientes columnas:

```
id, tenantId, name, email, phone, whatsappPhone, telegramId, webIdentifier,
company, notes, tags, customFields, lastInteractionAt, status,
channel, channelUserId,   ← agregados en T15 delta
createdAt, updatedAt
```

El índice `UQ_Contacts_ChannelIdentity` ya existe:
```sql
UNIQUE INDEX en (tenantId, channel, channelUserId) WHERE channel IS NOT NULL AND channelUserId IS NOT NULL
```

### 1.2 Qué resuelve este documento

El schema actual cubre un contacto con un único canal de origen. Este documento:

1. Extiende `contacts` con columnas CRM que faltan (apellido, cargo, dirección, score, valor de cliente)
2. Define la tabla `contact_channels` para el modelo multi-canal (1 contacto → N canales)
3. Define la estrategia de deduplicación cuando el mismo número llega por dos canales
4. Define cómo mostrar el historial unificado de conversaciones de un contacto
5. Define el modelo de campos personalizados con trade-offs documentados
6. Especifica las migraciones idempotentes exactas desde el estado actual

### 1.3 Relación con la tabla contacts actual

Este documento **no reemplaza** el schema actual — lo extiende. Todas las columnas existentes se conservan. Se agregan columnas nuevas y una tabla complementaria.

---

## 2. Schema Completo de la Tabla contacts

### 2.1 Columnas existentes (no modificar)

| Columna | Tipo SQL | Descripción |
|---------|----------|-------------|
| id | NVARCHAR(50) PK | UUID del contacto |
| tenantId | NVARCHAR(50) NOT NULL FK→tenants.id | Tenant owner |
| name | NVARCHAR(200) NOT NULL | Nombre (puede ser nombre completo o solo nombre) |
| email | NVARCHAR(100) NULL | Email principal |
| phone | NVARCHAR(50) NULL | Teléfono genérico |
| whatsappPhone | NVARCHAR(20) NULL | Número WhatsApp E.164 |
| telegramId | NVARCHAR(50) NULL | chatId de Telegram |
| webIdentifier | NVARCHAR(100) NULL | Identificador canal web |
| company | NVARCHAR(200) NULL | Empresa u organización |
| notes | NVARCHAR(MAX) NULL | Notas libres del agente |
| tags | NVARCHAR(MAX) NULL | JSON array de tags |
| customFields | NVARCHAR(MAX) NULL | JSON de campos personalizados (ver sección 5) |
| lastInteractionAt | DATETIME2 NULL | Última interacción registrada |
| status | NVARCHAR(50) DEFAULT 'lead' | `lead` \| `customer` \| `churned` \| `blocked` |
| channel | NVARCHAR(50) NULL | Canal de origen principal |
| channelUserId | NVARCHAR(200) NULL | ID en el canal de origen principal |
| createdAt | DATETIME2 | Fecha de creación |
| updatedAt | DATETIME2 | Última actualización |

### 2.2 Columnas nuevas a agregar (migraciones idempotentes)

Estas columnas se agregan al schema existente:

| Columna | Tipo SQL | Default | Descripción |
|---------|----------|---------|-------------|
| `lastName` | NVARCHAR(200) NULL | — | Apellido del contacto |
| `jobTitle` | NVARCHAR(200) NULL | — | Cargo o posición profesional |
| `industry` | NVARCHAR(100) NULL | — | Industria o sector de la empresa |
| `address` | NVARCHAR(500) NULL | — | Dirección física del contacto |
| `city` | NVARCHAR(100) NULL | — | Ciudad |
| `country` | NVARCHAR(100) NULL | `'Colombia'` | País |
| `leadScore` | INT NULL | — | Puntuación de calidad del lead (0-100). NULL = sin puntuar. |
| `customerValue` | INT NULL | — | Valor estimado del cliente en la moneda local (COP por defecto). NULL = sin valorar. |
| `sourceChannel` | NVARCHAR(50) NULL | — | Canal por donde llegó por primera vez: `whatsapp` \| `telegram` \| `web` \| `manual` \| `import`. Inmutable después de creación. |
| `primaryContactId` | NVARCHAR(50) NULL | — | FK self-referencing: apunta al contacto "maestro" si este fue merged como duplicado |
| `mergedAt` | DATETIME2 NULL | — | Timestamp de cuando fue marcado como duplicado y merged |
| `mergedBy` | NVARCHAR(50) NULL | — | userId que ejecutó el merge |
| `deletedAt` | DATETIME2 NULL | — | Soft delete timestamp |

### 2.3 Schema completo (estado objetivo post-migración)

```sql
CREATE TABLE [dbo].[contacts] (
  -- Identidad
  id                  NVARCHAR(50)   PRIMARY KEY,
  tenantId            NVARCHAR(50)   NOT NULL,           -- FK → tenants.id
  
  -- Datos personales
  name                NVARCHAR(200)  NOT NULL,
  lastName            NVARCHAR(200)  NULL,                -- nuevo
  jobTitle            NVARCHAR(200)  NULL,                -- nuevo
  industry            NVARCHAR(100)  NULL,                -- nuevo
  
  -- Datos de contacto
  email               NVARCHAR(100)  NULL,
  phone               NVARCHAR(50)   NULL,
  address             NVARCHAR(500)  NULL,                -- nuevo
  city                NVARCHAR(100)  NULL,                -- nuevo
  country             NVARCHAR(100)  NULL DEFAULT 'Colombia',  -- nuevo
  
  -- Canales de comunicación (columnas de conveniencia para el canal principal)
  channel             NVARCHAR(50)   NULL,                -- canal principal
  channelUserId       NVARCHAR(200)  NULL,                -- ID en el canal principal
  whatsappPhone       NVARCHAR(20)   NULL,                -- conveniencia para WhatsApp
  telegramId          NVARCHAR(50)   NULL,                -- conveniencia para Telegram
  webIdentifier       NVARCHAR(100)  NULL,                -- conveniencia para web
  
  -- Datos de empresa
  company             NVARCHAR(200)  NULL,
  
  -- CRM
  status              NVARCHAR(50)   NOT NULL DEFAULT 'lead',
                                     -- 'lead' | 'customer' | 'churned' | 'blocked'
  leadScore           INT            NULL,                 -- nuevo: 0-100
  customerValue       INT            NULL,                 -- nuevo: valor en COP
  sourceChannel       NVARCHAR(50)   NULL,                 -- nuevo: canal de origen, inmutable
  
  -- Campos libres
  notes               NVARCHAR(MAX)  NULL,
  tags                NVARCHAR(MAX)  NULL,                -- JSON array
  customFields        NVARCHAR(MAX)  NULL,                -- JSON object (sección 5)
  
  -- Deduplicación (sección 3)
  primaryContactId    NVARCHAR(50)   NULL,                -- nuevo: FK self-referencing
  mergedAt            DATETIME2      NULL,                -- nuevo
  mergedBy            NVARCHAR(50)   NULL,                -- nuevo
  
  -- Auditoría
  lastInteractionAt   DATETIME2      NULL,
  deletedAt           DATETIME2      NULL,                -- nuevo: soft delete
  createdAt           DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME(),
  updatedAt           DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME()
)
```

---

## 3. Modelo de Unificación por Canal

### 3.1 El problema

El mismo cliente puede contactar a la empresa por WhatsApp (número: +573001234567) y también por Telegram (chatId: 987654321). Sin unificación, aparecen como dos contactos distintos en el CRM. La vista 360° requiere que sean un único contacto con dos canales.

### 3.2 Decisión arquitectónica: tabla `contact_channels` complementaria

**Decisión:** Modelo híbrido — mantener las columnas de conveniencia en `contacts` para el canal principal + agregar la tabla `contact_channels` para los canales adicionales.

**Razón:** Las columnas `whatsappPhone`, `telegramId`, `channel`, `channelUserId` ya existen y hay código que las usa (`UQ_Contacts_ChannelIdentity`, `contactsService.js`). Reemplazarlas con un modelo puro de tabla relacionada requeriría romper compatibilidad. El modelo híbrido permite migración incremental:

- Fase 4 inicial: el canal principal sigue en `contacts`. La tabla `contact_channels` se usa solo para canales adicionales.
- Fase 5: se puede migrar todos los canales a `contact_channels` y dejar las columnas de conveniencia como vistas calculadas.

### 3.3 Tabla `contact_channels`

```sql
IF NOT EXISTS (
  SELECT * FROM sys.objects 
  WHERE object_id = OBJECT_ID(N'[dbo].[contact_channels]') AND type = N'U'
)
BEGIN
  CREATE TABLE [dbo].[contact_channels] (
    id              NVARCHAR(50)    PRIMARY KEY,
    contactId       NVARCHAR(50)    NOT NULL,   -- FK → contacts.id
    tenantId        NVARCHAR(50)    NOT NULL,   -- FK → tenants.id (desnorm para queries)
    channel         NVARCHAR(50)    NOT NULL,   -- 'whatsapp' | 'telegram' | 'web' | 'email'
    channelUserId   NVARCHAR(200)   NOT NULL,   -- ID en el canal: teléfono E.164, chatId, etc.
    channelUserName NVARCHAR(200)   NULL,       -- Nombre del usuario en el canal (puede cambiar)
    isPrimary       BIT             NOT NULL DEFAULT 0,
                                    -- 1 = es el canal de origen principal (sincronizado con contacts.channel)
    isActive        BIT             NOT NULL DEFAULT 1,
                                    -- 0 = canal desvinculado del contacto
    firstContactAt  DATETIME2       NULL,       -- primera vez que contactó por este canal
    lastContactAt   DATETIME2       NULL,       -- última vez que contactó por este canal
    createdAt       DATETIME2       NOT NULL DEFAULT SYSUTCDATETIME(),
    updatedAt       DATETIME2       NOT NULL DEFAULT SYSUTCDATETIME()
  )
END

-- FK: contactId → contacts.id
IF NOT EXISTS (
  SELECT * FROM sys.foreign_keys 
  WHERE name = 'FK_ContactChannels_Contacts'
)
  ALTER TABLE dbo.contact_channels
    ADD CONSTRAINT FK_ContactChannels_Contacts
    FOREIGN KEY (contactId) REFERENCES dbo.contacts(id)

-- FK: tenantId → tenants.id
IF NOT EXISTS (
  SELECT * FROM sys.foreign_keys 
  WHERE name = 'FK_ContactChannels_Tenants'
)
  ALTER TABLE dbo.contact_channels
    ADD CONSTRAINT FK_ContactChannels_Tenants
    FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id)

-- UNIQUE: un canal/channelUserId por tenant (sin importar a qué contacto pertenece)
-- Evita que el mismo número de WhatsApp aparezca en dos contactos del mismo tenant
IF NOT EXISTS (
  SELECT * FROM sys.indexes 
  WHERE name = 'UQ_ContactChannels_TenantChannelUser' 
    AND object_id = OBJECT_ID('dbo.contact_channels')
)
  CREATE UNIQUE INDEX UQ_ContactChannels_TenantChannelUser
    ON dbo.contact_channels (tenantId, channel, channelUserId)
    WHERE isActive = 1
```

### 3.4 Identidad primaria del contacto

La **identidad primaria** es la primera forma en que el cliente contactó a la empresa. Se almacena en:

- `contacts.channel` — canal de origen (inmutable después de la primera asignación)
- `contacts.channelUserId` — ID en ese canal (inmutable después de la primera asignación)
- `contacts.sourceChannel` — mismo valor que `channel` (redundante, explícita para queries CRM)

Cuando el sistema recibe un mensaje de un canal y el contacto no existe, crea el contacto con el canal de origen como identidad primaria. Si el contacto ya existe por otro canal, el nuevo canal se agrega a `contact_channels` con `isPrimary = 0`.

### 3.5 Estrategia de deduplicación

**Cuándo se detecta un duplicado:** un agente observa que dos contactos en el CRM son la misma persona. La deduplicación es siempre manual — no automática — en Fase 4. La deduplicación automática (por coincidencia de email o teléfono) se evalúa en Fase 5.

**Flujo de merge manual:**

```
1. Agente selecciona contacto A (maestro) y contacto B (duplicado).
2. El sistema:
   a. Mueve todos los canales de contact_channels de B hacia A (UPDATE contactId = A.id).
   b. Mueve todas las conversaciones de B hacia A (UPDATE conversations.primaryContactId = A.id).
   c. Actualiza contacts B:
      SET primaryContactId = A.id, mergedAt = NOW(), mergedBy = userId, deletedAt = NOW()
   d. Inserta los datos de B que A no tiene (email, phone, company, tags) en A si los campos están vacíos.
   e. El contacto B queda con soft delete — no aparece en listas pero los datos se conservan para auditoría.
3. Emite evento Socket.IO 'contactMerged' al room tenant:{tenantId}.
```

**Resultado:** El contacto A es el maestro con todos los canales y toda la historia. El contacto B es el duplicado soft-deleted con `primaryContactId = A.id`.

**Nota de implementación:** El merge es una operación atómica — debe ejecutarse en una transacción SQL. Si falla en cualquier paso, se hace rollback completo.

### 3.6 Lookup de contacto por canal entrante

Cuando llega un mensaje por WhatsApp/Telegram, el sistema necesita encontrar el contacto asociado al número/chatId. El lookup usa la siguiente jerarquía:

```
1. Buscar en contact_channels: WHERE tenantId = @t AND channel = @c AND channelUserId = @uid AND isActive = 1
   → Si encuentra: devuelve contactId

2. Si no encuentra en contact_channels:
   Buscar en contacts directamente:
   WHERE tenantId = @t AND channel = @c AND channelUserId = @uid
   → Si encuentra: migrar ese contacto a contact_channels (backfill), devolver id

3. Si no encuentra: crear contacto nuevo + registro en contact_channels
```

Esta jerarquía garantiza compatibilidad retroactiva con contactos creados antes de que existiera `contact_channels`.

---

## 4. Historial Unificado 360°

### 4.1 Definición de vista 360°

La vista 360° de un contacto muestra:

1. Los datos del contacto (identidad, empresa, canales, tags, score)
2. Todos los canales por los que ha contactado (`contact_channels`)
3. Todas las conversaciones de ese contacto en todos los canales
4. Métricas de relación (total de conversaciones, primera interacción, última interacción, canal más usado)

### 4.2 Modelo de asociación conversación-contacto

Las conversaciones se asocian a un contacto a través de `conversations.primaryContactId` (columna ya existe con valor NULL). El flujo de asociación:

```
Mensaje entrante por WhatsApp/Telegram
  → findOrCreateContactByChannel(tenantId, channel, channelUserId, displayName)
  → findOrCreateConversationByParticipant(...) [ya existe en channelBase.js]
  → UPDATE conversations SET primaryContactId = contacto.id WHERE id = conversacion.id
```

**La columna `primaryContactId` ya existe en `conversations` como FK futuro.** No requiere migración de schema — solo actualización del código de `channelBase.js` para rellenarla al crear conversaciones.

### 4.3 Query del historial unificado

Query para obtener todas las conversaciones de un contacto:

```sql
-- Query principal: historial 360° de un contacto
SELECT 
  c.id,
  c.channel,
  c.status,
  c.lastMessage,
  c.createdAt,
  c.closedAt,
  c.priority,
  -- Agente asignado
  u.username AS assignedAgentName
FROM dbo.conversations c
LEFT JOIN dbo.tenant_members tm ON c.assignedToMember = tm.id
LEFT JOIN dbo.users u ON tm.userId = u.id
WHERE 
  c.tenantId = @tenantId
  AND c.primaryContactId = @contactId
  AND c.deletedAt IS NULL   -- cuando se implemente soft delete en conversations
ORDER BY c.createdAt DESC
OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY
```

**Índice necesario para esta query:** `IX_Conversations_Contact` (ver sección 6).

### 4.4 Métricas calculadas de la vista 360°

Estas métricas se calculan en el service (no se almacenan en DB) al cargar el perfil del contacto:

```js
const contactStats = {
  totalConversations: conversations.length,
  openConversations: conversations.filter(c => c.status === 'open').length,
  resolvedConversations: conversations.filter(c => c.status === 'resolved').length,
  firstInteraction: conversations.at(-1)?.createdAt ?? null,   // la más antigua
  lastInteraction: conversations[0]?.createdAt ?? null,         // la más reciente
  channelBreakdown: {
    whatsapp: conversations.filter(c => c.channel === 'whatsapp').length,
    telegram: conversations.filter(c => c.channel === 'telegram').length,
    web: conversations.filter(c => c.channel === 'web').length,
  },
  dominantChannel: /* canal con más conversaciones */,
};
```

### 4.5 Paginación del historial

El historial de conversaciones de un contacto se pagina. Parámetros del endpoint futuro:

```
GET /api/contacts/:id/conversations?page=1&limit=20&status=open|resolved|all
```

`limit` máximo: 50 (`MAX_HISTORY_PAGE_SIZE = 50`).

---

## 5. Campos Personalizados por Tenant

### 5.1 Requisito

Cada tenant puede definir campos propios para sus contactos. Ejemplo: un tenant de salud puede agregar "Fecha de último examen", un tenant de ventas puede agregar "Presupuesto disponible".

### 5.2 Decisión: JSON en columna `customFields` (ya existe)

**Decisión:** Columna `customFields NVARCHAR(MAX)` que almacena un JSON object con clave-valor arbitrario.

**Descartado:** Tabla EAV (`contact_attributes` con filas tipo `(contactId, key, value, type)`).

**Comparativa de trade-offs:**

| Criterio | JSON en columna | Tabla EAV |
|----------|----------------|-----------|
| Flexibilidad de schema | Alta — cualquier clave sin migración | Alta |
| Rendimiento de lectura | Una sola columna en SELECT | JOIN adicional por cada campo |
| Indexación de campos custom | No indexable por campo específico | Indexable (pero complejo) |
| Consultas sobre campos custom | `JSON_VALUE(customFields, '$.campo')` — lento sin índice | WHERE key = 'campo' — más rápido |
| Validación de tipos | Solo en aplicación (no en DB) | Puede validarse en DB |
| Complejidad de implementación | Baja | Alta (schema extra, service extra) |
| Compatibilidad con SQL Server | `ISJSON()` + `JSON_VALUE()` disponibles en SQL Server 2016+ | Estándar SQL |
| Veredicto | Seleccionado para Fase 4 | Evaluar en Fase 5 si las queries sobre campos custom se vuelven críticas |

**Razón de la elección:** La columna `customFields` ya existe. Para Fase 4 el CRM no requiere búsquedas performantes sobre valores de campos custom — solo mostrar y editar el perfil del contacto. El modelo EAV agrega complejidad de implementación sin un beneficio medible en Fase 4.

### 5.3 Tabla `contact_custom_field_definitions`

Para que la UI pueda renderizar un formulario dinámico con los campos correctos, se necesita una tabla de definiciones por tenant:

```sql
IF NOT EXISTS (
  SELECT * FROM sys.objects 
  WHERE object_id = OBJECT_ID(N'[dbo].[contact_custom_field_definitions]') AND type = N'U'
)
BEGIN
  CREATE TABLE [dbo].[contact_custom_field_definitions] (
    id          NVARCHAR(50)    PRIMARY KEY,
    tenantId    NVARCHAR(50)    NOT NULL,       -- FK → tenants.id
    fieldKey    NVARCHAR(100)   NOT NULL,       -- clave en el JSON customFields: 'budget', 'last_exam'
    label       NVARCHAR(200)   NOT NULL,       -- etiqueta visible: 'Presupuesto', 'Último examen'
    fieldType   NVARCHAR(50)    NOT NULL DEFAULT 'text',
                                -- 'text' | 'number' | 'date' | 'boolean' | 'select'
    options     NVARCHAR(MAX)   NULL,           -- JSON array para tipo 'select': ["Opción A", "Opción B"]
    isRequired  BIT             NOT NULL DEFAULT 0,
    displayOrder INT            NOT NULL DEFAULT 0,  -- orden en el formulario
    isActive    BIT             NOT NULL DEFAULT 1,
    createdAt   DATETIME2       NOT NULL DEFAULT SYSUTCDATETIME(),
    updatedAt   DATETIME2       NOT NULL DEFAULT SYSUTCDATETIME()
  )
END

-- UNIQUE: no duplicar fieldKey por tenant
IF NOT EXISTS (
  SELECT * FROM sys.indexes 
  WHERE name = 'UQ_ContactCustomField_TenantKey' 
    AND object_id = OBJECT_ID('dbo.contact_custom_field_definitions')
)
  ALTER TABLE dbo.contact_custom_field_definitions
    ADD CONSTRAINT UQ_ContactCustomField_TenantKey UNIQUE (tenantId, fieldKey)

-- FK: tenantId → tenants.id
IF NOT EXISTS (
  SELECT * FROM sys.foreign_keys 
  WHERE name = 'FK_ContactCustomFieldDefs_Tenants'
)
  ALTER TABLE dbo.contact_custom_field_definitions
    ADD CONSTRAINT FK_ContactCustomFieldDefs_Tenants
    FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id)
```

### 5.4 Flujo de uso de campos personalizados

```
1. Admin del tenant define campos via:
   POST /api/tenants/:id/contact-fields
   { fieldKey: 'budget', label: 'Presupuesto', fieldType: 'number', isRequired: false }

2. La UI de contacto llama:
   GET /api/tenants/:id/contact-fields
   → Devuelve lista de definiciones para renderizar el formulario dinámico.

3. Al guardar el contacto, el frontend envía:
   PUT /api/contacts/:id
   { ..., customFields: { "budget": 50000, "last_exam": "2026-01-15" } }

4. El backend valida que las claves en customFields correspondan a fieldKeys definidos.
   Las claves no definidas se permiten (no se eliminan) para compatibilidad retroactiva.
```

### 5.5 Tipos de campo soportados en Fase 4

| fieldType | Valor JSON | Validación en backend |
|-----------|-----------|----------------------|
| `text` | string | maxLength: 1000 |
| `number` | number | isFinite, no NaN |
| `date` | string ISO 8601 | `new Date(v).toISOString()` debe ser válido |
| `boolean` | boolean | typeof === 'boolean' |
| `select` | string | debe estar en el array `options` de la definición |

---

## 6. Índices Recomendados

### 6.1 Índices existentes (no crear)

| Índice | Tabla | Ya existe |
|--------|-------|-----------|
| `UQ_Contacts_ChannelIdentity` | contacts (tenantId, channel, channelUserId) WHERE NOT NULL | Sí — T15 |

### 6.2 Índices nuevos a crear

#### En `contacts`

```sql
-- Buscar por teléfono (query frecuente en lookup de webhook)
IF NOT EXISTS (
  SELECT * FROM sys.indexes 
  WHERE name = 'IX_Contacts_Tenant_Phone' 
    AND object_id = OBJECT_ID('dbo.contacts')
)
  CREATE INDEX IX_Contacts_Tenant_Phone 
    ON dbo.contacts (tenantId, phone)
    WHERE phone IS NOT NULL

-- Buscar por email
IF NOT EXISTS (
  SELECT * FROM sys.indexes 
  WHERE name = 'IX_Contacts_Tenant_Email' 
    AND object_id = OBJECT_ID('dbo.contacts')
)
  CREATE INDEX IX_Contacts_Tenant_Email
    ON dbo.contacts (tenantId, email)
    WHERE email IS NOT NULL

-- Listar contactos de un tenant con paginación (orderBy createdAt)
-- IX_Conversations_Tenant ya existe como patrón. Mismo patrón para contacts.
IF NOT EXISTS (
  SELECT * FROM sys.indexes 
  WHERE name = 'IX_Contacts_Tenant_Status_Created' 
    AND object_id = OBJECT_ID('dbo.contacts')
)
  CREATE INDEX IX_Contacts_Tenant_Status_Created
    ON dbo.contacts (tenantId, status, createdAt DESC)
    WHERE deletedAt IS NULL

-- Buscar por nombre (LIKE '%term%') — índice no mejora LIKE con % inicial pero sí ayuda
-- con ORDER BY en paginación después del filtrado en memoria
IF NOT EXISTS (
  SELECT * FROM sys.indexes 
  WHERE name = 'IX_Contacts_Tenant_Name' 
    AND object_id = OBJECT_ID('dbo.contacts')
)
  CREATE INDEX IX_Contacts_Tenant_Name
    ON dbo.contacts (tenantId, name, lastName)
    WHERE deletedAt IS NULL

-- Buscar duplicados por primaryContactId (para resolver merges)
IF NOT EXISTS (
  SELECT * FROM sys.indexes 
  WHERE name = 'IX_Contacts_PrimaryContact' 
    AND object_id = OBJECT_ID('dbo.contacts')
)
  CREATE INDEX IX_Contacts_PrimaryContact
    ON dbo.contacts (primaryContactId)
    WHERE primaryContactId IS NOT NULL
```

#### En `conversations` (índice nuevo para historial 360°)

```sql
-- Query del historial 360° de un contacto
IF NOT EXISTS (
  SELECT * FROM sys.indexes 
  WHERE name = 'IX_Conversations_Contact' 
    AND object_id = OBJECT_ID('dbo.conversations')
)
  CREATE INDEX IX_Conversations_Contact
    ON dbo.conversations (tenantId, primaryContactId, createdAt DESC)
    WHERE primaryContactId IS NOT NULL
```

#### En `contact_channels`

```sql
-- Lookup por contactId (listar canales de un contacto)
IF NOT EXISTS (
  SELECT * FROM sys.indexes 
  WHERE name = 'IX_ContactChannels_Contact' 
    AND object_id = OBJECT_ID('dbo.contact_channels')
)
  CREATE INDEX IX_ContactChannels_Contact
    ON dbo.contact_channels (contactId, isActive)
```

### 6.3 Query de paginación con los índices

Query estándar para listar contactos de un tenant con paginación (el endpoint existente `GET /api/contacts` debe adaptarse):

```sql
SELECT 
  id, name, lastName, email, phone, company, status, channel,
  leadScore, customerValue, lastInteractionAt, tags, createdAt
FROM dbo.contacts
WHERE 
  tenantId = @tenantId
  AND deletedAt IS NULL
  AND (@status IS NULL OR status = @status)
  AND (@search IS NULL 
       OR name LIKE '%' + @search + '%' 
       OR lastName LIKE '%' + @search + '%'
       OR email LIKE '%' + @search + '%'
       OR phone LIKE '%' + @search + '%')
ORDER BY createdAt DESC
OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY
```

`@pageSize` máximo: `MAX_PAGE_SIZE = 100` (constante en el service).

---

## 7. Migraciones SQL desde el Schema Actual

### 7.1 Columnas a agregar en `contacts`

Todas las migraciones son idempotentes con el patrón `IF NOT EXISTS` de SQL Server.

```sql
-- lastName
IF NOT EXISTS (
  SELECT * FROM sys.columns 
  WHERE object_id = OBJECT_ID('dbo.contacts') AND name = 'lastName'
)
  ALTER TABLE dbo.contacts ADD lastName NVARCHAR(200) NULL

-- jobTitle
IF NOT EXISTS (
  SELECT * FROM sys.columns 
  WHERE object_id = OBJECT_ID('dbo.contacts') AND name = 'jobTitle'
)
  ALTER TABLE dbo.contacts ADD jobTitle NVARCHAR(200) NULL

-- industry
IF NOT EXISTS (
  SELECT * FROM sys.columns 
  WHERE object_id = OBJECT_ID('dbo.contacts') AND name = 'industry'
)
  ALTER TABLE dbo.contacts ADD industry NVARCHAR(100) NULL

-- address
IF NOT EXISTS (
  SELECT * FROM sys.columns 
  WHERE object_id = OBJECT_ID('dbo.contacts') AND name = 'address'
)
  ALTER TABLE dbo.contacts ADD address NVARCHAR(500) NULL

-- city
IF NOT EXISTS (
  SELECT * FROM sys.columns 
  WHERE object_id = OBJECT_ID('dbo.contacts') AND name = 'city'
)
  ALTER TABLE dbo.contacts ADD city NVARCHAR(100) NULL

-- country
IF NOT EXISTS (
  SELECT * FROM sys.columns 
  WHERE object_id = OBJECT_ID('dbo.contacts') AND name = 'country'
)
  ALTER TABLE dbo.contacts ADD country NVARCHAR(100) NULL DEFAULT 'Colombia'

-- leadScore
IF NOT EXISTS (
  SELECT * FROM sys.columns 
  WHERE object_id = OBJECT_ID('dbo.contacts') AND name = 'leadScore'
)
  ALTER TABLE dbo.contacts ADD leadScore INT NULL

-- customerValue
IF NOT EXISTS (
  SELECT * FROM sys.columns 
  WHERE object_id = OBJECT_ID('dbo.contacts') AND name = 'customerValue'
)
  ALTER TABLE dbo.contacts ADD customerValue INT NULL

-- sourceChannel
IF NOT EXISTS (
  SELECT * FROM sys.columns 
  WHERE object_id = OBJECT_ID('dbo.contacts') AND name = 'sourceChannel'
)
  ALTER TABLE dbo.contacts ADD sourceChannel NVARCHAR(50) NULL

-- primaryContactId (FK self-referencing — sin FK constraint para zero-downtime)
IF NOT EXISTS (
  SELECT * FROM sys.columns 
  WHERE object_id = OBJECT_ID('dbo.contacts') AND name = 'primaryContactId'
)
  ALTER TABLE dbo.contacts ADD primaryContactId NVARCHAR(50) NULL

-- mergedAt
IF NOT EXISTS (
  SELECT * FROM sys.columns 
  WHERE object_id = OBJECT_ID('dbo.contacts') AND name = 'mergedAt'
)
  ALTER TABLE dbo.contacts ADD mergedAt DATETIME2 NULL

-- mergedBy
IF NOT EXISTS (
  SELECT * FROM sys.columns 
  WHERE object_id = OBJECT_ID('dbo.contacts') AND name = 'mergedBy'
)
  ALTER TABLE dbo.contacts ADD mergedBy NVARCHAR(50) NULL

-- deletedAt (soft delete)
IF NOT EXISTS (
  SELECT * FROM sys.columns 
  WHERE object_id = OBJECT_ID('dbo.contacts') AND name = 'deletedAt'
)
  ALTER TABLE dbo.contacts ADD deletedAt DATETIME2 NULL
```

### 7.2 Tablas nuevas a crear

En orden (respetando FKs):

```
1. contact_channels              (FK → contacts + tenants)
2. contact_custom_field_definitions (FK → tenants)
```

Ver definiciones completas en secciones 3.3 y 5.3.

### 7.3 Índices nuevos a crear

Ver sección 6.2. Cada índice tiene su propio bloque `IF NOT EXISTS`.

### 7.4 Índice en `conversations`

El índice `IX_Conversations_Contact` en `conversations(tenantId, primaryContactId)` (sección 6.2) requiere que la columna `primaryContactId` ya exista — ya existe según `DATABASE.md`.

### 7.5 Orden de ejecución en initDb.js

Agregar a continuación del paso 17 (`api_tokens`) y antes de los pasos 18-19 (tablas de asignación de T22):

```
18. Migraciones de contacts (nuevas columnas + índices nuevos en contacts)
19. contact_channels                (FK → contacts + tenants)
20. contact_custom_field_definitions (FK → tenants)
21. Índice IX_Conversations_Contact en conversations
22. agent_capacity                  (T22)
23. tenant_assignment_config        (T22)
```

---

## 8. Contrato de Service: contactsService.js

### 8.1 Funciones existentes (mantener compatibilidad)

Las funciones actuales en `contactsService.js` no cambian su signatura. Internamente se adaptan para:
- Filtrar `WHERE deletedAt IS NULL` en queries de listado
- Soportar los nuevos campos opcionales en `createContact` y `updateContact`

### 8.2 Funciones nuevas a agregar

```js
/**
 * Finds a contact by channel identity.
 * Checks contact_channels first, then contacts.channel directly (backward compat).
 * Creates contact + channel record if not found.
 */
async function findOrCreateContactByChannel(tenantId, channel, channelUserId, displayName)

/**
 * Returns all channels for a contact.
 */
async function getContactChannels(contactId, tenantId)

/**
 * Adds a new channel to an existing contact.
 * Throws if the channelUserId is already associated with another contact in the same tenant.
 */
async function addChannelToContact(contactId, tenantId, channel, channelUserId, channelUserName)

/**
 * Returns all conversations for a contact, paginated, across all channels.
 */
async function getContactConversations(contactId, tenantId, options)
// options: { page, limit, status }

/**
 * Returns computed 360° stats for a contact.
 */
async function getContactStats(contactId, tenantId)

/**
 * Merges contactB into contactA. Atomic operation.
 * Moves channels and conversations from B to A. Soft-deletes B.
 */
async function mergeContacts(masterContactId, duplicateContactId, tenantId, userId)

/**
 * Soft-deletes a contact. Does not delete conversations.
 */
async function softDeleteContact(contactId, tenantId)

/**
 * Returns custom field definitions for a tenant.
 */
async function getCustomFieldDefinitions(tenantId)

/**
 * Creates or updates a custom field definition for a tenant.
 */
async function upsertCustomFieldDefinition(tenantId, definition)
```

### 8.3 Integración con channelBase.js

La función `findOrCreateConversationByParticipant` en `channelBase.js` debe invocar `findOrCreateContactByChannel` y luego actualizar `conversations.primaryContactId`. Esta integración es el punto clave que conecta el CRM con el flujo de mensajes entrantes.

Pseudocódigo de integración:

```js
// En channelBase.js — findOrCreateConversationByParticipant
async function findOrCreateConversationByParticipant(participantId, displayName, channel, tenantId) {
  // 1. Buscar o crear contacto
  const contact = await contactsService.findOrCreateContactByChannel(
    tenantId, channel, participantId, displayName
  );

  // 2. Buscar conversación activa (open o waiting) para este participante
  let conversation = await findActiveConversation(tenantId, participantId, channel);

  // 3. Si no existe, crear nueva y asociar al contacto
  if (!conversation) {
    conversation = await createConversation({
      tenantId, channel, participantId,
      name: displayName,
      primaryContactId: contact.id,
      status: 'open',
    });
  }

  return { conversation, contact };
}
```

---

## 9. Decisiones de Trade-off

| Decisión | Opción A | Opción B | Elegida | Razón |
|----------|----------|----------|---------|-------|
| Campos custom | JSON columna `customFields` | Tabla EAV | JSON columna | La columna ya existe. El EAV no aporta ventajas medibles en Fase 4. Las búsquedas sobre campos custom no son requerimiento en Fase 4. |
| Multi-canal | Tabla `contact_channels` pura | Híbrido (columnas de conveniencia + tabla) | Híbrido | Las columnas `whatsappPhone`, `telegramId`, `channel`, `channelUserId` ya existen y hay código que las usa. Migración incremental evita romper compatibilidad. |
| Deduplicación | Automática (por email/teléfono) | Manual (el agente elige) | Manual en Fase 4 | La deduplicación automática genera falsos positivos que dañan la experiencia. La lógica de merge manual es más simple y predecible. |
| Soft delete | En `contacts` (columna `deletedAt`) | En tabla `contacts_deleted` separada | `deletedAt` en contacts | Patrón estándar. Compatible con el resto del schema (conversations ya tiene `closedAt`). |
| Historial 360° | Vista SQL calculada (VIEW) | Query en el service | Query en el service | No hay soporte para vistas gestionadas en el patrón de initDb.js. La query parametrizada es más mantenible. |
| FK self-referencing primaryContactId | Con FK constraint | Sin FK (zero-downtime) | Sin FK | Un contacto merged puede apuntar a un maestro. La FK constraint complica el orden de inserts. Misma decisión que DB-01 con assignedToMember. |

---

## 10. Compatibilidad con Arquitectura Existente

### 10.1 Fallback en memoria

`contactsService.js` tiene un array `contacts[]` en memoria. Las funciones nuevas (`getContactChannels`, `mergeContacts`, etc.) tienen su implementación de fallback con arrays en memoria:

```js
// Fallback in-memory para contact_channels
let contactChannelsMemory = [];

// Fallback in-memory para contact_custom_field_definitions
let customFieldDefsMemory = [];
```

### 10.2 Multi-tenant

Todas las tablas nuevas tienen `tenantId NOT NULL`. Todas las queries filtran por `tenantId`. Un agente de Tenant A no puede leer ni modificar contactos de Tenant B.

### 10.3 Endpoint existente GET /api/contacts

El endpoint actual `GET /api/contacts` devuelve la lista de contactos. Debe adaptarse para:
- Filtrar `WHERE deletedAt IS NULL`
- Soportar el parámetro `?search=term` para búsqueda por nombre/email/teléfono
- Devolver los campos nuevos en el payload de respuesta

Los payloads actuales solo incluyen columnas existentes — agregar columnas nuevas no rompe los clientes existentes (son campos adicionales en el JSON).

### 10.4 Endpoint existente POST /api/contacts

Acepta campos nuevos opcionales. Los campos no enviados quedan en NULL. No hay breaking change.

### 10.5 Endpoints nuevos requeridos

La implementación de este diseño requiere los siguientes endpoints nuevos (fuera del scope de T23):

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| GET | /api/contacts/:id/channels | JWT | Canales de comunicación del contacto |
| POST | /api/contacts/:id/channels | JWT | Agregar canal a un contacto |
| DELETE | /api/contacts/:id/channels/:channelId | JWT | Desvincular canal |
| GET | /api/contacts/:id/conversations | JWT | Historial 360° de conversaciones |
| GET | /api/contacts/:id/stats | JWT | Métricas calculadas del contacto |
| POST | /api/contacts/merge | JWT + admin | Merge de dos contactos |
| DELETE | /api/contacts/:id | JWT + admin | Soft delete del contacto |
| GET | /api/tenants/:id/contact-fields | JWT | Definiciones de campos custom |
| POST | /api/tenants/:id/contact-fields | JWT + admin | Crear campo custom |
| PUT | /api/tenants/:id/contact-fields/:fieldId | JWT + admin | Actualizar campo custom |

---

*Documento producido por: product-owner--architect-superior--connex*
*Tarea T23 — Estado: ESPECIFICADO*
