# CONNEX — Pendientes y Backlog

> **Propósito:** Solo tareas futuras, deuda técnica activa y próximos pasos.
> El historial de lo resuelto está en `docs/COMPLETED.md`.
> **Última actualización:** 2026-06-25 — 353/353 tests. Sin bugs activos de severidad ALTA, MEDIA o BAJA. ARQU-01 implementado (guards IS_STRICT). ARQU-02 diferida (criterios ADR documentados). ARQU-03 implementado (ContactContextPanel). uuid@10 instalado (VULN-DIFERIDA-01 cerrada).
> **Fase actual:** Fase 5 completada. Fase 6 pendiente.

---

## Estado del Proyecto al 2026-06-24

| Fase | Estado |
|------|--------|
| Fase 1 — Estabilización | CERRADA — 100% completa |
| Fase 2 — Canales | CERRADA — 100% completa |
| Fase 2.5 — UX Canales | CERRADA — catálogo visual implementado |
| Fase 3 — IA y Automatización | CERRADA — 100% completa |
| Fase 4 — CRM Avanzado | CERRADA — 100% completa |
| Fase 5 — Empresarial/Multi-tenant | COMPLETA — todos los bloques implementados |
| Sprint 4 — Horario Comercial | COMPLETO — 18 tests |
| Sprint 5 — Asistente IA | COMPLETO — 3 tests |
| Sprint 6 — Pipeline Kanban | COMPLETO — 7 tests |
| Sprint 7 — Upgrade dependencias | COMPLETO — 0 CVEs high/critical |
| Fase 6 — Post-Producción | PENDIENTE — ver sección abajo |

---

## Deuda Técnica Activa

Estos ítems están documentados y diferidos. No bloquean el uso actual del sistema.

### ~~DT-MT-07~~ — RESUELTO 2026-06-25

- **Componente:** `backend/src/controllers/authController.js`, `frontend/src/services/authService.js`
- **Fix aplicado:** `POST /api/auth/switch-tenant` ahora incluye `tenantName` en la respuesta. Backend: helper privado `enrichMembershipWithTenantNameFromDb` en authController.js hace SELECT secundario a `dbo.tenants` para obtener el nombre; `exports.switchTenant` devuelve `{ tenantId, tenantRole, tenantName }`. Frontend: `authService.switchTenant()` guarda `tenantName` en `connex_user` en localStorage. `TenantSwitcher.jsx` ya usaba `user.tenantName || user.tenantId` — no requirió cambios.
- **Causa raíz real:** El problema no era el JWT payload (HttpOnly — el frontend no lo puede leer), sino que `getMemberByUserId` de `tenantMembersService` no hace JOIN con `dbo.tenants`, y `switchTenant` no enriquecía el resultado de la ruta DB con el nombre del tenant.

### DT-MT-09-WH — Config WhatsApp/Telegram no scopeada por tenant (Diferido con diseño)

- **Componente:** `backend/src/services/whatsappService.js`, `backend/src/services/telegramService.js`, `backend/src/utils/channelConfigBase.js`, `backend/src/controllers/whatsappController.js`, `backend/src/controllers/telegramController.js`
- **Análisis arquitectónico (2026-06-25):** La config NO está scopeada por tenant. `whatsappService.js` usa `DEFAULT_CHANNEL_ID = 'default'` hardcodeado — todos los tenants comparten la misma fila en `dbo.whatsapp_channels`. Violación de la restricción 4 de `ARCHITECTURE_MULTITENANT.md` (tokens siempre por tenant). Telegramservice tiene el mismo problema.
- **Precondición para implementar:** MT-03 (services con `tenantId` como parámetro) y MT-04 (controllers con `resolveTenant`) deben completarse primero. Implementarlo de forma aislada crea doble camino que MT-04 tendría que deshacer.
- **Alcance cuando se retome:**
  - `whatsappService.js`: `getFullConfig(tenantId)`, `fetchChannelConfig(tenantId)`, `persistChannelConfig(tenantId, payload)`. La `queryFn` filtra `WHERE tenantId = @tenantId AND isActive = 1`. El MERGE hace upsert por `(tenantId, phoneNumberId)` con UUID v4.
  - `telegramService.js`: patrón idéntico con `WHERE tenantId = @tenantId`.
  - `whatsappController.js` / `telegramController.js`: `saveConfig` y `getConfig` pasan `request.tenantId` (disponible vía `resolveTenant`).
  - `receiveWebhook` / `verifyWebhook`: resuelven `tenantId` vía `getChannelByPhoneNumberId(phoneNumberId)` — ver pseudocódigo sección 7.1 de `ARCHITECTURE_MULTITENANT.md`.
  - Fallback en memoria: cambiar objeto singleton a array `inMemoryWhatsappChannels = [{ id, tenantId, phoneNumberId, ... }]`.
  - Soporte multi-número por tenant: consecuencia natural del MERGE por `(tenantId, phoneNumberId)`.
- **Prioridad diferida a:** Fase 6, después de MT-03 y MT-04.

### DB-BAJA-01 — Doble modelo de canal en contacts (Deuda arquitectural — diseño aprobado)

