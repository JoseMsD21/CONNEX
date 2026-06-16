# PLAN MAESTRO CONNEX — FASE 2 CIERRE + FASE 3 COMPLETA

> **NOTA HISTÓRICA (2026-06-14):** Este documento fue el plan de implementación de Fase 3 generado el 2026-06-03. Todas las tareas aquí descritas han sido ejecutadas y completadas. Fases 3 y 4 están CERRADAS. Fase 5 está OPERATIVA. Este documento se conserva como registro histórico del proceso de implementación.

> **Versión:** 1.0  
> **Fecha:** 2026-06-03  
> **Generado por:** PM Orchestrator — mesa de trabajo multi-agente  
> **Estado del proyecto al momento de la auditoría:**  
> - Fase 1: CERRADA — 100% completa  
> - Fase 2: CERRADA — 100% completa (con 3 issues pendientes menores)  
> - Fase 3: SIN INICIAR — este documento define el plan completo  
> - Fase 4 / Fase 5: Especificadas en docs — implementación posterior  

---

## RESUMEN EJECUTIVO

| Métrica | Valor |
|---------|-------|
| Total tareas Fase 2 cierre | 5 tareas |
| Total tareas Fase 3 completa | 22 tareas |
| Total tareas infraestructura | 5 tareas |
| Total tareas documentación | 3 tareas |
| **Total tareas del plan** | **35 tareas** |
| Agentes involucrados | 11 de 12 (todos excepto data--engineer para Fase 3 core) |
| Tests existentes al inicio | 52/52 pasando |
| Bugs activos bloqueantes | 2 (SEC-16, SEC-17) — deben resolverse antes de Fase 3 |

**Orden de ejecución:**  
- Bloque 0 (prerequisitos): secuencial — desbloquean todo lo demás  
- Bloque 1 (Fase 2 cierre): paralelo entre sí salvo donde se indique dependencia  
- Bloque 2 (Fase 3 IA): secuencial por fases técnicas — el orden importa  
- Bloque 3 (Infraestructura/DevOps): paralelo con cualquier bloque salvo F3-01  

---

## BLOQUE 0 — PREREQUISITOS (ejecutar antes que cualquier otro bloque)

### Tarea P-01: Corregir SEC-16 — BullMQ worker sin Socket.IO

- **Agente responsable:** `backend--dev--connex`
- **Archivos a modificar:** `backend/src/queues/messageQueue.js`
- **Descripción:** SEC-16 activo: cuando Redis está disponible, el worker de BullMQ llama `dispatchJobData(job.data)` que ya incluye `emitChannelResult()` (ver línea 71 del archivo). Verificar que la corrección está activa leyendo el archivo actual. Si ya está implementado (SEC-16 muestra "RESUELTO" en PENDING.md), documentar la verificación. Si no está resuelto, el worker necesita obtener `fastifyServer.io` y emitir `emitToRoom`/`emitBroadcast` después de `processIncomingWebhook`.
- **Criterio de done:** Con Redis activo, un mensaje entrante por WhatsApp/Telegram aparece en el Inbox en tiempo real. Sin Redis, el comportamiento existente no cambia. `npm test` 52/52.
- **Dependencias:** Ninguna.
- **Estimado:** Pequeño (verificación) o Mediano (si requiere corrección real).

**Nota:** La revisión del código muestra que `messageQueue.js` ya tiene `emitChannelResult()` en línea 71 dentro de `dispatchJobData`. SEC-16 puede estar ya resuelto en código pero no marcado en PENDING.md. El agente debe verificar y actualizar PENDING.md.

---

### Tarea P-02: Corregir SEC-17 — joinConversation sin validación de acceso

- **Agente responsable:** `backend--dev--connex`
- **Archivos a modificar:** `backend/src/index.js` líneas 163–183
- **Descripción:** El handler `joinConversation` en `index.js` ya tiene la corrección implementada (se ve en el código: llama `chatService.getConversationById(conversationId)` antes de `socket.join(room)`, y devuelve error si no existe). Verificar que el código actual incluye esta validación. Si ya está implementada, marcar SEC-17 como RESUELTO en PENDING.md. Si no, implementar: antes de `socket.join(room)`, consultar `chatService.getConversationById(conversationId)`; si devuelve null, emitir `socket.emit('error', { message: 'Conversation not found' })` y retornar sin unirse.
- **Criterio de done:** Un socket autenticado que intenta hacer `joinConversation` con un ID inexistente recibe evento `error` y no se une a ningún room. `npm test` 52/52.
- **Dependencias:** Ninguna (puede hacerse en paralelo con P-01).
- **Estimado:** Pequeño (verificación/corrección).

---

### Tarea P-03: Corregir DT-03 — IDs con prefijo en chatService

- **Agente responsable:** `backend--dev--connex`
- **Archivos a modificar:** `backend/src/services/chatService.js`
- **Descripción:** Los IDs en memoria usan prefijos `conv-` y `m-` (ej: `conv-1`, `m-1`). El patrón del proyecto es `uuidv4()` puro. El objeto `DEMO_CONVERSATION` usa `id: 'conv-1'` y el mensaje demo usa `id: 'm-1'`. Cambiar estos IDs hardcodeados a UUIDs v4 constantes (para que sean estables entre reinicios). Revisar que `loadInitialConversations()` y cualquier ID generado en runtime use `uuidv4()`.
- **Criterio de done:** Ninguna conversación ni mensaje generado en modo in-memory tiene IDs con prefijo. IDs del fallback son UUIDs v4 válidos. `npm test` 52/52.
- **Dependencias:** Ninguna (puede hacerse en paralelo con P-01 y P-02).
- **Estimado:** Pequeño.

---

## BLOQUE 1 — CIERRE FASE 2 (pendientes menores)

### Tarea F2-01: Conectar Settings → Guardar Cambios al backend

- **Agente responsable:** `frontend--dev--connex`
- **Archivos a modificar:** `frontend/src/components/Settings.jsx`, `frontend/src/services/authService.js` (o servicio nuevo `userProfileService.js`)
- **Descripción:** La pestaña General de Settings.jsx tiene campos de nombre, idioma y timezone que no persisten. El botón "Guardar Cambios" no conecta a ningún endpoint. Opciones: (A) persiste en localStorage como dato de perfil no sensible, (B) crear endpoint `PUT /api/auth/profile` en backend. Para Fase 3 es aceptable la opción A. La pestaña Notificaciones ya tiene backend (`GET/PUT /api/notifications/prefs`) pero debe verificarse que Settings.jsx lo llama correctamente.
- **Criterio de done:** El usuario cambia su nombre en Settings → General, hace click en "Guardar Cambios", y el nombre persiste al recargar la página. Las preferencias de notificación se guardan via el endpoint existente. No hay botón "Guardar" que parezca funcionar pero no haga nada.
- **Dependencias:** Ninguna.
- **Estimado:** Mediano.

