# CONNEX — Pendientes y Backlog

> **Propósito:** Solo tareas futuras, deuda técnica activa y próximos pasos.
> El historial de lo resuelto está en `docs/COMPLETED.md`.
> **Última actualización:** 2026-06-29 — Mesa de Trabajo Integral: 9 fixes aplicados (6 código + 3 docs), 40+ hallazgos catalogados por agente especializado.
> **Fase actual:** Fases 1-5 + Sprint Escalabilidad + Fases 6A-6E completados.

---

## Estado del Proyecto

| Fase | Estado |
|------|--------|
| Fases 1-5 | CERRADAS — 100% completas |
| Fase 6A — UX Quick Wins | COMPLETA |
| Fase 6B — IA Multi-proveedor + KB | COMPLETA 2026-06-27 |
| Fase 6C — Canales + CRM + IA | COMPLETA 2026-06-27 |
| Fase 6D — Campañas + Email + Flujos | COMPLETA 2026-06-27 |
| Fase 6E — Billing + Infra | COMPLETA 2026-06-27 |
| Sprint Escalabilidad y Seguridad | COMPLETO 2026-06-29 — 365/365 tests |

---

## Fixes Aplicados — Mesa de Trabajo 2026-06-29

Los siguientes bugs fueron encontrados y corregidos durante la mesa de trabajo integral:

| ID | Severidad | Fix | Archivo |
|----|-----------|-----|---------|
| FIX-01 | CRÍTICO | `aiPipelineQueue.startAiWorker()` nunca se llamaba en `index.js` — los jobs de IA se acumulaban en Redis sin consumidor cuando Redis estaba activo | `backend/src/index.js` |
| FIX-02 | ALTO | `MULTI_TENANT_STRICT` en `tenantUtils.js` tenía semántica invertida (`!== 'false'` era true por defecto, opuesto a `resolveTenant.js` y `aiPipeline.js`) | `backend/src/utils/tenantUtils.js` |
| FIX-03 | CRÍTICO DB | `001_performance_indexes.sql` nunca se aplicaba: colisión de versión con `001_initial_schema.sql` en el migrationRunner. Los 19 índices de performance jamás se instalaban en producción | `backend/src/db/migrations/` → renombrado a `003_performance_indexes.sql` |
| FIX-04 | ALTO | `jobQueue.js` compartía la misma conexión IORedis para Queue, Worker y estado — BullMQ requiere instancias separadas para evitar bloqueos por comandos BRPOP del Worker | `backend/src/queues/jobQueue.js` |
| FIX-05 | MEDIA | `facebookController.verifyWebhook` usaba `===` string comparison para `verifyToken`, inconsistente con `whatsappController` que usa `crypto.timingSafeEqual` | `backend/src/controllers/facebookController.js` |
| FIX-06 | BAJA | `POST /api/billing/checkout` y `POST /api/billing/wompi/link` no tenían schema Fastify — únicos endpoints POST sin validación de body | `backend/src/routes/billingRoutes.js` |
| FIX-07 | DOC | `ARCHITECTURE.md` actualizado a v3.0: Fastify 5.x, directorio completo con Fase 6 + queues/, room naming Socket.IO, deuda técnica cerrada, MT-03..MT-10 completos | `docs/ARCHITECTURE.md` |
| FIX-08 | DOC | `SECURITY.md` actualizado a v2.3: 8 campos sensibles Fase 6, checklist pre-deploy con ENCRYPTION_KEY + VAPID, MT-05 marcado completo | `docs/SECURITY.md` |
| FIX-09 | DOC | `API_REFERENCE.md` actualizado a v2.4: rate limiting global, room naming corregido en 3 lugares, 5 eventos Fase 6 agregados | `docs/API_REFERENCE.md` |

---

## Auditoría Integral 2026-06-29 — Hallazgos Previos

Hallazgos de una auditoría anterior al sprint de escalabilidad. Pendientes de resolución:

### Severidad ALTA (Auditoría Anterior)

