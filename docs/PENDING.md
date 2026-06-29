# CONNEX — Pendientes y Backlog

> **Propósito:** Solo tareas futuras, deuda técnica activa y próximos pasos.
> El historial de lo resuelto está en `docs/COMPLETED.md`.
> **Última actualización:** 2026-06-29 — Sprint Escalabilidad y Seguridad completado. 365/365 tests (backend). cacheManager LRU+Redis, jobQueue async, tenantUtils RLS, 19 índices SQL Server, fix RLS assignmentService, headers Helmet mejorados. Sin bugs activos.
> **Fase actual:** Fases 6B-6E + Sprint Escalabilidad completados. Pendiente: BILLING-IA-08/09, BYOK Enterprise, ARQU-02 diferida, acciones manuales de producción.

---

## Estado del Proyecto al 2026-06-29

| Fase | Estado |
|------|--------|
| Fase 1 — Estabilización | CERRADA — 100% completa |
| Fase 2 — Canales | CERRADA — 100% completa |
| Fase 2.5 — UX Canales | CERRADA — catálogo visual implementado |
| Fase 3 — IA y Automatización | CERRADA — 100% completa |
| Fase 4 — CRM Avanzado | CERRADA — 100% completa |
| Fase 5 — Empresarial/Multi-tenant | COMPLETA — todos los bloques implementados |
| Fase 6A — UX Quick Wins | COMPLETA — Login split-screen, inbox tabs, quick replies, estados |
| Fase 6B — IA Multi-proveedor + KB | COMPLETA 2026-06-27 — Groq/Cloudflare/Gemini, RAG, ai_agents, trial 7d |
| Fase 6C — Canales + CRM + IA | COMPLETA 2026-06-27 — Instagram/Facebook, Pipeline Kanban, resumen IA |
| Fase 6D — Campañas + Email + Flujos | COMPLETA 2026-06-27 — Campañas bulk, Email SMTP/IMAP, FlowBuilder ejecutor |
| Fase 6E — Billing + Infra | COMPLETA 2026-06-27 — Stripe, Wompi, GlitchTip, Axiom, Meilisearch, Web Push |
| Sprint Escalabilidad y Seguridad | COMPLETO 2026-06-29 — cacheManager LRU+Redis, jobQueue async, tenantUtils RLS, 19 índices SQL Server performance, fix RLS assignmentService, headers Helmet mejorados, 2 endpoints nuevos (/api/jobs/:id/status, POST /api/reports/generate). 365/365 tests. |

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

### ~~Fases 6B-6E~~ — COMPLETADAS 2026-06-27

Ver `docs/COMPLETED.md` sección "Sprint Fases 6B-6E (2026-06-27)" para el historial completo.

---

## ~~UX Specs~~ — COMPLETADAS 2026-06-27

### ~~FRONT-09~~ — COMPLETADO 2026-06-27: gray→slate, blue→indigo en todos los .jsx
### ~~FRONT-10~~ — COMPLETADO 2026-06-27: Settings con navegación lateral jerárquica
### ~~FRONT-11~~ — COMPLETADO 2026-06-27: WorkflowBuilder con steps dinámicos trigger/condition/action
### ~~FRONT-12~~ — COMPLETADO 2026-06-27: ContactContextPanel con 3 tabs + brand icons + status badge

---

## Fase 6B~6E — Tareas Aún Pendientes (Post-Sprint)

## Fase 6B — IA Multi-Proveedor (Pendientes residuales)

> Decisión de arquitectura tomada 2026-06-25. Ver explicación completa en `docs/BILLING.md`.
>
> **Modelo de cuentas:** CONNEX posee UNA cuenta con cada proveedor de IA (Groq, Cloudflare Workers AI, Anthropic, OpenAI, Google). Los tenants nunca crean cuentas propias con proveedores. CONNEX gestiona costos por plan y límites por tenant via `ai_configs.monthlyTokenLimit` + tabla `ai_interactions`. Los costos de IA están amortizados en el precio de cada plan. Ver análisis de costos en `docs/BILLING.md`.
>
> **Excepción Enterprise (BYOK):** Clientes Enterprise pueden opcionalmente traer su propia API key si tienen contrato corporativo con el proveedor.

### ~~BILLING-IA-01~~ — COMPLETADO 2026-06-27: Groq como proveedor (`callGroq`, `llama-3.1-70b-versatile`)
### ~~BILLING-IA-02~~ — COMPLETADO 2026-06-27: Cloudflare Workers AI + `generateEmbeddingCloudflare`
### ~~BILLING-IA-03~~ — COMPLETADO 2026-06-27: Google Gemini Flash (`@google/generative-ai`, `gemini-1.5-flash`)
### ~~BILLING-IA-04~~ — COMPLETADO 2026-06-27: `AI_DEFAULTS_BY_PLAN` + `upsertAiConfigForPlan` en `register()`
### ~~BILLING-IA-05~~ — COMPLETADO 2026-06-27: `trialService`, `trialEndsAt` en tenants, `GET /api/billing/trial-status`
### ~~BILLING-IA-05B~~ — COMPLETADO 2026-06-27: `checkAiTokenBudget` con `??` + guard `limit=0`
### ~~BILLING-IA-06~~ — COMPLETADO 2026-06-27: `sentimentAnalyzer` usa `aiService.generateResponse`
### ~~BILLING-IA-07~~ — COMPLETADO 2026-06-27: `AiUsagePanel` en Settings con badge plan y barra tokens

