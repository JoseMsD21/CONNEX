# CONNEX — Pendientes y Backlog

> **Propósito:** Solo tareas futuras, deuda técnica activa y próximos pasos.
> El historial de lo resuelto está en `docs/COMPLETED.md`.
> **Última actualización:** 2026-07-05 — **Cierre del CRÍTICO `AUDIT-SEC-01` (Telegram `secretToken` filtrado) + las 14 tareas MEDIO de la Auditoría Integral 2026-07-03.** Ver detalle completo en la sección "Hallazgos MEDIO" y `AUDIT-SEC-01`/`AUDIT-SEC-03` abajo. `npm test` backend → **563/563 pass**. Frontend `npx vitest run` → **32/32 pass**. **Pendiente de aprobación humana:** ejecutar `backend/src/scripts/backfillEmailConfigEncryption.js` contra datos reales antes del deploy (escrito y testeado, no ejecutado — ver "Decisiones Pendientes de Aprobación Humana" abajo). **Sigue abierto:** `AUDIT-SEC-02`/nodemailer (ALTO, asignado a `devops--connex` para upgrade en staging).
> **2026-07-04** — **Cierre del bloqueador Multi-Tenant (`AUDIT-MT-BLOCKER`) + 5 hallazgos CRÍTICOS de producto/datos (`AUDIT-CRIT-01` a `05`) de la Auditoría Integral 2026-07-03.** Los 3 puntos del bloqueador (MT-01, MT-02, MT-03) y los 5 CRÍTICOS fueron resueltos y verificados con tests — detalle completo en `docs/COMPLETED.md`. Verificado directamente: `MULTI_TENANT_STRICT=true node --test test/multitenant.test.js` → **16/16 pass** (antes 7 pass/5 fail). **`MULTI_TENANT_STRICT=true` sigue SIN activarse en ningún entorno real** — el código queda listo y verificado, pero faltan los criterios G-03 a G-10 (migración de datos del tenant `'default'`, ver `docs/MULTITENANT_ACTIVATION_CRITERIA.md`). El hallazgo colateral `AUDIT-COLATERAL-01` (bug de mapeo de campos en modo memoria de `stripeService.js`) fue cerrado el mismo día. Queda pendiente de aprobación humana la migración completa de columna `subscriptionPlan`→`plan` en `dbo.tenants` (ver sección "Decisiones Pendientes de Aprobación Humana" más abajo).
> **Fase actual:** Fases 1-5 + Sprint Escalabilidad + Fases 6A-6E + NEG-01/02/03 completados.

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
| Sprint Escalabilidad y Seguridad | COMPLETO 2026-06-29 — ver conteo real de tests actualizado abajo (AUDIT-2026-07-04) |

> ✅ **AUDIT-2026-07-04 — Conteo de tests verificado tras cierre del bloqueador Multi-Tenant y 5 CRÍTICOS:** ejecución directa confirma **backend: 506 tests, 506 pass, 0 fail** (`npm test`, modo normal) y **backend modo estricto: 16 tests, 16 pass, 0 fail** (`MULTI_TENANT_STRICT=true node --test test/multitenant.test.js`). Frontend: **24 tests, 24 pass, 0 fail** (`npx vitest run`). La discrepancia de `phase4_crm.test.js` (AUDIT-QA-01, 3 tests) y de `Inbox.test.jsx` (AUDIT-QA-02, 2 tests) documentada en la corrección anterior (AUDIT-2026-07-03) ya no se reproduce — ambos archivos pasan al 100% en la verificación directa de hoy. Detalle del cierre del bloqueador MT + 5 CRÍTICOS en `docs/COMPLETED.md`.

---

## Cambios Temporales — Fase de Pruebas con Testers

> **Estado activo** desde 2026-07-01. Vigente durante las pruebas con amigos, testers y programadores.
> **Antes del lanzamiento público general:** revertir todo el código listado y completar las acciones manuales de esta sección.

### Código (revertir antes del lanzamiento público)

| Archivo | Cambio temporal | Cómo activar para producción |
|---------|----------------|------------------------------|
| `frontend/src/data/companyInfo.js` | NIT `'900.123.456-7'`, teléfono `'+57 300 000 0000'`, dirección `'Calle 123 #45-67, Bogotá D.C.'` — valores demo ficticios | Reemplazar con NIT, teléfono y dirección reales (requisito Ley 1581 Colombia) |
| `frontend/src/components/pages/PreciosPage.jsx` | `PURCHASES_ENABLED = false` — botones de compra muestran "Disponible próximamente" | Cambiar constante a `true` (requiere Stripe + Wompi configurados en `.env`) |
| `frontend/src/components/Login.jsx` | `PUBLIC_REGISTRATION_ENABLED = false` — registro público bloqueado con aviso al usuario | Cambiar constante a `true` cuando el registro esté abierto al público |
| `frontend/src/components/Landing.jsx` | CTAs del hero y footer cambiados a "Iniciar Sesión" en lugar de "Comenzar Gratis" / "Obtén 14 Días Gratis" | Restaurar textos originales y rutas a `/register` cuando el registro esté activo |

### Acciones Manuales (no son código)

Necesarias antes de abrir el registro y los pagos al público general. Ninguna requiere tocar el código:

- **TODO-LEGAL:** Reemplazar datos demo en `frontend/src/data/companyInfo.js` con NIT real, teléfono y dirección reales de la empresa.
- **STRIPE:** Crear productos en Stripe (Básico $19, Profesional $69, Business $149), obtener Price IDs y configurar en `.env` de producción.
- **WOMPI:** Crear cuenta en Wompi con NIT real y obtener claves de producción para `.env`.
- **VAPID:** Generar VAPID keys con `npx web-push generate-vapid-keys` y configurar `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` en `.env`.
- **ENV-PROD:** Completar todas las variables restantes en `.env` de producción (ver `backend/.env.example`).
- **MULTI-TENANT:** Ejecutar migración del tenant `'default'` (pasos 3.1–3.4 de `MULTITENANT_ACTIVATION_CRITERIA.md`) y verificar criterios Go/No-Go para activar `MULTI_TENANT_STRICT=true`.

---

## Deuda Técnica

> **Sección agregada 2026-07-03 — Auditoría Integral CONNEX.** Hallazgos confirmados con evidencia directa (archivo:línea) por 9 agentes especializados (seguridad, backend, frontend, UX/accesibilidad, BD schema, BD transacciones, calidad, QA end-to-end, contrato API↔frontend) + verificación cruzada del orquestador en los hallazgos más críticos. Ordenados por severidad. Los ítems de seguridad (AUDIT-SEC-*) tienen su detalle completo en `docs/SECURITY.md` → Security Debt.

### ~~🔴🔴🔴 AUDIT-MT-BLOCKER — Multi-tenant estricto NO está listo para producción (3 hallazgos convergentes)~~ — ✅ RESUELTO Y VERIFICADO 2026-07-04

- **Detalle completo del cierre:** `docs/COMPLETED.md` → "Auditoría Integral CONNEX — Cierre de bloqueador Multi-Tenant y 5 hallazgos CRÍTICOS (2026-07-04)".
- **AUDIT-MT-01:** decisión de arquitecto (Opción A) implementada en `tenantMembersService.js` (`getMemberByUserId`/`getTenantMembers` ya no aplican `validateStrictTenantId`, sí se mantiene en `addMember`/`updateMemberRole`/`inviteMember`). La misma guardia duplicada se corrigió con el mismo criterio en `chatService.js`, `contactsService.js`, `knowledgeBaseService.js`, `reportsService.js` y `workflowsService.js`. `test/helpers/buildApp.js` siembra membresía activa `'owner'` para el tenant `'default'`.
- **AUDIT-MT-02:** queda documentado como comportamiento inherente y aceptado del modo NO estricto — sin fix de código, ver `docs/MULTITENANT_ACTIVATION_CRITERIA.md`.
- **AUDIT-MT-03:** `resolveTenant` agregado al preHandler de `GET`/`PUT /config` en `whatsappRoutes.js`, `telegramRoutes.js`, `instagramRoutes.js`, `facebookRoutes.js`. Instagram y Facebook requirieron refactor de `instagramService.js`/`facebookService.js` de variable escalar única a `Map` en memoria keyeado por `tenantId` (mismo patrón que `whatsappService.js`). Se descubrieron y corrigieron 2 gaps colaterales de la misma vulnerabilidad: los 4 handlers `sendReply` (whatsapp/telegram/instagram/facebook) y `campaignService.sendCampaign` usaban credenciales del tenant `'default'` sin importar el tenant autenticado; `channelStatusService`/`channelsController` (`GET /api/channels/status`) tampoco propagaban tenantId.
- **Tests:** 4 tests nuevos `Cross-tenant channel config isolation (AUDIT-MT-03)` en `backend/test/multitenant.test.js`.
- **Verificado directamente (2026-07-04):** `MULTI_TENANT_STRICT=true node --test test/multitenant.test.js` → **16/16 pass**. `npm test` completo modo normal → **506/506 pass**.
- **No se activó `MULTI_TENANT_STRICT=true` en ningún entorno real** — el código queda listo y verificado; activación sigue pendiente de completar G-03 a G-10 (migración de datos del tenant `'default'`, ver `docs/MULTITENANT_ACTIVATION_CRITERIA.md`).

### ~~🔴 AUDIT-CRIT-01 — `Inbox.jsx` usa `chatService` sin importarlo — rompe la vista principal en producción~~ — ✅ RESUELTO Y VERIFICADO 2026-07-04

Se agregó `import chatService from '../services/chatService';` a `frontend/src/components/Inbox.jsx` y se corrigió la llamada al método inexistente `chatService.getConversation()` por el método real `getConversationById()`. Detalle en `docs/COMPLETED.md`.

### ~~🔴 AUDIT-CRIT-02 — Landing y páginas públicas sin ningún breakpoint responsive~~ — ✅ RESUELTO Y VERIFICADO 2026-07-04

Spec creado en `docs/UX_SPEC_PUBLIC_RESPONSIVE.md` (breakpoints Tailwind default) e implementado en `frontend/src/components/Landing.jsx` (31 usos de `sm:`/`md:`/`lg:`) y `frontend/src/components/pages/PageLayout.jsx` (6 usos) — navbar con menú hamburguesa accesible, hero/grids/footer responsive. Detalle en `docs/COMPLETED.md`.

### ~~🔴 AUDIT-CRIT-03 — Pagos aprobados (Stripe/Wompi) nunca generan `billing_events`~~ — ✅ RESUELTO Y VERIFICADO 2026-07-04

`stripeService.handleCheckoutCompleted` y `wompiService.handleTransactionApproved` envuelven la actualización de `tenants.plan`/`wompiTransactionId` + el INSERT a `billing_events` en una sola transacción `pool.transaction()` (mismo patrón que `campaignService.js:600-611`). `billing_events` sigue siendo DB-only por diseño (mismo precedente que `checkUsageLimits.js`). Detalle en `docs/COMPLETED.md`.

### ~~🔴 AUDIT-CRIT-04 — `tenants.subscriptionPlan` vs `tenants.plan`: bug de datos activo, no solo deuda documental~~ — ✅ FIX DE BAJO RIESGO APLICADO 2026-07-04 (migración completa pendiente de aprobación humana)

`backend/src/middleware/authApiToken.js` y `backend/src/controllers/tenantMembersController.js` (`getTenantUsage`) ahora leen `COALESCE(plan, subscriptionPlan, 'free') AS plan` en vez de solo `subscriptionPlan`. La migración completa de columna (`UPDATE dbo.tenants SET plan = subscriptionPlan WHERE plan IS NULL` + eliminación de la columna legado) NO se ejecutó — ver "Decisiones Pendientes de Aprobación Humana" abajo. Detalle en `docs/COMPLETED.md`.

### ~~🔴 AUDIT-CRIT-05 — Flujo de pagos sin cobertura de tests + webhook Wompi malformado indetectable~~ — ✅ RESUELTO Y VERIFICADO 2026-07-04

`wompiService.handleWebhookEvent` aísla el `JSON.parse` del body en su propio try/catch (retorna `{ error: 'Malformed webhook payload: ...' }` en vez de dejar subir la excepción). Los 6 handlers de `billingController.js` (`getTrialStatus`, `createCheckoutSession`, `getSubscriptionStatus`, `stripeWebhook`, `createWompiLink`, `wompiWebhook`) ahora llaman `request.log.error(...)` antes de responder error. Suite nueva `backend/test/billing_webhooks.test.js` (7 tests: firma HMAC válida/inválida Stripe y Wompi, JSON malformado Wompi) agregada al script `npm test`. Detalle en `docs/COMPLETED.md`.

### ~~🟡 AUDIT-COLATERAL-01 — Bug de mapeo de campos en modo memoria de `stripeService.js`~~ — ✅ CERRADO 2026-07-04

`backend/src/services/stripeService.js` — `buildSubscriptionStatus(row)` (línea 289) ahora acepta ambos alias de nombre de campo (`row.stripeCustomerId || row.customerId`, `row.stripeSubscriptionId || row.subscriptionId`), reconciliando el fallback en memoria (`subscriptionMemory`, que persiste `customerId`/`subscriptionId` sin prefijo — ver `persistCustomerId` línea 143 y `handleCheckoutCompleted` línea 216) con el camino DB (que usa `stripeCustomerId`/`stripeSubscriptionId`, sin tocar ese camino). Severidad MEDIA — solo afectaba instalaciones en modo memoria puro (desarrollo/pruebas, no producción con SQL Server configurado). Test nuevo `backend/test/stripe_service.test.js` (4 tests) agregado al script `npm test`; suite completa **510/510 pass**. Detalle en `docs/COMPLETED.md`.

---

### 🟠 Hallazgos ALTO (resumen — ver detalle completo por agente abajo si se requiere ampliar)

- ~~**AUDIT-ALTO-01 (rutas):** `apiTokensRoutes.js:19` (`POST /api/tokens`, genera credenciales de acceso) y `emailRoutes.js:22,23` (`POST /config` y `/send`) **sin ningún schema Fastify** — riesgo de payloads sin límite y, en `/send`, de inyección de cabeceras si el controller no sanitiza (relacionado con AUDIT-SEC-02 de nodemailer).~~ — ✅ CERRADO 2026-07-04: schema Fastify (`maxLength`, `additionalProperties: false`) agregado a `POST /api/tokens`, `DELETE /api/tokens/:id`, `POST /email/config` y `POST /email/send`; defensa adicional contra CRLF/header injection en `to`/`subject` vía `pattern` del schema + chequeo explícito en `emailController.sendEmail`. Tests en `backend/test/email_channel.test.js` (13 casos) y `backend/test/api_tokens.test.js`. El upgrade de versión de `nodemailer` (AUDIT-SEC-02/SEC-AUDIT-03) sigue pendiente por separado — este fix es defensa en profundidad a nivel de payload HTTP, no reemplaza ese upgrade.
- ~~**AUDIT-ALTO-02 (seguridad):** `whatsappController.js:105-109` — la verificación HMAC del webhook solo se ejecuta si `config.appSecret` está configurado (`appSecret` no es `required` en `saveConfigSchema`). Un tenant que no configuró `appSecret` acepta webhooks de WhatsApp sin validar origen. Verificado directamente por el orquestador: el schema no marca `appSecret` como requerido y el controller solo emite un `warn`, nunca rechaza.~~ — ✅ CERRADO 2026-07-04: `whatsappController.js` ahora rechaza (no solo advierte) el webhook cuando `appSecret` no está configurado para el tenant.
- ~~**AUDIT-ALTO-03 (datos):** `contactsService.js:204-222` (`deleteContact`) no limpia `contact_channels`/`contact_pipeline` ni desvincula `conversations.primaryContactId` (columna sin FK). Si hay filas relacionadas, el DELETE falla por FK y cae silenciosamente al fallback en memoria (la UI confirma "eliminado" pero en SQL Server el contacto sigue existiendo); si no hay filas relacionadas, deja huérfano `primaryContactId`, rompiendo el historial 360° sin aviso. Recomendación: usar el soft-delete ya existente (`crmContactsService.softDeleteContact`) en vez del hard-delete, o envolver en transacción que limpie ambas tablas + `UPDATE ... SET primaryContactId = NULL`.~~ — ✅ CERRADO 2026-07-04: se eligió soft-delete (opción A) tras verificar que existen FK reales (`FK_ContactChannels_Contacts`, `FK_ContactPipeline_Contacts`) sin `ON DELETE CASCADE`. `deleteContact` ahora delega a `crmContactsService.softDeleteContact` (SQL) o a la nueva `softDeleteInMemoryContact` (memoria); lecturas filtran `deletedAt IS NULL`. Test nuevo: `backend/test/contacts_soft_delete.test.js`.
- ~~**AUDIT-ALTO-04 (contrato API):** `billingService.getPlanDetails()` (frontend) llama a `/billing/plan` (singular) — la ruta real es `/billing/plans` (plural) — y aunque existiera, espera un campo `plan` que el backend nunca envía (envía `currentPlan`). `useBillingPlan()` en `Settings.jsx` falla silenciosamente (catch vacío) y la sección BYOK queda oculta por defecto para todos los tenants.~~ — ✅ CERRADO 2026-07-04: `billingService.js` corregido para llamar `/billing/plans` y leer `currentPlan`.
- ~~**AUDIT-ALTO-05 (calidad):** de las 177 llamadas a `sendSuccess()` en el backend, 9 envuelven la respuesta en `{ data: X }` de forma inconsistente con el resto (concentradas en `campaignAntiSpamController.js` y `crmContactsController.js`) — causa raíz confirmada de los 3 tests de `phase4_crm.test.js` (ver AUDIT-QA-01 abajo). 22 bloques `catch` en 6 archivos (`billingController` 8, `apiTokensController` 3, `campaignAntiSpamController` 6, `notificationsController` 2, `pushController` 2, `searchController` 1) no llaman `request.log.error` antes de `sendError` — errores 500 invisibles en logs de producción.~~ — ✅ CERRADO 2026-07-04: convención `sendSuccess()` unificada (`crmContactsController.js` y `campaignAntiSpamController.js` ya no usan el wrapper `{ data: X }`); los 22 catches ahora llaman `request.log.error` antes de `sendError`. Efecto colateral: los 3 tests de `phase4_crm.test.js` (AUDIT-QA-01) ya pasan.
- ~~**AUDIT-ALTO-06 (cobertura):** 10 servicios de Fase 6 sin ningún test dedicado — prioritarios: `aiAgentService.js`, `knowledgeBaseDocumentService.js`. Gap de cobertura Facebook/Instagram (12-13 tests) vs WhatsApp/Telegram (32 tests) — posible falta de casos HMAC inválido/idempotencia.~~ — ✅ CERRADO 2026-07-04: tests nuevos `backend/test/aiAgentService.test.js` y `backend/test/knowledgeBaseDocumentService.test.js`; casos de HMAC inválido/idempotencia agregados a `facebook.test.js` e `instagram.test.js`.
- ~~**AUDIT-ALTO-07 (frontend):** `Sidebar.jsx:11-22` no filtra ítems de navegación por rol (a diferencia de `Settings.jsx`, que sí lo hace correctamente — patrón a replicar). `Contacts.jsx:217` e `Inbox.jsx:604` no usan paginación real pese a que el backend la soporta (`?page&pageSize`).~~ — ✅ CERRADO 2026-07-04: `Sidebar.jsx` filtra por rol (patrón de `Settings.jsx` replicado, test nuevo `Sidebar.test.jsx`); `Contacts.jsx` e `Inbox.jsx` usan paginación real (`?page&pageSize`).
- ~~**AUDIT-ALTO-08 (accesibilidad):** ningún modal (`ConfirmModal`, `CampaignForm`, `WorkflowBuilder`) implementa focus trap ni cierre con `Escape`, pese a tener `aria-modal` correcto en el markup. Botón "Enviar" del chat sin `aria-label` (`Inbox.jsx:1220`); 2 botones "X" sin `aria-label` (`Inbox.jsx:133,1095` — el patrón correcto ya existe en la línea 1112 del mismo archivo, replicar). Contraste WCAG real (fórmula de luminancia) falla AA en usos concretos: copyright del footer (2.36:1) y canales deshabilitados del sidebar (1.93:1). **Corrección de backlog:** el conteo real de componentes con `aria-*`/`role=` es 22 de 53, no 8 como estimaba `PENDING.md`/`UX-APP-10` — actualizar esa estimación.~~ — ✅ CERRADO 2026-07-04: hook `useFocusTrap` (`frontend/src/hooks/useFocusTrap.js`) aplicado a los 3 modales (aísla diálogos anidados vía `closest('[role="dialog"]')`); 3 `aria-label` agregados en `Inbox.jsx`; contraste corregido en footer (`Landing.jsx`, `PageLayout.jsx`) y canales deshabilitados del sidebar; conteo de `UX-APP-10` corregido a 22/53. Detalle en sección `UX-APP-10` más abajo.