---

### Tarea F2-02: Mobile responsive — Sidebar colapsa a hamburger

- **Agente responsable:** `ux-ui--designer--connex` (diseño) + `frontend--dev--connex` (implementación)
- **Archivos a modificar:** `frontend/src/components/Sidebar.jsx`, `frontend/src/components/Dashboard.jsx`, `frontend/src/components/Header.jsx`
- **Descripción:** El dashboard no es usable en móvil. En breakpoints `md` y menores, el Sidebar debe colapsar a un menú hamburger. El Header debe mostrar el botón hamburger. El Dashboard.jsx necesita estado `sidebarOpen` que controle la visibilidad. Usar `lg:block hidden` para el sidebar en desktop y `fixed inset-0 z-50` para el overlay en móvil.
- **Criterio de done:** En viewport 375px (iPhone SE), el Sidebar está oculto por defecto. Un botón hamburger en el Header lo muestra como overlay. Hacer click fuera o en un item del menú lo cierra. En desktop (1024px+) el comportamiento es idéntico al actual.
- **Dependencias:** Ninguna.
- **Estimado:** Mediano.

---

### Tarea F2-03: Extraer channelConfigBase.js — eliminar duplicación WA/TG

- **Agente responsable:** `backend--dev--connex`
- **Archivos a modificar:** `backend/src/services/whatsappService.js`, `backend/src/services/telegramService.js` → crear `backend/src/services/channelConfigBase.js`
- **Descripción:** Los services de WhatsApp y Telegram tienen aproximadamente 120 líneas de lógica duplicada: `buildUpdatedConfig`, `fetchChannelConfig`, `persistChannelConfig`, y el patrón de fallback. Extraer la lógica común a `channelConfigBase.js` y que ambos services la importen. Esto es refactoring puro — sin cambio de comportamiento observable.
- **Criterio de done:** `whatsappService.js` y `telegramService.js` importan de `channelConfigBase.js`. El comportamiento de todos los endpoints de config (GET/PUT WA y TG) es idéntico al anterior. `npm test` 52/52.
- **Dependencias:** Ninguna. Pero es recomendable hacerla antes de Fase 3 para no duplicar aún más código al agregar canales nuevos.
- **Estimado:** Mediano.

---

### Tarea F2-04: Verificación SEC-18 — devConfigStore en .gitignore

- **Agente responsable:** `seguridad--connex`
- **Archivos a revisar:** `.gitignore`, `backend/data/dev-config.json` (si existe), `.gitignore` dentro de `backend/data/`
- **Descripción:** `devConfigStore.js` persiste configs de canales (incluyendo botToken de Telegram, accessToken de WhatsApp) en `backend/data/dev-config.json`. Verificar que este directorio/archivo está en `.gitignore`. Si no está, agregar `backend/data/` al `.gitignore` del proyecto. Considerar agregar un `.gitignore` local dentro de `backend/data/` con `*` para máxima protección.
- **Criterio de done:** `git status` nunca muestra `backend/data/dev-config.json` como archivo nuevo o modificado. El archivo existe en disco pero está ignorado por git.
- **Dependencias:** Ninguna.
- **Estimado:** Pequeño.

---

### Tarea F2-05: Actualizar SECURITY.md con estado real

- **Agente responsable:** `tech--writer--connex`
- **Archivos a modificar:** `docs/SECURITY.md`
- **Descripción:** SECURITY.md tiene inconsistencias: la sección CORS muestra código viejo que no refleja el CORS actual (RegExp LOCALHOST_PATTERN). Los ítems SEC-16 y SEC-17 aparecen como pendientes pero el código muestra que ya están implementados. Actualizar la tabla de deuda de seguridad con el estado real post-auditoría.
- **Criterio de done:** Cada ítem en Security Debt refleja el estado real del código. No hay discrepancias entre lo que dice el doc y lo que hace el código.
- **Dependencias:** P-01 y P-02 deben estar verificados antes de actualizar los estados.
- **Estimado:** Pequeño.

---

## BLOQUE 2 — FASE 3: IA Y AUTOMATIZACIÓN

> **Orden de ejecución:** El sub-bloque 3A (plano + DB) debe completarse antes del 3B (backend IA). El 3B debe completarse antes del 3C (frontend IA). El 3D (workflows) puede ir en paralelo con 3B después de que 3A esté completo.

---

### SUB-BLOQUE 3A — Plano Técnico y Base de Datos

### Tarea F3-01: Definir plano técnico de Fase 3 IA

- **Agente responsable:** `product-owner--architect-superior--connex`
- **Archivos a crear:** `docs/ARCHITECTURE_PHASE3_AI.md`
- **Descripción:** Antes de que cualquier developer escriba código de IA, el PO/Arquitecto debe definir: (1) qué modelo usar (Claude API via Anthropic SDK vs OpenAI), (2) cómo se integra en el flujo de webhooks existente (el mensaje entra por WhatsApp → cola → ¿respuesta automática o solo si no hay agente?), (3) dónde se activa la IA (por conversación, por canal, por tenant), (4) cómo se configura desde la UI (panel en Settings), (5) límites de uso (tokens por mes, por tenant), (6) qué pasa cuando la IA no tiene respuesta (fallback a agente humano), (7) formato de los workflows ("si mensaje contiene X, hacer Y"), (8) criterios de escalado a agente humano (sentimiento negativo, palabras clave, timeout). Leer `docs/BUSINESS_RULES_ASSIGNMENT.md` para entender la asignación automática que interactúa con la IA.
- **Criterio de done:** Documento `docs/ARCHITECTURE_PHASE3_AI.md` creado con: decisiones técnicas, diagramas de flujo del pipeline IA, schema propuesto de tablas `workflows` y `knowledge_base`, definición de criterios de escalado, y lista de tareas de implementación ordenadas. Aprobado por el PM antes de proceder.
- **Dependencias:** Ninguna — puede hacerse en paralelo con Bloque 0 y Bloque 1.
- **Estimado:** Grande.

---

### Tarea F3-02: Crear tablas DB para Fase 3