#### AUD-01 — Schema `quick_replies`: columna `title` y constraint `UQ_QuickReplies_TenantShortcut` no implementadas

- **Archivo:** `backend/src/db/initDb.js` → función `createQuickRepliesTable`
- **Fix:** Agregar `title NVARCHAR(200) NULL` y `UNIQUE(tenantId, shortcut)` via `ALTER TABLE IF NOT EXISTS`.

#### AUD-02 — Schema `pipeline_stages`: columnas `description`, `updatedAt` y `UQ_PipelineStages_TenantName` no implementadas

- **Archivo:** `backend/src/db/initDb.js` → función `createPipelineStagesTable`
- **Fix:** Migrar columnas faltantes con `ALTER TABLE` + `IF NOT EXISTS`. Agregar UNIQUE constraint.

#### AUD-03 — Columnas de `tenants` no documentadas en `DATABASE.md`

- **Archivo:** `docs/DATABASE.md`
- **Fix:** Agregar `plan`, `wompiReference`, `wompiTransactionId` a la sección de `tenants`.

#### AUD-04 — `DATABASE.md` header incorrecto: dice "39 tablas", hay 42

- **Archivo:** `docs/DATABASE.md`
- **Fix:** Actualizar header. Eliminar nota obsoleta de `UNIQUEIDENTIFIER` en `instagram_channels`.

### Severidad MEDIA (Auditoría Anterior)

#### AUD-05 — Tipo NVARCHAR(36) vs NVARCHAR(50) inconsistente en PKs/FKs

- **Archivos:** Tablas Phase 6B-6D vs tablas Fases 1-5
- **Fix:** Migración de normalización (requiere análisis de FKs afectadas antes de ejecutar).

#### AUD-06 — `campaignService.insertRecipientsToDb` inserta N filas sin transacción

- **Archivo:** `backend/src/services/campaignService.js`
- **Fix:** Envolver el loop de INSERTs en una transacción SQL Server.

#### AUD-07 — Índices duplicados en `conversations`

- **Archivo:** `backend/src/db/initDb.js`
- **Fix:** `DROP INDEX IF EXISTS IX_Conversations_Participant ON dbo.conversations`.

#### AUD-08 — `UQ_ConvStatuses_TenantName` no implementada en `conversation_statuses`

- **Archivo:** `backend/src/db/initDb.js`
- **Fix:** `ALTER TABLE dbo.conversation_statuses ADD CONSTRAINT UQ_ConvStatuses_TenantName UNIQUE (tenantId, name)`.

### Severidad BAJA (Auditoría Anterior)

#### AUD-09 — `chatService.fetchConversations` no incluye columnas Phase 6

- **Archivo:** `backend/src/services/chatService.js`
- **Fix:** Agregar `priority, statusId, pipelineStageId, slaDeadline, closedAt, closedBy` al SELECT.

#### AUD-10 — `chatService.addMessage` opera dos queries sin transacción

- **Archivo:** `backend/src/services/chatService.js`
- **Fix:** Bajo riesgo. Wrappear en transacción para consistencia total.

#### AUD-11 — `facebook_channels`: nullabilidad incorrecta en `DATABASE.md`

- **Fix:** Actualizar `pageAccessToken`, `verifyToken` a NULL en doc.

#### AUD-12 — `conversation_comments`: FKs no implementadas sin nota de advertencia

- **Fix:** Agregar nota "(FK lógica, no implementada)" en `DATABASE.md`.

---

## Mesa de Trabajo 2026-06-29 — Hallazgos Nuevos

### BACKEND — Calidad de Código

#### BC-01 — `sendCampaign` supera 30 líneas (64 líneas)
- **Archivo:** `backend/src/services/campaignService.js:309-373`
- **Agente:** `backend--dev--connex`
- **Fix:** Extraer helpers: `loadCampaignData`, `markCampaignAsSending`, `finalizeCampaignStatus`. La función principal queda en ~18 líneas.