---

### 🟡 Hallazgos MEDIO — ✅ LOS 14 RESUELTOS Y VERIFICADOS 2026-07-05

> `npm test` backend → **563/563 pass**. `npx vitest run` frontend → **32/32 pass**. Sin regresiones. Ningún script/migración de este batch se ejecutó contra datos reales.

- ~~WhatsApp `saveConfig` no omite `verifyToken` (ver `docs/SECURITY.md` → `SEC-AUDIT-03`).~~ — ✅ los 4 controllers de canal (`whatsapp`/`telegram`/`facebook`/`instagram`) migraron a `omitFields(saved, SENSITIVE_FIELDS)` compartido (`channelConfigBase.js`); ningún campo sensible se filtra ya en ninguna respuesta. Test en `backend/test/channels.test.js`.
- ~~`email_configs.smtpPass`/`imapPass` se guardan sin cifrar~~ — ✅ cifrado AES-256-CBC vía `cryptoUtils.js` en `emailService.js` (SQL y fallback en memoria). Script `backend/src/scripts/backfillEmailConfigEncryption.js` escrito y testeado para filas existentes — **no ejecutado, requiere aprobación humana antes del deploy** (ver "Decisiones Pendientes de Aprobación Humana"). Tests: `backend/test/emailConfigEncryption.test.js`, `backend/test/backfillEmailConfigEncryption.test.js`.
- ~~`jobQueue.js` no tiene dead-letter en SQL~~ — ✅ tabla `dbo.job_dead_letters` (migración `007_job_dead_letters.sql`, no ejecutada) + `backend/src/queues/jobDeadLetterStore.js` con fallback en memoria; jobs huérfanos tras reinicio del proceso se detectan y marcan `failed` en vez de desaparecer. Test: `backend/test/jobDeadLetterStore.test.js`.
- ~~`campaigns.message` no valida el límite de 1024 caracteres de WhatsApp~~ — ✅ `campaignService.assertMessageWithinWhatsAppLimit()` rechaza antes de crear destinatarios (400, no 500). Test: `backend/test/campaign_message_length.test.js`.
- ~~`pipelineService.js:96-127` (`deleteStage`) no valida `contact_pipeline` antes del DELETE~~ — ✅ ahora retorna `HAS_CONTACTS`→409 (SQL y memoria), mapeado en `pipelineController.js`. Test en `backend/test/audit_medio_integrity.test.js`.
- ~~`tagsService.js:95-124` (`deleteTag`) sin transacción entre sus 2 DELETE~~ — ✅ envuelto en `pool.transaction()`. Test en `backend/test/audit_medio_integrity.test.js`.
- ~~`knowledgeBaseDocumentService.js:106-134` (`addDocument`) sin transacción entre documento y chunks~~ — ✅ envuelto en `pool.transaction()`, rollback verificado con mock de fallo a mitad de inserción de chunks. Test en `backend/test/audit_medio_integrity.test.js`.
- ~~~20 rutas con schema Fastify vacío~~ — ✅ `assignmentRoutes`, `conversationStatusesRoutes`, `conversationTagsRoutes`, `crmContactsRoutes`, `tagsRoutes`, `pipelineRoutes`, `pqrRoutes`, `notificationsRoutes` con `additionalProperties: false`, `maxLength`/`enum` donde aplica.
- ~~4 rutas costosas sin rate limit propio~~ — ✅ `POST /api/reports/generate` (10/min), `POST /api/campaigns/:id/send` (10/min), `POST /api/ai/suggest-reply` (20/min), `GET /api/search` (60/min). Test: `backend/test/rate_limit_endpoints.test.js`.
- ~~`tenantMembersRoutes.js:14` (cambio de rol) sin schema/enum~~ — ✅ `enum: VALID_ROLES` + `additionalProperties: false` en el schema de `PATCH /:tenantId/members/:membId/role`. Test en `backend/test/tenantMembers.test.js`.
- ~~`Campaigns.jsx:77-88` elimina campañas sin `ConfirmModal`~~ — ✅ borrado solo ocurre tras confirmar en `ConfirmModal` (mismo patrón que `Workflows.jsx`). Test: `frontend/src/components/Campaigns.test.jsx`.
- ~~`Inbox.jsx` sin estado de error/retry visible~~ — ✅ banner `ConversationsLoadErrorBanner` con botón "Reintentar". Test en `frontend/src/components/Inbox.test.jsx`.
- ~~Duplicación de código: wrapper HTTP crudo (`postJsonHttps`) repetido 4 veces~~ — ✅ extraído a `postJsonOverHttps()` en `channelBase.js`, usado por los 4 servicios de canal (diferencias de comportamiento entre canales preservadas intencionalmente, no unificadas).
- ~~Landing.jsx: botón "Ver Demo" sin `onClick`, links sociales con `TODO` literal, copyright con año desactualizado~~ — ✅ scroll a `#features`, links sociales deshabilitados accesiblemente (sin `TODO` visible), año dinámico (`new Date().getFullYear()`). Test: `frontend/src/components/Landing.test.jsx`.

---

### 🟢 Hallazgos BAJO (resumen)

- N+1 confirmado por 2 agentes independientes: `campaignService.js:323` (`sendAllRecipients`) ejecuta 1 SELECT de `isOptedOut()` por destinatario en el loop — con 10k contactos son 10k queries. Fix: precargar un `Set` de opt-outs antes del loop.
- `knowledgeBaseDocumentService.js:82-95` — 1 INSERT por chunk en loop (~22 roundtrips por documento de 10k caracteres). Fix: bulk insert, mismo patrón que ya existe en `campaignService.js`.
- `knowledgeBaseDocumentService.js:176-192` (`deleteDocument`) sin transacción — impacto bajo.
- `backend/src/services/aiAgentService.js:116` — función `getActiveAgent` (exportada línea 238) sin ningún caller en el código — candidata a eliminar.
- Radicado de PQR teóricamente enumerable (mitigado parcialmente por el rate limit ya existente en `GET /api/pqr/:radicado`).
- Conocimiento Base Entrenable (`GET/POST /api/kb/documents`, `/api/kb/agents`, Fase 6B) tiene backend completo pero **cero consumo desde el frontend** — feature huérfana, no es un bug pero sí trabajo incompleto de Fase 6B no reflejado en el estado documentado como "COMPLETA".
- Discrepancias menores de documentación en `API_REFERENCE.md`: `GET /api/billing/subscription` (campos documentados no coinciden con el código, sin consumidor frontend hoy), `GET /api/channels/email/config` (faltan `fromName`/`fromEmail`/`isActive` en la doc), `GET /api/search` (doc menciona un campo `total` inexistente; el código real devuelve `index`/`processingTimeMs` no documentados).

### AUDIT-DEAD-01 — Código muerto detectado (⚠️ NO eliminar sin verificar caso por caso)

> **Verificación cruzada del orquestador (2026-07-03):** de las 12 funciones reportadas como "sin ningún caller", se confirmó con grep dirigido que **al menos 2 no son cruft, son features a medio cablear** — recomendación de no borrar en bloque:
> - `crmContactsService.js:369` `softDeleteContact` — sin caller hoy, pero es exactamente la función recomendada en **AUDIT-ALTO-03** (arriba) para reemplazar el hard-delete roto de `contactsService.deleteContact`. **No eliminar — cablear.**
> - `campaignService.js:587` `addRecipients` — sin caller ni en el controller ni internamente en el propio service, pero tiene test dedicado (`campaigns.test.js:206`) que documenta explícitamente "No hay endpoint HTTP para addRecipients". Sugiere que crear una campaña hoy no tiene forma de agregarle destinatarios vía API — **posible feature incompleta de Fase 6D, no cruft.** Confirmar con `product-owner--architect-superior--connex` si el flujo de creación de campaña debería exponer este método antes de decidir.
>
> Las 10 restantes no fueron re-verificadas por el orquestador — tratar como candidatas, no como confirmadas, hasta que `backend--dev--connex` revise cada una individualmente:
> `aiAgentService.js:116` `getActiveAgent` · `apiTokensService.js:181` `findCandidateTokens` · `assignmentService.js:469` `onConversationResolved` · `assignmentService.js:535` `recalculateAgentLoad` · `emailService.js:227` `pollInbox` · `searchService.js:96` `indexDocument` · `wompiService.js:246` `getTransactionStatus` (verificado por el orquestador: sin caller confirmado — candidata real de las 12) · `trialService.js:89` `isTrialActive` · `trialService.js:97` `getTrialDaysRemaining`.
>
> **INFO — impacto cosmético, no funcional:** hay una lista adicional de funciones exportadas pero usadas solo internamente en su propio archivo (`export` innecesario) en `authService.js`, `stripeService.js`, `wompiService.js`, `campaignService.js`, `facebookService.js`, `instagramService.js`, `pqrService.js`, `searchService.js`, `knowledgeBaseDocumentService.js`, `workflowsService.js`, `businessHoursHelper.js`, `cacheManager.js`, `channelBase.js`, `embeddingHelper.js`, `aiService.js`, `apiTokensService.js` — limpieza opcional de bajo impacto, no requiere acción previa a ningún deploy.

### Confirmado: sin TODOs/FIXMEs ocultos adicionales

Verificado de forma independiente por 3 agentes distintos (backend, calidad, contrato API↔frontend): solo existen los 2 ya documentados — `backend/src/jobs/slaBreachChecker.js:55` y `backend/src/services/trialService.js:81`. Ninguno nuevo detectado en toda la auditoría.

---

### ~~🔴 AUDIT-SEC-01 — Telegram filtra `secretToken` en `saveConfig` (CRÍTICO)~~ — ✅ RESUELTO Y VERIFICADO 2026-07-05

- **Agente:** `backend--dev--connex` (fix) + `seguridad--connex` (verificación)
- **Fix aplicado:** `telegramController.js` `saveConfig` ahora usa `omitFields(saved, telegramService.SENSITIVE_FIELDS)` (helper de `channelConfigBase.js`, ahora exportado) en vez del destructuring manual que solo omitía `botToken`. `SENSITIVE_FIELDS` de `telegramService.js` incluye `secretToken`.
- **Test:** nuevo describe `PUT config — SEC-AUDIT-01/03` en `backend/test/channels.test.js` — verifica explícitamente que `PUT /api/telegram/config` nunca devuelve `secretToken`.

### 🟠 AUDIT-SEC-02 — nodemailer con CVEs de SSRF/CRLF injection (ALTO)

- **Agente:** `backend--dev--connex` + `seguridad--connex`
- **Archivo:línea:** `backend/package.json:32` (`nodemailer@^6.9.0`, instalado 6.10.1) + `backend/src/services/emailService.js:168-188` + `backend/src/services/transactionalEmailService.js:48-51`
- **Descripción:** `npm audit --production` en `backend/` reporta 8 advisories sobre `nodemailer <=9.0.0`: SSRF/lectura de archivos (GHSA-p6gq-j5cr-w38f), SMTP command injection (GHSA-c7w3-x93f-qmm8), CRLF injection (GHSA-vvjj-xcjg-gr5g, GHSA-268h-hp4c-crq3). `POST /api/channels/email/send` pasa `to`/`subject`/`html` del body sin sanitizar a `transport.sendMail()`. `imapflow@1.4.3` arrastra `nodemailer@9.0.1` transitivo con el mismo problema.
- **Acción:** actualizar a `nodemailer@^7.0.9` o `>=9.0.3` (breaking change — probar en staging) + sanear `\r`/`\n` en `to`/`subject` en `emailController.js:42-57` como defensa adicional.

### ~~🟡 AUDIT-SEC-03 — WhatsApp no omite `verifyToken` en `saveConfig` (MEDIO)~~ — ✅ RESUELTO Y VERIFICADO 2026-07-05

- **Agente:** `backend--dev--connex`
- **Fix aplicado:** los 4 controllers de canal (`whatsappController`, `telegramController`, `facebookController`, `instagramController`) migraron a `omitFields(saved, SENSITIVE_FIELDS)` compartido de `channelConfigBase.js` (que no estaba exportado y se agregó a `module.exports`). Elimina la causa raíz de la duplicación de destructuring manual.
- **Test:** `backend/test/channels.test.js` verifica que `PUT /api/whatsapp/config` nunca devuelve `verifyToken`.

### 🟡 AUDIT-QA-01 — 3 tests fallando en `phase4_crm.test.js` (contrato API inconsistente)

- **Agente:** `backend--dev--connex` + `qa--tester--connex`
- **Archivo:línea:** `backend/test/phase4_crm.test.js:43,96,122` — controllers afectados: `backend/src/controllers/crmContactsController.js` (`getContactChannels`, `getContactConversations`, `getCustomFieldDefinitions`)
- **Descripción:** los 3 controllers llaman `sendSuccess(reply, { data: X })`, que produce `{ success: true, data: X, timestamp }`. Los tests hacen `assert.ok(Array.isArray(body))` sobre el body completo, esperando el array directo sin envolver — inconsistente con el resto de la API (patrón `{success, data}` que el frontend ya desenvuelve vía interceptor de axios). Sin implicación de seguridad confirmada.
- **Acción recomendada:** actualizar los 3 tests para leer `body.data` (consistente con el resto de la API) en vez de cambiar el contrato de los controllers — evita romper compatibilidad con cualquier otro consumidor que ya asuma `{success, data}`.
- **Esfuerzo estimado:** menos de 1 hora.

### 🔴 AUDIT-QA-02 — RECLASIFICADO: 2 tests de `Inbox.test.jsx` detectan correctamente el bug real AUDIT-CRIT-01

- **Agente:** `frontend--dev--connex` — reclasificado por el orquestador tras verificación adicional.
- **Archivo:línea:** `frontend/src/components/Inbox.test.jsx` (tests "shows a loading indicator..." y "renders the demo banner...")
- **Historial de esta entrada (transparencia del proceso de auditoría):** la primera pasada del orquestador concluyó que el texto "Vista de demostración" seguía existiendo en `Inbox.jsx:132` (componente `DemoBanner`) y que por tanto los 2 tests fallaban por timing/mock desactualizado, no por una regresión real. Una segunda verificación más profunda (agente `frontend--dev--connex`) encontró la causa raíz real: `Inbox.jsx` usa `chatService` en 5 líneas pero **nunca lo importa** — ver **AUDIT-CRIT-01** arriba. `loadConversations()` lanza `ReferenceError` en runtime, cae al catch, y el `DemoBanner` nunca llega a renderizarse en la práctica. Los 2 tests estaban correctamente fallando por un bug real, no por estar desactualizados.
- **Acción:** se resuelve automáticamente al corregir AUDIT-CRIT-01 (agregar el import faltante). No requiere cambio adicional en el test.