- **Agente responsable:** `db--admin--connex`
- **Archivos a modificar:** `backend/src/db/initDb.js`, `docs/DATABASE.md`
- **Descripción:** Crear las tablas pendientes para Fase 3 siguiendo el patrón IF NOT EXISTS del proyecto. Tablas a crear:
  1. `workflows` — id, tenantId NOT NULL DEFAULT 'default', name NVARCHAR(200), triggerType NVARCHAR(50) (keyword/intent/channel/all), triggerValue NVARCHAR(MAX), actionType NVARCHAR(50) (auto_reply/assign/escalate/tag), actionValue NVARCHAR(MAX), isActive BIT DEFAULT 1, createdAt DATETIME2 DEFAULT SYSUTCDATETIME(), updatedAt DATETIME2 DEFAULT SYSUTCDATETIME()
  2. `knowledge_base` — id, tenantId NOT NULL DEFAULT 'default', title NVARCHAR(200) NOT NULL, content NVARCHAR(MAX) NOT NULL, embedding NVARCHAR(MAX) NULL (JSON array de floats — SQL Server 2022 no tiene vector nativo, usar NVARCHAR(MAX)), category NVARCHAR(100) NULL, isActive BIT DEFAULT 1, createdAt DATETIME2 DEFAULT SYSUTCDATETIME(), updatedAt DATETIME2 DEFAULT SYSUTCDATETIME()
  3. `ai_configs` — id, tenantId NOT NULL DEFAULT 'default', isEnabled BIT DEFAULT 0, provider NVARCHAR(50) DEFAULT 'claude', modelName NVARCHAR(100) DEFAULT 'claude-sonnet-4-6', systemPrompt NVARCHAR(MAX) NULL, autoReplyEnabled BIT DEFAULT 0, escalationEnabled BIT DEFAULT 1, escalationKeywords NVARCHAR(MAX) NULL (JSON array), monthlyTokenLimit INT DEFAULT 100000, createdAt DATETIME2 DEFAULT SYSUTCDATETIME(), updatedAt DATETIME2 DEFAULT SYSUTCDATETIME()
  4. `ai_interactions` — id, tenantId, conversationId (FK→conversations.id), messageId (FK→messages.id) NULL, prompt NVARCHAR(MAX), response NVARCHAR(MAX) NULL, tokensUsed INT DEFAULT 0, modelUsed NVARCHAR(100), latencyMs INT, wasEscalated BIT DEFAULT 0, createdAt DATETIME2 DEFAULT SYSUTCDATETIME()
  Agregar índices: IX_Workflows_Tenant, IX_KnowledgeBase_Tenant, IX_AiInteractions_Tenant, IX_AiInteractions_Conversation.
- **Criterio de done:** `npm run db:init` crea las 4 tablas sin errores. Las tablas aparecen en `docs/DATABASE.md` en la sección de tablas activas. `npm test` 52/52.
- **Dependencias:** F3-01 (el plano define el schema exacto).
- **Estimado:** Mediano.

---

### SUB-BLOQUE 3B — Backend IA

### Tarea F3-03: Instalar y configurar Anthropic SDK

- **Agente responsable:** `backend--dev--connex`
- **Archivos a modificar:** `backend/package.json`, `backend/.env.example`, crear `backend/src/services/aiService.js`
- **Descripción:** Instalar el SDK oficial de Anthropic: `npm install @anthropic-ai/sdk`. Agregar variable `ANTHROPIC_API_KEY` al `.env.example` (con comentario explicativo, sin valor real). Crear `backend/src/services/aiService.js` con el patrón dual DB del proyecto:
  - `generateReply(conversationHistory, systemPrompt, config)` — llama Claude API con el historial de mensajes. Implementar prompt caching para el systemPrompt (reducción de costos). Retorna `{ content, tokensUsed, model }`.
  - `isAiEnabled()` — lee `ai_configs` por tenantId; retorna config o null.
  - `logInteraction(data)` — guarda en `ai_interactions`.
  - Fallback in-memory: si `ANTHROPIC_API_KEY` no está definida, `generateReply` retorna `{ content: null, tokensUsed: 0 }` sin error (modo demo).
- **Criterio de done:** `aiService.generateReply` puede ser llamado con conversación de prueba y retorna respuesta del modelo. Sin `ANTHROPIC_API_KEY`, retorna null sin romper el server. `npm test` 52/52.
- **Dependencias:** F3-02 (tabla `ai_interactions`).
- **Estimado:** Mediano.

---

### Tarea F3-04: Crear endpoints CRUD de configuración IA

- **Agente responsable:** `backend--dev--connex`
- **Archivos a crear:** `backend/src/controllers/aiController.js`, `backend/src/routes/aiRoutes.js`
- **Descripción:** Endpoints para gestionar la configuración de IA por tenant:
  - `GET /api/ai/config` — retorna config IA del tenant (sin API key en respuesta)
  - `PUT /api/ai/config` — guarda config: `{ isEnabled, autoReplyEnabled, escalationEnabled, escalationKeywords, systemPrompt, monthlyTokenLimit }`
  - `GET /api/ai/usage` — uso de tokens del mes actual (suma de `ai_interactions.tokensUsed` para el tenant en el mes)
  Todos requieren JWT. Fallback in-memory obligatorio para ambos.
- **Criterio de done:** `curl GET /api/ai/config` devuelve 200 con config. `curl PUT /api/ai/config` guarda y retorna config actualizada. `curl GET /api/ai/usage` retorna `{ tokensUsed, limit, percentage }`. Tests curl documentados en el controller.
- **Dependencias:** F3-03.
- **Estimado:** Mediano.

---

### Tarea F3-05: Integrar respuesta automática IA en el pipeline de webhooks

- **Agente responsable:** `backend--dev--connex`
- **Archivos a modificar:** `backend/src/queues/messageQueue.js`, `backend/src/utils/channelBase.js`, `backend/src/services/whatsappService.js`, `backend/src/services/telegramService.js`
- **Descripción:** Cuando un mensaje entrante se procesa en la cola (webhookQueue o BullMQ), después de guardar el mensaje en DB y emitir el evento Socket.IO, verificar si el tenant tiene IA habilitada con `autoReplyEnabled = true`. Si es así:
  1. Cargar los últimos N mensajes de la conversación (N = 10 por defecto, constante `AI_CONTEXT_MESSAGES`)
  2. Llamar `aiService.generateReply(messages, systemPrompt, config)`
  3. Si la respuesta no es null: persistir como mensaje del sistema y emitirlo via Socket.IO
  4. Si la IA detecta escalado necesario (keywords de escalación en el mensaje del cliente): no responder y emitir evento `conversationEscalated` para que un agente humano lo atienda
  El fallback in-memory: si IA no está configurada, el flujo existente continúa sin cambios.
- **Criterio de done:** Con `ANTHROPIC_API_KEY` configurada y `autoReplyEnabled = true`, un mensaje entrante por WhatsApp genera una respuesta automática visible en el Inbox. Sin API key, el flujo es idéntico al actual. `npm test` 52/52.
- **Dependencias:** F3-03, F3-04.
- **Estimado:** Grande.

---

### Tarea F3-06: Crear endpoints CRUD de Knowledge Base

