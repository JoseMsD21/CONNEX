# CONNEX — Reglas de Negocio: Asignación Automática de Conversaciones

> **Version:** 1.0
> **Fecha:** 2026-06-01
> **Estado:** IMPLEMENTADO Y COMPLETO — F4-1 Asignación Automática completada. assignmentService.js operativo con 11 tests.
> **Owner:** product-owner--architect-superior--connex
> **Tarea:** T22
>
> Este documento es el contrato de diseño para el motor de asignación automática de conversaciones.
> Ningún código de implementación debe escribirse sin referencia a este documento.
> Toda desviación del diseño aquí descrito requiere aprobación del arquitecto antes de codificar.

---

## Table of Contents

1. [Contexto y Alcance](#1-contexto-y-alcance)
2. [Estados del Agente](#2-estados-del-agente)
3. [Algoritmo de Asignación](#3-algoritmo-de-asignación)
4. [Métricas de Carga](#4-métricas-de-carga)
5. [Reglas de Overflow](#5-reglas-de-overflow)
6. [Configuración por Tenant](#6-configuración-por-tenant)
7. [Esquema de Base de Datos](#7-esquema-de-base-de-datos)
8. [Eventos Socket.IO](#8-eventos-socketio)
9. [Contrato de Service: assignmentService.js](#9-contrato-de-service-assignmentservicejs)
10. [Decisiones de Trade-off](#10-decisiones-de-trade-off)
11. [Compatibilidad con Arquitectura Existente](#11-compatibilidad-con-arquitectura-existente)

---

## 1. Contexto y Alcance

### Situación actual

Las conversaciones entrantes (por WhatsApp, Telegram, web) llegan al sistema y quedan en estado `open` sin agente asignado. Los endpoints `PUT /api/chat/conversations/:id/assign` y `PUT /api/chat/conversations/:id/status` existen para asignación manual. La columna `assignedToMember` en `conversations` apunta a `tenant_members.id` (DB-01 resuelto).

La tabla `agents` es legacy. El sistema activo usa `tenant_members` como la fuente de verdad de agentes. Toda lógica nueva de asignación opera sobre `tenant_members`, no sobre `agents`.

### Qué resuelve este documento

Define el motor de asignación automática que se activa cuando llega una conversación nueva y el tenant tiene el modo de asignación configurado como `automatic`. Incluye:

- Cómo seleccionar el agente correcto
- Qué pasa cuando no hay agente disponible
- Qué parámetros puede configurar cada tenant
- Qué tabla de DB soporta estas reglas
- Qué eventos Socket.IO comunican los cambios de carga

---

## 2. Estados del Agente

### 2.1 Enum de estados

El estado operacional de un agente en un tenant se define con cuatro valores posibles:

| Estado | Valor string | Descripción | Recibe conversaciones nuevas |
|--------|-------------|-------------|------------------------------|
| Disponible | `online` | El agente está activo y puede tomar conversaciones | Sí, si no superó su límite |
| Ocupado | `busy` | El agente está activo pero en su límite de conversaciones | No — solo recibe si hay overflow forzado |
| Ausente | `away` | El agente está conectado pero se marcó como ausente temporalmente | No |
| Desconectado | `offline` | El agente no está activo (no tiene sesión abierta o se desconectó) | No |

> **Nota de implementación:** El estado `busy` es calculado automáticamente por el sistema cuando el número de conversaciones activas del agente alcanza `maxConcurrentConversations`. El agente no puede establecer `busy` manualmente — solo `online`, `away` y `offline`.

### 2.2 Transiciones permitidas

```
offline ──────────────────────► online
   ▲                               │
   │                               ▼
   │                             away
   │                               │
   │                               ▼
   └──────────────────────────── away
   └──────────────────────────── online

online ───────────── (sistema automático) ──────► busy
busy ────────────── (sistema automático) ──────► online  (cuando libera conversación)

Cualquier estado ──────────────────────────────► offline  (si la sesión expira)
```

**Reglas de transición:**
- Un agente solo puede pasar a `online` o `away` de forma manual (el agente lo establece desde la UI).
- Un agente pasa a `offline` cuando: cierra sesión explícitamente, o el socket desconecta y no reconecta en `AGENT_RECONNECT_GRACE_PERIOD_SECONDS = 30` segundos.
- Un agente pasa a `busy` cuando el sistema detecta que sus conversaciones activas = `maxConcurrentConversations`.
- Un agente pasa de `busy` a `online` cuando cierra o resuelve una conversación y su recuento cae por debajo del límite.
- No existe transición directa de `offline` a `busy` — siempre pasa por `online` primero.

### 2.3 Almacenamiento del estado

El estado operacional se almacena en la tabla `agent_capacity` (definida en sección 7), columna `currentStatus`. No se almacena en `tenant_members` para mantener el schema de membresía separado de la disponibilidad operacional.

---

## 3. Algoritmo de Asignación

### 3.1 Algoritmo seleccionado: Least-Loaded con Round-Robin como desempate

**Decisión:** Least-loaded (menor carga absoluta) con round-robin como criterio de desempate.

**Razón de la elección:**

| Algoritmo | Pros | Contras | Veredicto |
|-----------|------|---------|-----------|
| Round-robin puro | Simple, predecible | Ignora la carga real — puede sobrecargar agentes lentos | Descartado |
| Least-loaded | Equitativo en carga real | Requiere contar conversaciones activas | Seleccionado |
| Skill-based | Óptimo para equipos especializados | Requiere definir habilidades por agente — complejidad Fase 5 | Reservado para Fase 5 |

### 3.2 Definición de "carga" de un agente

La **carga** de un agente se mide como el número de conversaciones en estado `open` o `waiting` asignadas a ese agente dentro del tenant. Las conversaciones en estado `resolved` no cuentan.

```
carga(agente) = COUNT(conversations WHERE assignedToMember = agente.memberId 
                      AND status IN ('open', 'waiting') 
                      AND tenantId = tenant.id)
```

El **porcentaje de carga** se calcula sobre el límite configurado:

```
porcentajeCarga(agente) = carga(agente) / maxConcurrentConversations * 100
```

### 3.3 Pasos del algoritmo

Dado que llega una conversación nueva al tenant `T`:

```
1. Obtener lista de miembros del tenant T con rol 'agent' o 'admin' 
   que tienen currentStatus = 'online' en agent_capacity.

2. Filtrar por: carga(agente) < maxConcurrentConversations del agente.
   → Candidatos elegibles.

3. Si candidatos elegibles = 0: ir a sección 5 (overflow).

4. Entre los candidatos, seleccionar el que tenga menor carga absoluta.
   → Si empate en carga absoluta: seleccionar el agente con lastAssignedAt más antiguo (round-robin).
   → Si sigue el empate (lastAssignedAt igual o nulo): seleccionar por orden de joinedAt ascendente.

5. Asignar la conversación al agente seleccionado:
   a. UPDATE conversations SET assignedToMember = agente.id, assignedAt = NOW()
   b. UPDATE agent_capacity SET activeConversations = activeConversations + 1, lastAssignedAt = NOW()
   c. Si activeConversations = maxConcurrentConversations: UPDATE currentStatus = 'busy'
   d. Emitir eventos Socket.IO (ver sección 8).
   e. Insertar registro en conversation_audit (action = 'auto_assigned').

6. Retornar el agente asignado.
```

### 3.4 Función de selección — pseudocódigo preciso

```js
// Constantes de configuración de plataforma (no configurables por tenant en Fase 4)
const ASSIGNABLE_ROLES = ['agent', 'admin', 'owner'];

async function selectBestAgent(tenantId, excludeMemberIds = []) {
  const candidates = await getEligibleAgents(tenantId, excludeMemberIds);
  if (candidates.length === 0) return null;

  // Ordenar: menor carga → lastAssignedAt más antiguo → joinedAt más antiguo
  candidates.sort((a, b) => {
    if (a.activeConversations !== b.activeConversations) {
      return a.activeConversations - b.activeConversations;
    }
    if (a.lastAssignedAt !== b.lastAssignedAt) {
      return new Date(a.lastAssignedAt || 0) - new Date(b.lastAssignedAt || 0);
    }
    return new Date(a.joinedAt) - new Date(b.joinedAt);
  });

  return candidates[0];
}

async function getEligibleAgents(tenantId, excludeMemberIds) {
  // Devuelve miembros con rol asignable, online, y bajo el límite de carga
  // SQL: JOIN tenant_members + agent_capacity
  // WHERE currentStatus = 'online'
  // AND activeConversations < maxConcurrentConversations
  // AND id NOT IN excludeMemberIds
}
```

---

## 4. Métricas de Carga

### 4.1 Métricas almacenadas en `agent_capacity`

| Métrica | Columna | Tipo | Descripción |
|---------|---------|------|-------------|
| Conversaciones activas | `activeConversations` | INT | Contador en tiempo real — se incrementa en asignación, decrementa en cierre |
| Límite máximo | `maxConcurrentConversations` | INT | Configurable por agente; default del tenant si no se especifica |
| Última asignación | `lastAssignedAt` | DATETIME2 | Timestamp de la última vez que se le asignó una conversación |
| Estado operacional | `currentStatus` | NVARCHAR(20) | `online` \| `away` \| `offline` \| `busy` |
| Tiempo promedio de respuesta | `avgResponseTimeSeconds` | INT NULL | Media móvil de los últimos 50 mensajes respondidos — actualizable en background |

### 4.2 Contador en tiempo real vs. consulta en DB

**Decisión:** El contador `activeConversations` es una columna desnormalizada en `agent_capacity` que se mantiene sincronizada mediante:

1. **Incremento:** cuando se asigna una conversación (auto o manual) al agente.
2. **Decremento:** cuando una conversación pasa a estado `resolved` o `closed`.
3. **Resincronización:** un job periódico (o al inicio del servidor) puede recalcular `activeConversations` desde `conversations` para corregir drift. Esto se implementa como función `recalculateAgentLoad(tenantId)` en `assignmentService.js`.

**Razón:** Una consulta COUNT en cada asignación es correcta pero lenta en tenants con muchas conversaciones. La columna desnormalizada permite la selección del agente con una sola lectura. El drift es tolerable porque el resync existe.

### 4.3 Tiempo promedio de respuesta

`avgResponseTimeSeconds` es un indicador secundario — no se usa en el algoritmo de selección en Fase 4. Se calcula como:

```
avgResponseTime = media de (createdAt del primer mensaje del agente - createdAt del primer mensaje del cliente)
en las últimas 50 conversaciones resueltas
```

Se actualiza de forma asíncrona mediante un job que corre cuando se cierra una conversación. No bloquea el flujo de asignación.

---

## 5. Reglas de Overflow

El overflow ocurre cuando todos los agentes elegibles tienen `activeConversations >= maxConcurrentConversations` o todos están en estado `away` / `offline`.

### 5.1 Estrategia seleccionada: Cola de espera con bot de bienvenida

**Decisión:** Cola de espera + mensaje automático de bienvenida al cliente.

| Estrategia | Pros | Contras | Veredicto |
|------------|------|---------|-----------|
| Asignación forzada | Simple, inmediato | Daña la experiencia del agente y del cliente — colas sin control | Descartado |
| Bot fallback (IA) | Excelente experiencia | Requiere integración IA — Fase 3 | Reservado para Fase 3 |
| Cola de espera | Transparente, controlable | Requiere notificar al cliente | Seleccionado para Fase 4 |

### 5.2 Comportamiento en overflow

```
1. La conversación queda en estado 'waiting' (no 'open') con assignedToMember = NULL.
2. El sistema envía un mensaje automático al cliente por el canal de origen:
   - Texto configurable por tenant (campo overflowMessage en tenant_assignment_config)
   - Default: "Hemos recibido tu mensaje. Un agente te atenderá pronto."
3. La conversación entra en la cola de espera ordenada por createdAt ASC.
4. Cada vez que un agente libera una conversación (status → resolved):
   a. El sistema verifica la cola del tenant (conversaciones en 'waiting' sin asignación)
   b. Si hay conversaciones en cola: asigna la más antigua al agente que quedó libre
   c. Emite evento 'conversationDequeued' al room del tenant
5. La cola tiene un límite máximo: maxQueueSize (configurable, default 50).
6. Si la cola está llena: se rechaza la conversación nueva con un mensaje de error al canal.
   La conversación queda registrada en estado 'blocked' para auditoría.
```

### 5.3 Timeout de cola

Si una conversación permanece en estado `waiting` más de `queueTimeoutMinutes` (default: 60 minutos) sin ser asignada:

1. El sistema envía un segundo mensaje al cliente: texto configurable en `queueTimeoutMessage`.
2. La conversación pasa a estado `waiting_timeout` (subestado — no afecta el schema `status` principal que sigue en `waiting`; se registra en `conversation_audit`).
3. Se envía una notificación push (si están configuradas las `notification_prefs`) a todos los agentes del tenant con rol `admin` u `owner`.

### 5.4 Fuera de horario de atención

Si la conversación llega fuera del horario configurado (`businessHours` en `tenant_assignment_config`):

1. La conversación queda en estado `waiting`.
2. Se envía el mensaje configurable `afterHoursMessage` al cliente por el canal de origen.
3. La conversación NO entra en la cola activa — entra en la cola de horario (subqueue) que se procesa cuando comienza el próximo turno de atención.
4. Al inicio del turno (cuando el primer agente pasa a `online`): el sistema drena la subqueue de horario en la cola activa y dispara el algoritmo de asignación.

---

## 6. Configuración por Tenant

### 6.1 Parámetros configurables

Todos los parámetros de asignación se almacenan en la tabla `tenant_assignment_config` (ver sección 7.2). Un tenant puede configurar:

| Parámetro | Columna | Tipo | Default | Descripción |
|-----------|---------|------|---------|-------------|
| Modo de asignación | `assignmentMode` | NVARCHAR(20) | `'manual'` | `manual` \| `automatic` |
| Límite de conversaciones por agente | `defaultMaxConcurrent` | INT | `10` | Se aplica a todos los agentes del tenant salvo que tengan un límite individual en `agent_capacity` |
| Tamaño máximo de la cola | `maxQueueSize` | INT | `50` | Máximo de conversaciones esperando simultáneamente |
| Timeout de cola | `queueTimeoutMinutes` | INT | `60` | Minutos antes de notificar a admins sobre conversaciones sin atender |
| Mensaje de overflow | `overflowMessage` | NVARCHAR(500) | `'Hemos recibido tu mensaje. Un agente te atenderá pronto.'` | Mensaje enviado al cliente cuando todos los agentes están ocupados |
| Mensaje fuera de horario | `afterHoursMessage` | NVARCHAR(500) | `'Nuestro horario de atención es de lunes a viernes de 8am a 6pm. Te responderemos pronto.'` | Mensaje enviado cuando no hay horario activo |
| Mensaje de timeout | `queueTimeoutMessage` | NVARCHAR(500) | `'Pedimos disculpas por la demora. Un agente te contactará a la brevedad.'` | Mensaje enviado al cliente tras el timeout de cola |
| Horario de atención | `businessHours` | NVARCHAR(MAX) | `NULL` | JSON con el horario por día de la semana (ver estructura 6.2) |
| Zona horaria | `timezone` | NVARCHAR(100) | `'America/Bogota'` | Zona horaria para evaluar businessHours |

### 6.2 Estructura JSON de `businessHours`

```json
{
  "monday":    { "enabled": true,  "start": "08:00", "end": "18:00" },
  "tuesday":   { "enabled": true,  "start": "08:00", "end": "18:00" },
  "wednesday": { "enabled": true,  "start": "08:00", "end": "18:00" },
  "thursday":  { "enabled": true,  "start": "08:00", "end": "18:00" },
  "friday":    { "enabled": true,  "start": "08:00", "end": "18:00" },
  "saturday":  { "enabled": false, "start": null,    "end": null    },
  "sunday":    { "enabled": false, "start": null,    "end": null    }
}
```

`NULL` en `businessHours` significa "sin restricción de horario — atención 24/7".

### 6.3 Límite individual por agente

El campo `maxConcurrentConversations` en `agent_capacity` sobreescribe el `defaultMaxConcurrent` del tenant para ese agente específico. Si `maxConcurrentConversations` es NULL en `agent_capacity`, el sistema usa el `defaultMaxConcurrent` del tenant.

Esto permite:
- Agentes senior con mayor capacidad (ej. 15 conversaciones)
- Agentes en entrenamiento con menor capacidad (ej. 3 conversaciones)

### 6.4 Modo manual vs. automático

**Modo `manual`:** El motor de asignación no se activa. Las conversaciones llegan en estado `open` sin agente. Los agentes o admins asignan manualmente via `PUT /api/chat/conversations/:id/assign`. Este es el **modo por defecto** para no romper el comportamiento actual del sistema.

**Modo `automatic`:** El motor de asignación se activa al crear una conversación nueva (`POST /api/chat/conversations`) o al recibir un webhook de canal externo. El algoritmo de la sección 3 se ejecuta sincrónicamente dentro del `webhookQueue` job.

---

## 7. Esquema de Base de Datos

### 7.1 Tabla `agent_capacity`

Tabla nueva. Extiende `tenant_members` con información de disponibilidad operacional. Relación 1-1 con `tenant_members`.

```sql
IF NOT EXISTS (
  SELECT * FROM sys.objects 
  WHERE object_id = OBJECT_ID(N'[dbo].[agent_capacity]') AND type = N'U'
)
BEGIN
  CREATE TABLE [dbo].[agent_capacity] (
    id                        NVARCHAR(50)   PRIMARY KEY,
    memberId                  NVARCHAR(50)   NOT NULL,   -- FK → tenant_members.id
    tenantId                  NVARCHAR(50)   NOT NULL,   -- FK → tenants.id (redundante para queries sin JOIN)
    currentStatus             NVARCHAR(20)   NOT NULL DEFAULT 'offline',
                                             -- 'online' | 'away' | 'offline' | 'busy'
    activeConversations       INT            NOT NULL DEFAULT 0,
    maxConcurrentConversations INT           NULL,       -- NULL = usa tenant default
    avgResponseTimeSeconds    INT            NULL,       -- media movil 50 ultimas conversaciones
    lastAssignedAt            DATETIME2      NULL,       -- para round-robin de desempate
    lastStatusChangeAt        DATETIME2      NULL DEFAULT SYSUTCDATETIME(),
    createdAt                 DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME(),
    updatedAt                 DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME()
  )
END

-- FK: memberId → tenant_members.id
IF NOT EXISTS (
  SELECT * FROM sys.foreign_keys 
  WHERE name = 'FK_AgentCapacity_TenantMembers'
)
  ALTER TABLE dbo.agent_capacity
    ADD CONSTRAINT FK_AgentCapacity_TenantMembers
    FOREIGN KEY (memberId) REFERENCES dbo.tenant_members(id)

-- FK: tenantId → tenants.id
IF NOT EXISTS (
  SELECT * FROM sys.foreign_keys 
  WHERE name = 'FK_AgentCapacity_Tenants'
)
  ALTER TABLE dbo.agent_capacity
    ADD CONSTRAINT FK_AgentCapacity_Tenants
    FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id)

-- UNIQUE: un registro por miembro
IF NOT EXISTS (
  SELECT * FROM sys.indexes 
  WHERE name = 'UQ_AgentCapacity_Member' AND object_id = OBJECT_ID('dbo.agent_capacity')
)
  ALTER TABLE dbo.agent_capacity
    ADD CONSTRAINT UQ_AgentCapacity_Member UNIQUE (memberId)

-- INDEX para la query de selección de agente (el hot path del algoritmo)
IF NOT EXISTS (
  SELECT * FROM sys.indexes 
  WHERE name = 'IX_AgentCapacity_Tenant_Status_Load' 
    AND object_id = OBJECT_ID('dbo.agent_capacity')
)
  CREATE INDEX IX_AgentCapacity_Tenant_Status_Load 
    ON dbo.agent_capacity (tenantId, currentStatus, activeConversations, lastAssignedAt)
```

**Notas de diseño:**
- Se crea un registro en `agent_capacity` cuando un usuario se une a un tenant (`POST /api/tenants/:id/members` — tarea MT-06).
- No se usa herencia ni discriminador — es una tabla dedicada para no contaminar `tenant_members` con datos operacionales que cambian frecuentemente.
- `tenantId` está desnormalizado (también está en `tenant_members` via JOIN) para hacer las queries de selección de agente sin JOIN adicional.

### 7.2 Tabla `tenant_assignment_config`

Tabla nueva. Una fila por tenant. Almacena los parámetros de asignación configurables.

```sql
IF NOT EXISTS (
  SELECT * FROM sys.objects 
  WHERE object_id = OBJECT_ID(N'[dbo].[tenant_assignment_config]') AND type = N'U'
)
BEGIN
  CREATE TABLE [dbo].[tenant_assignment_config] (
    id                    NVARCHAR(50)    PRIMARY KEY,
    tenantId              NVARCHAR(50)    NOT NULL UNIQUE,   -- FK → tenants.id
    assignmentMode        NVARCHAR(20)    NOT NULL DEFAULT 'manual',
                                          -- 'manual' | 'automatic'
    defaultMaxConcurrent  INT             NOT NULL DEFAULT 10,
    maxQueueSize          INT             NOT NULL DEFAULT 50,
    queueTimeoutMinutes   INT             NOT NULL DEFAULT 60,
    overflowMessage       NVARCHAR(500)   NULL,
    afterHoursMessage     NVARCHAR(500)   NULL,
    queueTimeoutMessage   NVARCHAR(500)   NULL,
    businessHours         NVARCHAR(MAX)   NULL,   -- JSON estructura sección 6.2
    timezone              NVARCHAR(100)   NOT NULL DEFAULT 'America/Bogota',
    createdAt             DATETIME2       NOT NULL DEFAULT SYSUTCDATETIME(),
    updatedAt             DATETIME2       NOT NULL DEFAULT SYSUTCDATETIME()
  )
END

-- FK: tenantId → tenants.id
IF NOT EXISTS (
  SELECT * FROM sys.foreign_keys 
  WHERE name = 'FK_TenantAssignmentConfig_Tenants'
)
  ALTER TABLE dbo.tenant_assignment_config
    ADD CONSTRAINT FK_TenantAssignmentConfig_Tenants
    FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id)
```

**Inicialización:** Al crear un tenant nuevo, insertar un registro en `tenant_assignment_config` con todos los valores por defecto. La función `initDb.js` debe insertar un registro para `tenantId = 'default'` si no existe.

### 7.3 Orden de ejecución en initDb.js

Agregar en este orden después del paso 17 (`api_tokens`) del orden de ejecución actual:

```
18. agent_capacity         (FK → tenant_members + tenants)
19. tenant_assignment_config (FK → tenants)
```

### 7.4 Fallback in-memory

El `assignmentService.js` debe mantener arrays en memoria compatibles con el patrón dual DB:

```js
// Fallback in-memory para agent_capacity
let agentCapacityMemory = []; // { id, memberId, tenantId, currentStatus, activeConversations, ... }

// Fallback in-memory para tenant_assignment_config
let assignmentConfigMemory = [
  {
    id: 'default-config',
    tenantId: 'default',
    assignmentMode: 'manual',
    defaultMaxConcurrent: 10,
    maxQueueSize: 50,
    queueTimeoutMinutes: 60,
    overflowMessage: null,
    afterHoursMessage: null,
    queueTimeoutMessage: null,
    businessHours: null,
    timezone: 'America/Bogota',
  },
];
```

---

## 8. Eventos Socket.IO

### 8.1 Nuevos eventos a agregar

Estos eventos se agregan al contrato de Socket.IO existente. Todos se emiten con `emitToRoom` o `emitBroadcast` de `webhookHelper.js`.

| Evento | Dirección | Room | Payload | Cuándo se emite |
|--------|----------|------|---------|-----------------|
| `conversationAutoAssigned` | server → room | `tenant:{tenantId}` | `{ conversationId, memberId, memberName, assignedAt }` | Cuando el motor asigna automáticamente una conversación |
| `agentStatusChanged` | server → broadcast | `tenant:{tenantId}` | `{ memberId, memberName, oldStatus, newStatus, activeConversations }` | Cuando cambia el `currentStatus` de un agente en `agent_capacity` |
| `agentLoadUpdated` | server → broadcast | `tenant:{tenantId}` | `{ memberId, activeConversations, maxConcurrentConversations, utilizationPercent }` | Cuando cambia `activeConversations` de un agente |
| `conversationQueued` | server → room | `tenant:{tenantId}` | `{ conversationId, queuePosition, estimatedWaitMinutes }` | Cuando una conversación entra en cola de espera por overflow |
| `conversationDequeued` | server → room | `tenant:{tenantId}` | `{ conversationId, memberId, memberName }` | Cuando una conversación en cola es asignada al liberarse un agente |
| `queueDepthChanged` | server → broadcast | `tenant:{tenantId}` | `{ tenantId, queueDepth, maxQueueSize }` | Cuando el tamaño de la cola cambia |

### 8.2 Evento existente a modificar

El evento `agentAssigned` ya existe (`server → room conversation:{conversationId}`). En el contexto multi-tenant, este evento debe emitirse adicionalmente al room `tenant:{tenantId}` para que el panel de supervisión lo reciba.

No se elimina el emit al room de conversación — se agrega el emit al room de tenant.

### 8.3 Naming de rooms

El naming de rooms de tenant sigue la convención definida en `ARCHITECTURE_MULTITENANT.md` sección 8:

- Room por tenant: `tenant:{tenantId}` — recibe eventos de todo el tenant
- Room por conversación: `conversation:{conversationId}` — recibe mensajes de esa conversación
- Los admins/owners del tenant deben hacer `socket.join('tenant:{tenantId}')` al conectarse para recibir los eventos de supervisión

### 8.4 Evento de presencia de agente

Cuando un agente conecta su socket, el servidor actualiza `agent_capacity.currentStatus` a `online` si estaba `offline`. Cuando desconecta, inicia el grace period de `AGENT_RECONNECT_GRACE_PERIOD_SECONDS = 30` antes de marcar `offline`. Esto se implementa en el handler `connection`/`disconnect` de Socket.IO en `index.js`.

---

## 9. Contrato de Service: assignmentService.js

### 9.1 Archivo a crear

`backend/src/services/assignmentService.js`

### 9.2 Funciones públicas que debe exportar

```js
/**
 * Assigns a conversation to the best available agent using least-loaded algorithm.
 * Returns the assigned memberId or null if overflow.
 */
async function autoAssignConversation(conversationId, tenantId, server)

/**
 * Updates agent operational status. Calculates 'busy' automatically.
 * Allowed manual values: 'online' | 'away' | 'offline'
 */
async function setAgentStatus(memberId, tenantId, newStatus, server)

/**
 * Decrements activeConversations when a conversation is resolved.
 * Triggers queue drain if there are waiting conversations.
 */
async function onConversationResolved(conversationId, tenantId, server)

/**
 * Returns current load for all agents of a tenant.
 */
async function getTeamLoadSnapshot(tenantId)

/**
 * Returns the assignment config for a tenant.
 */
async function getAssignmentConfig(tenantId)

/**
 * Updates the assignment config for a tenant.
 */
async function updateAssignmentConfig(tenantId, updates)

/**
 * Recalculates activeConversations from DB. Call on server startup or to fix drift.
 */
async function recalculateAgentLoad(tenantId)
```

### 9.3 Integración con flujos existentes

| Flujo existente | Punto de integración |
|----------------|---------------------|
| `POST /api/chat/conversations` (chatController) | Después de crear la conversación, llamar `autoAssignConversation` si el modo es `automatic` |
| `whatsappService.processIncomingWebhook` | Al crear conversación nueva via `findOrCreateConversationByParticipant`, llamar `autoAssignConversation` |
| `telegramService.processIncomingWebhook` | Mismo punto que WhatsApp |
| `PUT /api/chat/conversations/:id/status` con `resolved` | Llamar `onConversationResolved` para decrementar la carga del agente y drenar la cola |

---

## 10. Decisiones de Trade-off

| Decisión | Opción A | Opción B | Elegida | Razón |
|----------|----------|----------|---------|-------|
| Estado operacional | En `tenant_members` | Tabla `agent_capacity` separada | `agent_capacity` | `tenant_members` es schema de permisos — no debe mezclarse con datos operacionales de alta frecuencia |
| Contador de carga | Columna desnormalizada | COUNT en cada asignación | Desnormalizado | El hot path de asignación necesita un solo SELECT. La sincronización eventual es aceptable con resync periódico |
| Skill-based routing | Implementar en Fase 4 | Diferir a Fase 5 | Diferir a Fase 5 | Requiere definir el modelo de habilidades, la UI de configuración, y la lógica de match — demasiado scope para Fase 4 |
| Queue persistente | En DB (tabla `conversation_queue`) | En memoria (estado `waiting` en conversations) | Estado `waiting` en conversations | Las conversaciones en `waiting` ya existen en DB — no se necesita tabla nueva. La cola se reconstruye con `SELECT WHERE status = 'waiting' ORDER BY createdAt` |
| Grace period de desconexión | 30 segundos | 60 segundos | 30 segundos | 30s es suficiente para recargas de página. 60s deja conversaciones sin atender demasiado tiempo |

---

## 11. Compatibilidad con Arquitectura Existente

### 11.1 Fallback en memoria

Ambas tablas nuevas tienen su array de fallback en `assignmentService.js`. El motor de asignación funciona sin SQL Server.

### 11.2 Multi-tenant

Todas las columnas `tenantId` son `NOT NULL`. Las queries filtran siempre por `tenantId`. Un agente de Tenant A no puede ver ni afectar la carga de Tenant B.

### 11.3 Modo manual (default)

El `assignmentMode = 'manual'` por defecto garantiza que el sistema nuevo no altera el comportamiento actual. Los tenants existentes con `assignmentMode = 'manual'` no verán ningún cambio hasta que activen el modo automático.

### 11.4 DB-01 — assignedToMember

El motor de asignación escribe exclusivamente en `conversations.assignedToMember` (FK lógica a `tenant_members.id`). No escribe en `conversations.assignedTo` (tabla `agents` legacy).

### 11.5 Endpoints nuevos requeridos

La implementación de este diseño requiere los siguientes endpoints nuevos (fuera del scope de T22 — se implementan en tareas de backend):

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| GET | /api/tenants/:id/assignment-config | JWT + admin | Obtener config de asignación |
| PUT | /api/tenants/:id/assignment-config | JWT + admin | Actualizar config de asignación |
| GET | /api/tenants/:id/agent-load | JWT + admin | Snapshot de carga del equipo |
| PUT | /api/agent/status | JWT | El agente actualiza su propio estado (online/away/offline) |

---

*Documento producido por: product-owner--architect-superior--connex*
*Tarea T22 — Estado: ESPECIFICADO*