### DOC-04 — 4 decisiones arquitectónicas sin ADR formal

- **Agente:** `tech--writer--connex`
- **Qué documentar:** cacheManager, jobQueue, cryptoUtils, tenantUtils — cada uno necesita un ADR en `docs/ARCHITECTURE.md` con motivación, alternativas descartadas y consecuencias.

### FE-02 — `SettingsMobileNav` con `<select>` nativo

- **Agente:** `frontend--dev--connex`
- **Descripción:** La navegación de Settings en móvil usa componentes personalizados en lugar de un `<select>` nativo, lo que degrada la UX en dispositivos táctiles.
- **Esfuerzo estimado:** 1 día.

---

## Plan de Trabajo Segmentado por Agente — Mesa de Trabajo 2026-07-03

> Fase 3 de la auditoría integral. Cada bloque es ejecutable en una sesión independiente. Las tareas referencian los hallazgos `AUDIT-*` de la sección "Deuda Técnica" de arriba (detalle completo archivo:línea ahí) — aquí solo se agrega la secuencia, criterios de aceptación y dependencias entre agentes. No dupliques la descripción del hallazgo, solo ejecútalo.
>
> ✅ **Cerradas 2026-07-04** (ver "Deuda Técnica" arriba y `docs/COMPLETED.md` para el detalle): tarea 1 de `frontend--dev--connex` (AUDIT-CRIT-01), tareas 3, 4, 6 y 7 de `backend--dev--connex` (AUDIT-MT-01, AUDIT-MT-03, AUDIT-CRIT-03, AUDIT-CRIT-04 — fix de bajo riesgo), tarea 2 de `qa--tester--connex` (AUDIT-CRIT-05).
> ✅ **Cerradas 2026-07-05** (ver "Deuda Técnica" arriba, sección "Hallazgos MEDIO"): tareas 1 y 2 de `backend--dev--connex` (AUDIT-SEC-01, AUDIT-SEC-03), tarea 5 de `frontend--dev--connex` (limpieza MEDIO Campaigns/Inbox/Landing), tarea 4 de `code--reviewer--connex` (DRY wrapper https), tareas 3 y 4 de `data--engineer--connex` (dead-letter jobQueue, límite WhatsApp 1024). También cerradas las 6 tareas MEDIO de integridad de datos y endurecimiento de API que no tenían bullet propio en este plan (transacciones `deleteStage`/`deleteTag`/`addDocument`, ~20 schemas Fastify, rate limit en 4 rutas costosas, enum de rol en `tenantMembersRoutes`, cifrado SMTP/IMAP). El resto de las tareas de este plan (AUDIT-SEC-02/nodemailer, AUDIT-ALTO-*, N+1, ADRs, specs de UX) sigue pendiente sin cambios.

### `frontend--dev--connex`

1. **Fix AUDIT-CRIT-01 (bloqueante, hacer primero de todo el plan)** — agregar `import chatService from '../services/chatService';` a `Inbox.jsx` y corregir la llamada `chatService.getConversation()` → `chatService.getConversationById()` en la línea 789.
   - Criterio de aceptación: `npx vitest run src/components/Inbox.test.jsx` → 4/4 tests verdes. Probar manualmente: crear tenant nuevo sin conversaciones, confirmar que `DemoBanner` renderiza en vez de pantalla en blanco/error de consola.
   - Dependencias: ninguna. No depende de otro agente.
2. **Fix AUDIT-CRIT-02** — breakpoints responsive (`sm:`/`md:`/`lg:`) en `Landing.jsx` y `pages/PageLayout.jsx`: hero, navbar con menú hamburguesa, grids de features, footer.
   - Criterio de aceptación: sin overflow horizontal ni texto cortado en viewport 375px (iPhone SE) y 768px (tablet). Verificar con Playwright/DevTools en ambos breakpoints.
   - Dependencias: espera el spec de `ux-ui--designer--connex` (tarea 1 de ese agente) si se quiere un diseño dirigido; si no hay spec en 1 sesión, aplicar el mínimo viable descrito en AUDIT-CRIT-02 sin bloquear.
3. **Fix AUDIT-ALTO-04** — corregir `billingService.getPlanDetails()`: endpoint `/billing/plan` → `/billing/plans`, y leer `currentPlan` en vez de `plan` del response.
   - Criterio de aceptación: `useBillingPlan()` en `Settings.jsx` deja de fallar silenciosamente; la sección BYOK aparece cuando el plan del tenant lo permite. Agregar 1 test de integración cubriendo esta llamada.
   - Dependencias: ninguna.
4. **Fix AUDIT-ALTO-07** — `Sidebar.jsx` filtra ítems por rol (replicar patrón de `Settings.jsx`); `Contacts.jsx` e `Inbox.jsx` usan paginación real (`?page&pageSize`) en vez de traer todo de una vez.
   - Criterio de aceptación: un usuario `viewer` no ve ítems de Sidebar restringidos a `admin`/`owner`. Contacts/Inbox con 100+ registros no degradan performance perceptible (verificar Network tab, tamaño de payload por página).
   - Dependencias: ninguna.
5. **Limpieza MEDIO** — `Campaigns.jsx` usa `ConfirmModal` antes de eliminar (consistente con el resto de la app); `Inbox.jsx` muestra estado de error/retry visible cuando falla la carga; `Landing.jsx` corrige botón "Ver Demo" sin `onClick`, links sociales con `TODO` literal, año de copyright desactualizado.
   - Criterio de aceptación: sin acciones destructivas sin confirmación en toda la app; sin literales `TODO` visibles en producción.
   - Dependencias: ninguna.

### `backend--dev--connex`

1. **Fix AUDIT-SEC-01 (bloqueante de seguridad, hacer primero)** — `telegramController.js:177` `saveConfig` debe omitir `secretToken` además de `botToken`, replicando el patrón ya correcto de `disconnectBot()` (línea 129).
   - Criterio de aceptación: `PUT /api/telegram/config` nunca devuelve `secretToken` en el body de respuesta. Agregar test que lo verifique explícitamente (no hay uno hoy).
   - Dependencias: ninguna. Coordinar con `seguridad--connex` para verificación cruzada post-fix.
2. **Fix AUDIT-SEC-03 y migración a `omitFields()`** — agregar `verifyToken` a la omisión en `whatsappController.js:174`; migrar los 4 controllers de canal (whatsapp/telegram/facebook/instagram) a usar `omitFields(saved, SENSITIVE_FIELDS)` de `channelConfigBase.js:146` en vez de destructuring manual, para que este tipo de fuga no se repita.
   - Criterio de aceptación: los 4 controllers usan la utilidad compartida; ningún campo de `SENSITIVE_FIELDS` aparece en ninguna respuesta JSON de esos 4 controllers (test por canal).
   - Dependencias: hacer después de la tarea 1 (mismo patrón, mismo PR es razonable).
3. **Fix AUDIT-MT-01** — `resolveTenant.js` en modo estricto debe aceptar el tenant `'default'` usado en fixtures, o (preferido) `test/helpers/buildApp.js:100-137` debe sembrar `inMemoryMembers` para `'default'` correctamente.
   - Criterio de aceptación: `MULTI_TENANT_STRICT=true node --test test/multitenant.test.js` → 12/12 pass.
   - Dependencias: bloquea a `arquitecto--connex` (no puede dar luz verde a MT-BLOCKER sin esto) y a `qa--tester--connex` (tarea 3).
4. **Fix AUDIT-MT-03 (el hallazgo más grave del bloque multi-tenant)** — agregar `resolveTenant` al `preHandler` de `GET`/`PUT /api/whatsapp/config`, `/telegram/config`, `/instagram/config`, `/facebook/config`.
   - Criterio de aceptación: un usuario autenticado del tenant A recibe 403/404 (no los datos) al pedir `GET /api/telegram/config` de un recurso del tenant B en modo `MULTI_TENANT_STRICT=true`. Agregar test de aislamiento cross-tenant específico para estos 4 endpoints (no existe hoy).
   - Dependencias: ninguna técnica, pero es prerequisito para que `arquitecto--connex` apruebe activar `MULTI_TENANT_STRICT=true`.
5. **Fix AUDIT-QA-01** — actualizar los 3 tests de `phase4_crm.test.js` (líneas 43, 96, 122) para leer `body.data` en vez de `body` directo.
   - Criterio de aceptación: `node --test test/phase4_crm.test.js` → 11/11 pass. No cambiar el contrato de los controllers (ya es correcto).
   - Dependencias: ninguna. Tarea de menos de 1 hora, hacer temprano.
6. **Fix AUDIT-CRIT-03** — envolver actualización de `tenants.plan` + INSERT en `billing_events` en `pool.transaction()` en `stripeService.js:215-237` y `wompiService.js:209-240` (patrón ya usado en `campaignService.js:600-611`).
   - Criterio de aceptación: un pago aprobado end-to-end (test con mock de Stripe/Wompi) deja exactamente 1 fila nueva en `billing_events` con `eventType` correspondiente.
   - Dependencias: coordinar con `db--admin--connex` (revisa la transacción) y `qa--tester--connex` (tarea 2, cobertura de billing).
7. **Fix AUDIT-CRIT-04** — decidir con `db--admin--connex` si se unifica `subscriptionPlan`→`plan` con migración de datos, o si `authApiToken.js:60-68` lee `plan` con fallback a `subscriptionPlan`. Implementar la opción elegida.
   - Criterio de aceptación: un tenant que hace upgrade ve su rate limit de API pública actualizado inmediatamente después del pago, sin reiniciar sesión.
   - Dependencias: espera decisión de `db--admin--connex` (tarea 2).
8. **Fix AUDIT-ALTO-02/05** — ~~agregar schema Fastify a `apiTokensRoutes.js` (`POST /api/tokens`) y `emailRoutes.js` (`/config`, `/send`)~~ (✅ CERRADO 2026-07-04, ver AUDIT-ALTO-01 arriba); marcar `appSecret` como `required` en `saveConfigSchema` de WhatsApp o rechazar explícitamente si falta (hoy solo hace `warn`); agregar `request.log.error({err}, ...)` a los 22 catches identificados en `billingController` (8), `apiTokensController` (3), `campaignAntiSpamController` (6), `notificationsController` (2), `pushController` (2), `searchController` (1).
   - Criterio de aceptación: WhatsApp sin `appSecret` configurado rechaza webhooks en vez de solo advertir; los 22 catches loguean antes de responder error.
   - Dependencias: ninguna, se puede paralelizar en varias sesiones cortas.

### `code--reviewer--connex`

1. Revisar y aprobar (o pedir cambios) en los PRs de `backend--dev--connex` tareas 1-4 (los de seguridad y multi-tenant) antes de que se consideren cerrados — son los de mayor blast radius del plan completo.
2. **AUDIT-ALTO-05 (consistencia)** — auditar las 177 llamadas a `sendSuccess()` y documentar/enforzar una única convención (`{data: X}` vs valor directo) para que no se repita el bug de AUDIT-QA-01 en el futuro. Proponer un lint rule o helper único si aplica.
3. **AUDIT-DEAD-01** — revisar caso por caso (no en bloque) las 10 funciones candidatas restantes tras descartar las 2 ya reclasificadas como features incompletas (`softDeleteContact`, `addRecipients`). Confirmar con `product-owner--architect-superior--connex` antes de borrar cualquiera relacionada a negocio.
4. Extraer el wrapper HTTP `postJsonHttps` duplicado 4 veces entre servicios de canal a `channelBase.js` (DRY, regla de calidad del proyecto).
   - Criterio de aceptación: los 4 servicios de canal importan la versión compartida; sin duplicación de esa función en el repo.
   - Dependencias: ninguna.

### `data--engineer--connex`

1. **Fix N+1 en `campaignService.js:323`** (`sendAllRecipients`) — precargar un `Set` de opt-outs con una sola query antes del loop, en vez de 1 SELECT por destinatario.
   - Criterio de aceptación: enviar una campaña a 1000 contactos hace 1 query de opt-outs, no 1000. Medir con contador de queries en el test.
   - Dependencias: ninguna.
2. **Fix N+1 en `knowledgeBaseDocumentService.js:82-95`** — bulk insert de chunks en vez de 1 INSERT por chunk en loop (mismo patrón que ya existe en `campaignService.js`).
   - Criterio de aceptación: agregar un documento de 10k caracteres (~22 chunks) genera 1 roundtrip a DB, no 22.
   - Dependencias: ninguna.
3. **`jobQueue.js` sin dead-letter** — diseñar e implementar persistencia mínima en SQL Server para jobs en curso, de forma que un reinicio del proceso sin Redis activo no pierda el estado.
   - Criterio de aceptación: matar el proceso a mitad de un job encolado y reiniciarlo — el job se recupera o al menos queda registrado como fallido, no desaparece silenciosamente.
   - Dependencias: ninguna, pero coordinar con `devops--connex` si implica cambios de infraestructura (Redis obligatorio vs opcional).
4. Validar el límite de 1024 caracteres de WhatsApp en `campaigns.message` antes de crear destinatarios (evita crear campañas que luego fallan en el envío).
   - Dependencias: ninguna.

### `db--admin--connex`

1. **ADR de `AUDIT-MT-02`** — documentar formalmente que `tenantUtils.assertTenantScope()` en modo no-strict es una protección opcional (solo `warning`), y decidir si eso es aceptable como diseño permanente o si debe endurecerse antes de considerar el aislamiento multi-tenant "completo". Este ADR es insumo directo para la decisión de `arquitecto--connex`.
2. **Decisión AUDIT-CRIT-04** — junto con `backend--dev--connex` tarea 7, decidir la estrategia de unificación `subscriptionPlan`/`plan` (migración de datos vs fallback en código) y escribir la migración si aplica en `initDb.js`.
   - Criterio de aceptación: migración idempotente, probada contra una copia de datos con ambas columnas en estados divergentes.
3. **Fix AUDIT-ALTO-03** — reemplazar el hard-delete de `contactsService.deleteContact` por `crmContactsService.softDeleteContact` (ya existe, sin caller hoy — ver AUDIT-DEAD-01), o envolver en transacción que limpie `contact_channels`/`contact_pipeline` y ponga `NULL` en `conversations.primaryContactId`.
   - Criterio de aceptación: eliminar un contacto con canales/pipeline/conversaciones vinculadas no deja huérfanos ni falla silenciosamente al fallback en memoria.
   - Dependencias: coordinar con `product-owner--architect-superior--connex` si el comportamiento correcto de negocio es soft-delete (recomendado) o hard-delete real.
4. **Transacciones faltantes MEDIO/BAJO** — `pipelineService.js:96-127` (`deleteStage`, validar antes del DELETE, debe devolver 409 no 500), `tagsService.js:95-124` (`deleteTag`, 2 DELETEs en transacción), `knowledgeBaseDocumentService.js:106-134` (`addDocument`, documento+chunks en transacción), `knowledgeBaseDocumentService.js:176-192` (`deleteDocument`, agregar transacción).
   - Criterio de aceptación: cada operación es atómica — un fallo a mitad no deja estado parcial.
5. Revisar y aprobar la transacción de AUDIT-CRIT-03 que implementa `backend--dev--connex` (tarea 6).

### `devops--connex`

1. **No ejecutar el plan de deploy Fly.io+Vercel** de este mismo archivo (sección "Revisión Humana Pendiente") hasta que el propietario del negocio resuelva el checklist de decisión de persistencia de datos. Este es el único ítem de este agente que está formalmente bloqueado por decisión humana, no técnica.
2. **Corregir `deploy-staging.yml`** — hoy despliega por SSH a un VPS con `docker compose`, contradice tanto `DEPLOY-04` (que asumía que ya estaba listo para Fly.io/Vercel) como `DEPLOYMENT.md`. Reescribirlo para el destino que finalmente se decida (Fly.io+Vercel, o VPS si esa es la decisión), y marcar explícitamente cuál de los 4 documentos de deploy es la fuente de verdad.
   - Dependencias: bloqueado por la misma decisión humana del punto 1.
3. **Rollout de `nodemailer` (AUDIT-SEC-02)** — actualizar a `>=7.0.9` o `>=9.0.3` en un entorno de staging primero (es breaking change), correr la suite completa de tests de email antes de promover a producción.
   - Dependencias: espera a que `backend--dev--connex` confirme que `emailService.js`/`transactionalEmailService.js` no usan APIs removidas en la nueva major version.
4. Declarar HSTS explícito (`SEC-AUDIT-04`) en la config de `@fastify/helmet` en `backend/src/index.js:80-84`.
   - Criterio de aceptación: header `Strict-Transport-Security` presente y con `maxAge`/`includeSubDomains` explícitos en la respuesta, no solo el default implícito de la librería.

### `product-owner--architect-superior--connex`

1. **Decidir el destino de `addRecipients` (`campaignService.js:587`)** — hoy no tiene endpoint HTTP que lo invoque; el propio test lo documenta como gap. Definir si el flujo de creación de campaña en `Campaigns.jsx` debería exponer "agregar destinatarios" como paso separado, y si es así, especificar el contrato del endpoint nuevo para `backend--dev--connex`.
2. **Decidir el destino de la Knowledge Base Entrenable sin frontend** — backend completo (`GET/POST /api/kb/documents`, `/api/kb/agents`, Fase 6B) pero cero consumo desde el frontend. Definir si esto se prioriza para conectar la UI (y en qué sprint) o se deja explícitamente fuera de alcance por ahora — hoy el estado documentado como "Fase 6B COMPLETA" es engañoso si nadie puede usarlo desde el dashboard.
3. **Confirmar comportamiento de negocio de `deleteContact`** — insumo directo para `db--admin--connex` tarea 3: ¿el negocio espera que eliminar un contacto sea reversible (soft-delete) o definitivo? Afecta también cómo se comunica en la UI.
4. Revisar y priorizar (no bloqueante para el resto del plan) los hallazgos MEDIO/BAJO de UX ya existentes en las secciones `Sprints de UX del Dashboard` y `Sprints de Paridad Competitiva` de este mismo archivo, ahora que hay contexto adicional de deuda técnica que puede cambiar el orden (ej. AUDIT-ALTO-07 de paginación real interactúa con UX-APP-18 "Inbox: Filtros Avanzados").