- **Agente responsable:** `backend--dev--connex`
- **Archivos a crear:** `backend/src/controllers/knowledgeBaseController.js`, `backend/src/routes/knowledgeBaseRoutes.js`, `backend/src/services/knowledgeBaseService.js`
- **Descripción:** CRUD completo para la base de conocimiento:
  - `GET /api/knowledge-base` — lista artículos del tenant (paginado)
  - `GET /api/knowledge-base/:id` — obtener artículo
  - `POST /api/knowledge-base` — crear artículo: `{ title, content, category }`
  - `PUT /api/knowledge-base/:id` — actualizar
  - `DELETE /api/knowledge-base/:id` — eliminar (soft-delete via isActive=0)
  - `POST /api/knowledge-base/search` — búsqueda semántica básica: `{ query }` — en Fase 3 usa búsqueda por texto (LIKE) como aproximación; embeddings reales en Fase 4.
  Fallback in-memory obligatorio. Todos requieren JWT.
- **Criterio de done:** CRUD completo funcional. Búsqueda retorna artículos con `title` o `content` que contienen el término. `npm test` incluye casos de la knowledge base.
- **Dependencias:** F3-02.
- **Estimado:** Mediano.

---

### Tarea F3-07: Integrar Knowledge Base en el pipeline IA

- **Agente responsable:** `backend--dev--connex`
- **Archivos a modificar:** `backend/src/services/aiService.js`
- **Descripción:** Antes de llamar a Claude API, buscar en la knowledge base del tenant artículos relevantes para el mensaje del cliente. Incluir los artículos encontrados como contexto adicional en el prompt (`RAG básico`): "Usa el siguiente contexto para responder: [artículo relevante]". Si no hay artículos relevantes, proceder sin contexto adicional. Implementar `knowledgeBaseService.searchRelevant(tenantId, query, maxResults=3)` que usa búsqueda LIKE y retorna los artículos más relevantes.
- **Criterio de done:** Con artículos en la knowledge base, las respuestas de IA incluyen información de esos artículos cuando el query es relevante. Sin artículos, la IA responde normalmente. El prompt enviado a Claude incluye el contexto de los artículos. `npm test` 52/52.
- **Dependencias:** F3-05, F3-06.
- **Estimado:** Mediano.

---

### Tarea F3-08: Crear endpoints CRUD de Workflows

- **Agente responsable:** `backend--dev--connex`
- **Archivos a crear:** `backend/src/controllers/workflowsController.js`, `backend/src/routes/workflowsRoutes.js`, `backend/src/services/workflowsService.js`
- **Descripción:** CRUD completo para workflows:
  - `GET /api/workflows` — lista workflows del tenant
  - `GET /api/workflows/:id` — obtener workflow
  - `POST /api/workflows` — crear: `{ name, triggerType, triggerValue, actionType, actionValue, isActive }`
  - `PUT /api/workflows/:id` — actualizar
  - `DELETE /api/workflows/:id` — eliminar
  - `PATCH /api/workflows/:id/toggle` — activar/desactivar
  Tipos de trigger soportados en Fase 3: `keyword` (mensaje contiene texto), `channel` (solo para canal X), `all` (todos los mensajes).
  Tipos de acción soportados en Fase 3: `auto_reply` (responder con texto fijo), `assign` (asignar a memberId), `tag` (etiquetar conversación — preparación para Fase 4).
  Fallback in-memory obligatorio. Todos requieren JWT.
- **Criterio de done:** CRUD completo funcional. Toggle activa/desactiva correctamente. `npm test` incluye casos de workflows.
- **Dependencias:** F3-02.
- **Estimado:** Mediano.

---

### Tarea F3-09: Integrar motor de Workflows en el pipeline de webhooks

- **Agente responsable:** `backend--dev--connex`
- **Archivos a modificar:** `backend/src/queues/messageQueue.js`, `backend/src/utils/channelBase.js`
- **Descripción:** Después de guardar el mensaje en DB y ANTES de la respuesta automática IA, evaluar los workflows activos del tenant. Implementar `workflowsService.evaluateWorkflows(tenantId, message, conversation)`:
  1. Cargar todos los workflows activos del tenant (con caché en memoria por tenant, TTL 60 segundos)
  2. Para cada workflow activo, evaluar si el trigger hace match con el mensaje
  3. Si hace match, ejecutar la acción: `auto_reply` persiste un mensaje y lo emite; `assign` llama `chatService.assignConversationToMember`
  4. Un mensaje puede disparar múltiples workflows (ejecutar todos los que aplican)
  5. Si un workflow ejecuta `auto_reply`, la respuesta IA no se activa para ese mensaje (el workflow tiene prioridad)
- **Criterio de done:** Con un workflow `triggerType: 'keyword', triggerValue: 'precio'`, un mensaje que contiene "precio" dispara el workflow y genera la acción configurada. Sin workflows activos, el flujo es idéntico al actual. `npm test` 52/52.
- **Dependencias:** F3-08, F3-05.
- **Estimado:** Grande.

---

### Tarea F3-10: Análisis de sentimiento y escalado automático

- **Agente responsable:** `backend--dev--connex`
- **Archivos a modificar:** `backend/src/services/aiService.js`, crear `backend/src/utils/sentimentAnalyzer.js`
- **Descripción:** Implementar detección de sentimiento negativo para escalar conversaciones automáticamente. Enfoque Fase 3: usar Claude API con un prompt específico para clasificar el sentimiento de un mensaje como `positive`, `neutral`, `negative`, `urgent`. Si el sentimiento es `negative` o `urgent`, emitir evento Socket.IO `conversationEscalated` con `{ conversationId, reason, sentiment }`. Agregar función `sentimentAnalyzer.analyze(text)` que: (1) si IA está habilitada, llama Claude con prompt de clasificación, (2) si no está habilitada, retorna `{ sentiment: 'neutral', confidence: 0 }`. Actualizar `conversation.priority` a `urgent` si el sentimiento es urgente.
- **Criterio de done:** Un mensaje con texto claramente negativo genera evento `conversationEscalated` en el frontend. Sin IA habilitada, no hay cambio en el comportamiento. Socket.IO emite el evento correcto. `npm test` 52/52.
- **Dependencias:** F3-05.
- **Estimado:** Mediano.

---

### SUB-BLOQUE 3C — Frontend IA

### Tarea F3-11: Panel de configuración IA en Settings

- **Agente responsable:** `ux-ui--designer--connex` (diseño) + `frontend--dev--connex` (implementación)
- **Archivos a modificar/crear:** `frontend/src/components/Settings.jsx`, crear `frontend/src/services/aiService.js`, `frontend/src/hooks/useAiConfig.js`
- **Descripción:** Agregar pestaña "IA" en Settings con las siguientes secciones:
  1. **Estado de IA**: toggle para activar/desactivar IA (llama `PUT /api/ai/config`)
  2. **Respuesta automática**: toggle + selector de modo (responder siempre / solo fuera de horario laboral — preparación Fase 4)
  3. **Prompt del sistema**: textarea para el system prompt personalizado por tenant
  4. **Escalado automático**: toggle + campo para keywords de escalación (chips input)
  5. **Uso del mes**: barra de progreso mostrando `tokensUsed / limit` de `GET /api/ai/usage`
  El diseño sigue el dark theme del proyecto (bg-gray-800, border-gray-700). Los toggles son el componente existente en Settings. Loading states en todos los campos.