- **Componente:** `backend/src/services/crmContactsService.js`, tabla `dbo.contacts`
- **Descripción:** `contacts.channel` / `contacts.channelUserId` (modelo Fase 2) coexisten con `contact_channels` (modelo Fase 4). `crmContactsService.findOrCreateContactByChannel` usa un UNION que lee ambas fuentes. `createContactWithChannel` escribe en ambas. Riesgo de datos inconsistentes.
- **Análisis arquitectónico (2026-06-25):** El sistema tiene andamiaje correcto para la migración — `migrateContactToChannels` ya existe como puente. El UNION en la consulta es intencional como transición. `contactsService.js` ya no escribe en las columnas legacy (correcto).
- **Plan de migración zero-downtime aprobado (4 pasos):**
  1. **Backfill SQL** (migración en `initDb.js`): INSERT en `contact_channels` para todos los `contacts` donde `channel IS NOT NULL` y no exista ya fila correspondiente. Cierra el gap histórico.
  2. **Eliminar escritura dual** en `crmContactsService.createContactWithChannel`: quitar `channel` y `channelUserId` del `INSERT INTO dbo.contacts`. A partir de aquí, solo se escribe en `contact_channels`.
  3. **Simplificar la lectura** en `findOrCreateContactByChannel`: eliminar rama `legacy_column` del UNION; usar JOIN directo a `contact_channels`. Eliminar función `migrateContactToChannels` (sin razón de existir).
  4. **Columnas legacy** (`contacts.channel`, `contacts.channelUserId`): dejarlas en el schema de forma inerte. `ALTER TABLE DROP COLUMN` diferido a ciclo de mantenimiento posterior (bajo riesgo, simplifica rollback).
- **Archivos a modificar:** `backend/src/services/crmContactsService.js` (pasos 2 y 3), `backend/src/db/initDb.js` (paso 1).
- **Agentes:** `db--admin--connex` + `backend--dev--connex`
- **Prerequisito:** Ninguno — la migración es independiente y no requiere MT-03/MT-04.

### TODO-LEGAL — Datos legales de la empresa (Acción manual)

- **Componente:** `frontend/src/data/companyInfo.js`
- **Descripción:** El archivo existe con `COMPANY_INFO` (name, nit, legalEmail, privacyEmail, address, phone) pero todos los valores son PENDIENTE con TODO explícito para producción.
- **Fix:** Completar los datos reales de la empresa antes del primer deploy a producción (requisito Ley 1581 Colombia).
- **Responsable:** Propietario del negocio (no es tarea de código).

### ~~VULN-DIFERIDA-01~~ — uuid@9 moderada en backend — RESUELTA 2026-06-25

- **CVE:** GHSA-w5hq-g745-h8pq (moderada)
- **Fix aplicado:** `"uuid": "^9.0.0"` → `"uuid": "^10.0.0"` en `backend/package.json`. Incluido en commit de ARQU-01. Sin cambios de código — todos los 22 archivos usan `require('uuid')` con `{ v4: uuidv4 }`, compatible con CJS en uuid@10.

### ACCION MANUAL — Rotar contraseña SQL Server

- **Descripción:** La contraseña `***REMOVED***` del usuario `connex_user` en SQL Server SQLEXPRESS local estuvo expuesta en el commit `103d271` desde 2026-02-22.
- **Fix:** Rotar la contraseña en SQL Server Management Studio antes de cualquier deploy o exposición del repositorio.
- **Urgencia:** Alta si el repo se hace público o se expone.

---

## ~~Edge Cases Diferidos~~ — RESUELTOS 2026-06-25

~~Documentados en Sprint 4. No son bugs activos — son comportamientos deliberadamente simples.~~

### ~~EDGE-01~~ — RESUELTO 2026-06-25

- **Archivo:** `backend/src/utils/businessHoursHelper.js` — función `isTimeInRange`
- **Fix aplicado:** `isTimeInRange` detecta cuando `closeMinutes < openMinutes` (rango cruza medianoche) y aplica lógica de dos segmentos: `currentMinutes >= openMinutes || currentMinutes < closeMinutes`.

### ~~EDGE-04~~ — RESUELTO 2026-06-25

- **Archivos:** `backend/src/controllers/whatsappController.js`, `backend/src/controllers/telegramController.js`
- **Fix aplicado:** Guarda cambiada a `if (!config?.afterHoursMessage?.trim())` en ambos controllers.

### ~~EDGE-06~~ — RESUELTO 2026-06-25

- **Archivo:** `backend/src/utils/businessHoursHelper.js` — función `isWithinBusinessHours`
- **Fix aplicado:** `const dayConfig = businessHours[day] ?? businessHours[capitalizedDay]` — soporta claves en minúscula y en title-case.

---

## ~~BUG-ALTA-01~~ — RESUELTO 2026-06-25

- **Archivo:** `backend/package.json` — script `npm test`
- **Descripción original:** Los archivos `instagram.test.js`, `pipeline.test.js` y `agent_notifications.test.js` estaban excluidos del script `npm test`.
- **Estado:** Los tres archivos ya están incluidos en el script `npm test`. Verificado: 353/353 tests pasan en la suite completa. La alerta en AGENTS_QUICK_REF.md fue eliminada.

---

## Instagram — Features Pendientes Antes de Producción

> El backend de Instagram está implementado. Lo que falta es frontend + activación con Meta.

### Orden de activación recomendado

**Paso 1 — Pre-requisitos técnicos (sin Meta)** — COMPLETO 2026-06-25

1. `instagramRoutes.js` registrado en `backend/src/index.js` bajo `/api/instagram` — VERIFICADO (ya estaba).
2. `instagram.test.js` incluido en `npm test` — VERIFICADO (ya estaba). 11/11 tests pasan (nota: el archivo genera 12 tests en el runner, todos pasan).
3. Instagram agregado a `channelStatusService.js` — IMPLEMENTADO 2026-06-25. `GET /api/channels/status` devuelve 3 canales (whatsapp, telegram, instagram). Tests de channels actualizados: 23/23 pasan.
4. `InstagramPanel.jsx` en `frontend/src/components/channels/` — VERIFICADO (ya existía).
5. Entrada de Instagram en `frontend/src/data/channelCatalog.js` — VERIFICADO (ya existía).

**Paso 2 — Configuración en Meta for Developers (sin código)**