#### BC-02 — `updateAssignmentConfig` supera 30 líneas (52 líneas)
- **Archivo:** `backend/src/services/assignmentService.js:147-199`
- **Agente:** `code--reviewer--connex`
- **Fix:** Extraer `buildMergedAssignmentConfig` y `updateAssignmentConfigInDb` como helpers privados.

#### BC-03 — Magic string `'draft'` repetida en 6 lugares
- **Archivo:** `backend/src/services/campaignService.js` (líneas 108, 121, 142, 336, 432, 444)
- **Agente:** `code--reviewer--connex`
- **Fix:** `const CAMPAIGN_DRAFT_STATUS = 'draft'` al inicio del archivo. También extraer `assertCampaignIsDraft(campaign, action)` para eliminar lógica duplicada en `sendCampaign` y `deleteCampaign`.

#### BC-04 — `crmContactsController` usa `reply.status(200).send()` en lugar de `sendSuccess()`
- **Archivo:** `backend/src/controllers/crmContactsController.js`
- **Agente:** `backend--dev--connex`
- **Fix:** Reemplazar con `sendSuccess(reply, data)` para mantener el envelope `{ success: true, data: ... }`.

#### BC-05 — `exportController` usa `reply.status(500).send()` en lugar de `sendError()`
- **Archivo:** `backend/src/controllers/exportController.js:59`
- **Agente:** `backend--dev--connex`
- **Fix:** Reemplazar con `sendError(reply, msg, 500)`.

### BACKEND — Pipelines de Datos

#### DE-01 — `searchRelevant` carga TODOS los artículos KB en memoria sin TOP N (ALTO)
- **Archivo:** `backend/src/services/knowledgeBaseService.js:350-354`
- **Agente:** `data--engineer--connex`
- **Impacto:** O(n) en CPU y RAM por cada mensaje entrante con IA activa. Un tenant con 10,000 artículos carga todo en memoria.
- **Fix:** Agregar `TOP 200` al SELECT de embeddings. El ranking se hace sobre ese subset, no sobre toda la tabla.

#### DE-02 — Sin timeout en llamadas a la API de IA (ALTO)
- **Archivo:** `backend/src/services/aiService.js` (funciones `callClaude`, `callOpenAi`, `callGroq`, `callGemini`)
- **Agente:** `data--engineer--connex`
- **Impacto:** Un worker BullMQ puede quedar bloqueado indefinidamente si la API de Anthropic experimenta latencia alta.
- **Fix:** Agregar `AbortController` con timeout de 30s en cada función de proveedor.

#### DE-03 — `insertRecipientsToDb` hace N INSERTs individuales en loop (ALTO)
- **Archivo:** `backend/src/services/campaignService.js:124-136`
- **Agente:** `data--engineer--connex`
- **Impacto:** 10,000 destinatarios = 10,000 round-trips. ~50 segundos bloqueando el thread del request HTTP.
- **Fix:** Bulk INSERT con VALUES múltiples en chunks de 500 filas. Ver también AUD-06 (sin transacción).

#### DE-04 — `exportController` sin límite de filas — riesgo OOM (ALTO)
- **Archivo:** `backend/src/controllers/exportController.js` → `chatService.fetchConversationsForExport`
- **Agente:** `data--engineer--connex`
- **Impacto:** Un tenant con 500,000 conversaciones descarga todo en memoria como un array JS antes de construir el CSV.
- **Fix:** Agregar `TOP (@limit) ROWS` con limit configurable (default 50,000) al SELECT de exportación.

#### DE-05 — `campaignService.sendCampaign` sin mecanismo de cancelación (ALTO)
- **Archivo:** `backend/src/services/campaignService.js:352`
- **Agente:** `data--engineer--connex`
- **Impacto:** Una campaña a 10,000 contactos no puede detenerse una vez iniciada. Un error en el mensaje no puede mitigarse.
- **Fix:** Agregar columna `cancelRequested BIT DEFAULT 0` a `campaigns`, función `cancelCampaign()`, check entre batches, endpoint `PATCH /api/campaigns/:id/cancel`.

