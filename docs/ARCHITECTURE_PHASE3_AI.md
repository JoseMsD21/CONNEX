# CONNEX — Plano Técnico Fase 3: IA y Automatización

> **Versión:** 1.0  
> **Fecha:** 2026-06-03  
> **Autor:** product-owner--architect-superior--connex  
> **Estado:** IMPLEMENTADO Y CERRADO — Fase 3 IA y Automatización COMPLETA. aiService.js, knowledgeBaseService.js, workflowsService.js, aiPipeline.js, sentimentAnalyzer.js operativos.  
> **Estado del proyecto:** Fases 1-4 CERRADAS. Fase 5 OPERATIVA. 229/229 tests pasando.

---

## Tabla de Contenidos

1. [Decisiones Técnicas Fundamentales](#1-decisiones-técnicas-fundamentales)
2. [Integración en el Flujo de Webhooks](#2-integración-en-el-flujo-de-webhooks)
3. [Configuración y Activación de la IA](#3-configuración-y-activación-de-la-ia)
4. [Schema de Tablas DB — Fase 3](#4-schema-de-tablas-db--fase-3)
5. [Criterios de Escalado a Agente Humano](#5-criterios-de-escalado-a-agente-humano)
6. [Formato de Workflows](#6-formato-de-workflows)
7. [Diagrama de Flujo del Pipeline IA](#7-diagrama-de-flujo-del-pipeline-ia)
8. [Variables de Entorno Nuevas](#8-variables-de-entorno-nuevas)
9. [Límites de Uso y Costos](#9-límites-de-uso-y-costos)
10. [Fallback cuando la IA no está configurada](#10-fallback-cuando-la-ia-no-está-configurada)
11. [Estructura de Nuevos Archivos](#11-estructura-de-nuevos-archivos)
12. [Tareas de Implementación Ordenadas](#12-tareas-de-implementación-ordenadas)
13. [Criterios de Done — Fase 3 Completa](#13-criterios-de-done--fase-3-completa)
14. [ADR-001: Elección de Proveedor de IA](#14-adr-001-elección-de-proveedor-de-ia)
15. [Riesgos y Mitigaciones](#15-riesgos-y-mitigaciones)

---

## 1. Decisiones Técnicas Fundamentales

### 1.1 Proveedor de IA: Claude API (Anthropic)

**Decisión:** Usar la Claude API via `@anthropic-ai/sdk`.  
**Modelo:** `claude-sonnet-4-6` (configurable via `AI_DEFAULT_MODEL` env var).  
**Razón:** Ver ADR-001 al final de este documento.

### 1.2 Prompt Caching Obligatorio

El `systemPrompt` de cada tenant se envía con `cache_control: { type: 'ephemeral' }` para
reducir costos entre el 50% y el 80% en conversaciones multi-turno. Esto es obligatorio
en `aiService.generateReply()`.

### 1.3 Respuesta IA: Asíncrona y No Bloqueante

La IA nunca bloquea la entrega del mensaje al agente humano. El flujo es:
1. Mensaje llega → se persiste → se emite al Inbox via Socket.IO (igual que hoy)
2. Si `autoReplyEnabled = true`, la IA evalúa y responde como un paso posterior dentro
   del mismo job de la cola (no en un job separado para mantener el orden FIFO).

### 1.4 Prioridad: Workflows antes que IA

Si un workflow activo hace match con un mensaje, la IA NO responde ese mensaje.
Los workflows tienen prioridad absoluta sobre la respuesta automática de IA.

### 1.5 Scope: Por Tenant con Default 'default'

Toda la configuración de IA es por `tenantId`. El valor `'default'` es el tenant del MVP.
Las tablas nuevas de Fase 3 todas tienen `tenantId NOT NULL DEFAULT 'default'`.

---

## 2. Integración en el Flujo de Webhooks

### Flujo actual (Fase 2)

```
POST /api/whatsapp/webhook
  → reply 200 inmediato
  → webhookQueue.enqueue(jobFn, jobData)
     └── processIncomingWebhook(body)
         └── findOrCreateConversation()
         └── chatService.addMessage()
         └── emitToRoom() + emitBroadcast()
```

### Flujo extendido (Fase 3)

```
POST /api/whatsapp/webhook
  → reply 200 inmediato
  → webhookQueue.enqueue(jobFn, jobData)
     └── processIncomingWebhook(body)           [SIN CAMBIOS]
         └── findOrCreateConversation()
         └── chatService.addMessage()
         └── emitToRoom() + emitBroadcast()     [SIN CAMBIOS]

     └── [NUEVO] workflowsService.evaluateWorkflows(tenantId, message, conv)
         ├── si hay match → ejecutar acción del workflow
         │   └── si acción = auto_reply → persistir + emitir respuesta
         │   └── si acción = assign → chatService.assignConversationToMember()
         │   └── RETURN (la IA no responde si el workflow lo hizo)
         │
         └── si NO hay match → continuar al paso IA

     └── [NUEVO] si autoReplyEnabled = true:
         ├── sentimentAnalyzer.analyze(message.text)
         │   └── si negative/urgent → emitir conversationEscalated
         │   └── RETURN (sin respuesta IA cuando se escala)
         │
         └── knowledgeBaseService.searchRelevant(tenantId, message.text)
         └── aiService.generateReply(history, systemPrompt, config, kbContext)
         └── si response !== null:
             └── chatService.addMessage({ senderId: 'ai', ... })
             └── emitToRoom() con el mensaje de respuesta
             └── aiService.logInteraction(data)
```

### Punto de inserción en el código existente

El pipeline se ejecuta en `messageQueue.js` → `dispatchJobData()`.
Después de `emitChannelResult(result, channel)`, se llama al orquestador de Fase 3:

```js
// Solo en dispatchJobData, después de emitChannelResult:
await runPhase3Pipeline(result, channel, fastifyServer);
```

`runPhase3Pipeline` es una función en `backend/src/utils/aiPipeline.js` que
encapsula toda la lógica de Fase 3 sin contaminar `messageQueue.js`.

---

## 3. Configuración y Activación de la IA

### Desde dónde se activa

- **Por tenant:** la tabla `ai_configs` tiene un registro por `tenantId`.
- **Nivel de activación:** `isEnabled` habilita el módulo; `autoReplyEnabled` habilita
  las respuestas automáticas. Se pueden habilitar por separado (logs de sentimiento sin
  respuesta automática, por ejemplo).
- **Desde la UI:** pestaña "IA" en Settings → llama `PUT /api/ai/config`.

### Estados posibles del módulo IA

| isEnabled | autoReplyEnabled | Comportamiento |
|-----------|-----------------|----------------|
| false | any | IA inactiva — comportamiento idéntico a Fase 2 |
| true | false | Solo análisis de sentimiento y escalado |
| true | true | Análisis + workflows evaluados + respuesta automática |

### Configuración de canales

En Fase 3 la IA aplica a todos los canales configurados del tenant (WhatsApp y Telegram).
No hay activación por canal individual — eso es Fase 4.

---

## 4. Schema de Tablas DB — Fase 3

### 4.1 Tabla `ai_configs`

```sql
CREATE TABLE [dbo].[ai_configs] (
  id                  NVARCHAR(50)  NOT NULL PRIMARY KEY,
  tenantId            NVARCHAR(50)  NOT NULL DEFAULT 'default',
  isEnabled           BIT           NOT NULL DEFAULT 0,
  provider            NVARCHAR(50)  NOT NULL DEFAULT 'claude',
  modelName           NVARCHAR(100) NOT NULL DEFAULT 'claude-sonnet-4-6',
  systemPrompt        NVARCHAR(MAX) NULL,
  autoReplyEnabled    BIT           NOT NULL DEFAULT 0,
  escalationEnabled   BIT           NOT NULL DEFAULT 1,
  escalationKeywords  NVARCHAR(MAX) NULL,   -- JSON array: ["urgente","cancelar","queja"]
  monthlyTokenLimit   INT           NOT NULL DEFAULT 100000,
  createdAt           DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
  updatedAt           DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME()
);
CREATE UNIQUE INDEX UQ_AiConfigs_Tenant ON dbo.ai_configs(tenantId);
```

**Fallback in-memory:**
```js
const DEFAULT_AI_CONFIG = {
  id: 'ai-config-default',
  tenantId: 'default',
  isEnabled: false,
  provider: 'claude',
  modelName: process.env.AI_DEFAULT_MODEL || 'claude-sonnet-4-6',
  systemPrompt: null,
  autoReplyEnabled: false,
  escalationEnabled: true,
  escalationKeywords: [],
  monthlyTokenLimit: 100000,
};
```

### 4.2 Tabla `ai_interactions`

```sql
CREATE TABLE [dbo].[ai_interactions] (
  id               NVARCHAR(50)  NOT NULL PRIMARY KEY,
  tenantId         NVARCHAR(50)  NOT NULL DEFAULT 'default',
  conversationId   NVARCHAR(50)  NOT NULL,
  messageId        NVARCHAR(50)  NULL,
  prompt           NVARCHAR(MAX) NOT NULL,
  response         NVARCHAR(MAX) NULL,
  tokensUsed       INT           NOT NULL DEFAULT 0,
  modelUsed        NVARCHAR(100) NOT NULL,
  latencyMs        INT           NOT NULL DEFAULT 0,
  wasEscalated     BIT           NOT NULL DEFAULT 0,
  createdAt        DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME()
);
CREATE INDEX IX_AiInteractions_Tenant ON dbo.ai_interactions(tenantId, createdAt);
CREATE INDEX IX_AiInteractions_Conversation ON dbo.ai_interactions(conversationId);
```

### 4.3 Tabla `workflows`

```sql
CREATE TABLE [dbo].[workflows] (
  id           NVARCHAR(50)  NOT NULL PRIMARY KEY,
  tenantId     NVARCHAR(50)  NOT NULL DEFAULT 'default',
  name         NVARCHAR(200) NOT NULL,
  triggerType  NVARCHAR(50)  NOT NULL,   -- 'keyword' | 'channel' | 'all'
  triggerValue NVARCHAR(MAX) NULL,       -- para 'keyword': texto; para 'channel': 'whatsapp'|'telegram'
  actionType   NVARCHAR(50)  NOT NULL,   -- 'auto_reply' | 'assign' | 'tag'
  actionValue  NVARCHAR(MAX) NULL,       -- para 'auto_reply': texto; para 'assign': memberId
  isActive     BIT           NOT NULL DEFAULT 1,
  createdAt    DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
  updatedAt    DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME()
);
CREATE INDEX IX_Workflows_Tenant ON dbo.workflows(tenantId, isActive);
```

**Límite:** máximo 20 workflows activos por tenant (validado en el service).  
**Constante:** `const MAX_ACTIVE_WORKFLOWS_PER_TENANT = 20;`

### 4.4 Tabla `knowledge_base`

```sql
CREATE TABLE [dbo].[knowledge_base] (
  id        NVARCHAR(50)   NOT NULL PRIMARY KEY,
  tenantId  NVARCHAR(50)   NOT NULL DEFAULT 'default',
  title     NVARCHAR(200)  NOT NULL,
  content   NVARCHAR(MAX)  NOT NULL,
  embedding NVARCHAR(MAX)  NULL,   -- JSON array de floats; NULL hasta Fase 4 (embeddings reales)
  category  NVARCHAR(100)  NULL,
  isActive  BIT            NOT NULL DEFAULT 1,
  createdAt DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME(),
  updatedAt DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME()
);
CREATE INDEX IX_KnowledgeBase_Tenant ON dbo.knowledge_base(tenantId, isActive);
```

**Búsqueda en Fase 3:** LIKE `%query%` en `title` y `content` — semántica real en Fase 4.

---

## 5. Criterios de Escalado a Agente Humano

### 5.1 Escalado por Keywords (configurable)

Si el mensaje del cliente contiene alguna de las `escalationKeywords` configuradas
por el tenant, la conversación se escala **inmediatamente** sin pasar por la IA.

Palabras de escalación por defecto (pre-populadas en la UI, editables):
```json
["urgente", "cancelar", "cancelación", "queja", "problema grave",
 "hablar con humano", "hablar con persona", "manager", "supervisor"]
```

### 5.2 Escalado por Sentimiento (IA)

`sentimentAnalyzer.analyze(text)` llama a Claude con este prompt fijo:

```
Classify the sentiment of this customer message as ONE word only:
positive, neutral, negative, or urgent.
Message: "{text}"
Reply with only the classification word.
```

- `negative` → emitir `conversationEscalated` con `reason: 'negative_sentiment'`
- `urgent` → emitir `conversationEscalated` con `reason: 'urgent_sentiment'`
  Y actualizar `conversation.priority = 'urgent'` en DB

### 5.3 Evento Socket.IO de Escalado

```js
// Emitido al broadcast (todos los agentes conectados)
fastifyServer.io.emit('conversationEscalated', {
  conversationId: conv.id,
  reason: 'keyword_match' | 'negative_sentiment' | 'urgent_sentiment',
  sentiment: 'negative' | 'urgent' | null,
  matchedKeyword: 'cancelar' | null,
  escalatedAt: new Date().toISOString(),
});
```

El evento también se emite al room de la conversación para el agente que la tiene abierta.

### 5.4 Escalado Persistente

El escalado actualiza `conversation.priority = 'urgent'` en DB (columna ya existe).
Si el agente no está conectado al momento del escalado, verá el badge "Urgente"
al reconectarse porque la prioridad está en DB.

---

## 6. Formato de Workflows

### 6.1 Tipos de Trigger

| triggerType | triggerValue | Evaluación |
|------------|-------------|-----------|
| `keyword` | `"precio"` | `message.text.toLowerCase().includes(triggerValue.toLowerCase())` |
| `channel` | `"whatsapp"` | `message.channel === triggerValue` |
| `all` | `null` | siempre true — aplica a todos los mensajes |

### 6.2 Tipos de Acción

| actionType | actionValue | Comportamiento |
|-----------|------------|----------------|
| `auto_reply` | Texto de la respuesta | Persiste mensaje con `senderId: 'workflow'`, lo emite via Socket.IO |
| `assign` | memberId del agente | Llama `chatService.assignConversationToMember(convId, memberId)` + emite `conversationAssigned` |
| `tag` | Nombre del tag | Preparación Fase 4 — guarda en `conversation.metadata` (campo JSON) |

### 6.3 Caché de Workflows

Los workflows activos del tenant se cachean en memoria con TTL de 60 segundos.
El caché se invalida inmediatamente cuando se crea/edita/elimina un workflow.

```js
// En workflowsService.js
const WORKFLOW_CACHE_TTL_MS = 60_000;
const workflowCache = new Map(); // tenantId → { workflows, cachedAt }
```

### 6.4 Ejecución de Múltiples Workflows

Si un mensaje dispara múltiples workflows activos, **todos se ejecutan** en orden de
creación (más antiguo primero). Sin embargo, si un workflow ejecuta `auto_reply`, los
workflows siguientes **siguen ejecutándose** a menos que sean también `auto_reply`
(en ese caso solo el primero envía la respuesta para evitar spam).

---

## 7. Diagrama de Flujo del Pipeline IA

```
Mensaje entrante (WhatsApp / Telegram)
         │
         ▼
processIncomingWebhook()
  ├── findOrCreateConversation()
  ├── chatService.addMessage()          ← persiste mensaje del cliente
  └── emitToRoom() + emitBroadcast()   ← aparece en Inbox del agente
         │
         ▼
aiPipeline.runPhase3Pipeline(result, channel, server)
         │
         ├── aiService.isAiEnabled(tenantId)
         │   └── NO → return (fin — comportamiento Fase 2)
         │
         ├── workflowsService.evaluateWorkflows(tenantId, message, conv)
         │   ├── cargar workflows activos (caché 60s)
         │   ├── evaluar cada workflow → match?
         │   └── ejecutar acciones de los que hacen match
         │       └── si algún workflow ejecutó auto_reply → skipAiReply = true
         │
         ├── si escalationEnabled:
         │   ├── verificar escalationKeywords en message.text
         │   └── si match → emitConversationEscalated() → return
         │
         ├── si autoReplyEnabled AND NOT skipAiReply:
         │   ├── sentimentAnalyzer.analyze(message.text)
         │   │   └── si negative/urgent → emitConversationEscalated() → return
         │   │
         │   ├── knowledgeBaseService.searchRelevant(tenantId, query, 3)
         │   ├── cargar últimos 10 mensajes de la conversación
         │   ├── aiService.generateReply(messages, systemPrompt, config, kbContext)
         │   │   └── llama Claude API con prompt caching
         │   ├── chatService.addMessage({ senderId: 'ai', content: response })
         │   ├── emitToRoom() con mensaje de IA
         │   └── aiService.logInteraction(data)
         │
         └── fin del pipeline
```

---

## 8. Variables de Entorno Nuevas

Las siguientes variables se agregan a `.env.example`:

```bash
# ─── Fase 3: IA y Automatización ─────────────────────────────────────────────

# API key de Anthropic Claude. Requerida para respuestas automáticas.
# Sin este valor, el módulo de IA queda en modo demo (sin responder).
# Obtener en: https://console.anthropic.com
ANTHROPIC_API_KEY=

# Modelo Claude a usar. Valor por defecto: claude-sonnet-4-6
# Opciones: claude-haiku-4-5 (más barato), claude-sonnet-4-6 (recomendado)
AI_DEFAULT_MODEL=claude-sonnet-4-6

# Límite máximo de tokens por respuesta generada. Default: 500
# Aumentar para respuestas más largas; reducir para controlar costos.
AI_MAX_TOKENS_PER_REPLY=500

# URL de Redis para BullMQ. Opcional — si no está, usa cola in-memory.
# Ejemplo: redis://localhost:6379
REDIS_URL=
```

---

## 9. Límites de Uso y Costos

### 9.1 Por Tenant

- `monthlyTokenLimit` en `ai_configs` (default: 100,000 tokens/mes)
- El contador se lee de `SUM(tokensUsed)` en `ai_interactions` para el mes actual
- Cuando el uso supera el 80%: log `console.warn` + respuesta normal de IA
- Cuando el uso supera el 100%: la IA NO responde → emitir evento `aiLimitReached`
  al room de la conversación para que el agente vea una notificación

### 9.2 Por Respuesta

- Máximo `AI_MAX_TOKENS_PER_REPLY` tokens de output (default: 500)
- El historial de conversación se limita a los últimos 10 mensajes
  (`const AI_CONTEXT_MESSAGES = 10;`)
- El contexto de knowledge base se limita a 3 artículos
  (`const KB_MAX_CONTEXT_ITEMS = 3;`)

### 9.3 Endpoint de Uso

`GET /api/ai/usage` devuelve:
```json
{
  "tokensUsed": 45231,
  "limit": 100000,
  "percentage": 45,
  "resetDate": "2026-07-01T00:00:00.000Z"
}
```

---

## 10. Fallback cuando la IA no está configurada

**Principio:** el sistema Fase 3 nunca rompe el comportamiento de Fase 2.

| Condición | Comportamiento |
|-----------|----------------|
| `ANTHROPIC_API_KEY` no definida | `generateReply()` retorna `null` inmediatamente — no llama API |
| `isEnabled = false` en `ai_configs` | Pipeline IA no se ejecuta — flujo idéntico a Fase 2 |
| Error de red a Claude API | Se loguea el error, no se envía respuesta al cliente, flujo continúa |
| Tabla `ai_configs` no existe (DB no disponible) | Se usa `DEFAULT_AI_CONFIG` con `isEnabled: false` |
| `monthlyTokenLimit` superado | IA silenciosa — el mensaje llega igual al agente humano |

---

## 11. Estructura de Nuevos Archivos

```
backend/src/
├── controllers/
│   ├── aiController.js           ← GET/PUT /api/ai/config, GET /api/ai/usage
│   ├── workflowsController.js    ← CRUD /api/workflows + toggle
│   └── knowledgeBaseController.js← CRUD /api/knowledge-base + search
├── services/
│   ├── aiService.js              ← generateReply(), isAiEnabled(), logInteraction()
│   ├── workflowsService.js       ← CRUD + evaluateWorkflows() + caché
│   └── knowledgeBaseService.js   ← CRUD + searchRelevant()
├── routes/
│   ├── aiRoutes.js               ← registra endpoints de ai
│   ├── workflowsRoutes.js        ← registra endpoints de workflows
│   └── knowledgeBaseRoutes.js    ← registra endpoints de knowledge base
└── utils/
    ├── aiPipeline.js             ← orquesta el pipeline Fase 3 (runPhase3Pipeline)
    └── sentimentAnalyzer.js      ← analyze(text) → { sentiment, confidence }

frontend/src/
├── components/
│   ├── KnowledgeBase.jsx         ← vista CRUD artículos
│   └── Workflows.jsx             ← vista CRUD automatizaciones
├── services/
│   ├── aiService.js              ← getConfig(), updateConfig(), getUsage()
│   ├── knowledgeBaseService.js   ← CRUD + search
│   └── workflowsService.js       ← CRUD + toggle
└── hooks/
    ├── useAiConfig.js            ← carga/guarda config IA
    ├── useKnowledgeBase.js       ← CRUD artículos con estado
    └── useWorkflows.js           ← CRUD workflows con estado
```

---

## 12. Tareas de Implementación Ordenadas

Ver `docs/PLAN_MAESTRO.md` para la descripción completa de cada tarea.

### Secuencia de implementación

```
PARALELO (sin dependencias entre sí):
  F3-02  db--admin--connex         Crear 4 tablas DB
  I-02   devops--connex            GitHub Actions CI
  I-03   devops--connex            Logger Pino estructurado
  I-04   devops--connex            Variables de entorno Fase 3 en .env.example

SECUENCIAL (respetan dependencias):
  F3-02 → F3-03  backend           instalar Anthropic SDK + aiService.js
  F3-03 → F3-04  backend           endpoints /api/ai/config y /api/ai/usage
  F3-02 → F3-06  backend           endpoints /api/knowledge-base (paralelo con F3-04)
  F3-02 → F3-08  backend           endpoints /api/workflows (paralelo con F3-04)
  F3-04+F3-06+F3-08 → F3-17  backend  registrar rutas en index.js

  F3-04 → F3-05  backend           aiPipeline.js + integrar en messageQueue
  F3-06 → F3-07  backend           integrar KB en aiPipeline
  F3-08 → F3-09  backend           motor de workflows en aiPipeline
  F3-05 → F3-10  backend           sentimentAnalyzer.js

  F3-04 → F3-11  frontend          panel IA en Settings
  F3-06 → F3-12  frontend          vista KnowledgeBase
  F3-08 → F3-13  frontend          vista Workflows
  F3-05+F3-10 → F3-14  frontend   indicadores IA en Inbox

  F3-04+F3-06+F3-08 → F3-15  qa   tests de integración (ai, workflows, kb)
  F3-15 → F3-16  code-reviewer     revisión de calidad

DOCUMENTACIÓN (siempre al final):
  F3-17 → D-01   tech-writer       API_REFERENCE.md
  D-01  → D-02   tech-writer       AGENTS_QUICK_REF.md
  F3-16 → D-03   tech-writer       PENDING.md

INFRAESTRUCTURA (en cualquier momento):
  I-01   devops                     Docker Compose (el más complejo — puede ir último)
  I-05   db-admin                   evaluar migraciones versionadas
```

---

## 13. Criterios de Done — Fase 3 Completa

| # | Criterio | Verificación |
|---|----------|-------------|
| 1 | Claude API responde mensajes entrantes | Enviar msg WhatsApp → ver respuesta IA en Inbox |
| 2 | Knowledge Base CRUD funcional | Crear, editar, buscar, eliminar artículos desde UI |
| 3 | Workflows ejecutan acciones | Crear keyword→auto_reply → msg con keyword → respuesta |
| 4 | Análisis sentimiento escala conversaciones | Msg negativo → badge "Urgente" en Inbox |
| 5 | Panel IA funciona en Settings | Toggle IA, prompt, uso de tokens visible |
| 6 | `npm test` pasa todo | 63 existentes + nuevos → 0 fallos |
| 7 | Code review aprobado | F3-16 sin hallazgos críticos |
| 8 | Sin API key → sistema funciona igual | Remover `ANTHROPIC_API_KEY` → comportamiento Fase 2 |
| 9 | Documentación actualizada | API_REFERENCE + QUICK_REF + PENDING reflejan Fase 3 |
| 10 | CI verde | GitHub Actions pasa en verde en el último commit |

---

## 14. ADR-001: Elección de Proveedor de IA

**Contexto:** Se necesita un LLM para respuestas automáticas de atención al cliente.

**Opciones evaluadas:**

| Criterio | Claude (Anthropic) | OpenAI (GPT-4o) |
|----------|-------------------|-----------------|
| Calidad para CS | Excelente — instrucciones de tono | Excelente |
| Costo (sonnet) | ~$3/MTok input · $15/MTok output | ~$5/MTok input · $15/MTok output |
| Prompt caching | SÍ — reducción 50-80% en conversaciones largas | NO (en el tier estándar) |
| SDK oficial Node.js | `@anthropic-ai/sdk` — bien mantenido | `openai` — bien mantenido |
| Latencia (sonnet) | 1-3s promedio | 1-3s promedio |
| Idioma español | Excelente | Excelente |
| Consistencia de respuesta | Alta | Alta |

**Decisión:** Claude API con `claude-sonnet-4-6`.  
**Razón principal:** El prompt caching de Anthropic reduce significativamente los costos
en el patrón de CONNEX donde el `systemPrompt` por tenant se repite en cada mensaje.
Con un systemPrompt de 2000 tokens y 1000 mensajes/mes, el ahorro es ~50%.

**Desvinculación del proveedor:** `aiService.js` encapsula toda la interacción con la API.
Si en el futuro se cambia a OpenAI, solo se modifica `aiService.generateReply()`.

---

## 15. Riesgos y Mitigaciones

| Riesgo | Probabilidad | Impacto | Mitigación |
|--------|-------------|---------|-----------|
| Latencia Claude API > 3s | Media | Alto | IA asíncrona — no bloquea carga del Inbox; badge "IA respondiendo..." |
| Costos escalan sin control | Media | Alto | `monthlyTokenLimit` por tenant; alerta al 80%; `GET /api/ai/usage` |
| Workflows mal configurados → spam | Media | Medio | Límite 20 workflows activos/tenant; logs en `ai_interactions` |
| `conversationEscalated` perdido si agente offline | Alta | Medio | `conversation.priority = 'urgent'` en DB — visible al reconectar |
| SQL Server sin migrations versionadas | Baja | Bajo | Patrón IF NOT EXISTS es idempotente — I-05 evalúa herramienta formal |
| Error de red a Claude API | Media | Bajo | Try/catch en `aiService.generateReply` — retorna null, flujo continúa |
| Token limit excedido mid-conversación | Baja | Medio | Check de límite ANTES de llamar API — emite `aiLimitReached` al room |

---

*Este documento es el plano técnico oficial de Fase 3. Toda implementación debe alinearse
con las decisiones aquí documentadas. Cambios al schema o al flujo del pipeline requieren
actualizar este documento antes de codificar.*

*Aprobado por: PM Orchestrator — 2026-06-03*