Ver `docs/WHATSAPP_SETUP.md` para referencia del proceso análogo con WhatsApp.

**Paso 3 — Configurar credenciales**

| Campo | Sensible |
|-------|---------|
| `pageId` | No |
| `pageAccessToken` | Sí — nunca en GET |
| `verifyToken` | Sí — nunca en GET |
| `appSecret` | Sí — nunca en GET. Obligatorio en producción. |

**Bugs activos en Instagram:**

| ID | Descripción |
|----|------------|
| AUDIT-MEDIO-11 | updateLastMessageAt en instagramService usa `tenantId` como lookup field — puede no encontrar el registro. **RESUELTO 2026-06-24** — migrado a updateLastMessageAtInDb de channelConfigBase.js |
| ~~BUG-ALTA-01~~ | ~~instagram.test.js excluido de npm test~~ — **RESUELTO 2026-06-25** — ver sección BUG-ALTA-01 arriba |

---

## Tareas Arquitectónicas con Entregables

### ~~ARQU-01~~ — Guards para DEFAULT_TENANT_ID Sentinel — IMPLEMENTADO 2026-06-25

- **Estado:** COMPLETO — 353/353 tests.
- **Qué se hizo:** Guards `IS_STRICT` implementados en los 10 consumidores clasificados como REQUIERE GUARD en `docs/ARCHITECTURE.md`. Patrón `validateStrictTenantId` en 6 services; helper `resolveTenantId` mejorado en 4 controllers. Cuando `MULTI_TENANT_STRICT=true` y `tenantId` es `undefined`, vacío o el centinela `'default'`, se lanza `Error` con mensaje descriptivo en lugar de silenciosamente exponer datos del tenant centinela.
- **Archivos modificados:** `chatController.js`, `conversationStatusesController.js`, `pipelineController.js`, `quickRepliesController.js`, `chatService.js`, `contactsService.js`, `knowledgeBaseService.js`, `reportsService.js`, `tenantMembersService.js`, `workflowsService.js`.
- **Deuda residual:** `aiPipeline.js` tiene guard propio (`validatePipelineTenantId`) que verifica `!tenantId` pero no `=== DEFAULT_TENANT_ID`, lo cual es correcto — webhooks pueden legítimamente usar el tenant centinela. Guard documentado en el archivo.
- **Prerequisito cumplido:** Los guards son prerequisito de MT-09 (`MULTI_TENANT_STRICT=true`). Ver `docs/MULTITENANT_ACTIVATION_CRITERIA.md`.
- **También incluido:** `uuid` actualizado a `^10.0.0` (elimina GHSA-w5hq-g745-h8pq — VULN-DIFERIDA-01).

### ARQU-02 — Segunda cola ai-pipeline (BullMQ) — DIFERIDA

- **Entregable doc:** `docs/ARCHITECTURE.md` sección `### ADR-001: BullMQ Dual-Queue Architecture`
- **Estado:** DIFERIDA — no se implementa hasta que se cumpla al menos uno de los criterios de activación del ADR.
- **Criterios de activación (cualquiera desencadena la implementación):**
  1. Volumen > 500 msg/min sostenido durante 5 minutos consecutivos (medido en producción)
  2. Latencia media del evento Socket.IO `message` > 800ms sostenida durante 10 minutos
  3. Jobs fallidos por timeout del pipeline de IA > 5% del total en una hora
  4. `webhookQueue.getQueueDepth()` > 50 jobs pendientes (`GET /api/channels/status` expone `sharedQueueDepth`)
  5. Más de 3 mensajes perdidos por reinicio del servidor en una semana de producción
- **Cómo medir:** `GET /api/channels/status` expone `sharedQueueDepth`. Para volumen, agregar `getMessageRate()` a `webhookQueue.js` como contador de ventana deslizante de 60s.
- **Archivos a crear cuando se active:** `backend/src/queues/aiPipelineQueue.js`, `backend/src/queues/redisConnection.js`. Modificar `backend/src/queues/messageQueue.js`.
- **Agente:** `data--engineer--connex`

### ~~ARQU-03~~ — ContactContextPanel (Tres paneles en Inbox) — IMPLEMENTADO 2026-06-25

- **Estado:** COMPLETO — 19/19 tests frontend sin cambios (ARQU-03 es UI sin tests de integración).
- **Qué se hizo:** Creado `frontend/src/components/ContactContextPanel.jsx` (649 líneas) con las 6 secciones del spec (Contacto, Canales, Historial, Etiquetas, Notas internas, Métricas). Ajustado `frontend/src/components/Inbox.jsx` con 3 instancias del panel para los 3 breakpoints responsive. Extendido `frontend/src/services/contactsService.js` con `getContactChannels`, `getContactConversations`, `getContactStats`.
- **Comportamiento responsive:**
  - `>= 1280px` (xl): panel siempre visible como tercer panel fijo de 320px
  - `1024-1279px` (lg): panel colapsado por defecto, toggle ChevronLeft/Right en borde del chat, se superpone sin reducir el ChatPanel
  - `< 1024px`: drawer desde la derecha, overlay negro, botón Info en header del chat
- **Notas:** Se guardan con debounce de 1000ms, sin botón "Guardar". Filtro por tag es toggle AND con FilterTabs. Sección F (métricas) se oculta si `contactStats` es null.
- **Criterios D-01 a D-10 del spec:** todos implementados. D-05 y D-06 requieren verificación en navegador.

---

## Criterios Go/No-Go para MULTI_TENANT_STRICT=true

> Ver criterios completos en `docs/MULTITENANT_ACTIVATION_CRITERIA.md`