#### DE-06 — `reportsService` worker de generación es un placeholder (MEDIO)
- **Archivo:** `backend/src/services/reportsService.js:6-9`
- **Agente:** `data--engineer--connex`
- **Impacto:** `POST /api/reports/generate` devuelve `{ generated: true }` tras 100ms de sleep sin generar ningún reporte real.
- **Fix:** Implementar el handler real: generar CSV/JSON con los stats del período, almacenarlo temporalmente, devolver URL de descarga.

#### DE-07 — Sin dead-letter queue persistente para jobs fallidos (MEDIO)
- **Agente:** `data--engineer--connex`
- **Impacto:** Jobs que fallan permanentemente después de 3 reintentos se pierden sin trazabilidad.
- **Fix:** Agregar listener `worker.on('failed')` en `messageQueue.js` y `aiPipelineQueue.js` que persista en tabla `failed_jobs` con `rawPayload` para replay manual.

### BASE DE DATOS

#### DB-01 — `IX_Users_Email` UNIQUE sin filtro `WHERE email IS NOT NULL` (ALTO)
- **Archivo:** `backend/src/db/initDb.js` → función `migrateTenantPhase5Indexes`
- **Agente:** `db--admin--connex`
- **Impacto:** SQL Server con UNIQUE index sin filtro solo permite un NULL. Si existen usuarios sin email, el índice falla al crearse.
- **Fix:** `CREATE UNIQUE INDEX IX_Users_Email ON dbo.users(email) WHERE email IS NOT NULL`

### SEGURIDAD

#### SEC-02 — `checkUsageLimits` no aplicado en Telegram y Facebook `sendReply`
- **Archivos:** `backend/src/routes/telegramRoutes.js`, `backend/src/routes/facebookRoutes.js`
- **Agente:** `seguridad--connex`
- **Impacto:** El billing limit solo se verifica en WhatsApp send. Un tenant puede exceder su límite mensual usando Telegram o Facebook.
- **Fix:** Agregar `checkUsageLimits('message')` en las rutas de send de Telegram y Facebook.

#### SEC-03 — `ENCRYPTION_KEY` ausente en secrets de GitHub Actions CI
- **Archivo:** `.github/workflows/ci.yml` (líneas 47-49)
- **Agente:** `devops--connex`
- **Impacto:** Si algún test de BYOK llama a `encryptApiKey()` sin la variable, falla con 500 opaco.
- **Fix:** Agregar `ENCRYPTION_KEY` como GitHub Secret y pasarlo en el step de tests: `ENCRYPTION_KEY: ${{ secrets.ENCRYPTION_KEY }}`

### TESTS

#### QA-01 — Falta `cryptoUtils.test.js` (CRÍTICO — código de seguridad sin tests)
- **Agente:** `qa--tester--connex`
- **Cobertura faltante:** Round-trip encrypt/decrypt, key corrupta lanza error descriptivo, `ENCRYPTION_KEY` ausente lanza error.

#### QA-02 — Falta `facebook.test.js`
- **Agente:** `qa--tester--connex`
- **Cobertura faltante:** GET config excluye `pageAccessToken`/`appSecret`/`verifyToken`, PUT config, webhook HMAC-SHA256.

#### QA-03 — Falta `campaigns.test.js`
- **Agente:** `qa--tester--connex`
- **Cobertura faltante:** CRUD campañas, addRecipients, send (202), stats shape.

#### QA-04 — Falta cobertura BYOK en `ai.test.js`
- **Agente:** `qa--tester--connex`
- **Cobertura faltante:** PUT con `customApiKey` → GET devuelve `hasCustomKey: true` sin exponer la key. PUT con `customApiKey: null` → `hasCustomKey: false`.

#### QA-05 — `rate_limiting.test.js` existe pero está excluido de `npm test`
- **Archivo:** `backend/package.json`
- **Agente:** `qa--tester--connex`
- **Fix:** Agregar `rate_limiting.test.js` al array de archivos en el script `npm test`.