- **Criterio de done:** La pestaña "IA" aparece en Settings. Los toggles guardan correctamente via `PUT /api/ai/config`. La barra de uso se actualiza al cargar la pestaña. Si `ANTHROPIC_API_KEY` no está configurada en el backend, mostrar banner de advertencia.
- **Dependencias:** F3-04.
- **Estimado:** Mediano.

---

### Tarea F3-12: Vista de Knowledge Base

- **Agente responsable:** `ux-ui--designer--connex` (diseño) + `frontend--dev--connex` (implementación)
- **Archivos a crear:** `frontend/src/components/KnowledgeBase.jsx`, `frontend/src/services/knowledgeBaseService.js`, `frontend/src/hooks/useKnowledgeBase.js`
- **Descripción:** Nueva vista en el Dashboard (ítem en Sidebar: "Base de conocimiento" con ícono `BookOpen` de lucide-react). Funcionalidades:
  1. **Lista de artículos**: cards con título, categoría, fecha de actualización
  2. **Buscar**: input de búsqueda que llama `POST /api/knowledge-base/search`
  3. **Crear artículo**: botón "Nuevo artículo" abre modal/formulario con título, contenido (textarea largo), categoría
  4. **Editar**: botón editar en cada card abre el mismo formulario pre-rellenado
  5. **Eliminar**: botón eliminar con confirmación
  6. **Estado vacío**: si no hay artículos, mostrar `EmptyStateWithCTA` con CTA "Crear primer artículo"
  Agregar `'knowledge-base': return <KnowledgeBase />` en `Dashboard.jsx` y el ítem al Sidebar.
- **Criterio de done:** La vista se renderiza sin errores. CRUD completo funcional via API. Búsqueda filtra en tiempo real. Estados de loading y error manejados.
- **Dependencias:** F3-06.
- **Estimado:** Grande.

---

### Tarea F3-13: Vista de Workflows

- **Agente responsable:** `ux-ui--designer--connex` (diseño) + `frontend--dev--connex` (implementación)
- **Archivos a crear:** `frontend/src/components/Workflows.jsx`, `frontend/src/services/workflowsService.js`, `frontend/src/hooks/useWorkflows.js`
- **Descripción:** Nueva vista en el Dashboard (ítem en Sidebar: "Automatizaciones" con ícono `Zap` de lucide-react). Funcionalidades:
  1. **Lista de workflows**: cards con nombre, trigger, acción, toggle activo/inactivo
  2. **Crear workflow**: botón "Nuevo workflow" abre modal con:
     - Nombre del workflow
     - Trigger: selector de tipo (keyword / canal / todos) + campo de valor
     - Acción: selector de tipo (respuesta automática / asignar agente) + campo de valor
  3. **Editar**: mismo modal pre-rellenado
  4. **Toggle activo/inactivo**: switch en cada card
  5. **Eliminar**: botón con confirmación
  6. **Estado vacío**: si no hay workflows, mostrar explicación de qué son
  Agregar `'automations': return <Workflows />` en `Dashboard.jsx` y el ítem al Sidebar.
- **Criterio de done:** La vista se renderiza sin errores. CRUD completo funcional. Toggle activa/desactiva correctamente. Los tipos de trigger y acción son representativos visualmente.
- **Dependencias:** F3-08.
- **Estimado:** Grande.

---

### Tarea F3-14: Indicadores IA en el Inbox

- **Agente responsable:** `frontend--dev--connex`
- **Archivos a modificar:** `frontend/src/components/Inbox.jsx`, `frontend/src/services/socketService.js`
- **Descripción:** Agregar indicadores visuales de IA en el Inbox:
  1. **Badge "IA" en mensajes automáticos**: los mensajes de `senderId = 'ai'` o `'system'` muestran un badge pequeño "IA" o "Bot" en azul claro
  2. **Alerta de escalado**: cuando el socket recibe `conversationEscalated`, mostrar un banner en la conversación afectada: "Esta conversación requiere atención de un agente" con el motivo
  3. **Indicador en lista de conversaciones**: conversaciones escaladas muestran un badge rojo "Urgente" en la lista del Inbox
  Agregar `onConversationEscalated` a `socketService.js` con el mismo patrón de `on*` que devuelve `off()`.
- **Criterio de done:** Un mensaje automático de IA se distingue visualmente de los mensajes de agentes. El banner de escalado aparece cuando se emite `conversationEscalated`. El cleanup de listeners es correcto (no acumula).
- **Dependencias:** F3-10, F3-05.
- **Estimado:** Mediano.

---

### SUB-BLOQUE 3D — Tests y Validación IA

### Tarea F3-15: Tests de integración para módulos IA

- **Agente responsable:** `qa--tester--connex`
- **Archivos a crear:** `backend/test/ai.test.js`, `backend/test/workflows.test.js`, `backend/test/knowledge_base.test.js`
- **Descripción:** Suites de tests usando Node test runner nativo (sin Jest). Casos mínimos por suite:
  
  **ai.test.js** (usar `helpers/buildApp.js` con fallback in-memory):
  - GET /api/ai/config — 200 con config por defecto cuando no hay config guardada
  - PUT /api/ai/config — 200 con config actualizada
  - GET /api/ai/usage — 200 con `{ tokensUsed: 0, limit: 100000 }`
  - GET /api/ai/config sin JWT — 401
  
  **workflows.test.js**:
  - POST /api/workflows — 201 con workflow creado
  - GET /api/workflows — 200 con array (incluye el creado)
  - PUT /api/workflows/:id — 200 con workflow actualizado
  - PATCH /api/workflows/:id/toggle — 200 con isActive cambiado
  - DELETE /api/workflows/:id — 200
  - POST /api/workflows sin JWT — 401
  
  **knowledge_base.test.js**:
  - POST /api/knowledge-base — 201 con artículo creado
  - GET /api/knowledge-base — 200 con array
  - POST /api/knowledge-base/search `{ query: 'test' }` — 200 con array
  - PUT /api/knowledge-base/:id — 200 con artículo actualizado
  - DELETE /api/knowledge-base/:id — 200
  - GET /api/knowledge-base sin JWT — 401
  
  Agregar los 3 archivos al script `npm test` en `package.json`.
- **Criterio de done:** `npm test` pasa todos los casos (52 existentes + nuevos) con 0 fallos. Los tests no requieren SQL Server ni Redis.
- **Dependencias:** F3-04, F3-06, F3-08 deben estar implementados.
- **Estimado:** Mediano.

---

### Tarea F3-16: Code review de los módulos IA