**Resumen de criterios Go:**
- G-01: `multitenant.test.js` existe y pasa con `MULTI_TENANT_STRICT=true`
- G-02: `npm test` incluye multitenant.test.js y pasa 100%
- G-03: Al menos un tenant real creado distinto de `'default'`
- G-04: Usuarios operativos tienen fila activa en `tenant_members`
- G-05: `POST /api/auth/switch-tenant` funciona para todos los roles
- G-06: Migración de datos del tenant `'default'` ejecutada y verificada
- G-07: `GET /api/channels/status` muestra estado correcto con nuevo tenantId
- G-08: Suite completa pasa con `MULTI_TENANT_STRICT=true` en staging
- G-09: Bearer token solo activo en dev/test
- G-10: assignmentController usa `request.tenantId` del middleware

---

## Fase 6 — Post-Producción (Roadmap)

> Documento de análisis completo en `docs/FASE6_POST_PRODUCCION.md`.

### Fase 6A — Sprint Inmediato Post-Producción

Todas las tareas UX Quick Win de Fase 6A están COMPLETADAS:
- UX-6A-01: Login Split-Screen — COMPLETO
- UX-6A-02: Tabs de filtro rápido en Inbox — COMPLETO
- UX-6A-03: Respuestas rápidas con trigger "/" — COMPLETO
- UX-6A-04: Estados de conversación con colores — COMPLETO

### Fases 6B-6E (no iniciadas)

Ver `docs/FASE6_POST_PRODUCCION.md` para el análisis completo con prioridades y timelines.

---

## UX Specs Pendientes de Implementar en Código

Estos specs están diseñados y listos — falta la implementación en frontend.

### FRONT-09 — Migración de paleta completa

- **Spec:** `docs/UX_SPEC_PALETTE_MIGRATION.md`
- **Estado:** 8 archivos del dashboard ya migrados (FRONT-08 — 2026-06-24). Quedan 25 archivos.
- **Regla:** gray-* → slate-*, blue-* → indigo-* (excepciones: green-* WhatsApp, pink-* Instagram, colores semánticos)
- **Agente:** `frontend--dev--connex`

### FRONT-10 — Settings: Navegación por categorías jerárquicas

- **Spec:** `docs/UX_SPEC_SETTINGS_CATEGORIES.md`
- **Estado:** Diseño completo con 4 grupos colapsables. Sin implementar.
- **Agente:** `frontend--dev--connex`

### FRONT-11 — Workflow Builder visual (layout vertical)

- **Spec:** `docs/UX_SPEC_WORKFLOW_BUILDER.md`
- **Estado:** Diseño completo con layout vertical lineal (Trigger → Action). Sin implementar.
- **Agente:** `frontend--dev--connex`

### FRONT-12 — ContactContextPanel en Inbox (tres paneles)

- **Spec:** `docs/UX_SPEC_INBOX_CRM_PANEL.md` + `docs/FRONTEND_GUIDE.md` sección `### Inbox: Three-Panel Layout`
- **Estado:** Diseño completo (ARQU-03). Sin implementar.
- **Agente:** `frontend--dev--connex`

---

## Fase 6B — Monetización e IA Multi-Proveedor

> Decisión de arquitectura tomada 2026-06-25. Ver explicación completa en `docs/BILLING.md`.
>
> **Modelo de cuentas:** CONNEX posee UNA cuenta con cada proveedor de IA (Groq, Cloudflare Workers AI, Anthropic, OpenAI, Google). Los tenants nunca crean cuentas propias con proveedores. CONNEX gestiona costos por plan y límites por tenant via `ai_configs.monthlyTokenLimit` + tabla `ai_interactions`. Los costos de IA están amortizados en el precio de cada plan. Ver análisis de costos en `docs/BILLING.md`.
>
> **Excepción Enterprise (BYOK):** Clientes Enterprise pueden opcionalmente traer su propia API key si tienen contrato corporativo con el proveedor.

### BILLING-IA-01 — Agregar Groq como proveedor de IA

- **Descripción:** Agregar `groq` a `VALID_PROVIDERS` en `aiService.js`. Groq expone API OpenAI-compatible → usar el cliente OpenAI con `baseURL: 'https://api.groq.com/openai/v1'`. Modelo por defecto: `llama-3.1-70b-versatile`. Requiere `GROQ_API_KEY` en `.env`.
- **Archivos afectados:**
  - `backend/src/services/aiService.js` — añadir `callGroq()` + caso en `dispatchToProvider()`
  - `backend/.env.example` — documentar `GROQ_API_KEY`
- **Agente:** `backend--dev--connex`
- **Costo para CONNEX:** $0 (14,400 req/día + 500,000 tokens/día gratis)
- **Prerequisito:** Ninguno. No rompe funcionalidad existente.

### BILLING-IA-02 — Agregar Cloudflare Workers AI como proveedor

- **Descripción:** Agregar `cloudflare` a `VALID_PROVIDERS`. Modelo de chat: `@cf/meta/llama-3.1-8b-instruct`. Modelo de embeddings: `@cf/baai/bge-small-en-v1.5` (768 dims). API REST directa con `CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_AI_TOKEN`. Usar como alternativa de embeddings gratuita para todos los planes (reemplaza OpenAI embeddings en `embeddingHelper.js`).
- **Archivos afectados:**
  - `backend/src/services/aiService.js` — añadir `callCloudflare()` + caso en `dispatchToProvider()`
  - `backend/src/utils/embeddingHelper.js` — añadir `generateEmbeddingCloudflare()` como alternativa a OpenAI
  - `backend/.env.example` — documentar `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_AI_TOKEN`
- **Agente:** `backend--dev--connex`
- **Costo para CONNEX:** $0 (10,000 neurons/día gratis en plan Free)
- **Prerequisito:** BILLING-IA-01 completado (patrón establecido).