#### QA-06 — `channels.test.js` hardcodea exactamente 4 canales
- **Archivo:** `backend/tests/channels.test.js`
- **Agente:** `qa--tester--connex`
- **Impacto:** Agregar Email como canal rompe el test `assert.equal(status.channels.length, 4)`.
- **Fix:** Cambiar a `assert.ok(status.channels.length >= 4)` y validar presencia de canales específicos individualmente.

#### QA-07 — Falta verificación de campos sensibles en GET WhatsApp y Telegram
- **Agente:** `qa--tester--connex`
- **Cobertura faltante:** `GET /api/whatsapp/config` → `accessToken` no en response. `GET /api/telegram/config` → `botToken` no en response. (Instagram sí lo verifica explícitamente).

### FRONTEND / UX

#### FE-01 — `conversationStatuses.js` usa clases `blue-*` y `gray-*` (paleta legacy)
- **Archivos:** `frontend/src/data/conversationStatuses.js:4-5, 24-25` y `frontend/src/components/Inbox.jsx:30-31`
- **Agente:** `ux-ui--designer--connex` + `frontend--dev--connex`
- **Detalles:**
  - `conversationStatuses.js:4-5` → `bg-blue-500`/`text-blue-400` (estado active)
  - `conversationStatuses.js:24-25` → `bg-gray-500`/`text-gray-400` (estado closed)
  - `Inbox.jsx:30-31` → `BUILTIN_STATUS_COLORS.active = '#3B82F6'` y `open = '#3B82F6'` (hex = blue-500). **Nota:** `ContactContextPanel.jsx` ya usa `bg-indigo-400` para `open` — hay inconsistencia interna. Confirmar con diseñador si `open` debe ser indigo o blue antes de cambiar `Inbox.jsx`.
- **Fix seguro (sin riesgo de conflicto):** Solo `conversationStatuses.js` — cambiar a `bg-indigo-500/text-indigo-400` y `bg-slate-500/text-slate-400`.

#### FE-02 — `ConfirmModal` sin semántica de diálogo ARIA (WCAG 2.1 nivel A)
- **Archivo:** `frontend/src/components/ConfirmModal.jsx`
- **Agente:** `ux-ui--designer--connex`
- **Impacto:** Lectores de pantalla no anuncian el modal. Usado en 6+ componentes.
- **Fix:** Agregar `role="dialog"`, `aria-modal="true"`, `aria-labelledby="confirm-modal-title"` al div contenedor; `id="confirm-modal-title"` al `<h2>`.

#### FE-03 — `ContactContextPanel` tabs sin semántica ARIA
- **Archivo:** `frontend/src/components/ContactContextPanel.jsx`
- **Agente:** `ux-ui--designer--connex`
- **Fix:** Agregar `role="tablist"` al `TabBar`, `role="tab"` + `aria-selected` en cada botón, `role="tabpanel"` + `aria-labelledby` en cada panel.

#### FE-04 — `CHANNEL_META` duplicado en `ContactContextPanel`
- **Archivo:** `frontend/src/components/ContactContextPanel.jsx`
- **Agente:** `frontend--dev--connex`
- **Fix:** Exportar `CHANNEL_META` desde `Inbox.jsx` e importarlo en `ContactContextPanel`. Comentario actual en el código lo documenta como deuda conocida.

#### FE-05 — `WorkflowBuilder` diverge en paleta de nodos vs spec (decisión pendiente)
- **Archivo:** `frontend/src/components/WorkflowBuilder.jsx` (`STEP_STYLES`)
- **Agente:** `frontend--dev--connex`
- **Descripción:** El spec define trigger → amber, action → indigo. La implementación usa trigger → indigo, condition → amber, action → emerald (funcionalmente superior pero diverge en colores). Ícono trigger: spec dice `Zap`, implementación usa `Bell`.
- **Fix:** Decisión de diseñador: (a) aprobar la paleta extendida y actualizar el spec, o (b) revertir `STEP_STYLES` al spec original.

#### FE-06 — Services de Fase 6 faltantes en el frontend (bloquean pantallas completas)
- **Directorio:** `frontend/src/services/`
- **Agente:** `frontend--dev--connex`
- **Servicios ausentes:**