- **Agente responsable:** `code--reviewer--connex`
- **Archivos a revisar:** Todos los archivos creados/modificados en F3-03 a F3-14
- **Descripción:** Revisión de calidad antes de marcar Fase 3 como completa. Verificar:
  - Funciones de máximo 30 líneas en todos los archivos nuevos
  - Sin `console.log` de debug (solo `console.warn` para fallbacks, `console.error` para errores)
  - IDs generados con `uuidv4()` — ningún ID incremental
  - Fallback in-memory funcional en todos los services nuevos
  - Campos sensibles (API key de Anthropic) nunca expuestos en respuestas GET
  - Queries SQL con parámetros nombrados `.input()` — sin concatenación
  - `cancelled` variable en todos los useEffect con llamadas async del frontend
  - Sin `apiClient` importado directamente en componentes
  - Lógica de negocio en services, no en controllers
- **Criterio de done:** El reviewer no encuentra violaciones de las reglas del proyecto. Los hallazgos (si los hay) tienen correcciones específicas sugeridas. El PM aprueba el resultado.
- **Dependencias:** F3-15 (los tests deben pasar antes de la revisión).
- **Estimado:** Mediano.

---

### Tarea F3-17: Registrar rutas IA en index.js

- **Agente responsable:** `backend--dev--connex`
- **Archivos a modificar:** `backend/src/index.js`
- **Descripción:** Registrar los 3 routers nuevos en el servidor Fastify:
  ```js
  fastify.register(aiRoutes,            { prefix: '/api/ai' });
  fastify.register(workflowsRoutes,     { prefix: '/api/workflows' });
  fastify.register(knowledgeBaseRoutes, { prefix: '/api/knowledge-base' });
  ```
  Verificar que el orden de registro no conflictúa con rutas existentes.
- **Criterio de done:** Los 3 prefijos responden correctamente. `npm run dev` arranca sin errores. `curl /api/health` sigue devolviendo 200.
- **Dependencias:** F3-04, F3-06, F3-08.
- **Estimado:** Pequeño.
- **Nota:** Esta tarea puede hacerse en paralelo con la creación de los controllers/routes — no es necesario esperar a que toda la lógica esté lista para registrar el prefijo.

---

## BLOQUE 3 — INFRAESTRUCTURA Y DEVOPS

### Tarea I-01: Docker Compose para desarrollo local completo

- **Agente responsable:** `devops--connex`
- **Archivos a crear:** `docker-compose.yml`, `backend/Dockerfile`, `frontend/Dockerfile`
- **Descripción:** Crear un `docker-compose.yml` en la raíz del proyecto que levante: backend (Node.js), frontend (Vite dev server o build estático), SQL Server Express (mcr.microsoft.com/mssql/server:2022-latest), Redis (para BullMQ). Los Dockerfiles deben ser multi-stage para producción (stage build + stage runtime). Variables de entorno deben leerse de `.env` (no hardcodeadas). El `docker-compose.yml` incluye healthchecks para SQL Server y Redis. El backend no arranca hasta que SQL Server pase el healthcheck.
- **Criterio de done:** `docker-compose up` levanta todos los servicios. El frontend es accesible en `http://localhost:3000`, el backend en `http://localhost:4000`. Login funciona end-to-end. `npm test` pasa contra el backend dockerizado.
- **Dependencias:** Ninguna (puede hacerse en paralelo con cualquier bloque).
- **Estimado:** Grande.

---

### Tarea I-02: GitHub Actions — CI básico

- **Agente responsable:** `devops--connex`
- **Archivos a crear:** `.github/workflows/ci.yml`
- **Descripción:** Pipeline de CI que se activa en cada push y pull request a `main`. Pasos:
  1. Checkout del código
  2. Setup Node.js 20.x
  3. `npm ci` en `/backend`
  4. `npm test` en `/backend` (los tests no requieren SQL Server ni Redis — usan fallback in-memory)
  5. `npm ci` en `/frontend`
  6. `npm run build` en `/frontend` (verifica que el build de producción no tiene errores)
  El workflow falla si algún test falla o si el build de frontend falla.
- **Criterio de done:** El workflow aparece en la pestaña Actions de GitHub y pasa en verde con el código actual. Un PR que rompe tests muestra el badge rojo.
- **Dependencias:** Ninguna.
- **Estimado:** Pequeño.

---

### Tarea I-03: Logger estructurado con Pino

- **Agente responsable:** `devops--connex`
- **Archivos a modificar:** `backend/src/index.js`
- **Descripción:** Fastify 4 incluye Pino como logger nativo. Configurarlo para producción: `{ logger: { level: process.env.LOG_LEVEL || 'info', serializers: { ... } } }`. En desarrollo: pretty print (`pino-pretty` solo como devDependency). Los `console.warn` del fallback deben convertirse a `fastify.log.warn` donde sea posible (especialmente en services con acceso al logger). Nunca loguear passwords, tokens, ni datos personales.
- **Criterio de done:** Los logs en producción son JSON estructurado. En desarrollo son human-readable. No hay información sensible en los logs.
- **Dependencias:** Ninguna.
- **Estimado:** Pequeño.

---

### Tarea I-04: Variables de entorno para Fase 3

- **Agente responsable:** `devops--connex`
- **Archivos a modificar:** `backend/.env.example`, `docs/DEVELOPMENT.md`
- **Descripción:** Agregar al `.env.example` las variables nuevas de Fase 3:
  - `ANTHROPIC_API_KEY` — API key de Anthropic (requerida para IA, sin valor de ejemplo)
  - `REDIS_URL` — URL de Redis para BullMQ (opcional, default `redis://localhost:6379`)
  - `AI_DEFAULT_MODEL` — modelo Claude a usar (default `claude-sonnet-4-6`)
  - `AI_MAX_TOKENS_PER_REPLY` — límite de tokens por respuesta (default `500`)
  Actualizar `docs/DEVELOPMENT.md` con instrucciones para obtener una API key de Anthropic y cómo instalar Redis localmente o via Docker.
- **Criterio de done:** `.env.example` tiene todas las variables con comentarios explicativos. `docs/DEVELOPMENT.md` explica el setup de Fase 3.
- **Dependencias:** F3-01 (el plano define qué variables son necesarias).
- **Estimado:** Pequeño.

---

### Tarea I-05: Migrations versionadas — evaluar Flyway/Liquibase

- **Agente responsable:** `db--admin--connex`
- **Archivos a crear o modificar:** TBD según decisión
- **Descripción:** La deuda técnica TD-07 indica que las migraciones IF NOT EXISTS son difíciles de rastrear. Para Fase 3 con las 4 tablas nuevas, evaluar si el patrón actual sigue siendo suficiente o si se necesita un sistema de migraciones versionadas. Opciones: (A) mantener el patrón IF NOT EXISTS con numeración en los nombres de función (ej: `createWorkflowsTable_v1`), (B) adoptar una herramienta ligera de migraciones compatible con SQL Server y Node.js (ej: `db-migrate`, `knex migrations`). Documentar la decisión en `docs/ARCHITECTURE.md` sección ADRs.
- **Criterio de done:** Decisión documentada en un nuevo ADR. Si se adopta herramienta, las 4 tablas de Fase 3 se crean con ella. El patrón de `npm run db:init` sigue funcionando.
- **Dependencias:** F3-02.
- **Estimado:** Mediano.