### `qa--tester--connex`

1. Verificar que `backend--dev--connex` tarea 5 (fix AUDIT-QA-01) deja `node --test` en 459/459 pass, y que `frontend--dev--connex` tarea 1 (fix AUDIT-CRIT-01) deja `npx vitest run` en 19/19 pass. Actualizar el conteo real en `AGENTS_QUICK_REF.md` una vez confirmado (coordinar con `tech--writer--connex`).
2. **AUDIT-CRIT-05** — escribir suite de tests de billing con webhooks Stripe/Wompi reales: payload válido, firma inválida, JSON malformado. Verificar que `wompiService.js:200` no deja un `JSON.parse` sin try/catch propio tras el fix de `backend--dev--connex`.
3. Verificar `backend--dev--connex` tarea 3 y 4 (fixes MT-01/MT-03): confirmar 12/12 en `multitenant.test.js` en modo estricto, y agregar el test de aislamiento cross-tenant específico para los 4 endpoints de config de canal que hoy no lo tienen.
4. **AUDIT-ALTO-06** — priorizar tests para los servicios de Fase 6 sin cobertura: empezar por `aiAgentService.js` y `knowledgeBaseDocumentService.js`. Igualar cobertura de Facebook/Instagram (hoy 12-13 tests) con WhatsApp/Telegram (32 tests), enfocándose en casos de HMAC inválido e idempotencia.
   - Dependencias: ninguna, se puede paralelizar con el resto del plan.

### `seguridad--connex`

1. **Verificación cruzada de AUDIT-SEC-01/02/03** después de que `backend--dev--connex` los implemente — confirmar con una prueba manual (no solo el test agregado) que ningún campo de `SENSITIVE_FIELDS` sale en ninguna respuesta de los 4 controllers de canal.
2. **AUDIT-ALTO-02** — validar que el fix de HMAC obligatorio en WhatsApp (`backend--dev--connex` tarea 8) no rompe instalaciones existentes que aún no configuraron `appSecret`; definir el mensaje de error/guía de migración si aplica.
3. **SEC-AUDIT-05 (bajo, cosmético pero real)** — alinear el checklist visual de `Login.jsx:110` (hoy exige 6+ caracteres) con la política real del backend (8+ con mayúscula+dígito+especial) para que el usuario no reciba un error tardío inconsistente con lo que el frontend le mostró como válido.
4. Firmar el veredicto final de activación de `MULTI_TENANT_STRICT=true` junto con `arquitecto--connex`, una vez que `backend--dev--connex` cierre las tareas 3 y 4 (MT-01, MT-03) y `db--admin--connex` entregue el ADR de MT-02.

### `arquitecto--connex`

1. **Veredicto AUDIT-MT-BLOCKER** — es el único agente con autoridad para dar luz verde a `MULTI_TENANT_STRICT=true` en producción. Depende de: `backend--dev--connex` tareas 3-4 (MT-01, MT-03 resueltos y verificados), `db--admin--connex` tarea 1 (ADR de MT-02), `seguridad--connex` tarea 4 (firma conjunta). No iniciar esta tarea hasta que las tres estén cerradas.
2. Revisar y aprobar la migración de los 4 controllers de canal a `omitFields()` (`backend--dev--connex` tarea 2) como patrón arquitectónico estándar — decidir si se documenta como regla obligatoria en `.claude/rules/reglas-backend-connex.instructions.md`.
3. Decidir la fuente de verdad única de infraestructura de deploy (ver "Revisión Humana Pendiente" en este archivo) — esta decisión es de negocio/producto primero, pero requiere el visto bueno arquitectónico de que la opción elegida (memoria vs Azure SQL vs otra) no contradice la decisión ya tomada de "SQL Server con fallback en memoria obligatorio".

### `tech--writer--connex`

1. **DOC-04** — redactar los 4 ADRs pendientes (cacheManager, jobQueue, cryptoUtils, tenantUtils) en `docs/ARCHITECTURE.md`.
2. Corregir las discrepancias de `API_REFERENCE.md` detectadas en la auditoría: `GET /api/billing/subscription` (campos documentados no coinciden con el código), `GET /api/channels/email/config` (faltan `fromName`/`fromEmail`/`isActive`), `GET /api/search` (doc menciona `total` inexistente; el código real devuelve `index`/`processingTimeMs`).
3. Una vez que `qa--tester--connex` confirme los conteos reales de tests (tarea 1 de ese agente), actualizar `AGENTS_QUICK_REF.md` → "Estado del Proyecto" con el número final (hoy en transición: 459/459 backend y 19/19 frontend son la meta, no el estado actual).
4. Cuando `devops--connex` y el propietario del negocio resuelvan la decisión de infraestructura de deploy, consolidar `DEPLOYMENT.md`, `DEPLOY_CHECKLIST.md` y la sección "Revisión Humana Pendiente" de este archivo en una sola fuente de verdad, marcando lo obsoleto explícitamente — tal como pide el checklist de esa sección.

### `ux-ui--designer--connex`

1. **Spec para AUDIT-CRIT-02** — definir el diseño responsive de `Landing.jsx`/`PageLayout.jsx` (breakpoints, comportamiento del navbar en móvil, orden de contenido en el hero) para que `frontend--dev--connex` lo implemente sin improvisar. Si no alcanza a completarse en 1 sesión, `frontend--dev--connex` no debe esperar — aplica el mínimo viable ya descrito en el hallazgo.
2. **Spec para AUDIT-ALTO-08 (accesibilidad)** — definir el patrón único de focus trap + cierre con `Escape` para todos los modales (`ConfirmModal`, `CampaignForm`, `WorkflowBuilder`); especificar los `aria-label` faltantes (botón "Enviar" del chat, 2 botones "X" en `Inbox.jsx:133,1095`, replicando el patrón ya correcto de la línea 1112); corregir los 2 casos de contraste WCAG AA fallido (copyright del footer 2.36:1, canales deshabilitados del sidebar 1.93:1).
   - Nota: la estimación previa de `UX-APP-10` (8 de 53 componentes con `aria-*`/`role=`) es incorrecta — el conteo real verificado es 22 de 53. Corregir esa cifra en la sección `UX-APP-10` de este mismo archivo.
3. Entregar la spec a `frontend--dev--connex` para implementación (tarea 2 de accesibilidad no está asignada arriba a ningún agente de código — asignar a `frontend--dev--connex` una vez exista la spec, o incluirla junto a su tarea 5 de limpieza MEDIO).

---

## Acciones Manuales (no son código)

> Las acciones de la fase de pruebas y pre-lanzamiento están en **## Cambios Temporales** (arriba).
> Esta sección contiene acciones estructurales independientes de esa fase.

### BILLING-DOC — Actualizar docs/BILLING.md con estructura de precios final

- **Descripción:** La inconsistencia entre planes legacy (`subscriptionPlan`) y activos (`plan`) debe resolverse antes del primer cobro real. Ver `docs/BILLING.md`. **Actualización 2026-07-04:** se aplicó un fix de bajo riesgo (`COALESCE(plan, subscriptionPlan, 'free')`, ver `AUDIT-CRIT-04` arriba) que corrige el síntoma funcional (rate limit/dashboard de uso desactualizado tras upgrade), pero la migración de datos y consolidación de columna sigue pendiente — ver "Decisiones Pendientes de Aprobación Humana" abajo.
- **Responsable:** Propietario del negocio + db--admin--connex (migración de valores en DB).

---

## Decisiones Pendientes de Aprobación Humana (agregado 2026-07-04, actualizado 2026-07-05)

> Las tres decisiones tienen el código de menor riesgo ya aplicado y verificado — lo que falta es una decisión explícita del propietario del negocio/arquitecto antes de ejecutar el paso final.

### Ejecutar el backfill de cifrado de credenciales de email

`emailService.js` ya cifra `smtpPass`/`imapPass` con AES-256-CBC para toda escritura nueva (ver `docs/DATABASE.md` → `email_configs`). El script `backend/src/scripts/backfillEmailConfigEncryption.js` (idempotente, testeado contra datos en memoria) cifra las filas existentes que aún están en texto plano — **no se ejecutó contra ninguna base de datos real**. Importante: una vez este código se despliegue, las configs de email existentes en texto plano dejarán de poder autenticar SMTP/IMAP hasta correr este backfill (el valor en texto plano no tiene el formato `iv:ciphertext`, se trata como "no cifrado" y se pasa tal cual, lo que hace fallar la autenticación real). El backfill debe ejecutarse como parte del mismo deploy que este cambio, con aprobación explícita del propietario del negocio.

### Migración completa `subscriptionPlan` → `plan` en `dbo.tenants`

`db--admin--connex` determinó que la columna `plan` es NULLABLE sin backfill retroactivo — migrar de golpe (`UPDATE dbo.tenants SET plan = subscriptionPlan WHERE plan IS NULL` + eliminación de la columna legado) sería peor que el bug actual si hay tenants existentes sin backfill. Se aplicó el fix de bajo riesgo (`COALESCE`, ver `AUDIT-CRIT-04` arriba), pero la migración completa de datos queda pendiente de decisión explícita del propietario del negocio — no se ejecutó.

### Activación de `MULTI_TENANT_STRICT=true`

El código ya está listo y verificado (16/16 tests en modo estricto, ver `AUDIT-MT-BLOCKER` arriba), pero la activación en cualquier entorno real sigue requiriendo completar el resto de los criterios Go/No-Go de `docs/MULTITENANT_ACTIVATION_CRITERIA.md` (migración de datos del tenant `'default'` a un tenant real, criterios G-03 a G-10) — no se activó en ningún entorno como parte de este trabajo.

---

## Criterios Go/No-Go para MULTI_TENANT_STRICT=true

> Ver criterios completos en `docs/MULTITENANT_ACTIVATION_CRITERIA.md`

| Criterio | Descripción | Estado (verificado 2026-07-04) |
|----------|-------------|------|
| G-01 | `multitenant.test.js` existe y pasa con `MULTI_TENANT_STRICT=true` | ✅ Cumple — 16/16 pass |
| G-02 | `npm test` incluye multitenant.test.js y pasa 100% | ✅ Cumple — 506/506 pass en modo normal |
| G-03 | Al menos un tenant real creado distinto de `'default'` | ⏳ Pendiente |
| G-04 | Usuarios operativos tienen fila activa en `tenant_members` | ⏳ Pendiente |
| G-05 | `POST /api/auth/switch-tenant` funciona para todos los roles | ⏳ Pendiente de verificación en staging/producción |
| G-06 | Migración de datos del tenant `'default'` ejecutada y verificada | ⏳ Pendiente |
| G-07 | `GET /api/channels/status` muestra estado correcto con nuevo tenantId | ⏳ Pendiente de verificación en staging/producción |
| G-08 | Suite completa pasa con `MULTI_TENANT_STRICT=true` en staging | ⏳ Pendiente (verificado en local/CI, no en staging) |
| G-09 | Bearer token solo activo en dev/test | ⏳ Pendiente |
| G-10 | assignmentController usa `request.tenantId` del middleware | ⏳ Pendiente |

---

## Próximos Pasos para Deploy a Producción

### Horizonte 1 — Desbloquear el primer cliente (acciones manuales)

> Los detalles de cada ítem están en **## Cambios Temporales → Acciones Manuales** (arriba).

1. ~~Rotar contraseña SQL Server~~ — ✅ COMPLETADO 2026-06-30
2. Completar `frontend/src/data/companyInfo.js` con NIT, teléfono y dirección reales (TODO-LEGAL)
3. Crear productos en Stripe (Básico $19, Profesional $69, Business $149) y obtener Price IDs
4. Crear cuenta en Wompi con NIT real
5. Crear cuentas en Groq, Cloudflare Workers AI, Google AI, OpenAI, Anthropic
6. Configurar todas las variables en `.env` de producción (ver `backend/.env.example`)
7. Generar VAPID keys: `npx web-push generate-vapid-keys`
8. `cd backend && npm install` — instalar dependencias nuevas si el entorno es nuevo
9. Ejecutar migración del tenant `'default'` (pasos 3.1-3.4 de `MULTITENANT_ACTIVATION_CRITERIA.md`)
10. Verificar criterios Go/No-Go y activar `MULTI_TENANT_STRICT=true` en staging

#### Horizonte 2 — Antes del lanzamiento público (~1-2 semanas de código)

1. **FE-02** — `SettingsMobileNav` con `<select>` nativo (1 día)
2. **DOC-04** — Documentar 4 ADRs: cacheManager, jobQueue, cryptoUtils, tenantUtils
3. ~~**QA-01**~~ — CERRADO 2026-07-01: `cryptoUtils.test.js` existe y pasa 12/12 tests

---

## Sprints de Identidad Visual y Experiencia de Usuario