### BILLING-IA-03 — Agregar Google Gemini Flash como proveedor

- **Descripción:** Agregar `gemini` a `VALID_PROVIDERS`. Usar `@google/generative-ai` SDK. Modelo: `gemini-1.5-flash`. Requiere `GOOGLE_AI_KEY` en `.env`. Asignado al plan Profesional.
- **Archivos afectados:**
  - `backend/src/services/aiService.js` — añadir `callGemini()` + caso en `dispatchToProvider()`
  - `backend/package.json` — añadir `@google/generative-ai`
  - `backend/.env.example` — documentar `GOOGLE_AI_KEY`
- **Agente:** `backend--dev--connex`
- **Costo para CONNEX:** $0 hasta 1,500 req/día. $0.075/1M tokens después.
- **Prerequisito:** BILLING-IA-01 completado.

### BILLING-IA-04 — Mapeo automático plan → config IA al crear/actualizar tenant

- **Descripción:** Al registrar un tenant nuevo (o al cambiar su plan), hacer upsert en `ai_configs` con los defaults correspondientes al plan. Centralizar la tabla `AI_DEFAULTS_BY_PLAN` en un archivo de constantes.

  ```
  trial    → groq,     llama-3.1-8b-instant,      50,000 tokens/mes,  isEnabled: true
  free     → groq,     llama-3.1-70b-versatile,   100,000 tokens/mes, isEnabled: true
  pro      → gemini,   gemini-1.5-flash,           500,000 tokens/mes, isEnabled: true
  business → openai,   gpt-4o-mini,              2,000,000 tokens/mes, isEnabled: true
  enterprise → claude, claude-sonnet-4-6,        10,000,000 tokens/mes,isEnabled: true
  ```

- **Archivos afectados:**
  - `backend/src/config/constants.js` — añadir `AI_DEFAULTS_BY_PLAN`
  - `backend/src/controllers/authController.js` — llamar a `aiService.upsertAiConfigForPlan(tenantId, plan)` después de crear tenant en `register()`
  - `backend/src/services/aiService.js` — añadir `upsertAiConfigForPlan(tenantId, plan)`
- **Agente:** `backend--dev--connex`
- **Prerequisito:** BILLING-IA-01, BILLING-IA-02, BILLING-IA-03.

### BILLING-IA-05 — Sistema de prueba gratuita 7 días

- **Descripción:** Al registrar un usuario nuevo, el tenant se crea con `plan = 'trial'`, `trialStartedAt = NOW`, `trialEndsAt = NOW + 7 días`. Durante el trial, el tenant accede a features del plan Básico con IA via Groq. Al vencer, el middleware `checkTrialStatus` bloquea con 402 y redirige al upgrade.
- **DB:** Agregar columnas `trialStartedAt DATETIME2 NULL` y `trialEndsAt DATETIME2 NULL` a `dbo.tenants` en `initDb.js` con migración zero-downtime `IF NOT EXISTS`.
- **Archivos afectados:**
  - `backend/src/db/initDb.js` — migración `trialStartedAt`, `trialEndsAt` en `tenants`
  - `backend/src/middleware/checkTrialStatus.js` — nuevo middleware: si `plan='trial'` y `NOW > trialEndsAt` → 402 `{ code: 'TRIAL_EXPIRED', upgradeUrl: '/pricing' }`
  - `backend/src/index.js` — registrar `checkTrialStatus` como preHandler global (después de `auth`)
  - `backend/src/controllers/authController.js` — en `register()`: set `plan='trial'`, `trialStartedAt`, `trialEndsAt`
  - `frontend/src/components/Dashboard.jsx` — banner de trial: "Prueba gratuita: X días restantes"
  - `frontend/src/services/api.js` — interceptor para `TRIAL_EXPIRED` → redirigir a `/pricing`
- **Agente:** `backend--dev--connex` + `frontend--dev--connex`
- **Prerequisito:** BILLING-IA-04 completado.

### BILLING-IA-05B — Enforcement del límite de tokens de IA antes de llamar al LLM

- **Descripción:** `getMonthlyUsage()` y `monthlyTokenLimit` ya existen. Falta el check en `generateReply()` / `generateResponse()` antes de llamar al proveedor. Si `tokensUsados >= monthlyTokenLimit`, retornar `{ content: null, tokensUsed: 0 }` (demo mode) sin llamar a la API. Esto garantiza que ningún plan puede generar pérdidas en costos de IA.

  Lógica a agregar al inicio de `dispatchToProvider()`:
  ```js
  // check token budget before calling provider
  const used = await getMonthlyUsage(tenantId);
  if (used >= (config?.monthlyTokenLimit || DEFAULT_MONTHLY_TOKEN_LIMIT)) {
    return { content: null, tokensUsed: 0, model: null };
  }
  ```

- **Archivos afectados:**
  - `backend/src/services/aiService.js` — agregar `checkAiTokenBudget(tenantId, config)` y llamarla en `generateReply()` y `generateResponse()`
  - `backend/src/controllers/aiController.js` — el endpoint `GET /api/ai/usage` ya existe y muestra `tokensUsed`, `limit`, `percentage` — verificar que calcula `percentage` correctamente cuando se acerca al 100%
- **Agente:** `ia--specialist--connex`
- **Costo financiero si no se implementa:** En Business/Enterprise con uso intensivo de Claude/GPT-4o, un tenant podría superar el límite sin ser bloqueado. Implementar antes de producción.
- **Prerequisito:** BILLING-IA-01, BILLING-IA-02, BILLING-IA-03 completados.

### BILLING-IA-06 — sentimentAnalyzer.js agnóstico de proveedor