| Service faltante | Endpoints relacionados | Impacto UI |
|---|---|---|
| `facebookService.js` | `GET/PUT /api/channels/facebook/...` | Sin panel de configuración Facebook |
| `emailService.js` | Endpoints canal email | Sin panel de Email |
| `campaignService.js` | 10 endpoints `/api/campaigns/...` | Módulo de campañas masivas no conectado |
| `searchService.js` | 10 endpoints `/api/search/...` | Búsqueda global sin implementar en UI |
| `pushService.js` | 21 refs en API para push/notifs | NotificationsBell no integrado con backend |

- **Componentes que dependen de estos services:** `FacebookPanel.jsx` (no existe), `EmailPanel.jsx` (no existe), pantalla de Campañas, barra de búsqueda global.
- **Nota:** `billingService.js` existe pero solo cubre 2 de los ~17 endpoints de billing.

### DOCUMENTACIÓN

#### DOC-02 — `API_REFERENCE.md`: response shapes de billing incorrectos
- **Archivo:** `docs/API_REFERENCE.md`
- **Agente:** `backend--dev--connex`
- **Fix:**
  - `GET /api/billing/trial-status`: `isInTrial` → `active`, agregar `expired`
  - `POST /api/billing/checkout`: `{ checkoutUrl }` → `{ url, sessionId }`
  - `POST /api/campaigns/:id/send`: `{ dispatched: true }` → `{ started: true, recipientCount: N }`
  - `GET /api/campaigns/:id/stats`: corregir campos (`recipientCount`, `sentCount`, `failedCount` sin wrapper `stats`)

#### DOC-03 — `API_REFERENCE.md`: sección Pipeline con encoding corrupto
- **Archivo:** `docs/API_REFERENCE.md:1872-1919`
- **Agente:** `backend--dev--connex`
- **Fix:** Regenerar documentación de los 5 endpoints de pipeline con campos correctos.

#### DOC-05 — `BACKEND_GUIDE.md`: directorio y conteo de tests desactualizados
- **Archivo:** `docs/BACKEND_GUIDE.md`
- **Agente:** `backend--dev--connex`
- **Fix:** Actualizar directorio con todos los controllers/services/routes de Fase 6. Actualizar `229/229 tests` → `365/365 tests`. Agregar sección "Raw body parser para webhooks" como patrón estándar.

#### DOC-06 — `DEVELOPMENT.md`: tabla de variables de entorno desactualizada
- **Archivo:** `docs/DEVELOPMENT.md`
- **Agente:** `devops--connex`
- **Fix:** Agregar las variables de Fase 6 a la tabla: `ENCRYPTION_KEY`, `STRIPE_SECRET_KEY`, `WOMPI_PRIVATE_KEY`, `VAPID_PUBLIC_KEY/PRIVATE_KEY/EMAIL`, `GROQ_API_KEY`, `GOOGLE_AI_KEY`, `GLITCHTIP_DSN`, `AXIOM_TOKEN`, `MEILISEARCH_URL`. Actualizar conteo de tests a 365.

#### DOC-07 — `DEPLOYMENT.md`: checklist pre-deploy sin items de Fase 6
- **Archivo:** `docs/DEPLOYMENT.md`
- **Agente:** `devops--connex`
- **Fix:** Agregar al checklist: VAPID keys, ENCRYPTION_KEY, MEILISEARCH_MASTER_KEY en producción, Redis con auth, GLITCHTIP_SECRET_KEY.

#### DOC-08 — `BILLING.md`: inconsistencia entre planes legacy y nuevos
- **Archivo:** `docs/BILLING.md`
- **Agente:** `product-owner--architect-superior--connex`
- **Descripción:** El documento tiene dos estructuras contradictorias: Free/Pro/Enterprise (legacy) vs Trial/Básico/Profesional/Business/Enterprise (nuevo). La columna `subscriptionPlan` en DB usa los valores legacy.
- **Fix:** Elegir una estructura, migrar los valores en DB, eliminar la sección legacy de `BILLING.md`. Hacerlo antes del primer cobro real.