> **Spec completo:** `docs/UX_SPEC_VISUAL_IDENTITY.md`  
> **Referencia principal:** respond.io (competidor #1 analizado)  
> **Decisión de sesión (2026-07-01):** Diseño completo aprobado. Implementar en 6 sprints independientes, cada uno es un PR separado.  
> **Agente responsable:** `frontend--dev--connex` + `ux-ui--designer--connex`

### VISUAL-01 — Base: Logo + Librerías + Tema Claro/Oscuro

**Agente:** `frontend--dev--connex`  
**Esfuerzo estimado:** 1-2 días  
**Dependencias:** Ninguna — es el punto de partida  

**Tareas:**
- Instalar `framer-motion ^11`, `@formkit/auto-animate ^0.8`, `tailwindcss-animate ^1` en `frontend/`
- Configurar `tailwind.config.js`: `darkMode: 'class'` + plugin `tailwindcss-animate`
- Crear `frontend/src/context/ThemeContext.jsx` — provee `{ theme, toggleTheme }`, persiste en `localStorage('connex_theme')`, default light para Landing y dark para app post-login
- Crear `frontend/src/hooks/useTheme.js` — hook que consume ThemeContext
- Crear `frontend/src/components/ui/ThemeToggle.jsx` — botón `Moon`/`Sun` (lucide-react), 36×36px, `rounded-lg`
- Crear `frontend/src/components/ui/ConnexLogo.jsx` — SVG propio con 4 nodos conectados en gama indigo. Props: `variant` ('full'|'symbol'|'favicon'), `size` (px), `animated` (boolean). Ver spec sección 2.
- Reemplazar `MessageCircle` por `ConnexLogo` en: `Sidebar.jsx`, `Landing.jsx`, `Login.jsx`, `Header.jsx`
- Crear `public/favicon.svg` — símbolo de nodos en cuadrado `rounded-[14px]` indigo
- Agregar `ThemeContext.Provider` en `frontend/src/index.jsx`
- Agregar `ThemeToggle` en nav de `Landing.jsx` (entre links y CTA, no flotante)
- Agregar `ThemeToggle` en `Header.jsx` del dashboard
- Verificar `npm test` — 19/19 tests frontend deben seguir pasando

### VISUAL-02 — Landing Page Rediseño Completo

**Agente:** `frontend--dev--connex`  
**Esfuerzo estimado:** 3-4 días  
**Dependencias:** VISUAL-01 completado  

**Decisión de diseño:** La Landing usa light mode como default (igual que todos los competidores B2B). El toggle permite cambiarlo. El dashboard sigue siendo dark por default.

**Crear subcomponentes en `frontend/src/components/landing/`:**
- `HeroSection.jsx` — split layout (55% texto / 45% mockup). Headline orientado al problema del cliente: *"¿Tus clientes escriben por WhatsApp, llaman y confirman por email? Nosotros lo unificamos."* Badge animado, 2 CTAs, pills de canales con colores reales, mockup del dashboard con badge "IA sugeriendo…"
- `ClientLogosBar.jsx` — barra de logos de clientes con carrusel CSS auto-scroll infinito (`@keyframes scroll`), logos en grayscale con hover a color
- `StatsSection.jsx` — 4 métricas en grid: 50+ empresas, 100K+ conversaciones/mes, <2s respuesta IA, 99.9% uptime. Iconos + número grande en gradiente indigo
- `FeaturesSection.jsx` — grid 3×2: Inbox Unificado, IA Tiempo Real, Reportes, Automatizaciones, Multi-agente, Seguridad. Icono 44px + título + descripción + badge
- `HowItWorksSection.jsx` — 3 pasos numerados con línea conectora visual
- `IntegrationsSection.jsx` — grid de logos con `react-icons/si`: WhatsApp, Telegram, Instagram, Facebook, Shopify, HubSpot, Salesforce, Gmail, Zapier, Stripe. Grayscale + hover a color
- `FaqSection.jsx` — 6 preguntas en acordeón con Framer Motion `AnimateHeight`
- `CtaBanner.jsx` — banner gradiente indigo diagonal, H2 + subtítulo + 2 botones + malla de puntos sutil
- Reescribir `Landing.jsx` para importar y componer todos estos subcomponentes
- Footer actualizado: 4 columnas (logo+desc, Producto, Empresa, Legal) + redes sociales + copyright 🇨🇴

### VISUAL-03 — Animaciones de la Landing

**Agente:** `frontend--dev--connex`  
**Esfuerzo estimado:** 1-2 días  
**Dependencias:** VISUAL-02 completado  

**Tareas:**
- Hero: secuencia de entrada con `motion.div` — badge 100ms, H1 250ms, subtítulo 400ms, CTAs 550ms, pills 650ms, mockup 800ms (scale 0.93→1 + fadeUp)
- Mockup del hero: `whileHover={{ y: -4 }}` sutil con spring
- Stats: `whileInView` con stagger 150ms por métrica, `once: true`
- Feature cards: `whileInView` stagger 120ms por card
- Logo carrusel: animación CSS pura (`@keyframes scroll`) — no JS
- Integrations grid: `whileInView` stagger 60ms por logo
- FAQ: `AnimatePresence` + height animation al abrir/cerrar cada item
- Badge del hero: punto verde con `animate-pulse` (tailwindcss-animate)
- Fondo hero: orbes con `filter: blur(60px)`, animación `orbFloat` CSS (translateY + scale)
- Todos los `whileInView` con `viewport={{ once: true, margin: "-50px" }}`

### VISUAL-04 — Dashboard: Transiciones y Micro-interacciones

**Agente:** `frontend--dev--connex`  
**Esfuerzo estimado:** 2 días  
**Dependencias:** VISUAL-01 completado (no depende de VISUAL-02/03)  

**Tareas:**
- `App.jsx`: envolver vista actual en `AnimatePresence mode="wait"` con `motion.div` (opacity 0→1, y 12→0, duration 200ms, easing `[0.22, 1, 0.36, 1]`)
- `Inbox.jsx`: `useAutoAnimate(ref)` en el contenedor de la lista de conversaciones
- `Contacts.jsx`: `useAutoAnimate(ref)` en `<tbody>` o contenedor de filas
- `Pipeline.jsx`: `useAutoAnimate(ref)` en cada columna kanban
- `Campaigns.jsx`: `useAutoAnimate(ref)` en lista de campañas
- Sidebar items: `whileHover={{ x: 3 }}` + `transition={{ type: "spring", stiffness: 400 }}`
- Botones de acción primaria: `whileTap={{ scale: 0.97 }}`
- Sidebar móvil: mejorar backdrop con `AnimatePresence` (opacity 0→0.6) + drawer con `x: -288→0` spring

### VISUAL-05 — Loading States Expresivos

**Agente:** `frontend--dev--connex`  
**Esfuerzo estimado:** 1-2 días  
**Dependencias:** VISUAL-01 completado  

**Tareas:**
- Crear `frontend/src/components/ui/Spinner.jsx` con 3 variants:
  - `dots` (default): 3 círculos indigo-500 con bounce stagger 0.15s (Framer Motion)
  - `ring`: círculo con `stroke-dashoffset` animado, spin continuo
  - `pulse`: punto único que escala 1→1.5→1 con box-shadow expansivo
  - Props: `size` ('sm'|'md'|'lg'), `variant`
- Crear skeletons con `animate-pulse` (tailwindcss-animate):
  - `Inbox.jsx`: 5 filas skeleton mientras `isLoading`
  - `Contacts.jsx`: 8 filas de tabla skeleton
  - `Dashboard.jsx`: 4 cards skeleton + 2 charts skeleton
  - `Reports.jsx`: chart skeleton + tabla skeleton
- Buscar y reemplazar todos los "Cargando..." en texto plano con `<Spinner />`
- Spinner dot style C (expresivo): es el que se muestra en transiciones de página completa

### VISUAL-06 — respond.io Feature Parity (Landing avanzada)

**Agente:** `frontend--dev--connex`  
**Esfuerzo estimado:** 3-4 días  
**Dependencias:** VISUAL-01, VISUAL-02, VISUAL-03 completados  

**Tareas:**
- Crear `frontend/src/components/landing/AnnouncementBar.jsx` — top bar fijo encima del nav, fondo `bg-indigo-600`, texto blanco, botón X que cierra y persiste en `sessionStorage('connex_bar_closed')`
- Crear `frontend/src/components/landing/TestimonialsSection.jsx` — carrusel con `drag="x"` de Framer Motion (o auto-advance 5s), 3 cards en desktop, 1 en móvil, dots indicadores
- Crear `frontend/src/components/landing/CaseStudiesSection.jsx` — 2 cards horizontales con logo empresa + métrica grande + quote + link
- Agregar modal de video en hero: botón "▶ Ver demo en vivo" abre `motion.div` con backdrop-blur y `<iframe>` de Loom/YouTube
- Crear badges de confianza en hero: "🤝 Meta Business Partner", "🔒 SSL Certificado" — usar SVG oficial cuando esté disponible
- Agregar sistema de ratings propio cuando haya reviews reales (placeholder por ahora)
- Integrar todas las secciones nuevas en `Landing.jsx` en el orden correcto

---

## Sprints de Paridad Competitiva — respond.io (Backend + IA + Canales existentes)

> **Origen:** Auditoría hands-on de una cuenta trial real de respond.io (2026-07-01) — dashboard completo, AI Agent probado en vivo con conversación real, DevTools (Network/Console/Storage), catálogo de canales, pricing público y páginas de producto (`respond.io/surveys`, `/lead-distribution`, `/send-promotions-and-newsletters`, `/conversational-support`, entre otras).
> **Detalle narrativo completo:** `docs/FASE6_POST_PRODUCCION.md` → "Plataforma 4: Respond.io" (actualizado 2026-07-01).
> **Alcance deliberado:** estas tareas solo cubren (a) mejoras a canales que CONNEX **ya tiene** — WhatsApp, Telegram, Instagram, Facebook Messenger, Email — y (b) funciones transversales (IA, asignación, CRM, reportes, campañas, seguridad) que no dependen de canales nuevos.
> **Explícitamente fuera de alcance:** no agregar TikTok, Viber, LINE, WeChat, SMS (Twilio/MessageBird/Vonage), Calls/VoIP (Telnyx), Salesforce/HubSpot nativos, SSO ni multi-workspace — son canales/integraciones que CONNEX no tiene implementados hoy.
> **Agente responsable por defecto:** `backend--dev--connex` · `ia--specialist--connex` para los ítems de IA · `db--admin--connex` para cambios de schema.

---

### COMP-01 — AI Agent: Acciones estructuradas configurables

**Prioridad:** 🔴 Alta
**Esfuerzo estimado:** 3-4 días
**Dependencias:** Ninguna (extiende `aiAgentService.js` existente)

**Contexto:** Hoy `aiAgentService.js` solo guarda `name` + `systemPrompt` (texto libre único) + `isActive`. respond.io separa el comportamiento en acciones discretas (cerrar conversación, asignar a agente/equipo, actualizar lifecycle stage, actualizar tags, disparar workflow, agregar comentario interno), cada una con su propio toggle on/off y su propia instrucción en texto libre. Probado en vivo: al publicar un agente con esta estructura y escribirle en español sin haber terminado de indexar la fuente de conocimiento, ejecutó exactamente la acción de escalación definida ("assign to anyone in the workspace") — el patrón funciona de verdad, no es solo marketing.

**Tareas:**
- Nueva tabla `ai_agent_actions` (o columna JSON `actions` en `ai_agents`): `{ actionType, isEnabled, instructions }` por agente
- `actionType` inicial: `close_conversation`, `assign_to_agent`, `update_lifecycle`, `update_tags`, `add_internal_comment` (usar servicios ya existentes: `pipelineService`, `tagsService`, `commentsService`, `chatService`)
- Extender `aiPipeline.js` para leer las acciones habilitadas del agente activo y ejecutar la que corresponda según la instrucción, no solo generar texto de respuesta
- UI en el editor de AI Agent: lista de acciones con toggle + textarea de instrucción (mismo patrón que el prompt principal)
- Test: conversación simulada donde el agente escala correctamente cuando no encuentra la respuesta en la KB

---

### COMP-02 — Knowledge Base: Ingesta por crawler de sitio web

**Prioridad:** 🟡 Media
**Esfuerzo estimado:** 2-3 días
**Dependencias:** Ninguna (extiende `knowledgeBaseDocumentService.js`)

**Contexto:** Hoy la Knowledge Base solo acepta documentos subidos manualmente. respond.io permite dar una URL con opción "cargar desde sitemap", profundidad máxima de crawling (default 3) e include/exclude URL globs, con resync programado.

**Tareas:**
- Nuevo tipo de fuente `website` en `knowledge_base` (junto al tipo documento existente)
- Job async (reusar `jobQueue.js`) que descarga el sitemap (o crawlea enlaces hasta `maxDepth`), extrae texto de cada página y lo pasa por el mismo chunking que ya usa `knowledgeBaseDocumentService.js` para RAG
- Campos: `sourceUrl`, `maxDepth` (default 3), `includeGlobs[]`, `excludeGlobs[]`, `resyncSchedule` (never/daily/weekly)
- Estado visible: `pending` / `in_progress` / `completed` / `failed` (mismo patrón que `jobsController.js`)
- UI: formulario "Agregar fuente" con las dos opciones (archivo / sitio web)

---

### COMP-03 — AI Suggestions: Persona configurable + fallback a conocimiento general

**Prioridad:** 🟡 Media
**Esfuerzo estimado:** 1 día
**Dependencias:** Ninguna (extiende `aiSuggestionsService.js`)

**Contexto:** `aiSuggestionsService.js` ya genera 3 sugerencias de respuesta con RAG + historial (Fase 3 Sprint 5). respond.io agrega 3 controles que faltan: una "persona" de marca en texto libre que se antepone al prompt, un toggle para permitir que la IA responda con conocimiento general cuando no hay match en la KB (vs. negarse), y un toggle para usar las respuestas rápidas (`quickRepliesService.js`) como fuente adicional de contexto.

**Tareas:**
- Agregar `aiPersona` (texto libre) y `allowGeneralKnowledge` (boolean) a `ai_configs`
- `aiSuggestionsService.js`: anteponer `aiPersona` al prompt del sistema; si `allowGeneralKnowledge=false` y no hay match en KB, devolver sugerencia de "no tengo información" en vez de inventar
- Toggle `useQuickRepliesAsSource`: al generar sugerencias, incluir el texto de los quick replies del tenant como contexto adicional para el RAG
- UI en Settings → IA: textarea de persona + 2 toggles

---

### COMP-04 — Composer: Acciones rápidas de IA (AI Prompts)

**Prioridad:** 🔵 Backlog
**Esfuerzo estimado:** 2 días
**Dependencias:** UX-APP-12 (Input Enriquecido, recomendado hacerlo junto)

**Contexto:** respond.io tiene 4 botones inline en el compositor del chat que aplican una transformación de IA al borrador actual: cambiar tono, traducir, corregir gramática, simplificar. Aplica igual sobre cualquier canal que CONNEX ya tenga conectado (WhatsApp, Telegram, Instagram, Facebook, Email) porque opera sobre el texto antes de enviarlo, no sobre el canal.

**Tareas:**
- Nuevo endpoint `POST /api/ai/transform-draft` — body `{ text, transformType }`, `transformType`: `change_tone` | `translate` | `fix_grammar` | `simplify`
- Reutilizar el cliente Claude/proveedor ya configurado en `aiService.js` con un prompt corto por tipo de transformación
- Toolbar en el input del chat (`Inbox.jsx`) con 4 botones que llaman al endpoint y reemplazan el borrador
- Throttle igual al de `suggest-reply` (1500ms) para evitar spam de requests

---

### COMP-05 — Asignación: Nuevas estrategias de ruteo

**Prioridad:** 🟡 Media
**Esfuerzo estimado:** 2-3 días
**Dependencias:** Ninguna (extiende `assignmentService.js`)

**Contexto:** `assignmentService.js` solo asigna por carga del agente (menos conversaciones abiertas). respond.io ofrece, además: round robin puro, por turno/horario (ya existe `businessHoursHelper.js` — reutilizable), por tipo de cliente (nuevo vs. recurrente, usando `lifecycle stage`), y por idioma (usando el campo de idioma del contacto). Skill-based ya está deliberadamente diferido a Fase 5 en `BUSINESS_RULES_ASSIGNMENT.md` — no tocar esa decisión aquí.

**Tareas:**
- Config por tenant: `assignmentStrategy` = `load_based` (actual, default) | `round_robin` | `shift_based` | `customer_type` | `language_based`
- `round_robin`: mantener puntero del último agente asignado por tenant, rotar al siguiente disponible
- `shift_based`: usar `isWithinBusinessHours()` de `businessHoursHelper.js` para filtrar agentes en turno antes de aplicar `load_based` entre ellos
- `customer_type`: si el contacto es nuevo (sin conversaciones previas) → equipo/agente configurado para "nuevos"; si ya es cliente (lifecycle stage avanzado) → agente configurado para "recurrentes"
- `language_based`: match entre el campo idioma del contacto y el/los idiomas configurados por agente (requiere nuevo campo `languages[]` en el perfil de agente)
- UI en Settings → Asignación: selector de estrategia + configuración específica de la elegida

---

### COMP-06 — Contactos: Segmentos dinámicos guardados

**Prioridad:** 🟡 Media
**Esfuerzo estimado:** 2 días
**Dependencias:** Ninguna

**Contexto:** respond.io permite guardar filtros de contacto como "segmentos" reutilizables: creados hace menos de 7 días, inactivos hace más de 30 días, con tags, país conocido, idioma conocido. Hoy `Contacts.jsx` solo tiene búsqueda/filtro puntual, sin guardar la definición.

**Tareas:**
- Nueva tabla `contact_segments`: `{ id, tenantId, name, filterDefinition (JSON), createdBy }`
- `filterDefinition` soporta: rango de fecha de creación, última actividad, presencia de tags, país conocido/desconocido, idioma conocido/desconocido — reusando campos que ya existen en `crmContactsService.js`
- Endpoint `GET/POST/DELETE /api/contacts/segments`
- Sidebar de `Contacts.jsx`: sección "Segmentos" con los guardados + botón "Guardar filtro actual como segmento"
- Los segmentos guardados deben poder reutilizarse como audiencia en Campañas (ver COMP-08)

---

### COMP-07 — Pipeline: Etapa "Perdido" distinta + flags Default/Ganada

**Prioridad:** 🔵 Backlog
**Esfuerzo estimado:** 1 día
**Dependencias:** Ninguna (ajuste a `pipelineService.js` / `Pipeline.jsx`)

**Contexto:** respond.io separa visualmente las etapas activas del pipeline de una sección aparte de "Lost Stages" (ej. "Cold Lead"), y marca una etapa como "Default stage" (donde caen los contactos nuevos) y otra como "Won stage" (cierre exitoso). El Kanban actual de `Pipeline.jsx` ya soporta `isDefault` en `POST /api/pipeline/stages` pero no distingue una etapa de "perdido" ni una de "ganado" con flags propios.

**Tareas:**
- Agregar `stageFlag` (nullable) a la tabla de stages: `'default' | 'won' | 'lost' | null`
- Sección visualmente separada en `Pipeline.jsx` para stages con `stageFlag='lost'` (fuera del flujo lineal principal)
- Badge visual en la columna con `stageFlag='won'` (verde) y `stageFlag='default'` (azul)
- Reportes de conversión deben excluir o mostrar aparte las etapas marcadas como `lost`

---

### COMP-08 — Campañas: Segmentación dinámica + Calendario + tipos de contenido

**Prioridad:** 🟡 Media
**Esfuerzo estimado:** 3-4 días
**Dependencias:** COMP-06 (Segmentos dinámicos) recomendado antes

**Contexto:** `campaignService.js` hoy hace bulk WhatsApp simple (batch 10, delay 300ms) sobre una lista fija de contactos. respond.io permite elegir un segmento dinámico como audiencia, ver una vista Calendario mensual de campañas programadas, y variar el tipo de contenido (texto / opción múltiple con botones / archivo / imagen-video), no solo texto plano.

**Tareas:**
- `CampaignForm.jsx`: selector de audiencia — lista fija actual **o** un segmento dinámico de COMP-06 (se recalcula el destinatario al momento de enviar, no al crear la campaña)
- Nueva vista Calendario en `Campaigns.jsx` (mes actual, campañas programadas como chips por día) — alternativa a la tabla existente, patrón similar a `UX-APP-05`
- Tipo de contenido de la campaña: `text` (actual) | `multiple_choice` (botones, solo en canales que lo soporten — ver COMP-09) | `file` | `media`
- Métricas ya existentes (`getCampaignStats()`) deben desglosar por tipo de contenido

---

### COMP-09 — Canales existentes: Botones de respuesta rápida nativos (WhatsApp/Telegram/Instagram/Facebook)

**Prioridad:** 🟡 Media
**Esfuerzo estimado:** 2-3 días
**Dependencias:** Ninguna

**Contexto:** Los 4 canales de mensajería que CONNEX ya tiene soportan nativamente mensajes con botones de respuesta rápida (WhatsApp: `interactive` reply buttons; Telegram: `inline_keyboard`; Instagram/Facebook: quick replies de la Messenger Platform). Hoy `whatsappService.js`, `telegramService.js` y `facebookService.js` solo envían texto plano. Esto habilita de una vez COMP-10 (CSAT) y mejora COMP-08 (multiple choice en campañas) sin agregar canales nuevos.

**Tareas:**
- `channelBase.js`: función común `buildQuickReplyPayload(channel, text, options[])` que arma el payload específico de cada canal (WhatsApp interactive buttons máx. 3, Telegram inline_keyboard, Messenger quick_replies)
- Extender `whatsappService.js`, `telegramService.js`, `facebookService.js` con un método `sendQuickReply(to, text, options[])` que use el payload correspondiente
- Webhook de cada canal: capturar la respuesta del botón presionado (`button_reply` en WhatsApp, `callback_query` en Telegram, `postback`/`quick_reply` en Messenger) y normalizarla igual que un mensaje de texto
- Instagram no soporta quick replies de la misma forma que Messenger — verificar límite real de la Graph API antes de implementar (documentar en `WHATSAPP_SETUP.md`/`TELEGRAM_SETUP.md` si aplica una limitación)

---

### COMP-10 — Encuestas CSAT/NPS automáticas post-cierre

**Prioridad:** 🟡 Media
**Esfuerzo estimado:** 2 días
**Dependencias:** COMP-09 (botones de respuesta rápida) — sin esto, la encuesta es solo texto

**Contexto:** respond.io envía automáticamente una encuesta de satisfacción (CSAT 1-5 o NPS) por el mismo canal justo después de cerrar una conversación, y guarda el resultado para reportar. CONNEX no tiene esto hoy; aplica directo sobre WhatsApp/Telegram ya implementados.

**Tareas:**
- Nueva tabla `csat_responses`: `{ id, tenantId, conversationId, contactId, channel, score, respondedAt }`
- Al cerrar una conversación (mismo punto donde se dispara `conversationSummaryService.js`), si el tenant tiene CSAT habilitado, enviar mensaje con botones 1-5 usando `sendQuickReply()` de COMP-09
- Webhook normalizado captura la respuesta del botón y la guarda en `csat_responses`
- Config por tenant: habilitar/deshabilitar, texto del mensaje, canal(es) donde aplica
- Nuevo reporte en `Reports.jsx`/`Analytics.jsx`: CSAT promedio, distribución de respuestas, tasa de respuesta

---

### COMP-11 — Reportes: Buckets de tiempo de respuesta/resolución + comparación de periodo

**Prioridad:** 🟡 Media
**Esfuerzo estimado:** 2 días
**Dependencias:** Ninguna (extiende `analyticsService.js`)

**Contexto:** `analyticsService.js` hoy da un promedio global y por agente de tiempo de primera respuesta. respond.io desglosa en buckets (<30s, 30s-2m, 2m-5m, 5m-10m, 10m-30m, 30m-1h, >1h) como % de conversaciones, y compara el periodo actual contra el periodo anterior equivalente.

**Tareas:**
- `analyticsService.js`: nueva función `getResponseTimeBreakdown(tenantId, range)` que devuelve el % de conversaciones en cada bucket
- Misma lógica para tiempo de resolución (`getResolutionTimeBreakdown`)
- Endpoint(s) nuevos o extender `GET /api/analytics/response-time` con query param `?breakdown=true`
- Calcular automáticamente el "periodo anterior equivalente" (si el rango es "últimos 14 días", comparar contra los 14 días previos a esos)
- UI: tabla de buckets + variación porcentual vs. periodo anterior (ver UX-APP-19, hacerlos juntos si es posible)

---

### COMP-12 — Reportes: Log de auditoría de asignaciones

**Prioridad:** 🔵 Backlog
**Esfuerzo estimado:** 1-2 días
**Dependencias:** Ninguna

**Contexto:** respond.io mantiene un log completo de cada cambio de asignación: timestamp, conversación, contacto, asignado anterior, asignado nuevo, quién hizo el cambio, origen (manual/automático). CONNEX asigna (`assignmentController.js`) pero no deja rastro histórico consultable.

**Tareas:**
- Nueva tabla `assignment_audit_log`: `{ id, tenantId, conversationId, contactId, previousAssignee, newAssignee, assignedBy, source ('manual'|'auto'), createdAt }`
- Insertar una fila cada vez que se ejecuta una reasignación (tanto manual vía endpoint existente como automática vía `assignmentService.js`)
- Nuevo endpoint `GET /api/reports/assignment-log` con paginación y filtros por fecha/agente
- Vista de tabla en `Reports.jsx`

---

### COMP-13 — Reportes: Leaderboard de agentes (humano + IA)

**Prioridad:** 🔵 Backlog
**Esfuerzo estimado:** 1-2 días
**Dependencias:** COMP-01 (para que el AI Agent tenga actividad medible)

**Contexto:** respond.io mide a los AI Agents como una entidad más en su leaderboard de rendimiento, junto a los agentes humanos (conversaciones asignadas, cerradas, etc.). Esto es coherente con que CONNEX ya trata a los agentes IA como registros propios en `ai_agents`.

**Tareas:**
- Extender `getAgentPerf()` de `analyticsService.js` para incluir filas de tipo `ai_agent` junto a las de usuarios humanos (mismo shape: assigned/closed/resolutionRate)
- UI: tabla combinada ordenable, con un ícono distinto para filas de tipo IA

---

### COMP-14 — Seguridad: Consentimiento explícito para acceso de soporte

**Prioridad:** 🔵 Backlog
**Esfuerzo estimado:** 1 día
**Dependencias:** Ninguna

**Contexto:** respond.io tiene un toggle explícito en Organization → Security: "Grant [empresa] team permission to access account for support" — el cliente decide si el equipo de soporte puede entrar a su cuenta, en vez de tener acceso implícito. Es un patrón de confianza barato de implementar.

**Tareas:**
- Campo `supportAccessGranted` (boolean, default false) en la tabla de organización/tenant
- Toggle en Settings → Seguridad (solo visible para owner/admin)
- Cualquier acceso futuro de "impersonation" por soporte (si se construye) debe verificar este flag antes de permitirse — documentar la regla en `SECURITY.md` aunque el impersonation en sí no exista todavía

---

### COMP-15 — Evaluación futura: Workflows multi-paso (NO iniciar sin aprobación)

**Prioridad:** 🔵 Backlog — solo para evaluación, no para implementar directo
**Esfuerzo estimado:** N/A (requiere spec nuevo si se aprueba)
**Dependencias:** Decisión explícita de `arquitecto--connex` + `product-owner--architect-superior--connex`

**Contexto:** respond.io permite encadenar hasta 100 pasos por workflow con 11 tipos de trigger y 19 tipos de acción (incluyendo branch condicional, wait, jump to step, HTTP request saliente). CONNEX tomó la decisión deliberada y documentada (`UX_SPEC_WORKFLOW_BUILDER.md`) de soportar exactamente 1 trigger + 1 acción por workflow, tras descartar un canvas libre sobre-diseñado. **No se recomienda revertir esa decisión solo por paridad con un competidor.**

**Tareas (solo si se decide avanzar):**
- Sesión de brainstorming con `product-owner--architect-superior--connex` para definir si el dolor real de los usuarios justifica el salto de complejidad
- Si se aprueba: nuevo spec en `docs/UX_SPEC_WORKFLOW_BUILDER_V2.md` antes de tocar código
- Referencia de paleta de nodos observada en respond.io (para inspiración, no como lista de requisitos): Branch, Wait, Jump to Step, Update Contact Field/Tag, HTTP Request, Trigger Another Workflow

---

## Sprints de UX del Dashboard y Páginas Públicas

> **Origen:** Sesión de brainstorming 2026-07-01 — análisis del código actual + comparativa con 5 competidores.  
> **Agente responsable:** `frontend--dev--connex` · `ux-ui--designer--connex`  
> **Nota:** Cada sprint es independiente salvo donde se indica dependencia. Orden sugerido: alta → media → backlog.

---

### UX-APP-01 — Empty States + Error Boundary

**Prioridad:** 🔴 Alta  
**Esfuerzo estimado:** 1-2 días  
**Dependencias:** Ninguna

**Contexto:** `EmptyStateWithCTA.jsx` existe pero no se usa de forma uniforme. Cada vista tiene textos distintos. No existe `ErrorBoundary` — un crash de componente tumba toda la app sin mensaje de error al usuario.

**Tareas:**
- Rediseñar `EmptyStateWithCTA.jsx`: props `icon` (SVG o emoji), `title`, `description`, `ctaLabel`, `onCta`. Ilustración SVG animada con `animate-pulse` de tailwindcss-animate
- Aplicar el componente uniformemente en: `Inbox.jsx` (sin conversaciones), `Contacts.jsx` (sin contactos), `Pipeline.jsx` (sin oportunidades), `Campaigns.jsx` (sin campañas), `KnowledgeBase.jsx` (sin artículos), `Workflows.jsx` (sin automatizaciones)
- Crear `frontend/src/components/ui/ErrorBoundary.jsx` — clase React que captura errores y muestra pantalla de "Algo salió mal" con botón de recargar
- Crear `frontend/src/components/pages/NotFoundPage.jsx` — página 404 con logo, mensaje y botón de volver al inicio
- Crear `frontend/src/components/ui/NetworkErrorBanner.jsx` — banner sticky que aparece cuando axios falla con network error, se auto-oculta al reconectar
- Envolver `App.jsx` en `<ErrorBoundary>` como wrapper global
- Registrar `NotFoundPage` en el router de `App.jsx` como ruta catch-all `*`

---

### UX-APP-02 — Command Palette ⌘K

**Prioridad:** 🔴 Alta  
**Esfuerzo estimado:** 2 días  
**Dependencias:** VISUAL-01 (ThemeContext)

**Contexto:** Ningún competidor omnichannel de nivel enterprise carece de command palette. respond.io, Linear, Notion lo tienen. Actualmente 0 referencias a keyboard navigation global en el frontend.

**Tareas:**
- Instalar `cmdk` (2KB) en `frontend/`
- Crear `frontend/src/components/ui/CommandPalette.jsx` — modal con `<Command>` de cmdk, input de búsqueda, grupos de comandos
- Grupos de comandos: **Navegar** (Inbox, Contactos, Reportes, Settings...), **Acciones** (Nueva conversación, Buscar contacto, Crear campaña), **Recientes** (últimas 5 vistas)
- Activar con `Ctrl+K` / `⌘K` — listener global en `App.jsx` con `useEffect`
- `Escape` cierra el palette
- Animación de entrada con Framer Motion: scale 0.95→1 + fade, backdrop blur
- Integrar en `Dashboard.jsx` — siempre disponible desde cualquier vista
- Icono de búsqueda en `Header.jsx` que también abre el palette al hacer clic

---

### UX-APP-03 — Páginas Públicas Rediseñadas

**Prioridad:** 🔴 Alta  
**Esfuerzo estimado:** 2-3 días  
**Dependencias:** VISUAL-02 completado

**Contexto:** Las 6 páginas públicas (`CaracteristicasPage`, `PreciosPage`, `BlogPage`, `ContactoPage`, `AcercaDePage`, `SeguridadPage`) tienen estilos diferentes al nuevo landing. El visitante experimenta una identidad fragmentada al navegar.

**Tareas:**
- Actualizar `PageLayout.jsx` para usar el nuevo navbar (con `ConnexLogo`, toggle tema, links) y footer del landing rediseñado
- `CaracteristicasPage.jsx` — reescribir con el nuevo estilo: hero de características, grid de features expandido (12+ cards), comparativa con competidores, CTA final
- `PreciosPage.jsx` — ver UX-APP-09 (Pricing Premium) — hacerlos en el mismo sprint
- `BlogPage.jsx` — grid de artículos con card (imagen, categoría, título, fecha, resumen, "Leer más"), sidebar con categorías
- `ContactoPage.jsx` — formulario de contacto con validación + mapa o dirección + links de redes sociales + tiempo de respuesta estimado
- `AcercaDePage.jsx` — historia del producto, valores, equipo (placeholders), línea de tiempo
- `SeguridadPage.jsx` — badges de seguridad, lista de medidas técnicas, FAQs de seguridad
- Todas las páginas: light mode como default, mismo navbar/footer, animate entry con Framer Motion

---

### UX-APP-04 — SEO + Open Graph + Meta Tags

**Prioridad:** 🔴 Alta  
**Esfuerzo estimado:** 1 día  
**Dependencias:** Ninguna

**Contexto:** La Landing no tiene meta tags, Open Graph ni Twitter Card. Google no puede indexar la descripción ni mostrar preview al compartir en redes.

**Tareas:**
- Instalar `react-helmet-async` en `frontend/`
- Envolver `App` en `<HelmetProvider>` en `index.jsx`
- Crear `frontend/src/hooks/useSEO.js` — hook que recibe `{ title, description, image, url }` y aplica Helmet
- Agregar meta tags en: `Landing.jsx`, `CaracteristicasPage.jsx`, `PreciosPage.jsx`, `BlogPage.jsx`, `AcercaDePage.jsx`
- Open Graph: `og:title`, `og:description`, `og:image` (1200×630px), `og:url`, `og:type`
- Twitter Card: `twitter:card`, `twitter:title`, `twitter:description`, `twitter:image`
- Schema.org JSON-LD en Landing: `Organization` con nombre, logo, descripción, contacto, redes sociales
- Crear `public/og-image.png` — imagen de 1200×630px con el logo y tagline para compartir en redes
- `<link rel="canonical">` en todas las páginas públicas
- Favicon: `<link rel="icon" href="/favicon.svg">` en `index.html`

---

### UX-APP-05 — Pipeline con Drag & Drop Real

**Prioridad:** 🟡 Media  
**Esfuerzo estimado:** 2 días  
**Dependencias:** VISUAL-04 (Framer Motion instalado)

**Contexto:** `Pipeline.jsx` tiene columnas kanban pero sin drag & drop. Los competidores (respond.io, trengo) permiten mover oportunidades entre etapas arrastrando.

**Tareas:**
- Instalar `@dnd-kit/core @dnd-kit/sortable @dnd-kit/utilities` en `frontend/`
- Refactorizar `Pipeline.jsx` para usar `DndContext` + `SortableContext` por columna
- Cards de oportunidad envueltas en `useSortable` — drag handle visible en hover
- Animación de drag: `motion.div` con `scale: 1.03` y `box-shadow` mientras se arrastra
- Drop zone highlight: columna destino se ilumina con `border-indigo-400 bg-indigo-900/10`
- Al soltar: llamar al endpoint existente `PATCH /api/pipeline/:id` para actualizar etapa
- Reorder dentro de la misma columna también disponible
- Estado optimista: mover la card inmediatamente, revertir si la API falla con toast de error

---

### UX-APP-06 — Notification Center

**Prioridad:** 🟡 Media  
**Esfuerzo estimado:** 2 días  
**Dependencias:** Ninguna (Socket.IO ya implementado)

**Contexto:** `NotificationsBell.jsx` existe pero solo muestra un contador. No hay panel de notificaciones con historial, categorías ni acciones.

**Tareas:**
- Refactorizar `NotificationsBell.jsx`: al hacer clic abre panel deslizable desde la derecha (Framer Motion `x: 0→320`)
- Categorías con tabs: **Todas** · **Menciones** · **Asignaciones** · **Sistema**
- Cada notificación: icono de categoría + texto + tiempo relativo + punto azul si no leída
- Acciones: marcar una como leída (clic), marcar todas como leídas (botón top-right), eliminar
- Badge en la campana: número de no leídas, desaparece al abrir el panel
- Conectar a Socket.IO: evento `notification:new` agrega al panel en tiempo real con animación (AutoAnimate)
- Persistir notificaciones en `localStorage` para sobrevivir recargas (máx 50 notificaciones)
- Link "Ver todo" → futura vista de notificaciones completa

---

### UX-APP-07 — Keyboard Shortcuts

**Prioridad:** 🟡 Media  
**Esfuerzo estimado:** 1 día  
**Dependencias:** UX-APP-02 (Command Palette)

**Contexto:** Power users (agentes que usan la app 8h/día) necesitan shortcuts para no levantar la mano del teclado. 0 shortcuts implementados actualmente.

**Tareas:**
- Crear `frontend/src/hooks/useKeyboardShortcut.js` — recibe `{ key, ctrl, meta, shift }` + callback, agrega/limpia listener
- Implementar shortcuts globales en `App.jsx`:
  - `Ctrl+K` → abrir Command Palette
  - `G I` → ir a Inbox (secuencia de 2 teclas, timeout 500ms)
  - `G C` → ir a Contactos
  - `G R` → ir a Reportes
  - `G S` → ir a Settings
  - `G P` → ir a Pipeline
- Shortcuts contextuales en `Inbox.jsx`:
  - `Ctrl+Enter` → enviar mensaje del chat activo
  - `Escape` → deseleccionar conversación activa
  - `J` / `K` → navegar entre conversaciones (arriba/abajo)
- Crear `frontend/src/components/ui/ShortcutsHelpModal.jsx` — modal con tabla de todos los shortcuts, abierto con `?` o desde el sidebar footer
- Agregar ícono `?` en el footer del sidebar que abre el modal de shortcuts

---

### UX-APP-08 — Inbox: Acciones en Masa

**Prioridad:** 🟡 Media  
**Esfuerzo estimado:** 2 días  
**Dependencias:** Ninguna

**Contexto:** Los agentes con alto volumen necesitan gestionar múltiples conversaciones a la vez. Actualmente solo se puede actuar en una conversación a la vez.

**Tareas:**
- Agregar checkbox en cada fila de conversación de `Inbox.jsx` — visible en hover o cuando hay selección activa
- Estado `selectedIds: Set<string>` en `Inbox.jsx`
- Checkbox "seleccionar todo" en el header de la lista
- Barra de acciones en masa (aparece con `AnimatePresence` cuando `selectedIds.size > 0`):
  - **Asignar** → dropdown de agentes disponibles
  - **Cambiar estado** → dropdown de estados existentes
  - **Etiquetar** → multiselect de tags
  - **Archivar** → confirmar con modal
  - **Exportar selección** → CSV de las conversaciones seleccionadas
- Conteo: "X conversaciones seleccionadas" con botón para deseleccionar todo
- Al ejecutar acción: estado optimista + spinner en la barra + toast de confirmación

---

### UX-APP-09 — Pricing Page Premium

**Prioridad:** 🟡 Media  
**Esfuerzo estimado:** 1-2 días  
**Dependencias:** UX-APP-03 (Páginas Públicas), VISUAL-02

**Contexto:** `PreciosPage.jsx` existe con `PURCHASES_ENABLED = false`. Cuando se active el pago, necesita ser una página de ventas convincente, no solo una lista de precios.

**Tareas:**
- Toggle mensual / anual en la parte superior — precio anual con badge "-20%"
- 3 cards de plan en grid: **Básico** $19/mes · **Profesional** $69/mes · **Business** $149/mes
- Card "Profesional" con badge "Más popular" y borde indigo destacado
- Tabla comparativa de features debajo de los planes (check/cross por feature)
- Sección "¿Preguntas sobre precios?" con FAQ de 5 preguntas (acordeón)
- Logos de métodos de pago: Stripe (tarjeta), Wompi (Colombia)
- Sección "Enterprise" al final: contactar ventas para planes personalizados
- Badge "Sin tarjeta de crédito para el trial"
- Cuando `PURCHASES_ENABLED = false`: mantener el diseño pero deshabilitar los botones de compra con el texto "Disponible próximamente"

---

### UX-APP-10 — Accesibilidad (a11y) Audit Completo

**Prioridad:** 🔵 Backlog  
**Esfuerzo estimado:** 3 días  
**Dependencias:** Ninguna (puede hacerse en paralelo)

**Contexto:** 22 de 53 componentes tienen `aria-*`/`role=` (conteo real verificado 2026-07-04 con grep recursivo — la estimación previa de 8/53 era incorrecta). Requerido para clientes enterprise y mercados regulados (sector salud, gobierno, banca).

**Tareas:**
- ~~Agregar `aria-label` a todos los botones que solo tienen ícono (sin texto visible): sidebar items, botones de cerrar modal, botones de acción en chat~~ — ✅ CERRADO 2026-07-04 (AUDIT-ALTO-08): agregados en `Inbox.jsx` (botón cerrar `DemoBanner`, botón cerrar alerta de escalamiento, botón "Enviar" del chat). Queda por revisar el resto de botones-ícono fuera de `Inbox.jsx` en una pasada de auditoría completa.
- ~~Implementar focus trap en modales: `Tab` y `Shift+Tab` ciclan dentro del modal, `Escape` cierra~~ — ✅ CERRADO 2026-07-04 (AUDIT-ALTO-08): hook `useFocusTrap` (`frontend/src/hooks/useFocusTrap.js`) aplicado a `ConfirmModal.jsx`, `CampaignForm.jsx` y `WorkflowBuilder.jsx`. Aísla diálogos anidados vía `closest('[role="dialog"]')` (el discard-`ConfirmModal` dentro de `WorkflowBuilder` no dispara el trap del padre).
- Agregar `<SkipToContent />` — link invisible que aparece al hacer Tab desde el inicio, salta al contenido principal
- ~~Verificar contraste de colores WCAG AA: indigo-400 sobre slate-800 debe pasar 4.5:1~~ — ✅ CERRADO 2026-07-04 (AUDIT-ALTO-08): footer copyright (`Landing.jsx`, `PageLayout.jsx`) y canales deshabilitados del sidebar (`Sidebar.jsx`) cambiados de `text-slate-600` (2.36:1 / 1.93:1, fallaban AA) a `text-slate-400` (6.97:1 / 5.71:1). Falta una pasada de contraste sobre el resto de la UI — esto solo cubrió los 2 casos reportados en el audit.
- `role="dialog"` + `aria-modal="true"` + `aria-labelledby` en todos los modales (`ConfirmModal.jsx`, paneles de canales)
- `role="alert"` en los toasts de error
- `aria-live="polite"` en el contador de conversaciones no leídas del sidebar
- Navegación completa con Tab en el sidebar — verificar que el orden sea lógico
- Instalar `eslint-plugin-jsx-a11y` como devDependency para detectar issues futuros automáticamente
- Documentar en `docs/ACCESSIBILITY.md` las decisiones tomadas y los patrones a seguir

---

### UX-APP-11 — Performance: Lazy Loading y Code Splitting

**Prioridad:** 🔵 Backlog  
**Esfuerzo estimado:** 1 día  
**Dependencias:** Ninguna

**Contexto:** Todas las vistas se cargan en el bundle inicial. Con 13+ vistas pesadas, el tiempo de primera carga es innecesariamente alto.

**Tareas:**
- Convertir cada vista del `Dashboard.jsx` switch/case a `React.lazy()`:
  - `Inbox`, `Contacts`, `Reports`, `Analytics`, `KnowledgeBase`, `Workflows`, `Pipeline`, `Campaigns`, `PQR`, `Settings`
- Envolver el `renderView()` con `<Suspense fallback={<Spinner size="lg" />}>`
- Instalar `rollup-plugin-visualizer` (devDependency) para analizar el bundle: `npm run build -- --report`
- Configurar chunks manuales en `vite.config.js` para separar: recharts, framer-motion, socket.io-client
- Imágenes con `loading="lazy"` en `Landing.jsx` y páginas públicas
- Preconnect hints en `index.html` para dominios de API y Socket.IO
- Meta: reducir JS inicial de ~600KB a <250KB gzip

---

### UX-APP-12 — Chat: Input Enriquecido

**Prioridad:** 🔵 Backlog  
**Esfuerzo estimado:** 3-4 días  
**Dependencias:** Ninguna

**Contexto:** El input del chat es texto plano. WhatsApp soporta negrita (`*texto*`), cursiva (`_texto_`) y tachado (`~texto~`). Los agentes los usan a mano sin UI.

**Tareas:**
- Instalar `emoji-picker-element` (Web Component, ~50KB) — sin dependencia de React pesada
- Agregar toolbar sobre el input: botones **B** / *I* / ~S~ para aplicar formato WhatsApp, botón 😊 para abrir emoji picker
- Contador de caracteres para WhatsApp (máx 4096) — se muestra en rojo cuando supera el límite
- Vista previa del formato: texto con `*negrita*` se previsualiza como **negrita** en un tooltip
- Adjuntos: botón de clip → input file oculto → preview de imagen antes de enviar (thumbnail + botón de cancelar)
- Responder a mensaje específico: al hacer clic en "Responder" en un mensaje, aparece un bloque de cita encima del input
- Menciones de agente con `@nombre` — lista desplegable de agentes del equipo
- Draft persistente: guardar el borrador del input en `sessionStorage` por `conversationId`

---

### UX-APP-13 — Dashboard Home: Vista de KPIs del Día

**Prioridad:** 🔵 Backlog  
**Esfuerzo estimado:** 3 días  
**Dependencias:** Ninguna (usa endpoints de analytics existentes)

**Contexto:** Al hacer login, el usuario aterriza en Inbox. No hay una vista "home" con resumen ejecutivo del día. respond.io y HubSpot tienen dashboards de KPIs al inicio.

**Tareas:**
- Crear `frontend/src/components/DashboardHome.jsx` — vista home del dashboard (distinto de `Dashboard.jsx` que es el shell)
- Agregar `case 'home':` en el switch de `Dashboard.jsx`, con `DashboardHome` como default si no hay `currentView`
- Agregar ítem "Inicio" al principio del sidebar con ícono `Home` de lucide-react
- **Sección 1 — KPIs del día** (4 cards en grid): conversaciones activas ahora, tiempo promedio de primera respuesta, conversaciones resueltas hoy, satisfacción promedio (CSAT)
- **Sección 2 — Mi actividad** (para el agente logueado): mis conversaciones asignadas, pendientes por responder, menciones sin leer
- **Sección 3 — Alertas** (condicional): conversaciones con SLA vencido (badge rojo), canales desconectados, errores de webhook
- **Sección 4 — Actividad reciente del equipo**: últimas 10 acciones (conversación resuelta, agente conectado, campaña enviada) en formato timeline
- Datos de KPIs desde `GET /api/analytics/summary` (endpoint existente) con refresco automático cada 60s

---

### UX-APP-14 — Dark/Light Mode en el Dashboard Completo

**Prioridad:** 🔵 Backlog  
**Esfuerzo estimado:** 4-5 días  
**Dependencias:** VISUAL-01 (ThemeContext), VISUAL-04

**Contexto:** VISUAL-01 crea el ThemeContext y aplica el toggle. Este sprint extiende la lógica a todos los componentes del dashboard con las variantes `dark:` de Tailwind.

**Tareas:**
- Auditar todos los componentes del dashboard y reemplazar clases `bg-slate-900`, `bg-slate-800` etc. por pares `bg-white dark:bg-slate-900`, `bg-slate-50 dark:bg-slate-800`
- Prioridad de archivos: `Sidebar.jsx`, `Header.jsx`, `Inbox.jsx`, `Contacts.jsx`, `Settings.jsx`, `Dashboard.jsx`
- `index.css`: mover las custom CSS que usen colores hardcoded a CSS variables `--bg-base`, `--surface`, etc.
- Verificar que todos los modales (`ConfirmModal.jsx`) y paneles sean correctos en ambos modos
- Toast, Spinner y componentes `ui/` deben respetar el tema
- Test visual: abrir cada vista en light mode y dark mode, capturar screenshot para revisión
- Documentar los tokens de color en `docs/UX_SPEC_VISUAL_IDENTITY.md` sección 3.4 (ya documentada)

---

### UX-APP-15 — Onboarding Rediseñado

**Prioridad:** 🟡 Media  
**Esfuerzo estimado:** 2-3 días  
**Dependencias:** VISUAL-01 (logo nuevo)

**Contexto:** `OnboardingWizard.jsx` existe con 3 pasos básicos. respond.io tiene uno de los mejores onboardings del mercado: visual, guiado, con progress bar y checks animados.

**Tareas:**
- Rediseñar `OnboardingWizard.jsx`: progress bar con steps numerados en la parte superior, barra de progreso porcentual
- Cada paso con animación de entrada Framer Motion (slide desde la derecha, salida hacia la izquierda)
- **Paso 0 — Bienvenida**: "Bienvenido a CONNEX, [nombre]" con el logo animado, estimación de tiempo ("5 minutos")
- **Paso 1 — Conecta tu primer canal**: cards de canales disponibles con estado (WhatsApp, Telegram, etc.), botón de conectar por canal
- **Paso 2 — Invita a tu equipo**: input de email + rol, lista de invitaciones pendientes
- **Paso 3 — Configura respuestas rápidas**: ejemplos pre-cargados que el usuario puede aceptar o editar
- **Paso 4 — Todo listo**: animación de confetti (canvas, sin librería), checklist de lo completado, botón "Ir al Inbox"
- Check animado (✓ verde con spring) al completar cada paso
- Botón "Hacer más tarde" en cada paso que omite ese paso específico
- Guardar progreso en backend: endpoint existente de onboarding

---

### UX-APP-16 — PWA: Instalable en Móvil y Desktop

**Prioridad:** 🔵 Backlog  
**Esfuerzo estimado:** 2-3 días  
**Dependencias:** UX-APP-04 (favicon SVG)

**Contexto:** Los agentes móviles usan la app desde el browser. Una PWA les permite instalarla como app nativa con ícono en pantalla de inicio, notificaciones push y acceso offline parcial.

**Tareas:**
- Crear `public/manifest.json`: name, short_name "CONNEX", icons (192×192 y 512×512 del favicon), theme_color `#6366f1`, background_color, display "standalone"
- Crear `public/sw.js` — service worker básico: cache de assets estáticos (shell), network-first para API calls
- Registrar service worker en `frontend/src/index.jsx`
- Agregar `<link rel="manifest">` en `index.html`
- Crear íconos PWA: `public/icon-192.png` y `public/icon-512.png` (del logo ConnexLogo en cuadrado indigo)
- Banner de instalación: cuando el browser emite `beforeinstallprompt`, mostrar un banner sutil en el Header con "Instalar CONNEX →"
- Notificaciones push: las notificaciones del Notification Center (UX-APP-06) también se emiten como push notification cuando la app está en background
- Offline page: si no hay conexión y el SW no tiene cache, mostrar `/offline.html` con el logo y "Reconectando..."

---

### UX-APP-17 — Global Search Avanzado

**Prioridad:** 🟡 Media  
**Esfuerzo estimado:** 2 días  
**Dependencias:** UX-APP-02 (Command Palette como punto de entrada)

**Contexto:** `searchController.js` existe con Meilisearch integrado (`GET /api/search?q=&index=`). La búsqueda avanzada no está expuesta en la UI.

**Tareas:**
- En el Command Palette (UX-APP-02), cuando el usuario escribe texto, disparar `GET /api/search?q=term&index=all` con debounce 300ms
- Mostrar resultados agrupados por tipo: **Conversaciones** · **Contactos** · **Campañas** · **Knowledge Base**
- Cada resultado con ícono de tipo, snippet de texto con el término resaltado, metadata (fecha, canal)
- Clic en resultado navega a la entidad correspondiente y cierra el palette
- Crear `frontend/src/components/search/SearchResultItem.jsx` — componente reutilizable
- Historial de búsquedas recientes en `localStorage` (últimas 10 búsquedas)
- Filtros rápidos en el palette: `#conversación`, `#contacto`, `#campaña` para limitar la búsqueda por tipo
- Soporte para búsqueda sin Meilisearch: fallback a endpoints de listado con filtro `q=` cuando `MEILISEARCH_URL` no está configurado

---

### UX-APP-18 — Inbox: Filtros Avanzados

**Prioridad:** 🟡 Media  
**Esfuerzo estimado:** 2 días  
**Dependencias:** Ninguna

**Contexto:** El Inbox tiene tabs básicos (Todos, Abiertos, Cerrados) pero sin filtros por canal, agente, etiqueta o fecha. Los equipos grandes necesitan filtrar por agente asignado y canal.

**Tareas:**
- Agregar botón "Filtros" en el header de la lista de conversaciones → abre panel lateral de filtros
- Panel de filtros con: **Canal** (multiselect: WhatsApp, Telegram, etc.), **Agente** (dropdown de agentes del equipo), **Etiquetas** (multiselect de tags), **Fecha** (rango: hoy, ayer, última semana, rango custom), **Prioridad** (si existe), **Estado** (abierto, cerrado, pendiente)
- Chips de filtros activos sobre la lista — cada chip tiene "×" para eliminarlo individualmente
- Botón "Limpiar filtros" cuando hay filtros activos
- Los filtros se envían como query params al endpoint existente `GET /api/chat/conversations`
- Persistir filtros en `sessionStorage` para sobrevivir navegación entre vistas
- Contador "Mostrando X de Y conversaciones" cuando hay filtros activos

---

### UX-APP-19 — Analytics: Visualizaciones Enriquecidas

**Prioridad:** 🔵 Backlog  
**Esfuerzo estimado:** 2 días  
**Dependencias:** Ninguna (recharts ya instalado)

**Contexto:** `Analytics.jsx` y `Reports.jsx` usan recharts pero con configuración básica. Los competidores muestran heatmaps de horarios, funnels de conversión y comparativas temporales.

**Tareas:**
- Heatmap de horarios: cuadrícula 7×24 (días × horas) coloreada por volumen de mensajes — identifica picos de demanda
- Gráfico de tiempo de primera respuesta: área chart con percentiles P50/P90/P95 — identifica cuellos de botella
- Funnel de conversación: barra horizontal mostrando % que pasa de "abierta" → "en progreso" → "resuelta" → "satisfacción enviada"
- Comparativa de agentes: bar chart horizontal con tiempo de respuesta promedio por agente
- Selector de período mejorado: botones predefinidos (Hoy, Ayer, 7d, 30d, 90d) + rango custom con date picker
- Exportar gráfico como imagen PNG (botón en cada chart: `<canvas>.toBlob()`)
- Skeleton de gráfico mientras carga: rectángulo animado con `animate-pulse` mismo tamaño que el chart
- Tooltips personalizados en recharts con el estilo visual de CONNEX (slate/indigo)

---

### UX-APP-20 — Contact 360°: Panel CRM Completo

**Prioridad:** 🟡 Media  
**Esfuerzo estimado:** 3 días  
**Dependencias:** Ninguna (spec ya existe en `docs/UX_SPEC_INBOX_CRM_PANEL.md`)

**Contexto:** `ContactContextPanel.jsx` existe pero el spec `UX_SPEC_INBOX_CRM_PANEL.md` (2026-06-24) está aprobado y pendiente de implementación completa. Este sprint lo implementa.

**Tareas:** Ver spec completo en `docs/UX_SPEC_INBOX_CRM_PANEL.md`. Resumen:
- Panel lateral derecho de 320px en el Inbox con información completa del contacto
- Secciones: Datos del contacto, Canales activos, Historial de conversaciones, Notas internas, Métricas (tiempo total, satisfacción, primera conversación)
- Campos custom del CRM editables inline
- Timeline de actividad del contacto en orden cronológico inverso
- Conectado a `GET /api/contacts/:id` y endpoints de CRM existentes

---

### UX-APP-21 — Campaigns: Message Builder Visual

**Prioridad:** 🟡 Media  
**Esfuerzo estimado:** 3 días  
**Dependencias:** UX-APP-12 (Input Enriquecido, opcional)

**Contexto:** `CampaignForm.jsx` tiene un textarea para el mensaje. Sin preview del mensaje tal como lo vería el cliente en WhatsApp.

**Tareas:**
- Rediseñar `CampaignForm.jsx`: layout de 2 columnas — editor a la izquierda, preview a la derecha
- Preview en tiempo real: burbuja de WhatsApp con el fondo verde característico, muestra el texto formateado, variables reemplazadas con valores de ejemplo `{{nombre}} → Juan`
- Editor de variables: detecta `{{variable}}` en el texto y muestra chips editables debajo del textarea con label y valor de ejemplo
- Contador de mensajes SMS/WhatsApp: si el mensaje supera 1024 caracteres, avisa que puede dividirse
- Template picker: galería de plantillas aprobadas (si existen) con botón "Usar este template"
- Preview de dispositivo: frame de teléfono alrededor del preview de WhatsApp
- Validación en tiempo real: resaltar variables no definidas en rojo

---

### UX-APP-22 — Settings: Navegación Jerárquica

**Prioridad:** 🟡 Media  
**Esfuerzo estimado:** 1-2 días  
**Dependencias:** Ninguna (spec ya existe en `docs/UX_SPEC_SETTINGS_CATEGORIES.md`)

**Contexto:** Spec `UX_SPEC_SETTINGS_CATEGORIES.md` (2026-06-24) aprobado y pendiente. 10 tabs planos → sidebar vertical con grupos colapsables.

**Tareas:** Ver spec completo en `docs/UX_SPEC_SETTINGS_CATEGORIES.md`. Resumen:
- Reemplazar tabs horizontales de `Settings.jsx` por sidebar vertical con 4 grupos colapsables
- Grupos: **Mi cuenta** (General, Seguridad, Notificaciones), **Equipo** (Miembros, Roles, Horario), **Canales** (WhatsApp, Telegram, Instagram, Facebook, Email), **Plataforma** (IA, Automatizaciones, API, Billing)
- Animación de colapso/expansión con Framer Motion
- URL que refleja la sección activa para deep linking

---

### UX-APP-23 — Reports: Export PDF y Excel

**Prioridad:** 🔵 Backlog  
**Esfuerzo estimado:** 2 días  
**Dependencias:** UX-APP-19 (Analytics enriquecido, recomendado)

**Contexto:** Existe `GET /api/chat/conversations/export` para CSV. Los gerentes necesitan reportes en PDF para presentaciones y Excel para análisis.

**Tareas:**
- Instalar `jspdf` + `html2canvas` para exportar a PDF
- Instalar `xlsx` (SheetJS) para exportar a Excel
- Botón "Exportar" en `Reports.jsx` → dropdown: CSV (ya existe), Excel (nuevo), PDF (nuevo)
- PDF: captura el gráfico + tabla de datos en un PDF con el logo de CONNEX en el header, fecha del reporte, período seleccionado
- Excel: hoja 1 "Resumen" con los KPIs, hoja 2 "Detalle" con la tabla completa
- Nombre del archivo: `connex-reporte-YYYY-MM-DD.pdf` / `.xlsx`
- Estado de carga durante la generación: botón con spinner, no bloquea la UI

---

### UX-APP-24 — Real-time Presence Indicators

**Prioridad:** 🔵 Backlog  
**Esfuerzo estimado:** 1-2 días  
**Dependencias:** Ninguna (Socket.IO ya implementado con rooms por tenant)

**Contexto:** Los agentes no saben quién más está en línea ni qué conversación están viendo. Esto causa que dos agentes respondan la misma conversación.

**Tareas:**
- Emitir evento `agent:presence` via Socket.IO cuando el agente abre una conversación, con `{ agentId, conversationId }`
- En el sidebar: lista de agentes activos ahora con punto verde (online) o gris (offline)
- En cada conversación de la lista del Inbox: si otro agente la está viendo, mostrar su avatar superpuesto en miniatura
- Banner de advertencia al abrir una conversación que otro agente está respondiendo: "⚠️ Ana también está viendo esta conversación"
- Limpieza: si el agente no emite `heartbeat` en 30s, se marca como offline
- El estado de presencia usa los rooms de Socket.IO existentes `tenant:{id}:conversation:{id}`

---

### UX-APP-25 — Tenant Switcher Mejorado

**Prioridad:** 🔵 Backlog  
**Esfuerzo estimado:** 1 día  
**Dependencias:** Ninguna

**Contexto:** `TenantSwitcher.jsx` existe pero con UI mínima. En cuentas multi-tenant, el cambio de empresa debe ser rápido y visual.

**Tareas:**
- Rediseñar `TenantSwitcher.jsx`: dropdown con avatar/inicial del tenant, nombre de empresa, plan activo
- Cada opción en el dropdown: avatar (inicial en color generado por hash del nombre) + nombre + badge del plan
- Animación de apertura con Framer Motion (scale 0.95→1)
- Buscador dentro del dropdown si hay más de 5 tenants
- Tenant activo con checkmark ✓ y fondo indigo suave
- Shortcut para abrir: `G T` (como en las keyboard shortcuts)
- Feedback al cambiar: toast "Cambiando a [Empresa]..." mientras carga + spinner en el logo

---

### UX-APP-26 — Quick Replies con Preview

**Prioridad:** 🔵 Backlog  
**Esfuerzo estimado:** 1 día  
**Dependencias:** UX-APP-12 (Input Enriquecido, recomendado)

**Contexto:** Las respuestas rápidas existen en el backend pero la UI para usarlas en el chat es básica. No hay preview antes de insertar.

**Tareas:**
- Al escribir `/` en el input del chat, mostrar panel flotante con lista de respuestas rápidas disponibles
- Filtrado en tiempo real: `/hola` filtra las que contienen "hola"
- Cada ítem: atajo `/hola` + preview del texto (primeras 80 chars) + categoría
- Navegación con flechas ↑↓ + Enter para seleccionar, Escape para cerrar
- Preview al hacer hover: tooltip con el mensaje completo
- Al seleccionar: inserta el texto en el input con las variables `{{nombre}}` destacadas para editar
- Crear desde el panel: botón "Nueva respuesta rápida" al final de la lista → abre modal de creación

---

### UX-APP-27 — Knowledge Base UI Mejorada

**Prioridad:** 🔵 Backlog  
**Esfuerzo estimado:** 2 días  
**Dependencias:** Ninguna

**Contexto:** `KnowledgeBase.jsx` existe con CRUD básico. La UI podría ser mucho más rica: búsqueda semántica visible, categorías, vista de artículo con formato.

**Tareas:**
- Barra de búsqueda prominente en el top de `KnowledgeBase.jsx` con búsqueda semántica en tiempo real via `GET /api/knowledge-base?search=`
- Vista de árbol de categorías en sidebar izquierdo — agrupar artículos por categoría/tag
- Vista de artículo completo al hacer clic — renderizar markdown si el contenido lo usa
- Editor mejorado: textarea con preview de markdown lado a lado al crear/editar
- Estadísticas por artículo: veces usado en respuesta sugerida, último acceso
- Botón "Usar en respuesta" desde el panel de Knowledge Base dentro del Inbox

---

### UX-APP-28 — Workflow Builder Visual Upgrade

**Prioridad:** 🔵 Backlog  
**Esfuerzo estimado:** 2 días  
**Dependencias:** VISUAL-04 (Framer Motion), spec en `docs/UX_SPEC_WORKFLOW_BUILDER.md`

**Contexto:** Spec `UX_SPEC_WORKFLOW_BUILDER.md` existe y está aprobado. `WorkflowBuilder.jsx` tiene implementación parcial. Este sprint completa el builder según el spec.

**Tareas:** Ver spec completo en `docs/UX_SPEC_WORKFLOW_BUILDER.md`. Mejoras adicionales:
- Animación de entrada de los cards TRIGGER → ACCIÓN con Framer Motion stagger
- Visualización de workflows activos con badge "✓ Activo" en verde
- Test de workflow: botón "Probar ahora" que ejecuta el workflow con datos de ejemplo y muestra el resultado

---

### UX-APP-29 — Status Page Pública

**Prioridad:** 🔵 Backlog  
**Esfuerzo estimado:** 1 día  
**Dependencias:** Ninguna

**Contexto:** Las empresas enterprise exigen una página de estado del servicio. respond.io, HubSpot y trengo tienen `status.dominio.com`.

**Tareas:**
- Crear `frontend/src/components/pages/StatusPage.jsx` — ruta pública `/status`
- Consumir `GET /api/health` para mostrar el estado actual del backend
- Indicadores de estado: **API** · **Base de datos** · **WhatsApp webhook** · **Telegram webhook** · **Email**
- Cada indicador: semáforo verde/amarillo/rojo + tiempo de respuesta en ms
- Historial de incidentes (últimos 30 días) — lista simple con fecha, descripción e impacto
- Uptime porcentual de los últimos 90 días — barra de disponibilidad
- Sin autenticación — página completamente pública

---

### UX-APP-30 — Multi-idioma (i18n) — Inglés

**Prioridad:** 🔵 Backlog  
**Esfuerzo estimado:** 4-5 días  
**Dependencias:** Ninguna (infraestructura base)

**Contexto:** `SettingsContext.jsx` ya tiene un sistema de `t()` para traducción. La app ya tiene textos en inglés y español mezclados. Este sprint formaliza el sistema para soportar inglés completo.

**Tareas:**
- Instalar `i18next` + `react-i18next` en `frontend/`
- Crear `frontend/src/locales/es.json` — todos los textos en español
- Crear `frontend/src/locales/en.json` — traducción al inglés de todos los textos
- Reemplazar strings hardcoded en todos los componentes por `t('key')`
- Selector de idioma en `Settings.jsx` → sección General → dropdown ES/EN
- Persistir idioma en `localStorage('connex_lang')`
- Detectar idioma del browser en primer uso como default
- La Landing también soporta ambos idiomas con selector en el navbar

---

## Revisión Humana Pendiente — Infraestructura de Deploy (Vercel, Fly.io, Azure SQL)

> **Estado:** en pausa, a propósito. No tocar código ni docs de deploy hasta que el propietario del negocio decida.
> **Agregado:** 2026-07-02.

### Contexto del problema

Hay 4 documentos describiendo infraestructuras de deploy distintas sin que ninguno esté marcado como obsoleto:

- `docs/DEPLOYMENT.md` §2-3 — Railway o VPS+Docker Compose, ambos con SQL Server obligatorio.
- `.github/workflows/deploy-staging.yml` — VPS vía SSH + GHCR + `docker compose`. No es Railway ni Fly.io.
- El plan Fly.io + Vercel (movido íntegro a esta sección más abajo, ver "Plan de deploy Fly.io + Vercel") — sin SQL Server (fallback en memoria).
- `docs/DEPLOY_CHECKLIST.md` (actualizado 2026-07-01) — vuelve a asumir SQL Server + Docker Compose, no menciona Fly.io ni Vercel.

Contradicción adicional detectada: el paso **DEPLOY-04** (ver "Plan de deploy Fly.io + Vercel" más abajo en esta misma sección) decía originalmente que `deploy-staging.yml` "ya está configurado" para el plan Fly.io+Vercel, pero ese workflow en realidad despliega por SSH a un VPS con `docker compose` — la infraestructura vieja que este plan reemplaza, no Fly.io/Vercel. Ya se corrigió la nota de DEPLOY-04 abajo para reflejar esto.

### El problema de fondo (no es solo documentación)

El plan Fly.io+Vercel usa fallback en memoria: los datos (cuentas, conversaciones, feedback de testers) se pierden en cada reinicio del contenedor. Para una fase de pruebas abierta de varios días con testers externos, eso puede borrar el feedback antes de poder revisarlo.

### Opciones evaluadas (sin decidir todavía)

1. **Mantener Fly.io + Vercel + memoria** — $0, cero esfuerzo extra, pero se pierde el estado entre reinicios.
2. **Fly.io + Vercel + Azure SQL free tier** — $0, T-SQL real compatible con el driver `mssql` actual, sin tocar código del backend. Resuelve la pérdida de datos sin abrir una migración.
3. **Migrar a Supabase/Postgres** — NO recomendado para esta fase. Contradice la decisión de arquitectura ya tomada ("Base de datos: SQL Server con fallback en memoria", ver `.claude/rules/roadmap-features-connex.instructions.md`). Requeriría reescribir queries T-SQL → Postgres en todos los services. Es un proyecto de arquitectura aparte, no un ajuste de deploy.

### Pendiente de decisión humana

- [ ] Confirmar si el free tier de Fly.io sigue sin pedir tarjeta (las políticas cambian; verificar en fly.io antes de usarlo).
- [ ] Decidir si la fase de pruebas necesita persistencia real (Azure SQL) o si alcanza con fallback en memoria para sesiones cortas.
- [ ] Decidir si Supabase/Postgres se evalúa a futuro como cambio de arquitectura para producción (cuando haya presupuesto/clientes), no como parte de esta fase.
- [ ] Una vez decidido, consolidar `DEPLOYMENT.md`, `DEPLOY_CHECKLIST.md`, `deploy-staging.yml` y esta sección de `PENDING.md` en una sola fuente de verdad, marcando lo obsoleto explícitamente.

### Plan de deploy Fly.io + Vercel (movido aquí desde "Deploy Pre-Producción", en pausa)

> **Objetivo original:** Tener la app accesible públicamente para pruebas con testers usando el fallback en memoria (sin SQL Server).
> **Costo:** $0/mes. Sin base de datos persistente — los datos se reinician con el servidor.
> **Agente responsable:** `devops--connex`
> **No ejecutar** hasta resolver el checklist de decisiones de arriba (persistencia de datos durante pruebas).

#### DEPLOY-01 — Setup Vercel (frontend) — una sola vez

- [ ] Crear cuenta en [vercel.com](https://vercel.com) con la cuenta de GitHub
- [ ] Nuevo proyecto → importar repo `CONNEX` desde GitHub
- [ ] Configurar root directory: `frontend/`
- [ ] Framework preset: **Vite** (Vercel lo detecta automáticamente)
- [ ] Agregar variable de entorno: `VITE_API_URL` = `https://<nombre-app>.fly.dev` (se obtiene en DEPLOY-02)
- [ ] Deploy → Vercel genera URL pública tipo `connex-abc123.vercel.app`
- [ ] Desde ese momento: cada `git push` a `main` redespliega el frontend automáticamente

#### DEPLOY-02 — Setup Fly.io (backend) — una sola vez

**Prerequisitos (instalar una vez en la máquina local):**
```
# Windows PowerShell
iwr https://fly.io/install.ps1 -useb | iex
```

**Pasos:**
- [ ] Crear cuenta en [fly.io](https://fly.io) (gratis, no pide tarjeta para el free tier — verificar vigencia, ver checklist arriba)
- [ ] `flyctl auth login` — abre el navegador para autenticar
- [ ] `cd backend && flyctl launch` — detecta Node.js automáticamente, genera `fly.toml`
  - App name: elegir (ej. `connex-backend`)
  - Region: `iad` (Virginia, USA) o `gru` (São Paulo) — el más cercano
  - No configurar PostgreSQL cuando pregunte (usamos fallback en memoria)
- [ ] Configurar los secrets (variables de entorno) con el comando:
  ```
  flyctl secrets set NODE_ENV=production JWT_SECRET=<openssl rand -hex 32>
  ```
- [ ] Ver lista completa de variables mínimas en **DEPLOY-03** abajo
- [ ] `flyctl deploy` — primer deploy (~3-4 min)
- [ ] `flyctl status` — verificar que la app está `running`
- [ ] Copiar la URL pública (`https://connex-backend.fly.dev`) y usarla en DEPLOY-01 como `VITE_API_URL`

#### DEPLOY-03 — Variables de entorno mínimas en Fly.io

Configurar con `flyctl secrets set NOMBRE=valor` o desde el dashboard de Fly.io → Secrets:

| Variable | Descripción | Valor de ejemplo |
|----------|-------------|-----------------|
| `NODE_ENV` | Modo producción | `production` |
| `JWT_SECRET` | Clave de firma JWT — generar aleatoria | `openssl rand -hex 32` |
| `CORS_ORIGIN` | URL del frontend en Vercel | `https://connex-abc123.vercel.app` |
| `SEED_ADMIN_EMAIL` | Email del usuario admin | `admin@connex.io` |
| `SEED_ADMIN_PASSWORD` | Password del usuario admin | `AdminConnex2025++` |
| `SEED_SUBADMIN_EMAIL` | — | `subadmin@connex.io` |
| `SEED_SUBADMIN_PASSWORD` | — | `SubAdminConnex2025++` |
| `SEED_BACKUP_EMAIL` | — | `backup.admin@connex.io` |
| `SEED_BACKUP_PASSWORD` | — | `BackupAdminConnex2025++` |
| `SEED_TESTER1_EMAIL` | — | `tester1@connex.io` |
| `SEED_TESTER1_PASSWORD` | — | `Tester1Connex2025++` |
| `SEED_TESTER2_EMAIL` | — | `tester2@connex.io` |
| `SEED_TESTER2_PASSWORD` | — | `Tester2Connex2025++` |
| `SEED_DEMO_EMAIL` | — | `demo@connex.io` |
| `SEED_DEMO_PASSWORD` | — | `DemoConnex2025++` |
| `SEED_TESTUSER_EMAIL` | — | `test.user@connex.io` |
| `SEED_TESTUSER_PASSWORD` | — | `TestUserConnex2025++` |

> **Sin SQL Server:** no configurar `MSSQL_*`. El backend arranca en modo fallback en memoria automáticamente.
> **Verificar nombres exactos** de las variables SEED en `backend/.env.example` antes de configurarlas.

#### DEPLOY-04 — Deploy automático con GitHub Actions (opcional pero recomendado)

Permite que cada `git push` redeploy tanto el frontend como el backend automáticamente:

- [ ] Obtener token de Fly.io: `flyctl tokens create deploy` → copiar el token
- [ ] En GitHub: Settings → Secrets and variables → Actions → New repository secret
  - `FLY_API_TOKEN` = token de Fly.io
  - `VERCEL_TOKEN` = token de Vercel (Settings → Tokens en vercel.com)
  - `VERCEL_ORG_ID` y `VERCEL_PROJECT_ID` (se obtienen con `vercel link` en la carpeta `frontend/`)
- [ ] **Corregir antes de usar:** `.github/workflows/deploy-staging.yml` actualmente despliega por SSH a un VPS con `docker compose` (infraestructura vieja), NO a Fly.io/Vercel. Hay que reescribirlo o crear un workflow nuevo.

#### DEPLOY-05 — Verificación post-deploy

Después de que ambos estén arriba, verificar en orden:

- [ ] `https://connex-backend.fly.dev/api/health` → debe devolver `{ "status": "ok" }`
- [ ] Abrir `https://connex-abc123.vercel.app` → debe cargar el Landing
- [ ] Login con `admin@connex.io` / `AdminConnex2025++` → debe entrar al dashboard
- [ ] Inbox carga sin errores en consola
- [ ] Socket.IO conecta (ícono de estado en el dashboard)
- [ ] Compartir URL con los testers y confirmar que pueden loguear