- **Descripción:** Actualmente `sentimentAnalyzer.js` hardcodea Claude. Refactorizar para usar `aiService.generateResponse(prompt, tenantConfig)` con el proveedor configurado del tenant. El resultado debe ser el mismo JSON de sentimiento.
- **Archivos afectados:**
  - `backend/src/utils/sentimentAnalyzer.js` — reemplazar `callClaudeForSentiment()` por llamada a `aiService.generateResponse()`
- **Agente:** `backend--dev--connex`
- **Prerequisito:** BILLING-IA-01 completado.

### BILLING-IA-07 — UI: modelo IA activo en Settings (readonly según plan)

- **Descripción:** En `Settings.jsx` tab Brain (IA), mostrar el proveedor y modelo activos según el plan del tenant. En planes Free/Básico/Profesional, el campo es readonly con tooltip "Actualiza tu plan para elegir proveedor". En Business/Enterprise es editable.
- **Archivos afectados:**
  - `frontend/src/components/Settings.jsx` — lógica de readonly en tab Brain según `user.plan`
- **Agente:** `frontend--dev--connex`
- **Prerequisito:** BILLING-IA-04 completado.

### BILLING-IA-08 — BYOK para Enterprise (Bring Your Own Key)

- **Descripción:** Agregar campo opcional `customApiKey NVARCHAR(500) NULL` a `ai_configs`. En Settings, Enterprise puede ingresar su propia API key de cualquier proveedor. `aiService.js` prioriza `customApiKey` sobre la key de CONNEX si está definida. La key se guarda encriptada (AES-256 con `ENCRYPTION_KEY` en `.env`).
- **Archivos afectados:**
  - `backend/src/db/initDb.js` — migración `customApiKey` en `ai_configs`
  - `backend/src/services/aiService.js` — usar `customApiKey` si definida
  - `backend/src/controllers/aiController.js` — aceptar `customApiKey` en PUT, nunca devolver en GET
  - `frontend/src/components/Settings.jsx` — campo BYOK visible solo para `plan='enterprise'`
- **Agente:** `seguridad--connex` + `backend--dev--connex`
- **Prerequisito:** BILLING-IA-04 completado.

### BILLING-PAGOS-01 — Integrar Stripe (suscripciones y checkout)

- **Descripción:** Stripe gestiona el cobro mensual automático a los tenants. Al hacer upgrade, el backend crea una Stripe Checkout Session. El cliente paga en la página de Stripe (no en CONNEX). Stripe envía webhook `checkout.session.completed` y `customer.subscription.updated` al backend, que actualiza `tenants.plan`.
- **Setup manual previo (una vez):**
  1. Crear cuenta en stripe.com
  2. Crear un Producto por plan con su precio mensual en Stripe Dashboard
  3. Copiar los Price IDs (`price_xxx`) al `.env`
  4. Activar webhook en Stripe Dashboard apuntando a `POST /api/billing/stripe-webhook`
- **Archivos a crear/modificar:**
  - `backend/src/controllers/billingController.js` — `createCheckoutSession()`, `handleStripeWebhook()`
  - `backend/src/services/billingService.js` — lógica de actualización de plan + `billing_events`
  - `backend/src/routes/billingRoutes.js` — `POST /api/billing/checkout`, `POST /api/billing/stripe-webhook` (sin auth JWT — usa firma Stripe)
  - `backend/src/db/initDb.js` — migración: `stripeCustomerId NVARCHAR(100) NULL`, `stripeSubscriptionId NVARCHAR(100) NULL` en `tenants`
  - `backend/.env.example` — `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_BASICO`, `STRIPE_PRICE_PROFESIONAL`, `STRIPE_PRICE_BUSINESS`
  - `backend/package.json` — agregar `stripe` npm package
  - `frontend/src/components/PricingPage.jsx` — botón "Contratar" llama a `POST /api/billing/checkout` y redirige a Stripe
  - `frontend/src/services/billingService.js` — `createCheckoutSession(planId)`
- **Agente:** `backend--dev--connex` + `frontend--dev--connex`
- **Costo para CONNEX:** 2.9% + $0.30 por transacción exitosa (sin mensualidad)
- **Prerequisito:** Cuenta Stripe creada con productos configurados.

### BILLING-PAGOS-02 — Integrar Wompi para pagos colombianos (PSE + Nequi)

- **Descripción:** Wompi (Bancolombia) permite PSE, Nequi, Daviplata y tarjetas colombianas. Complementa Stripe para clientes B2B en Colombia que prefieren PSE o no tienen tarjeta internacional. El flujo es similar a Stripe: Wompi Checkout → webhook → actualizar plan.
- **Setup manual previo (una vez):**
  1. Crear cuenta en wompi.co (requiere NIT de empresa)
  2. Configurar webhook en dashboard de Wompi apuntando a `POST /api/billing/wompi-webhook`
  3. Copiar `WOMPI_PUBLIC_KEY` y `WOMPI_PRIVATE_KEY` al `.env`
- **Archivos a crear/modificar:**
  - `backend/src/controllers/billingController.js` — agregar `handleWompiWebhook()`
  - `backend/src/routes/billingRoutes.js` — agregar `POST /api/billing/wompi-webhook`
  - `frontend/src/components/PricingPage.jsx` — opción "Pagar con PSE" junto a Stripe
  - `backend/.env.example` — `WOMPI_PUBLIC_KEY`, `WOMPI_PRIVATE_KEY`
- **Agente:** `backend--dev--connex`
- **Costo para CONNEX:** ~2.49% por transacción PSE, ~2.95% tarjeta
- **Prerequisito:** BILLING-PAGOS-01 completado. NIT de empresa disponible (TODO-LEGAL).

### BILLING-PAGOS-03 — Portal de billing para tenants