### BILLING-IA-08 — BYOK para Enterprise (Bring Your Own Key) — PENDIENTE

- **Descripción:** Agregar campo opcional `customApiKey NVARCHAR(500) NULL` a `ai_configs`. En Settings, Enterprise puede ingresar su propia API key de cualquier proveedor. `aiService.js` prioriza `customApiKey` sobre la key de CONNEX si está definida. La key se guarda encriptada (AES-256 con `ENCRYPTION_KEY` en `.env`).
- **Archivos afectados:**
  - `backend/src/db/initDb.js` — migración `customApiKey` en `ai_configs`
  - `backend/src/services/aiService.js` — usar `customApiKey` si definida
  - `backend/src/controllers/aiController.js` — aceptar `customApiKey` en PUT, nunca devolver en GET
  - `frontend/src/components/Settings.jsx` — campo BYOK visible solo para `plan='enterprise'`
- **Agente:** `seguridad--connex` + `backend--dev--connex`
- **Prerequisito:** BILLING-IA-04 completado.

### ~~BILLING-PAGOS-01~~ — COMPLETADO 2026-06-27: Stripe Checkout + webhook + `stripeCustomerId/SubscriptionId` en tenants
### ~~BILLING-PAGOS-02~~ — COMPLETADO 2026-06-27: Wompi payment links + webhook HMAC-SHA256 + `wompiReference`
### ~~BILLING-PAGOS-03~~ — COMPLETADO 2026-06-27: `plansService`, `GET /api/billing/plans`, `POST /api/billing/cancel`

### BILLING-IA-09 — Actualizar plans.js y BILLING.md — PENDIENTE

- **Descripción:** Actualizar `frontend/src/data/plans.js` con las features de IA por plan y `docs/BILLING.md` con el análisis de costos amortizado. Requiere aprobación de precios por el propietario.
- **Prerequisito:** Decisión de precios aprobada.

---

## ~~Fase 6C/6E — Infraestructura~~ — COMPLETADA 2026-06-27

### ~~INFRA-NOTIF-01~~ — COMPLETADO: `pushNotificationService`, tabla `push_subscriptions`, VAPID keys, `POST /api/push/subscribe`
### ~~INFRA-NOTIF-02~~ — COMPLETADO: `slackAlertService` con `alertSlaBreach`, `alertNewAssignment`, `alertAiError`
### ~~INFRA-MON-01~~ — COMPLETADO: `errorTracker.js` (GlitchTip/Sentry), servicios Docker en `docker-compose.yml`
### ~~INFRA-MON-02~~ — COMPLETADO: `logger.js` con ingestion a Axiom vía `fetch` fire-and-forget, hook `onResponse`
### ~~INFRA-SEARCH-01~~ — COMPLETADO: `searchService.js` vía Meilisearch REST, índices `kb_articles/contacts/conversations`, fallback `{ hits: [] }`

---

## Próximos Pasos Recomendados para Deploy

1. **ACCIÓN MANUAL** — Configurar credenciales reales en `.env`: `STRIPE_SECRET_KEY`, `WOMPI_PRIVATE_KEY`, `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`, `GROQ_API_KEY`, `GOOGLE_AI_KEY`, `GLITCHTIP_DSN`, `AXIOM_TOKEN`, `MEILISEARCH_URL`
2. Completar datos legales en `frontend/src/data/companyInfo.js` (TODO-LEGAL)
3. Activar `MULTI_TENANT_STRICT=true` — verificar criterios Go/No-Go en `docs/MULTITENANT_ACTIVATION_CRITERIA.md`
4. Rotar contraseña `***REMOVED***` en SQL Server (acción manual)
5. Correr `cd backend && npm install` para instalar las nuevas dependencias (`web-push`, `@google/generative-ai`, `stripe`, `nodemailer`, `imapflow`)
6. Generar VAPID keys: `npx web-push generate-vapid-keys`
7. Deploy con checklist devops: Docker, nginx, CORS, SSL, backup DB — ver `docs/DEPLOYMENT.md`

## Pendiente Residual del Sprint (bajo prioridad)

| ID | Descripción | Prioridad |
|----|-------------|-----------|
| BILLING-IA-08 | BYOK Enterprise (Bring Your Own Key) — campo `customApiKey` encriptado | Baja |
| BILLING-IA-09 | Actualizar `plans.js` y `BILLING.md` con estructura de precios final | Baja |
| DT-MT-09-WH | Config WhatsApp/Telegram scopeada por tenant (requiere MT-03/MT-04 previo) | Diferida |
| ARQU-02 | Segunda cola BullMQ para IA — activar cuando volumen > 500 msg/min | Diferida |
| TODO-LEGAL | Datos legales de empresa en `companyInfo.js` | Acción manual |