### DEVOPS / INFRAESTRUCTURA

#### OPS-01 — `MEILISEARCH_MASTER_KEY` tiene fallback inseguro en docker-compose
- **Archivo:** `docker-compose.yml`
- **Agente:** `devops--connex`
- **Impacto:** `${MEILISEARCH_MASTER_KEY:-masterkey_dev}` — si la var no está definida, arranca con clave pública conocida.
- **Fix:** Eliminar el fallback o agregar verificación explícita en el checklist de deploy.

#### OPS-02 — Redis sin autenticación en docker-compose para producción
- **Archivo:** `docker-compose.yml`
- **Agente:** `devops--connex`
- **Fix:** Documentar en `DEPLOYMENT.md` que el `docker-compose.override.yml` de producción debe incluir `requirepass` en la config de Redis.

#### OPS-03 — Puerto 7700 de Meilisearch expuesto públicamente
- **Archivo:** `docker-compose.yml:143`
- **Agente:** `devops--connex`
- **Fix:** Cambiar `ports: - '7700:7700'` a `expose: - '7700'` en producción.

#### OPS-04 — `deploy-staging.yml` tiene step de deploy como placeholder
- **Archivo:** `.github/workflows/deploy-staging.yml:77-80`
- **Agente:** `devops--connex`
- **Fix:** Completar el step con push a registry + trigger en la plataforma de hosting elegida.

### NEGOCIO / PRODUCTO

#### NEG-01 — Sin onboarding guiado post-registro
- **Agente:** `product-owner--architect-superior--connex`
- **Descripción:** Un usuario nuevo llega a un Inbox vacío sin guía. Time-to-value mínimo para la demo.
- **Fix:** Wizard de 3 pasos: conectar canal → invitar agente → crear primera respuesta rápida. ~3 días frontend + 1 día backend.

#### NEG-02 — Sin emails transaccionales
- **Agente:** `product-owner--architect-superior--connex`
- **Descripción:** No se envían emails de bienvenida, invitación de miembros, alerta de trial venciendo, ni notificación de SLA incumplido. `nodemailer` ya está en dependencias.
- **Fix:** Templates HTML + integración con hooks existentes (register, invite, trialService). ~2 días.

#### NEG-03 — Campañas WhatsApp sin protecciones anti-spam
- **Agente:** `product-owner--architect-superior--connex`
- **Impacto:** Meta suspende números con >2% de tasa de bloqueo. Un cliente puede perder su número de WhatsApp Business por usar campañas agresivas.
- **Fix:** (a) Validación de plantillas aprobadas por Meta antes de enviar, (b) límite de velocidad configurable (default: ≤1,000 msg/hora), (c) opt-out automático ante respuestas de rechazo, (d) alerta cuando tasa de bloqueo supera 1.5%.

---

## Deuda Técnica Activa

Ninguna deuda técnica activa de severidad crítica. Los hallazgos de la mesa de trabajo 2026-06-29 están catalogados arriba con su prioridad.

---

## Tareas Arquitectónicas

> No hay tareas arquitectónicas pendientes. ARQU-02 completado el 2026-06-29.
>
> Pendiente: Documentar 4 decisiones arquitectónicas sin ADR (cacheManager, jobQueue, cryptoUtils, tenantUtils) — ver DOC-04.

---

## Acciones Manuales (no son código)

### TODO-LEGAL — Datos legales de la empresa

- **Componente:** `frontend/src/data/companyInfo.js`
- **Fix:** Completar `nit`, `phone`, `address` con valores reales antes del primer deploy a producción (requisito Ley 1581 Colombia).
- **Responsable:** Propietario del negocio.

### ACCION MANUAL — Rotar contraseña SQL Server