- **Descripción:** En Settings → tab "Facturación": mostrar plan actual, próxima fecha de cobro, historial de facturas, y botón "Gestionar suscripción" que abre el Portal de Cliente de Stripe (Stripe lo genera, no hay que construirlo). Si el tenant está en trial, mostrar días restantes y botón "Elegir plan".
- **Archivos a crear/modificar:**
  - `backend/src/controllers/billingController.js` — `createPortalSession()` → genera URL del portal Stripe
  - `backend/src/routes/billingRoutes.js` — `POST /api/billing/portal`
  - `frontend/src/components/Settings.jsx` — nuevo tab "Facturación" con info del plan y botón portal
  - `frontend/src/services/billingService.js` — `openBillingPortal()`
- **Agente:** `frontend--dev--connex` + `backend--dev--connex`
- **Costo para CONNEX:** $0 (el portal de Stripe es gratuito)
- **Prerequisito:** BILLING-PAGOS-01 completado.

### BILLING-IA-09 — Actualizar plans.js y BILLING.md con nueva estructura

- **Descripción:** Los planes actuales no incluyen IA desde Básico. Actualizar `frontend/src/data/plans.js` con las features de IA correctas por plan. Actualizar `docs/BILLING.md` con el análisis de costos de IA amortizado. Ver estructura definida en `docs/BILLING.md` sección "Planes con IA".
- **Archivos afectados:**
  - `frontend/src/data/plans.js` — features de IA por plan
  - `docs/BILLING.md` — análisis de costos, estructura de planes actualizada
- **Agente:** `tech--writer--connex` + `frontend--dev--connex`
- **Prerequisito:** Decisión de precios aprobada por el propietario.

---

## Fase 6C — Infraestructura Gratuita y Open Source

> Todas las integraciones de esta sección tienen costo $0. Las que requieren Docker se agregan al `docker-compose.yml` existente. Las que son nativas del browser no requieren servidor adicional.

---

### Notificaciones y alertas a agentes

#### INFRA-NOTIF-01 — Web Push Notifications (nativas del browser — $0)

- **Descripción:** Extiende el sistema de notificaciones existente (tabla `notifications` + Socket.IO) para notificar a los agentes aunque tengan el browser cerrado. Usa la Web Push API nativa — sin servicios externos, sin costo. Un Service Worker en el frontend recibe la notificación del backend via `web-push` npm.

  **Flujo:**
  1. Agente hace login → frontend solicita permiso de notificaciones y envía suscripción al backend (`POST /api/push/subscribe`)
  2. Backend guarda la suscripción en tabla `push_subscriptions`
  3. Cuando llega mensaje nuevo, SLA breach, o conversación escalada → backend dispara `webpush.sendNotification(subscription, payload)`
  4. Service Worker recibe y muestra la notificación aunque la pestaña esté cerrada