---

## BLOQUE 4 — DOCUMENTACIÓN FINAL (siempre al final)

### Tarea D-01: Actualizar API_REFERENCE.md con endpoints Fase 3

- **Agente responsable:** `tech--writer--connex`
- **Archivos a modificar:** `docs/API_REFERENCE.md`
- **Descripción:** Documentar todos los endpoints nuevos de Fase 3 con el mismo nivel de detalle que los existentes: método, ruta, auth requerida, body esperado, response, errores posibles, ejemplo curl.
  Endpoints nuevos: `GET/PUT /api/ai/config`, `GET /api/ai/usage`, `GET/POST/PUT/DELETE /api/workflows`, `PATCH /api/workflows/:id/toggle`, `GET/POST/PUT/DELETE /api/knowledge-base`, `POST /api/knowledge-base/search`.
  Actualizar también el Resumen Rápido de endpoints al inicio del documento.
- **Criterio de done:** Todos los endpoints nuevos están documentados con ejemplos curl funcionantes. El resumen rápido está actualizado.
- **Dependencias:** F3-17 (todos los endpoints deben estar implementados y registrados).
- **Estimado:** Mediano.

---

### Tarea D-02: Actualizar AGENTS_QUICK_REF.md

- **Agente responsable:** `tech--writer--connex`
- **Archivos a modificar:** `docs/AGENTS_QUICK_REF.md`
- **Descripción:** Actualizar el Quick Reference con:
  - Nuevos archivos en la estructura de carpetas (aiController, workflowsController, etc.)
  - Nuevos endpoints en la tabla de Endpoints — Resumen Rápido
  - Nuevas tablas en Base de Datos — Tablas Activas (`workflows`, `knowledge_base`, `ai_configs`, `ai_interactions`)
  - Estado del proyecto: Fase 3 CERRADA
  - Bugs activos: actualizar según estado real post-Fase 3
  - Patrones nuevos si aplica (ej: cómo usar `aiService`)
- **Criterio de done:** Un agente nuevo puede leer AGENTS_QUICK_REF.md y tener contexto completo del estado post-Fase 3 sin leer código fuente.
- **Dependencias:** D-01.
- **Estimado:** Mediano.

---

### Tarea D-03: Actualizar PENDING.md con estado post-Fase 3

- **Agente responsable:** `tech--writer--connex`
- **Archivos a modificar:** `docs/PENDING.md`
- **Descripción:** Actualizar PENDING.md con:
  - Fase 3 marcada como CERRADA con criterios de done verificados
  - Criterio de done de Fase 3: lista de qué debe estar completo
  - Bugs activos: remover los ya resueltos (P-01, P-02, P-03 resultantes)
  - Inicializar sección Fase 4 con las primeras tareas concretas (asignación automática, CRM 360°)
  - Actualizar el encabezado con la fecha de última actualización
- **Criterio de done:** PENDING.md refleja el estado exacto del proyecto post-Fase 3. No hay discrepancias entre lo que dice PENDING.md y lo que está en el código.
- **Dependencias:** F3-16 (code review aprobado).
- **Estimado:** Pequeño.

---

## MAPA DE DEPENDENCIAS

```
BLOQUE 0 (prerequisitos)
  P-01 ──┐
  P-02 ──┤──► BLOQUE 1 puede ejecutarse (F2-04 depende de P-01 y P-02)
  P-03 ──┘

BLOQUE 1 (Fase 2 cierre — todos en paralelo)
  F2-01 (independiente)
  F2-02 (independiente)
  F2-03 (independiente)
  F2-04 (espera P-01, P-02 verificados)
  F2-05 (espera F2-04)

BLOQUE 2 (Fase 3 — secuencial por sub-bloques)

  SUB-BLOQUE 3A
    F3-01 ──────────────────────────────────► F3-02 ──┐
    (independiente — puede ir en paralelo               │
     con Bloque 0 y Bloque 1)                          │
                                                        │
  SUB-BLOQUE 3B (espera F3-01 y F3-02)                 │
    F3-02 ──► F3-03 ──► F3-04 ──► F3-05 ──► F3-10 ─┐ │
           └──► F3-06 ──────────────────────────────┤ │
           └──► F3-08 ──► F3-09 ─────────────────┐ │ │
                                                  │ │ │
    F3-07 (espera F3-05 y F3-06)                 │ │ │
    F3-17 (espera F3-04, F3-06, F3-08 — paralelo)│ │ │
                                                  │ │ │
  SUB-BLOQUE 3C (espera los endpoints del 3B)    │ │ │
    F3-11 (espera F3-04) ──────────────────────┐ │ │ │
    F3-12 (espera F3-06) ──────────────────────┤ │ │ │
    F3-13 (espera F3-08) ──────────────────────┤ │ │ │
    F3-14 (espera F3-05 y F3-10) ──────────────┘ │ │ │
                                                  │ │ │
  SUB-BLOQUE 3D (espera todo el 3B y 3C)          │ │ │
    F3-15 ──► F3-16 ──► BLOQUE 4                 │ │ │

BLOQUE 3 (infraestructura — paralelo con todo)
  I-01 (independiente)
  I-02 (independiente)
  I-03 (independiente)
  I-04 (espera F3-01)
  I-05 (espera F3-02)

BLOQUE 4 (documentación — siempre al final)
  D-01 (espera F3-17)
  D-02 (espera D-01)
  D-03 (espera F3-16)
```

---

## GUÍA DE EJECUCIÓN POR AGENTE

### product-owner--architect-superior--connex
**Tareas:** F3-01  
**Secuencia:**
1. F3-01 — Plano técnico Fase 3 IA (primera tarea de toda la Fase 3)

---

### arquitecto--connex
**Tareas:** I-05 (decisión de arquitectura de migraciones)  
**Secuencia:**
1. I-05 — Evaluar sistema de migraciones versionadas

---