- **Descripción:** La contraseña `***REMOVED***` del usuario `connex_user` en SQL Server SQLEXPRESS estuvo expuesta en el commit `103d271` desde 2026-02-22.
- **Fix:** Rotar la contraseña en SQL Server Management Studio antes de cualquier deploy o exposición del repositorio.
- **Urgencia:** Alta si el repo se hace público o se expone.

### BILLING-DOC — Actualizar docs/BILLING.md con estructura de precios final

- **Descripción:** Ver DOC-08. La inconsistencia legacy/nuevo debe resolverse antes del primer cobro real.
- **Responsable:** Propietario del negocio / tech writer + db--admin--connex (migración de valores en DB).

---

## Criterios Go/No-Go para MULTI_TENANT_STRICT=true

> Ver criterios completos en `docs/MULTITENANT_ACTIVATION_CRITERIA.md`

| Criterio | Descripción |
|----------|-------------|
| G-01 | `multitenant.test.js` existe y pasa con `MULTI_TENANT_STRICT=true` |
| G-02 | `npm test` incluye multitenant.test.js y pasa 100% |
| G-03 | Al menos un tenant real creado distinto de `'default'` |
| G-04 | Usuarios operativos tienen fila activa en `tenant_members` |
| G-05 | `POST /api/auth/switch-tenant` funciona para todos los roles |
| G-06 | Migración de datos del tenant `'default'` ejecutada y verificada |
| G-07 | `GET /api/channels/status` muestra estado correcto con nuevo tenantId |
| G-08 | Suite completa pasa con `MULTI_TENANT_STRICT=true` en staging |
| G-09 | Bearer token solo activo en dev/test |
| G-10 | assignmentController usa `request.tenantId` del middleware |

---

## Próximos Pasos para Deploy a Producción

### Horizonte 1 — Desbloquear el primer cliente (acciones manuales, sin código)

1. Rotar contraseña `***REMOVED***` en SQL Server Management Studio
2. Completar `frontend/src/data/companyInfo.js` con NIT, teléfono y dirección reales (TODO-LEGAL)
3. Crear productos en Stripe (Básico $19, Profesional $69, Business $149) y obtener Price IDs
4. Crear cuenta en Wompi con NIT real
5. Crear cuentas en Groq, Cloudflare Workers AI, Google AI, OpenAI, Anthropic
6. Configurar todas las variables en `.env` de producción (ver `backend/.env.example`)
7. Generar VAPID keys: `npx web-push generate-vapid-keys`
8. `cd backend && npm install` — instalar dependencias nuevas
9. Ejecutar migración del tenant `'default'` (pasos 3.1-3.4 de `MULTITENANT_ACTIVATION_CRITERIA.md`)
10. Verificar criterios Go/No-Go y activar `MULTI_TENANT_STRICT=true` en staging

### Horizonte 2 — Demo convincente (código, ~1-2 semanas)

1. **NEG-01** — Wizard de onboarding post-registro (3 días frontend + 1 día backend)
2. **NEG-02** — Emails transaccionales mínimos: bienvenida, invitación, trial expiring (2 días)
3. **FE-02** — `SettingsMobileNav` con `<select>` nativo (1 día)
4. **DE-02** — Timeouts en llamadas de IA (2 horas)
5. **QA-01** — `cryptoUtils.test.js` (medio día — código de seguridad crítico sin tests)

### Horizonte 3 — Estabilización post-primer cliente (3-6 semanas)

1. **DE-01** — Limitar `searchRelevant` con TOP N
2. **DE-03** — Bulk INSERT en `insertRecipientsToDb`
3. **DE-04** — Límite de filas en exportación CSV
4. **DE-05** — Cancelación de campañas
5. **NEG-03** — Protecciones anti-spam para campañas WhatsApp
6. **DOC-01 a DOC-08** — Actualizar toda la documentación técnica
7. **QA-02 a QA-07** — Tests faltantes de Fase 6
8. **FE-03, FE-04** — Accesibilidad ARIA en modales y tabs
9. **OPS-01 a OPS-04** — Hardening de infraestructura
10. **DB-01** — Fix `IX_Users_Email` con `WHERE email IS NOT NULL`