- **Archivos afectados:**
  - `frontend/public/sw.js` — Service Worker: `push` event listener + `notificationclick`
  - `frontend/src/services/pushNotificationService.js` — `requestPermission()`, `subscribeToPush()`, `unsubscribe()`
  - `backend/src/services/pushService.js` — `saveSubscription()`, `removeSubscription()`, `sendPushToUser(userId, payload)`, `sendPushToTenant(tenantId, payload)`
  - `backend/src/controllers/pushController.js` — `subscribe()`, `unsubscribe()`
  - `backend/src/routes/pushRoutes.js` — `POST /api/push/subscribe`, `DELETE /api/push/unsubscribe`
  - `backend/src/db/initDb.js` — tabla `push_subscriptions (id, userId, tenantId, endpoint, keys, createdAt)`
  - `backend/src/services/notificationsService.js` — llamar a `pushService.sendPushToUser()` al crear notificación
  - `backend/package.json` — agregar `web-push`
  - `backend/.env.example` — `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (generados una vez con `web-push generate-vapid-keys`)
- **Agente:** `backend--dev--connex` + `frontend--dev--connex`
- **Costo:** $0 — Web Push API es nativa del browser y del servidor
- **Prerequisito:** Ninguno. No rompe funcionalidad existente.

#### INFRA-NOTIF-02 — Slack Webhooks para alertas internas del equipo ($0)

- **Descripción:** Enviar alertas críticas al canal de Slack del equipo de CONNEX (no al cliente final). Eventos a notificar: SLA breach detectado por `slaBreachChecker.js`, conversación escalada por `aiPipeline.js`, cola de webhooks desbordada. Un Incoming Webhook de Slack es una URL fija a la que CONNEX hace POST — sin SDK, sin cuenta de pago.

  **Setup manual (una vez):** Crear app en api.slack.com → activar Incoming Webhooks → copiar URL → `SLACK_WEBHOOK_URL` en `.env`.

- **Archivos afectados:**
  - `backend/src/services/slackAlertService.js` — `sendAlert(title, message, severity)` → POST al webhook con JSON de Slack Block Kit
  - `backend/src/jobs/slaBreachChecker.js` — llamar a `slackAlertService.sendAlert()` cuando detecta breach
  - `backend/src/utils/aiPipeline.js` — llamar a `slackAlertService.sendAlert()` en `conversationEscalated`
  - `backend/.env.example` — `SLACK_WEBHOOK_URL` (opcional — si no está definido, `slackAlertService` es no-op)
- **Agente:** `backend--dev--connex`
- **Costo:** $0 — Incoming Webhooks de Slack son gratuitos en todos los planes
- **Prerequisito:** Ninguno. Configuración opcional via `.env`.

---

### Monitoreo y errores

#### INFRA-MON-01 — GlitchTip (error tracking open source, self-hosted — $0)

- **Descripción:** GlitchTip es la alternativa open source a Sentry. Captura excepciones del backend y del frontend con stack trace, contexto de request y usuario. Es compatible con la API de Sentry — usa `@sentry/node` y `@sentry/react` sin cambiar nada cuando eventualmente se migre a Sentry. Se despliega como contenedor Docker adicional en el mismo `docker-compose.yml`.

  **Setup:**
  - Agregar servicio `glitchtip` a `docker-compose.yml` (imagen oficial `glitchtip/glitchtip`)
  - Crear proyecto en la UI de GlitchTip → copiar DSN → `GLITCHTIP_DSN` en `.env`

- **Archivos afectados:**
  - `docker-compose.yml` — servicio `glitchtip` + `glitchtip-db` (PostgreSQL separado del SQL Server de CONNEX)
  - `backend/package.json` — agregar `@sentry/node`
  - `backend/src/index.js` — `Sentry.init({ dsn: process.env.GLITCHTIP_DSN })` antes de registrar plugins; `Sentry.setupFastifyErrorHandler(fastify)` reemplaza parte del `errorHandler.js`
  - `frontend/package.json` — agregar `@sentry/react`
  - `frontend/src/main.jsx` — `Sentry.init({ dsn: process.env.VITE_GLITCHTIP_DSN })`
  - `backend/.env.example` — `GLITCHTIP_DSN`
  - `frontend/.env.example` — `VITE_GLITCHTIP_DSN`
- **Agente:** `devops--connex` + `backend--dev--connex`
- **Costo:** $0 — self-hosted en Docker. Solo consume CPU/RAM del mismo VPS.
- **Alternativa cloud gratuita:** Sentry free tier (5,000 errores/mes) si no se quiere self-host.
- **Prerequisito:** Docker configurado (ya existe `docker-compose.yml`).

#### INFRA-MON-02 — Axiom para logs centralizados (25 GB/mes gratis)

- **Descripción:** Los `console.error` y `console.warn` del backend no tienen persistencia ni búsqueda. Axiom recibe logs via HTTP y los hace buscables con retención de 30 días. Se integra con Fastify's `pino` logger (ya incluido en Fastify) enviando a Axiom via `pino-axiom` transport.

  **Setup manual (una vez):** Crear cuenta en axiom.co (gratis) → crear dataset → copiar API token → `.env`.

- **Archivos afectados:**
  - `backend/src/index.js` — configurar `pino-axiom` como transport adicional de Fastify logger
  - `backend/package.json` — agregar `pino-axiom`
  - `backend/.env.example` — `AXIOM_TOKEN`, `AXIOM_DATASET`
- **Agente:** `devops--connex`
- **Costo:** $0 hasta 25 GB/mes (plan dev). Desde $25/mes después.
- **Alternativa self-hosted:** Agregar Grafana Loki al `docker-compose.yml` — $0 total, más complejo de configurar.
- **Prerequisito:** Deploy en producción con servidor accesible.

---

### Búsqueda en Knowledge Base

#### INFRA-SEARCH-01 — Meilisearch (búsqueda full-text self-hosted — $0)

- **Descripción:** La búsqueda actual en Knowledge Base usa `WHERE title LIKE '%query%' OR content LIKE '%query%'` en SQL Server. Meilisearch reemplaza esto con búsqueda con tolerancia a errores de tipeo, sinónimos, destacado de términos y ranking por relevancia. Se despliega como contenedor Docker en el mismo servidor. El fallback es la búsqueda SQL actual — si Meilisearch no está configurado (`MEILISEARCH_URL` ausente), `knowledgeBaseService.js` usa el LIKE existente sin cambio.

  **Cómo funciona con la arquitectura actual:**
  - Al crear/actualizar artículo en KB → `knowledgeBaseService` también indexa en Meilisearch
  - Al buscar → usa Meilisearch primero; si falla → fallback a SQL LIKE
  - Al hacer soft-delete (`isActive=0`) → elimina del índice de Meilisearch

- **Archivos afectados:**
  - `docker-compose.yml` — servicio `meilisearch` (imagen oficial `getmeili/meilisearch`)
  - `backend/package.json` — agregar `meilisearch`
  - `backend/src/services/searchService.js` — nuevo: `indexArticle(article)`, `deleteArticle(id)`, `search(tenantId, query)`, `syncAllArticles(tenantId)` con fallback a null si no configurado
  - `backend/src/services/knowledgeBaseService.js` — llamar a `searchService.indexArticle()` en create/update y `searchService.deleteArticle()` en soft-delete; `searchKnowledgeBase()` usa `searchService.search()` con fallback a LIKE
  - `backend/.env.example` — `MEILISEARCH_URL` (default `http://localhost:7700`), `MEILISEARCH_MASTER_KEY`
- **Agente:** `backend--dev--connex` + `devops--connex`
- **Costo:** $0 — self-hosted. Solo consume RAM del servidor (~100 MB en reposo).
- **Alternativa equivalente:** Typesense (`typesense/typesense` en Docker) — mismas capacidades, ligeramente más rápido, también $0.
- **Prerequisito:** Docker configurado. `knowledgeBaseService.js` ya tiene la lógica de búsqueda a refactorizar.

---

## Próximos Pasos Recomendados para Deploy

1. Completar datos legales en `frontend/src/data/companyInfo.js` (TODO-LEGAL)
2. ~~Resolver BUG-ALTA-01~~ — **RESUELTO 2026-06-25** — los 3 archivos de test ya están en `npm test`
3. Activar `MULTI_TENANT_STRICT=true` — verificar criterios Go/No-Go en `docs/MULTITENANT_ACTIVATION_CRITERIA.md`
4. Rotar contraseña `***REMOVED***` en SQL Server (acción manual)
5. Deploy con checklist devops: Docker, nginx, CORS, SSL, backup DB — ver `docs/DEPLOYMENT.md`