### backend--dev--connex
**Tareas:** P-01, P-02, P-03, F2-03, F3-03, F3-04, F3-05, F3-06, F3-07, F3-08, F3-09, F3-10, F3-17  
**Secuencia:**
1. P-01, P-02, P-03 (en paralelo — prerequisitos)
2. F2-03 (refactoring channelConfigBase — puede hacerse antes o después de F3)
3. F3-03 (instalar Anthropic SDK y crear aiService) — espera F3-02
4. F3-04 (endpoints config IA) — espera F3-03
5. F3-06 (endpoints knowledge base) — puede ir en paralelo con F3-04
6. F3-08 (endpoints workflows) — puede ir en paralelo con F3-04 y F3-06
7. F3-17 (registrar rutas en index.js) — puede hacerse en paralelo con F3-04/06/08
8. F3-05 (integrar IA en pipeline de webhooks) — espera F3-03, F3-04
9. F3-07 (integrar knowledge base en pipeline IA) — espera F3-05, F3-06
10. F3-09 (integrar motor de workflows en pipeline) — espera F3-08, F3-05
11. F3-10 (análisis de sentimiento y escalado) — espera F3-05

---

### frontend--dev--connex
**Tareas:** F2-01, F2-02, F3-11, F3-12, F3-13, F3-14  
**Secuencia:**
1. F2-01 (Settings → Guardar Cambios) — puede empezar inmediatamente
2. F2-02 (mobile responsive) — puede ir en paralelo con F2-01
3. F3-11 (panel IA en Settings) — espera F3-04
4. F3-12 (vista Knowledge Base) — espera F3-06
5. F3-13 (vista Workflows) — espera F3-08
6. F3-14 (indicadores IA en Inbox) — espera F3-05 y F3-10

---

### ux-ui--designer--connex
**Tareas:** F2-02 (diseño), F3-11 (diseño), F3-12 (diseño), F3-13 (diseño)  
**Secuencia:** El diseño debe estar listo ANTES de que frontend--dev--connex implemente cada vista.
1. F2-02 — Diseño mobile responsive (sidebar hamburger)
2. F3-11 — Diseño panel configuración IA (puede hacerse mientras F3-04 se desarrolla)
3. F3-12 — Diseño vista Knowledge Base (puede hacerse mientras F3-06 se desarrolla)
4. F3-13 — Diseño vista Workflows (puede hacerse mientras F3-08 se desarrolla)

---

### db--admin--connex
**Tareas:** F3-02, I-05  
**Secuencia:**
1. F3-02 — Tablas DB Fase 3 (espera F3-01 para el schema definitivo)
2. I-05 — Evaluar sistema de migraciones (puede ir en paralelo con implementación de F3)

---

### seguridad--connex
**Tareas:** F2-04  
**Secuencia:**
1. F2-04 — Verificar SEC-18 devConfigStore en .gitignore

---

### qa--tester--connex
**Tareas:** F3-15  
**Secuencia:**
1. F3-15 — Tests de integración módulos IA (espera F3-04, F3-06, F3-08)

---

### code--reviewer--connex
**Tareas:** F3-16  
**Secuencia:**
1. F3-16 — Code review módulos IA (espera F3-15 — los tests deben pasar)

---

### devops--connex
**Tareas:** I-01, I-02, I-03, I-04  
**Secuencia:** Todas pueden iniciarse en paralelo con cualquier otro bloque.
1. I-02 — GitHub Actions CI (más urgente — da visibilidad de regresiones inmediata)
2. I-03 — Logger estructurado Pino (pequeño — hacerlo pronto)
3. I-04 — Variables de entorno Fase 3 (espera F3-01)
4. I-01 — Docker Compose (más complejo — puede ir al final del sprint)

---

### tech--writer--connex
**Tareas:** F2-05, D-01, D-02, D-03  
**Secuencia:**
1. F2-05 — Actualizar SECURITY.md (espera P-01 y P-02 verificados)
2. D-01 — Actualizar API_REFERENCE.md (espera F3-17)
3. D-02 — Actualizar AGENTS_QUICK_REF.md (espera D-01)
4. D-03 — Actualizar PENDING.md (espera F3-16)

---

## CRITERIOS DE "DONE" PARA FASE 3 COMPLETA

Fase 3 se marca como CERRADA cuando TODOS estos criterios son verdaderos:

| # | Criterio | Cómo verificar |
|---|----------|----------------|
| 1 | Claude API responde automáticamente a mensajes entrantes | Enviar mensaje WhatsApp/Telegram → ver respuesta en Inbox sin intervención humana |
| 2 | Knowledge Base tiene CRUD completo funcional | Crear, editar, buscar y eliminar artículos desde la UI |
| 3 | Workflows ejecutan acciones automáticas | Crear workflow keyword→auto_reply → enviar mensaje con keyword → ver respuesta automática |
| 4 | Análisis de sentimiento escala conversaciones | Mensaje con sentimiento negativo → `conversationEscalated` en Inbox |
| 5 | Panel de configuración IA funciona en Settings | Toggle IA, guardar prompt, ver uso de tokens |
| 6 | `npm test` pasa todos los casos (52 + nuevos) | `npm test` en `/backend` → 0 fallos |
| 7 | Code review aprobado | F3-16 completada sin hallazgos críticos |
| 8 | Sin IA configurada, el sistema funciona exactamente igual que antes | Remover `ANTHROPIC_API_KEY` → comportamiento idéntico a Fase 2 |
| 9 | Documentación actualizada | API_REFERENCE, AGENTS_QUICK_REF, PENDING.md reflejan estado real |
| 10 | CI pasa en verde | GitHub Actions I-02 — workflow pasa en el último commit |

---

## RIESGOS IDENTIFICADOS

| Riesgo | Probabilidad | Impacto | Mitigación |
|--------|-------------|---------|-----------|
| Latencia de Claude API > 3s afecta UX del Inbox | Media | Alto | Respuesta IA asíncrona — no bloquea la carga del Inbox; mostrar indicador "IA respondiendo..." |
| Costos de Claude API escalan sin control | Media | Alto | `monthlyTokenLimit` por tenant; logs de uso en `ai_interactions`; alerta cuando use 80% del límite |
| devConfigStore guarda tokens en disco (SEC-18) | Baja | Medio | F2-04 verifica .gitignore; la corrección ya existe en código |
| SQL Server sin migrations versionadas dificulta rollbacks | Baja | Bajo | I-05 evalúa la solución; el patrón IF NOT EXISTS es idempotente y seguro |
| Workflows mal configurados generan spam de respuestas | Media | Medio | Limitar workflows activos por tenant (ej: max 20); logs de ejecución en `ai_interactions` |
| Canal de WebSocket pierde eventos `conversationEscalated` si el agente no está conectado | Alta | Medio | Escalado también actualiza `conversation.priority = 'urgent'` en DB — visible en el Inbox al reconectar |

---

*Este plan es el único documento de planificación autorizado para Fase 3. Cualquier tarea nueva que surja durante la implementación debe agregarse a este plan antes de ser ejecutada. Las tareas de Fase 4 y Fase 5 están especificadas en `docs/BUSINESS_RULES_ASSIGNMENT.md`, `docs/CRM_CONTACT_MODEL.md` y `docs/ARCHITECTURE_MULTITENANT.md` respectivamente.*
