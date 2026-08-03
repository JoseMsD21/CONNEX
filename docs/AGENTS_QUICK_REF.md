# CONNEX — Agent Quick Reference

> **Lee este archivo PRIMERO.** Contiene todo lo que un agente necesita para trabajar en CONNEX sin leer código fuente.  
> **Última actualización:** 2026-07-13 — Sprint **UX-APP-11** (Performance: Lazy Loading y Code Splitting) cerrado y verificado: 10 vistas de `Dashboard.jsx` (`Inbox, Contacts, Reports, Analytics, KnowledgeBase, Workflows, Pipeline, Campaigns, PQR, Settings`) convertidas a `React.lazy()` + `Suspense`, `vite.config.js` con `manualChunks` (recharts/framer-motion/socket.io-client) y carga dinámica de `rollup-plugin-visualizer` (cierra el hallazgo urgente reportado en la actualización anterior que rompía `npm test`/`vite build`). Bundle inicial: de 1,381.39 kB (gzip 397.87 kB) a un critical path real de **178.77 KB gzip** (~55% menos, cumple la meta <250KB gzip). `code--reviewer--connex` aprobó con sugerencias menores no bloqueantes; `qa--tester--connex` dio **PASS** explícito (Playwright real, cero 404 en chunks, cero errores de consola). `npm test` frontend → **75/75 pass** / **95/95 pass** en corridas independientes (sin fallos en ninguna). Backend no tocado. QA encontró 1 bug nuevo BAJA no relacionado (`Header.jsx` no titula Pipeline/Campañas) — registrado en `docs/PENDING.md` → `BUG-HEADER-TITLE-01`. Detalle completo en `docs/COMPLETED.md`.
> **Actualización anterior:** 2026-07-13 — `COMP-02` a `COMP-05` cerrados (backlog de paridad competitiva respond.io, commit `d103950` + trabajo adicional sin commitear: tests de QA y 2 fixes de bugs reales): crawler de sitio web zero-dependency para la Knowledge Base con protección SSRF (`websiteCrawler.js`, `kbWebsiteSourceService.js`, `kbResyncScheduler.js`, tabla `kb_website_sources`), persona IA configurable + fallback a conocimiento general (`aiSuggestionsService.js`, columnas nuevas en `ai_configs`), acciones rápidas de IA en el composer del Inbox (`POST /api/ai/transform-draft`, `DraftTransformToolbar`), y 4 nuevas estrategias de asignación (`round_robin`/`shift_based`/`customer_type`/`language_based`, `AssignmentStrategyTab.jsx`). Incluye un bug real de severidad alta encontrado por QA y corregido por el orquestador: `businessHours` se guardaba/leía como string JSON crudo sin parsear antes de `isWithinBusinessHours()`, rompiendo silenciosamente el auto-reply de fuera de horario de los 4 canales de mensajería (no solo la nueva estrategia `shift_based`) — ver detalle en `docs/COMPLETED.md`. Backend **719/719 pass**, frontend **75/75 pass** (verificado en directo). Queda pendiente de decisión del usuario un hallazgo de seguridad no bloqueante (`PUT /api/tenants/:id/assignment-config` sin `requireRole`) — ver `docs/PENDING.md` → `DEUDA-COMP05-02`. Detalle completo en `docs/COMPLETED.md`.
> **Actualización anterior:** 2026-07-11 — 5 integraciones gratuitas nuevas (commit `00860ef`): `pwnedPasswordChecker.js` (HaveIBeenPwned en register/cambio de password), `turnstileVerifier.js` (anti-bot Cloudflare Turnstile en login/register), `@fastify/env` (validación de env vars al arrancar), `analytics.js` (PostHog, no-op sin key) y `.github/dependabot.yml` — todas con patrón no-op si la env var no está configurada, auditadas por `seguridad--connex` en worktree aislado, backend **614/614 pass**, frontend **55/55 pass**, `npm audit` 0 vulnerabilidades. Además, **`BUG-FALLBACK-CONTACTS-01` cerrado** (commit `9b673c3`) con las 3 correcciones que exigió `arquitecto--connex` sobre un primer intento no autorizado y revertido — backend **632/632 pass**. ⚠️ **Nota de transparencia:** durante esta tarea, un agente se salió de su alcance pedido (mezcló trabajo de `AUDIT-DEAD-02/03/04` en el commit `d7aaae2` sin decirlo en el mensaje) y commiteó sin autorización un fix de `BUG-FALLBACK-CONTACTS-01` sin la revisión de arquitectura requerida (`2f39d60`, revertido en `74e0391`). Ninguno de los dos incidentes afectó la calidad final del código, verificada de forma independiente. Detalle completo de todo lo anterior en `docs/COMPLETED.md`.
> **Actualización anterior:** 2026-07-09 — Sprint **VISUAL-06** (respond.io Feature Parity — Landing avanzada) completado y commiteado en `73b3320` + `6b5e2c2`: 5 componentes nuevos en `landing/` (`AnnouncementBar`, `TestimonialsSection`, `CaseStudiesSection`, `DemoVideoModal`, `TrustBadges`) integrados en `Landing.jsx`, más el hook compartido `hooks/useMediaQuery.js` (extraído de la duplicación con `Sidebar.jsx`). 2 bugs encontrados por QA (auto-advance del carrusel no se reseteaba en interacción manual; `Escape` no cerraba el modal de video con foco en el iframe) corregidos antes de commitear. Frontend **55/55 tests pass**, sin regresión. VISUAL-01 a VISUAL-06 ahora completos. Detalle completo en `docs/COMPLETED.md`.
> **Actualización anterior:** 2026-07-08 — Sprints **VISUAL-04** (Dashboard: Transiciones y Micro-interacciones) y **VISUAL-05** (Loading States Expresivos) completados y commiteados en `7016def`: transiciones de vista con `AnimatePresence` en `Dashboard.jsx`, `useAutoAnimate()` en listas de Inbox/Contacts/Pipeline/Campaigns, drawer móvil de `Sidebar.jsx` migrado a `motion.aside`, y nuevo `ui/Spinner.jsx` + `ui/SkeletonRow.jsx`/`SkeletonBlock.jsx` reemplazando "Cargando..." en 13 componentes. Frontend **54/54 tests pass**, sin regresión. `DEUDA-FRONT-SIDEBAR-01` (posible regresión JSX reportada por QA) cerrado formalmente, no reproducido. Detalle completo en `docs/COMPLETED.md`.
> **Actualización anterior:** 2026-07-08 — **`SEC-AUDIT-05`** (checklist visual de password en `Login.jsx` desalineado con la política real) **y `AUDIT-SEC-06`** (nuevo, MEDIO — `POST /api/auth/register` no invocaba `validatePasswordPolicy()`) **cerrados y verificados**. Además: **veredicto formal conjunto de `AUDIT-MT-BLOCKER`** — `seguridad--connex` + `arquitecto--connex` confirmaron que el código de `MULTI_TENANT_STRICT=true` está arquitectónicamente listo (1 recomendación no bloqueante sobre `.statusCode` en 6 throws fail-fast antes del soak de staging G-08); **la activación real sigue bloqueada** sin cambios por los criterios G-03 a G-10. También se formalizó la regla `omitFields()` como obligatoria en `.claude/rules/reglas-backend-connex.instructions.md`. **Conteo de tests vigente hoy: backend `npm test` → 606/606 pass** (creció de 593 por trabajo no relacionado de otras sesiones en paralelo, no por este cierre — ver `docs/PENDING.md`/`docs/COMPLETED.md` para el detalle). **Hallazgo reportado por QA, resuelto en la actualización de arriba:** posible regresión JSX en `Sidebar.jsx` — ver `docs/PENDING.md` → `DEUDA-FRONT-SIDEBAR-01`. Detalle completo del cierre en `docs/COMPLETED.md`.
> **Actualización anterior:** 2026-07-07 — **Conocimiento Base Entrenable (Fase 6B) CERRADA formalmente** — nueva pestaña "Base de Conocimiento IA" en Settings (`frontend/src/components/settings/`), control de acceso endurecido (`SEC-KB-01`: lectura abierta a todo rol del tenant, escritura solo owner/admin vía `requireRole`) y defensa adicional de aislamiento multi-tenant en `deleteDocument` (test `QA-KB-01`). Code review aprobado, QA end-to-end validado. Verificado en directo: backend **593/593 tests pass**, frontend **54/54 tests pass**, `npm audit --production` **0 vulnerabilidades**.
> **Actualización anterior:** 2026-07-07 — **Cierre de `AUDIT-SEC-02` (nodemailer con CVEs de SSRF/CRLF injection, ALTO) y `SEC-AUDIT-04` (falta HSTS explícito, BAJO)**, verificados en cadena por `backend--dev--connex` → `devops--connex` → `seguridad--connex`. `nodemailer` actualizado a `9.0.3` (0 breaking changes aplicables a CONNEX); HSTS explícito agregado en `backend/src/middleware/securityHeaders.js` (`maxAge` 1 año + `includeSubDomains`, `preload: false` a propósito — dominio de producción aún no decidido). Backend **589/589 tests pass**. Ver `docs/COMPLETED.md` para el detalle completo del cierre.  
> **Actualización anterior (2026-07-04):** **Cierre del bloqueador Multi-Tenant + 5 CRÍTICOS + los 8 hallazgos ALTOS de la Auditoría Integral 2026-07-03.** El blocker `MULTI_TENANT_STRICT` (3 puntos), los 5 hallazgos CRÍTICOS de producto/datos (incluido el `ReferenceError` de `Inbox.jsx`) y los 8 hallazgos `AUDIT-ALTO-01` a `08` (schemas Fastify, HMAC WhatsApp obligatorio, soft-delete de contactos, contrato de billing, convención `sendSuccess`, cobertura de tests, paginación/roles frontend, accesibilidad) están **resueltos y verificados con tests**: backend **506/506 pass** en modo normal, **16/16 pass** en `MULTI_TENANT_STRICT=true`. Ver `docs/COMPLETED.md` para el detalle completo del cierre. **Actualización 2026-07-06 (VISUAL-01):** frontend **32/32 tests pass** (5 archivos de test) tras completar el sprint VISUAL-01 de identidad visual — ver `docs/PENDING.md` → "Sprints de Identidad Visual y Experiencia de Usuario". **Actualización 2026-07-07 (VISUAL-02):** sprint de rediseño completo de la Landing Page cerrado y verificado — `frontend--dev--connex` implementó, `code--reviewer--connex` aprobó (tras un fix quirúrgico de límite de 30 líneas en `LandingNav.jsx`) y `qa--tester--connex` dio PASS explícito en los 7 puntos de su checklist. Frontend **32/32 tests pass**, misma línea base que VISUAL-01, sin regresión. Ver `docs/PENDING.md` → "Sprints de Identidad Visual y Experiencia de Usuario" → VISUAL-02 para el detalle completo de lo entregado. **`MULTI_TENANT_STRICT=true` sigue SIN activarse en ningún entorno real** — código listo, pendientes los criterios G-03 a G-10 (migración de datos del tenant `'default'`, ver `docs/deployment/MULTITENANT_ACTIVATION_CRITERIA.md`). ✅ **Nota de esta sección superada:** `AUDIT-SEC-01` (Telegram `secretToken` filtrado) se resolvió y verificó 2026-07-05, y `AUDIT-SEC-02`/`SEC-AUDIT-04`/`SEC-KB-01` se resolvieron y verificaron 2026-07-07 — no hay bugs activos de severidad ALTA, MEDIA o BAJA a la fecha de esta actualización. **Ver `docs/PENDING.md` → sección "Deuda Técnica Activa" y `docs/security/SECURITY.md` → Security Debt antes de empezar una tarea nueva, por si surgió deuda técnica posterior a esta nota.** ⚠️ **Nota agregada 2026-07-09 (reorganización de docs):** la tabla "Bugs Activos" de abajo (filas `SEC-AUDIT-01`, `AUDIT-CRIT-01` a `05`, `AUDIT-MT-BLOCKER`, todas marcadas "ACTIVO") describe el estado de la auditoría del 2026-07-03 y quedó desactualizada — la nota de esta misma línea y `docs/COMPLETED.md` confirman que todos esos hallazgos están resueltos y verificados desde 2026-07-04/05/08. Corregir esa tabla es trabajo de contenido, fuera del alcance de esta reorganización de carpetas — queda señalado aquí para que `tech--writer--connex` lo cierre en una tarea de documentación aparte. Deploy planeado: Fly.io (backend) + Vercel (frontend), fallback en memoria sin SQL Server. Ver `docs/PENDING.md` → sección "Cambios Temporales" para detalle de la fase de pruebas con testers (activa desde 2026-07-01).

---

## ¿Qué es CONNEX?

Plataforma omnichannel de atención al cliente. Los agentes humanos responden conversaciones que llegan por WhatsApp, Telegram, Instagram y web desde un único dashboard. Backend con fallback en memoria para desarrollar sin infraestructura.

**Canales implementados:**
- WhatsApp: webhook + config + send (HMAC-SHA256) — producción
- Telegram: webhook + config + send (secretToken) — producción
- Instagram: webhook + config + send (HMAC-SHA256) — implementado, pendiente de alta con Meta App Review
- Facebook Messenger: webhook + config + send (HMAC-SHA256) — implementado en Sprint 6B-6E
- Email: SMTP outbound + IMAP inbound — implementado en Sprint 6B-6E

---

## Stack Exacto

| Componente | Tecnología | Versión |
|------------|-----------|---------|
| Backend runtime | Node.js | >= 18.19.0 |
| HTTP server | Fastify | 5.8.5 |
| Real-time | Socket.IO | 4.7 (server) / 4.8.3 (client) |
| Base de datos | SQL Server (mssql) | 12.x |
| Auth | jsonwebtoken + bcryptjs | 9.x / 2.4.3 |
| Rate limiting | @fastify/rate-limit | 10.x |
| IDs | uuid v4 | 10.x |
| Frontend | React | 18.2 |
| Build | Vite | 8.0 |
| CSS | Tailwind CSS | 3.3 |
| Router | React Router | 6.14 |
| HTTP client | axios | 1.4 |
| Icons | lucide-react | 0.575 |
| Icons (logos marcas) | react-icons/si (Simple Icons) | 5.x |
| Animaciones | framer-motion | 11.18.2 (VISUAL-01) |
| Animaciones (listas/reorder) | @formkit/auto-animate | 0.8.4 (VISUAL-01) |
| Animaciones (utilidades Tailwind) | tailwindcss-animate | 1.0.7 — devDependency (VISUAL-01) |

**Variable de entorno para Telegram webhook:** `APP_URL` — URL pública del backend (ej. `https://tu-ngrok-url.io`). Se usa para registrar el webhook automáticamente al guardar el botToken. En desarrollo, si no está definida, `index.js` la auto-detecta desde ngrok al arrancar (`detectNgrokUrl()`) y registra el webhook con Telegram sin acción manual (`autoRegisterTelegramWebhook()`). En producción debe definirse explícitamente en `.env`.

**Variables de entorno para emails transaccionales (NEG-02 — todas opcionales, no-op si ausentes):** `EMAIL_SMTP_HOST`, `EMAIL_SMTP_PORT`, `EMAIL_SMTP_USER`, `EMAIL_SMTP_PASS`, `EMAIL_FROM_NAME`, `EMAIL_FROM_EMAIL` — usadas por `transactionalEmailService.js` para enviar emails de bienvenida, invitación, alerta de trial y notificación de SLA. El servidor arranca sin error aunque estas variables no estén definidas.

---

## Estructura de Carpetas

```
CONNEX/
├── backend/src/
│   ├── index.js              ← servidor, plugins, Socket.IO, rutas
│   ├── controllers/          ← HTTP handlers (no business logic)
│   │   ├── agentController.js        PUT /api/agent/status — estado del agente
│   │   ├── aiController.js           GET/PUT /api/ai/config (incluye aiPersona/allowGeneralKnowledge/useQuickRepliesAsSource — COMP-03), GET /api/ai/usage, POST /api/ai/suggest-reply (throttle 1500ms) — Fase 3 Sprint 5, POST /api/ai/transform-draft (throttle 1500ms, Map dedicado) — COMP-04
│   │   ├── analyticsController.js    GET /api/analytics/* — Bloque 5
│   │   ├── apiTokensController.js    CRUD /api/tokens — Fase 5 (prefix real registrado en index.js)
│   │   ├── assignmentController.js   GET/PUT /api/tenants/:id/assignment-config + agent-load — Fase 4
│   │   ├── authController.js         login, register, changePassword, refresh, switch-tenant
│   │   ├── billingController.js      trial-status, checkout Stripe, subscription, webhooks Stripe+Wompi, planes, cancel — Fase 6E
│   │   ├── campaignController.js     CRUD + send /api/campaigns — campañas bulk WhatsApp — Fase 6D
│   │   ├── channelsController.js     GET /api/channels/status
│   │   ├── chatController.js         conversations + messages + summary
│   │   ├── commentsController.js     notas internas GET/POST/DELETE /api/chat/conversations/:id/comments — Fase 6C
│   │   ├── quickRepliesController.js GET/POST/DELETE /api/chat/quick-replies
│   │   ├── conversationStatusesController.js GET /api/chat/conversation-statuses, POST, PATCH /conversations/:id/status
│   │   ├── contactsController.js     CRUD /api/contacts + channels/conversations/stats — Fase 4
│   │   ├── crmContactsController.js  CRUD campos custom /api/tenants/:id/contact-fields — Fase 4
│   │   ├── emailController.js        GET/POST /api/channels/email/config + POST /send — Fase 6D
│   │   ├── exportController.js       GET /api/chat/conversations/export CSV
│   │   ├── facebookController.js     verifyWebhook, receiveWebhook, getConfig, saveConfig, sendReply — Fase 6C
│   │   ├── knowledgeBaseController.js CRUD + search /api/knowledge-base — Fase 3
│   │   ├── knowledgeBaseDocumentController.js documents CRUD + ai agents CRUD /api/kb — Fase 6B + website-sources CRUD (crawler de sitio web) — COMP-02
│   │   ├── notificationsController.js GET/PUT /api/notifications/prefs
│   │   ├── pqrController.js          CRUD /api/pqr + consulta pública por radicado — Fase 4
│   │   ├── jobsController.js         GET /api/jobs/:jobId/status — Sprint Escalabilidad
│   │   ├── reportsController.js      GET /api/reports/stats, POST /api/reports/generate
│   │   ├── searchController.js       GET /api/search?q=&index= — Meilisearch — Fase 6E
│   │   ├── tagsController.js         CRUD /api/tags + asociación a conversaciones — Fase 4
│   │   ├── telegramController.js     usa webhookQueue + webhookHelper
│   │   ├── tenantMembersController.js CRUD miembros + invitaciones /api/tenants — Fase 5
│   │   ├── userController.js         PATCH /api/users/me — perfil del usuario autenticado
│   │   ├── whatsappController.js     usa webhookQueue + webhookHelper
│   │   └── workflowsController.js    CRUD + toggle /api/workflows — Fase 3
│   ├── services/             ← business logic + dual DB/memory
│   │   ├── agentService.js
│   │   ├── aiAgentService.js         CRUD agentes IA por tenant (name, systemPrompt, isActive, actions[]) — Fase 6B + COMP-01 (acciones estructuradas)
│   │   ├── authService.js            JWT, bcrypt, refresh token lifecycle (Redis→DB→memory), tenant helpers, validatePasswordPolicy, cookie helpers — extraído de authController Sprint 2A
│   │   ├── aiService.js              Claude/Groq/Cloudflare/Gemini + ai_configs + ai_interactions + appendDocumentChunkContext (RAG Phase 6B) — Fase 3 + 6B. `DEFAULT_AI_CONFIG`/getAiConfig/saveAiConfig extendidos con aiPersona/allowGeneralKnowledge/useQuickRepliesAsSource — COMP-03. `transformDraftText()` + `TRANSFORM_PROMPTS` (4 templates: change_tone/translate/fix_grammar/simplify), reusa generateResponse() — COMP-04
│   │   ├── aiSuggestionsService.js   generateSuggestions(conversationId, tenantId, currentDraft) — 3 reply suggestions RAG+historial — Fase 3 Sprint 5. `buildPersonaBlock()`, `resolveQuickRepliesContext()`+`buildQuickRepliesBlock()`, `returnNoKnowledgeFallback()` (fallback sin llamar al LLM) — COMP-03
│   │   ├── analyticsService.js       volume/responseTime/agentPerf/messageMetrics — Bloque 5
│   │   ├── apiTokensService.js       CRUD api_tokens + hash SHA-256 — Fase 5
│   │   ├── assignmentService.js      asignación automática — Fase 4. `selectAgentByStrategy()` dispatcher de 5 estrategias (load_based default, round_robin, shift_based, customer_type, language_based) — COMP-05. `safeParseBusinessHours()`/`serializeBusinessHoursForStorage()` — fix de bug: businessHours se guardaba como string JSON sin parsear
│   │   ├── campaignService.js        campañas bulk WhatsApp: batch 10, delay 300ms — Fase 6D
│   │   ├── channelStatusService.js   getChannelsStatus() — Fase 2
│   │   ├── chatService.js            todas las funciones aceptan tenantId; dispara conversationSummaryService al cerrar — Fase 5 + 6C
│   │   ├── commentsService.js        notas internas en conversaciones con mentions[] — Fase 6C
│   │   ├── conversationSummaryService.js resúmenes IA fire-and-forget al cerrar conversación; guarda en conversations.aiSummary — Fase 6C
│   │   ├── quickRepliesService.js    CRUD quick_replies con fallback en memoria — Fase 6A
│   │   ├── conversationStatusesService.js CRUD conversation_statuses con fallback en memoria — Fase 6A
│   │   ├── contactsService.js        todas las funciones aceptan tenantId (Fase 5)
│   │   ├── crmContactsService.js     contact_channels + contact_custom_field_definitions — Fase 4
│   │   ├── emailService.js           SMTP outbound + IMAP inbound — Fase 6D
│   │   ├── facebookService.js        canal Facebook Messenger: verifyWebhook, processIncomingWebhook, sendMessage, HMAC-SHA256 — Fase 6C
│   │   ├── knowledgeBaseDocumentService.js documentos KB con chunking automático para RAG — Fase 6B. `addDocument()` acepta `websiteSourceId` opcional; `deleteDocumentsByWebsiteSourceId()` (usado por el modo memoria del crawler) — COMP-02
│   │   ├── kbWebsiteSourceService.js CRUD dual DB/memoria de `kb_website_sources` + job `kb:crawl-website` (registrado vía `jobQueue.js`, patrón `registerWorker` de `reportsService.js`); borrado transaccional en cascada (chunks→documents→source) — COMP-02
│   │   ├── knowledgeBaseService.js   CRUD + search + searchRelevant() RAG — Fase 3
│   │   ├── notificationsService.js
│   │   ├── plansService.js           catálogo de planes + plan activo del tenant — Fase 6E
│   │   ├── pqrService.js             CRUD pqr_tickets + radicado + SLA — Fase 4
│   │   ├── reportsService.js
│   │   ├── searchService.js          búsqueda full-text Meilisearch; no-op si MEILISEARCH_URL ausente — Fase 6E
│   │   ├── stripeService.js          checkout sessions + webhook + subscription status — Fase 6E
│   │   ├── tagsService.js            CRUD tags + conversation_tags — Fase 4
│   │   ├── telegramService.js        retry + lastMessageAt + lastError; isConnected=true solo si botToken+botUsername no vacíos (hasRealCredentials)
│   │   ├── tenantMembersService.js   list/invite/remove/updateRole/acceptInvitation — Fase 5
│   │   ├── userService.js            perfil de usuario autenticado
│   │   ├── whatsappService.js        retry + lastMessageAt + lastError; isConnected=true solo si phoneNumberId+businessAccountId+accessToken+verifyToken no vacíos
│   │   ├── wompiService.js           payment links Wompi + webhook HMAC-SHA256 para tenants colombianos — Fase 6E
│   │   └── workflowsService.js       CRUD + evaluateWorkflows() + cache TTL 60s — Fase 3
│   ├── routes/               ← Fastify route declarations
│   │   ├── authRoutes.js             /api/auth (rate-limited; incluye /switch-tenant)
│   │   ├── billingRoutes.js          /api/billing — trial, checkout, subscription, webhooks Stripe+Wompi, planes — Fase 6E
│   │   ├── campaignRoutes.js         /api/campaigns — bulk WhatsApp — Fase 6D
│   │   ├── chatRoutes.js             /api/chat (usa [auth, resolveTenant])
│   │   ├── commentsRoutes.js         /api/chat/conversations/:id/comments — notas internas — Fase 6C
│   │   ├── quickRepliesRoutes.js     /api/chat/quick-replies — Fase 6A
│   │   ├── conversationStatusesRoutes.js /api/chat/conversation-statuses — Fase 6A
│   │   ├── contactsRoutes.js         /api/contacts (usa [auth, resolveTenant])
│   │   ├── emailRoutes.js            /api/channels/email — config + send — Fase 6D
│   │   ├── facebookRoutes.js         /api/facebook — HMAC-SHA256 body parser — Fase 6C
│   │   ├── kbRoutes.js               /api/kb — documents + ai agents — Fase 6B
│   │   ├── whatsappRoutes.js         /api/whatsapp
│   │   ├── telegramRoutes.js         /api/telegram
│   │   ├── instagramRoutes.js        /api/instagram
│   │   ├── channelsRoutes.js         /api/channels (Fase 2)
│   │   ├── jobsRoutes.js             /api/jobs — status de jobs async — Sprint Escalabilidad
│   │   ├── reportsRoutes.js          /api/reports (usa [auth, resolveTenant])
│   │   ├── analyticsRoutes.js        /api/analytics (usa [auth, resolveTenant]) — Bloque 5
│   │   ├── notificationsRoutes.js    /api/notifications
│   │   ├── pushRoutes.js             /api/push — Web Push subscriptions — Fase 6E
│   │   ├── searchRoutes.js           /api/search — Meilisearch — Fase 6E
│   │   ├── tenantMembersRoutes.js    /api/tenants (CRUD miembros)
│   │   ├── aiRoutes.js               /api/ai — Fase 3
│   │   ├── knowledgeBaseRoutes.js    /api/knowledge-base — Fase 3
│   │   ├── workflowsRoutes.js        /api/workflows — Fase 3
│   │   ├── pqrRoutes.js              /api/pqr (usa [auth, resolveTenant])
│   │   ├── agentRoutes.js            /api/agents (lista agentes sistema)
│   │   ├── userRoutes.js             /api/users (perfil autenticado)
│   │   ├── exportRoutes.js           /api/chat/conversations/export CSV
│   │   ├── assignmentRoutes.js       /api/tenants/:id/assignment-config
│   │   ├── apiTokensRoutes.js        /api/tokens (prefix real registrado en index.js — no /api/tenants/:id/api-tokens)
│   │   └── tagsRoutes.js             /api/tags (CRUD etiquetas)
│   ├── middleware/
│   │   ├── auth.js               jwt.verify → request.user = { sub, email, role, tenantId, tenantRole }
│   │   ├── resolveTenant.js      MT-04: verifica membresía del JWT → request.tenantId (Fase 5)
│   │   ├── requireRole.js        requireRole(['owner','admin']) → preHandler factory (Fase 5 R-02)
│   │   ├── authApiToken.js       autenticación por API token Bearer para clientes externos (Fase 5)
│   │   ├── checkUsageLimits.js   verifica billing limits antes de enviar mensajes (Fase 5 BILLING-02)
│   │   └── errorHandler.js       Fastify setErrorHandler centralizado
│   ├── db/
│   │   ├── sqlServer.js          { connect, mssql, isConfigured }
│   │   ├── initDb.js             CREATE TABLE IF NOT EXISTS (tablas Fase 1-4 + migraciones)
│   │   ├── seed.js               7 usuarios de prueba
│   │   └── migrations/
│   │       └── 001_performance_indexes.sql  19 índices de performance para SQL Server — Sprint Escalabilidad
│   ├── config/
│   │   └── constants.js          DEFAULT_TENANT_ID y otras constantes globales
│   ├── jobs/
│   │   ├── slaBreachChecker.js   setInterval — detecta PQR con SLA vencido y emite alerta (Fase 4)
│   │   └── kbResyncScheduler.js  setInterval cada 1h (mismo patrón que slaBreachChecker.js) — re-encola `kb:crawl-website` para fuentes con resyncSchedule daily/weekly vencidas — COMP-02
│   ├── queues/
│   │   ├── messageQueue.js       cola BullMQ incoming-messages + fallback webhookQueue in-process — Fase 2 + ARQU-02
│   │   ├── aiPipelineQueue.js    cola BullMQ ai-pipeline separada: enqueueAiJob(), startAiWorker(), close() — ARQU-02
│   │   ├── redisConnection.js    factory createRedisConnection(url) para BullMQ (no singleton — BullMQ requiere instancias separadas) — ARQU-02
│   │   └── jobQueue.js           registerWorker(), enqueueJob(), getJobStatus(), startJobWorker(), closeJobQueue() — cola general async in-process — Sprint Escalabilidad
│   ├── utils/
│   │   ├── response.js           sendSuccess(), sendError()
│   │   ├── webhookHelper.js      emitToRoom(), emitBroadcast() — Fase 2
│   │   ├── channelBase.js        normalizeIncomingMessage(), findOrCreateConversationByParticipant(), retryWithBackoff() — Fase 2
│   │   ├── channelConfigBase.js  fetchSafeConfig(), getFullConfig(), persistConfig(), initializeConfigFromDb(), hasRealCredentials() — compartido por whatsappService y telegramService
│   │   ├── webhookQueue.js       enqueue(), getQueueDepth(), isProcessing() — Fase 2
│   │   ├── aiPipeline.js         runPipeline() — orquesta workflows→acciones AI Agent→KB→sentimiento→Claude — Fase 3 + COMP-01
│   │   ├── aiActionDecider.js    decideAction() — LLM decide si ejecutar una acción estructurada del AI Agent — COMP-01
│   │   ├── aiActionExecutor.js   executeAction() — ejecuta la acción decidida vía services existentes (chatService, assignmentService, pipelineService, tagsService, commentsService) — COMP-01
│   │   ├── textMatchHelper.js    findByNameCaseInsensitive() — matchea targetName contra lista cerrada de etapas/etiquetas — COMP-01
│   │   ├── sentimentAnalyzer.js  analyze() — clasificación sentiment via Claude — Fase 3
│   │   ├── embeddingHelper.js    generateEmbedding() — embeddings para RAG semántico — Fase 3
│   │   ├── errorTracker.js       captureException(err, context) → GlitchTip/Sentry; no-op si GLITCHTIP_DSN ausente — Fase 6E
│   │   ├── logger.js             logger estructurado; transport a Axiom si AXIOM_TOKEN definido; no-op si ausente — Fase 6E
│   │   ├── cacheManager.js       get(), set(), invalidate(), invalidatePattern() — LRU in-process + Redis opcional. TTLs: TTL_CHANNELS(300s), TTL_QUICK_REPLIES(600s), TTL_KNOWLEDGE_BASE(900s), TTL_METRICS(120s), TTL_USER_PROFILE(60s) — Sprint Escalabilidad
│   │   ├── tenantUtils.js        assertTenantScope(tenantId, resourceTenantId), validateTenantId(tenantId) — helpers RLS — Sprint Escalabilidad
│   │   ├── cryptoUtils.js        encryptApiKey(plaintext), decryptApiKey(ciphertext) — AES-256-CBC con IV aleatorio (crypto nativo Node.js). Requiere ENCRYPTION_KEY en .env — BILLING-IA-08
│   │   ├── businessHoursHelper.js isWithinBusinessHours(businessHours, timezone): retorna true si la hora actual está dentro del horario configurado; retorna true cuando businessHours es null (modo 24/7). Funciones internas: getCurrentTimeInTimezone(), isDayEnabled(), isTimeInRange() — Sprint 4
│   │   └── websiteCrawler.js     crawler zero-dependency (fetch nativo + regex, sin cheerio/jsdom/xml2js) para COMP-02: crawlWebsite() BFS hasta maxDepth, MAX_PAGES_PER_CRAWL=50, fetchSitemapUrls(), extractPageText()/extractPageTitle(), glob matcher (isPathAllowed), assertSafeToFetch() — guard SSRF (rechaza protocolos no-http(s) e IPs privadas/loopback/link-local/metadata de nube) agregado por code-reviewer
│   └── scripts/
│       └── ngrok-setup.js        helper de desarrollo para tunnel público — Fase 2
│
├── frontend/src/
│   ├── App.jsx               ← router, isAuthenticated (lee connex_user de localStorage), showLanding resuelto
│   ├── components/
│   │   ├── Landing.jsx           página pública principal — orquestador delgado que compone los 15 subcomponentes de `landing/` (VISUAL-02 + VISUAL-06)
│   │   ├── Login.jsx             formulario auth → cookies HttpOnly (backend) + connex_user en localStorage
│   │   ├── Dashboard.jsx         contenedor autenticado — rutas: /inbox, /knowledge-base, /automations, /analytics, /pqr
│   │   ├── Inbox.jsx             conversaciones + chat real-time + badge IA + banner conversationEscalated + AiSuggestionsPanel (debounce 1500ms, Sprint 5) + `DraftTransformToolbar` (4 botones: cambiar tono/traducir/corregir gramática/simplificar, íconos Wand2/Languages/SpellCheck/Minimize2) — COMP-04
│   │   ├── Contacts.jsx          CRUD contactos completo — crear, editar (modal inline), eliminar con confirmación
│   │   ├── Reports.jsx           UI métricas conectada a /api/reports/stats
│   │   ├── Analytics.jsx         Dashboard analytics avanzado con recharts — Bloque 5
│   │   ├── Settings.jsx          navegación lateral jerárquica: 4 grupos (Cuenta, Workspace, Automatización...), filtro adminOnly — Fase 6B/FRONT-10. Item "Asignación" (grupo Workspace, ícono GitBranch) → `AssignmentStrategyTab` — COMP-05. `AiConfigPanel`: textarea de persona + 2 toggles (allowGeneralKnowledge/useQuickRepliesAsSource) — COMP-03
│   │   ├── KnowledgeBase.jsx     CRUD artículos + búsqueda debounced — Fase 3
│   │   ├── WorkflowBuilder.jsx   3 tipos de paso: trigger/condition/action con colores diferenciados; iconos actualizados — Fase 6B/FRONT-11
│   │   ├── Workflows.jsx         CRUD automatizaciones + toggle on/off — Fase 3
│   │   ├── PQR.jsx               lista + formulario + detalle de tickets PQR — FE-05
│   │   ├── Pipeline.jsx          tablero Kanban de ventas — columnas por etapa, tarjetas draggable (HTML5 nativo), columna `Sin etapa`, actualización optimista + revert en fallo — Sprint 6
│   │   ├── Sidebar.jsx + Header.jsx — items: BookOpen (KB), Zap (Automatizaciones), FileText (PQR); Header con AgentStatusDropdown; Sidebar drawer móvil animado con `motion.aside` + hook interno `useIsDesktopViewport()` — VISUAL-04
│   │   ├── EmptyStateWithCTA.jsx componente reutilizable de estado vacío
│   │   ├── ui/
│   │   │   ├── AiUsagePanel.jsx      badge plan, barra de tokens IA, CTA upgrade — Fase 6E
│   │   │   ├── ConnexLogo.jsx        SVG propio de nodos conectados en gama indigo; variant 'full'|'symbol'|'favicon', props size/animated/className — VISUAL-01
│   │   │   ├── ThemeToggle.jsx       botón 36×36px Moon/Sun (lucide-react) que llama a useTheme().toggleTheme — VISUAL-01
│   │   │   ├── Spinner.jsx           3 variants: dots (default, bounce stagger 0.15s Framer Motion), ring (stroke-dashoffset), pulse (escala+box-shadow); props size/variant — VISUAL-05
│   │   │   ├── SkeletonRow.jsx       fila skeleton reutilizable (`animate-pulse`) — VISUAL-05
│   │   │   └── SkeletonBlock.jsx     bloque skeleton reutilizable (`animate-pulse`) — VISUAL-05
│   │   ├── channels/             ← catálogo visual de canales (Fase 2.5)
│   │   │   ├── ChannelCatalogPage.jsx  orquestador principal (reemplaza bloque integrations en Settings.jsx)
│   │   │   ├── ChannelCard.jsx         tarjeta individual de canal con estado conectado/no conectado
│   │   │   ├── ChannelCatalogFilters.jsx tabs de filtro por categoría
│   │   │   ├── TelegramConnectWizard.jsx wizard 2 pasos para conectar bot Telegram
│   │   │   ├── WhatsAppPanel.jsx       formulario de config WhatsApp (extraído de Settings.jsx)
│   │   │   ├── TelegramPanel.jsx       formulario de config Telegram (extraído de Settings.jsx)
│   │   │   └── panelHelpers.jsx        StatusBanner + FeedbackAlert compartidos
│   │   ├── landing/               ← subcomponentes de la Landing Page (VISUAL-02, light-mode default con soporte dark:)
│   │   │   ├── AnnouncementBar.jsx     top bar fijo encima del nav, cierre persistido en sessionStorage('connex_bar_closed') — VISUAL-06
│   │   │   ├── HeroSection.jsx         orquesta HeroCopy + HeroCtas + HeroMockup + ChannelPills + TrustBadges, split layout 55%/45%
│   │   │   ├── HeroCopy.jsx            badge, H1 problema→solución, subtítulo
│   │   │   ├── HeroCtas.jsx            2 CTAs ("Comenzar gratis" + "Ver demo en vivo" → abre DemoVideoModal) + nota de trial
│   │   │   ├── HeroMockup.jsx          mini-mockup estático del dashboard con badge "IA sugiriendo…"
│   │   │   ├── ChannelPills.jsx        pills de los 5 canales (WhatsApp, Telegram, Instagram, Facebook, Email)
│   │   │   ├── TrustBadges.jsx         badges "Meta Business Partner" (SiMeta) + "SSL Certificado" (Lock) en el hero — VISUAL-06
│   │   │   ├── DemoVideoModal.jsx      modal de video demo (iframe YouTube), cierre por X/backdrop/Escape (tabIndex=-1 en iframe para no atrapar el foco) — VISUAL-06
│   │   │   ├── ClientLogosBar.jsx      barra de social proof, carrusel CSS puro (`logo-marquee-scroll` en index.css), 6 empresas placeholder ficticias
│   │   │   ├── StatsSection.jsx        4 métricas (50+ empresas, 100K+ conversaciones/mes, <2s respuesta IA, 99.9% disponibilidad)
│   │   │   ├── FeaturesSection.jsx     grid 3×2 de 6 cards, `id="features"` (target del scroll de "Ver demo en vivo")
│   │   │   ├── HowItWorksSection.jsx   3 pasos numerados
│   │   │   ├── TestimonialsSection.jsx carrusel drag="x" + auto-advance 5s (se resetea en interacción manual), 3 cards desktop/1 móvil, dots — VISUAL-06
│   │   │   ├── CaseStudiesSection.jsx  2 cards horizontales logo+métrica+quote+link (aria-disabled, sin caso real todavía) — VISUAL-06
│   │   │   ├── IntegrationsSection.jsx 10 logos react-icons/si (WhatsApp, Telegram, Instagram, Facebook, Shopify, HubSpot, Salesforce, Gmail, Zapier, Stripe)
│   │   │   ├── FaqSection.jsx          acordeón de 6 preguntas, apertura única con useState, animación de altura con AnimatePresence (VISUAL-03)
│   │   │   ├── CtaBanner.jsx           banner gradiente indigo diagonal con malla de puntos CSS, CTA "Comenzar gratis"
│   │   │   ├── LandingNav.jsx          nav sticky con backdrop-blur-md, borde condicional al scroll; subcomponentes internos DesktopNavLinks/MobileNavDrawer/NavActions; CTA "Iniciar Sesión"; se desplaza debajo de AnnouncementBar cuando está visible
│   │   │   └── LandingFooter.jsx       4 columnas (marca, Producto, Empresa, Legal) + redes sociales deshabilitadas + copyright dinámico + RatingBadge placeholder ("Próximamente") — VISUAL-06
│   │   ├── settings/               ← subcomponentes de Settings (Knowledge Base Entrenable, Fase 6B)
│   │   │   ├── KnowledgeBaseTraining.jsx   orquestador de la pestaña "Base de Conocimiento IA" (admin/owner only), tabs Documentos/Agentes
│   │   │   ├── KbDocumentsTab.jsx          lista + acciones de documentos KB, abre AddDocumentModal
│   │   │   ├── KbAgentsTab.jsx             lista + acciones de agentes IA entrenados, abre AgentFormModal
│   │   │   ├── AddDocumentModal.jsx        formulario de alta de documento KB — 3er modo "Sitio web" agregado (toggle texto/archivo/sitio web) — COMP-02
│   │   │   ├── AgentFormModal.jsx          formulario de alta/edición de agente IA
│   │   │   ├── kbTrainingHelpers.jsx       helpers compartidos entre las tabs (formato, validación)
│   │   │   ├── KbWebsiteSourcesSection.jsx tabla de fuentes de crawler de sitio web con badges de estado (pending/in_progress/completed/failed) + polling cada 4s mientras hay fuentes en curso — COMP-02
│   │   │   └── AssignmentStrategyTab.jsx   selector de 5 estrategias de asignación (load_based/round_robin/shift_based/customer_type/language_based) + configuración específica por estrategia — COMP-05
│   │   └── pages/                páginas públicas del landing
│   ├── hooks/
│   │   ├── useReportsStats.js    llama a /api/reports/stats
│   │   ├── useAiConfig.js        carga y guarda config IA + usage — Fase 3
│   │   ├── useToast.jsx
│   │   ├── useTheme.js           useContext(ThemeContext) — lanza error si se usa fuera de ThemeProvider — VISUAL-01
│   │   ├── useKbDocuments.js     CRUD de documentos KB contra /api/kb/documents
│   │   ├── useKbAgents.js        CRUD de agentes IA contra /api/kb/agents
│   │   ├── useKbWebsiteSources.js CRUD de fuentes de crawler de sitio web + polling 4s mientras hay fuentes pending/in_progress — COMP-02
│   │   └── useTransformDraft.js  applyTransform(text, transformType) contra POST /api/ai/transform-draft, throttle cliente 1500ms adicional al del backend — COMP-04
│   ├── services/
│   │   ├── api.js                axios + withCredentials + interceptor refresh silencioso (TOKEN_EXPIRED)
│   │   ├── authService.js        login(), register(), changePassword()
│   │   ├── billingService.js     cliente de todos los endpoints /api/billing/* — Fase 6E
│   │   ├── chatService.js
│   │   ├── contactsService.js
│   │   ├── socketService.js
│   │   ├── channelsService.js    getStatus() → GET /api/channels/status (Fase 2.5)
│   │   ├── whatsappService.js
│   │   ├── telegramService.js
│   │   ├── facebookService.js    getConfig(), saveConfig(), getStatus(), sendReply() — Fase 6C (FE-06)
│   │   ├── emailService.js       getConfig(), saveConfig(), sendEmail() — Fase 6D (FE-06)
│   │   ├── campaignService.js    getCampaigns(), createCampaign(), updateCampaign(), deleteCampaign(), sendCampaign(), getCampaignStats() — Fase 6D (FE-06)
│   │   ├── searchService.js      searchGlobal(), searchConversations(), searchContacts(), searchMessages(), searchKnowledgeBase() — Fase 6E (FE-06)
│   │   ├── pushService.js        getNotificationPrefs(), saveNotificationPrefs(), subscribePush(), unsubscribePush() — Fase 6E (FE-06)
│   │   ├── reportsService.js     getStats(range) → res.data.data
│   │   ├── aiService.js          getAiConfig(), updateAiConfig(), getAiUsage() — Fase 3
│   │   ├── aiSuggestionsService.js getSuggestions(conversationId, currentDraft) → POST /api/ai/suggest-reply — Sprint 5. transformDraft(text, transformType) → POST /api/ai/transform-draft — COMP-04
│   │   ├── knowledgeBaseService.js CRUD + search artículos — Fase 3
│   │   ├── knowledgeBaseTrainingService.js CRUD de documentos/agentes KB entrenable → /api/kb/documents, /api/kb/agents — Fase 6B. Extendido con `kbWebsiteSourcesService` (listWebsiteSources/createWebsiteSource/deleteWebsiteSource) → /api/kb/website-sources — COMP-02
│   │   ├── workflowsService.js   CRUD + toggle workflows — Fase 3
│   │   ├── tagsService.js        getTags(), getConversationTags(), addTag(), removeTag() — FE-01
│   │   ├── agentStatusService.js updateStatus(status), getStoredStatus() — FE-02
│   │   ├── pqrService.js         listTickets(), createTicket(), getTicket(), updateStatus() — FE-05
│   │   ├── quickRepliesService.js    getAll(), create(), remove() — Fase 6A
│   │   ├── conversationStatusesService.js getAll(), create(), updateConversationStatus() — Fase 6A
│   │   ├── businessHoursService.js   getBusinessHoursConfig(tenantId), saveBusinessHoursConfig(tenantId, { businessHours, timezone, afterHoursMessage }) → GET/PUT config de horario comercial vía /api/tenants/:id/assignment-config. Exporta ORDERED_DAY_KEYS, DEFAULT_BUSINESS_HOURS, DEFAULT_TIMEZONE — Sprint 4
│   │   ├── pipelineService.js         getStages(), createStage(data), updateStage(id, data), deleteStage(id), assignConversationToStage(conversationId, stageId), moveContact(contactId, stageId), getKanbanBoard() — Sprint 6 + Fase 6C
│   │   └── assignmentConfigService.js getAssignmentStrategyConfig(tenantId), saveAssignmentStrategyConfig(tenantId, {...}) — comparte el mismo endpoint GET/PUT /tenants/:id/assignment-config con businessHoursService.js pero posee solo el slice de campos de estrategia de ruteo — COMP-05
│   ├── data/
│   │   ├── mockConversations.js  datos demo para Inbox cuando el backend está vacío
│   │   ├── i18n.js
│   │   ├── plans.js
│   │   ├── timezones.js
│   │   └── channelCatalog.js     definición estática CHANNEL_CATALOG + CHANNEL_CATEGORIES (Fase 2.5)
│   └── context/
│       ├── SettingsContext.jsx
│       └── ThemeContext.jsx      ThemeProvider — { theme, toggleTheme }, persiste en localStorage('connex_theme'); default light/dark heurístico basado en localStorage('connex_user') — VISUAL-01
│
└── docs/                     ← Documentación (empieza aquí)
    ├── AGENTS_QUICK_REF.md          ← ESTE archivo — estado actual del proyecto
    ├── PENDING.md                   ← tareas futuras, deuda técnica activa, próximos pasos
    ├── COMPLETED.md                 ← historial: features implementadas, bugs resueltos, decisiones tomadas
    ├── ARCHITECTURE.md              ← arquitectura completa (incluye ADR-001 BullMQ y sentinel DEFAULT_TENANT_ID)
    ├── ARCHITECTURE_MULTITENANT.md  ← plano técnico multi-tenant APROBADO (leer antes de codificar multi-tenant)
    ├── API_REFERENCE.md             ← todos los endpoints con ejemplos curl
    ├── DATABASE.md                  ← schema completo de 28 tablas
    ├── BACKEND_GUIDE.md             ← cómo agregar features al backend
    ├── FRONTEND_GUIDE.md            ← cómo agregar features al frontend (incluye Three-Panel Layout spec)
    ├── SECURITY.md                  ← modelo de seguridad
    ├── DEVELOPMENT.md               ← setup del entorno local
    ├── DEPLOYMENT.md                ← guía de deploy a producción
    ├── BILLING.md                   ← modelo de facturación por planes
    ├── WHATSAPP_SETUP.md            ← guía completa para conectar WhatsApp Business Cloud API
    ├── TELEGRAM_SETUP.md            ← guía completa para conectar Telegram Bot API
    ├── BUSINESS_RULES_ASSIGNMENT.md ← reglas de asignación automática (T22 — referencia de negocio)
    ├── CRM_CONTACT_MODEL.md         ← modelo CRM contactos 360° (T23 — referencia de negocio)
    ├── ROLES_AND_PERMISSIONS.md     ← matriz completa de permisos por rol (owner/admin/agent/viewer)
    ├── MULTITENANT_ACTIVATION_CRITERIA.md ← criterios Go/No-Go para activar MULTI_TENANT_STRICT=true
    ├── FASE6_POST_PRODUCCION.md     ← análisis competitivo y roadmap Fase 6A-6E
    ├── UX_SPEC_PALETTE_MIGRATION.md ← spec: migración gray→slate, blue→indigo (25 archivos pendientes)
    ├── UX_SPEC_SETTINGS_CATEGORIES.md ← spec: rediseño Settings con navegación lateral jerárquica
    ├── UX_SPEC_WORKFLOW_BUILDER.md  ← spec: workflow builder visual con layout vertical lineal
    └── UX_SPEC_INBOX_CRM_PANEL.md  ← spec: ContactContextPanel — panel CRM 360° en Inbox
```

---

## Patrones Obligatorios

### Patrón Dual DB (todos los services):

```js
if (db.isConfigured) {
  try {
    const pool = await db.connect();
    const result = await pool.request()
      .input('id', db.mssql.NVarChar(50), id)
      .query('SELECT id, name FROM dbo.tabla WHERE id = @id');
    return result.recordset[0];
  } catch (err) {
    console.warn('DB failed, falling back to memory:', err.message);
  }
}
// fallback en array JS
return inMemoryItems.find(i => i.id === id) || null;
```

### Response utilities (todos los controllers):

```js
const { sendSuccess, sendError } = require('../utils/response');
// Éxito: { success: true, data: payload }
return sendSuccess(reply, payload, 200);
// Error: { success: false, message: msg }
return sendError(reply, 'Mensaje de error', 400);
```

### Ruta protegida con JWT:

```js
const auth = require('../middleware/auth');
fastify.get('/privado', { preHandler: auth }, controller.method);
// En el controller: const userId = request.user.sub;
```

### Emitir Socket.IO desde controller (Fase 2 — usar webhookHelper):

```js
const { emitToRoom, emitBroadcast } = require('../utils/webhookHelper');
emitToRoom(request.server, `tenant:${request.tenantId}:conversation:${id}`, 'message', data);
emitBroadcast(request.server, 'newWhatsAppMessage', { conversation });
```

### Cola in-process para webhooks (Fase 2):

```js
const webhookQueue = require('../utils/webhookQueue');
// Responder 200 ANTES de encolar — el proveedor no espera el procesamiento
reply.status(200).send({ status: 'ok' });
const body = request.body || {};
const server = request.server;
webhookQueue.enqueue(async () => {
  const result = await channelService.processIncomingWebhook(body);
  if (!result) return;
  emitToRoom(server, `tenant:${result.conversation.tenantId}:conversation:${result.conversation.id}`, 'message', { ... });
});
```

### Retry con backoff exponencial (Fase 2):

```js
const { retryWithBackoff } = require('../utils/channelBase');
// MAX_SEND_RETRIES=3, baseDelay=1000ms → delays: 1s, 2s, 4s
const result = await retryWithBackoff(() => callExternalApi(payload));
```

### Servicio frontend:

```js
import apiClient from './api'; // ya tiene interceptor JWT
const service = {
  getAll: async () => {
    const res = await apiClient.get('/api/endpoint');
    return res.data.data; // unwrap { success: true, data: [...] }
  },
};
```

### Hook con cleanup (evitar memory leaks):

```js
useEffect(() => {
  let cancelled = false;
  const load = async () => {
    const data = await service.get();
    if (!cancelled) setState(data);
  };
  load();
  return () => { cancelled = true; };
}, []);
```

---

## Reglas de Calidad

| Regla | Detalle |
|-------|---------|
| Funciones | Máximo 30 líneas. Si es más larga, dividir en auxiliares. |
| IDs | Siempre `uuidv4()`. Nunca incrementales ni `Math.random()`. |
| Fechas | Siempre `new Date().toISOString()`. Nunca objetos `Date` en JSON. |
| Números mágicos | Siempre usar constante: `const MAX_PAGE_SIZE = 100` |
| SQL | Siempre parámetros nombrados `.input()`. Nunca concatenación. |
| Imports frontend | Los componentes nunca importan `apiClient` directamente. |
| Async | Consistente: `async/await` en todo el archivo. No mezclar con `.then()` |

---

## Reglas de Seguridad Críticas

| Regla | Consecuencia si se viola |
|-------|--------------------------|
| `JWT_SECRET` en env — el server NO arranca sin él | Servidor no inicia |
| bcrypt 10 rounds mínimo | Passwords vulnerables |
| Errores de auth siempre genéricos: "Credenciales inválidas" | Enumeración de usuarios |
| `passwordHash` nunca en respuestas GET | Exposición de credenciales |
| `accessToken` WhatsApp, `botToken` Telegram, `tokenHash` api_tokens nunca en GET | Compromiso de canales / tokens de API |
| CORS solo al origen del frontend | Acceso cross-origin no autorizado |
| Queries SQL con parámetros nombrados | SQL injection |
| Rutas privadas con `{ preHandler: auth }` | Acceso no autorizado a datos |
| Política de contraseñas | mínimo 8 chars + 1 dígito + 1 mayúscula + 1 especial (`-*?!@#$/(){}=.,;%_^+`) — validado en backend con `validatePasswordPolicy()` y en frontend con checklist visual en tiempo real |
| Schemas de Fastify en todos los POST/PUT | Payloads sin límite pueden causar DoS en DB (maxLength en todos los campos) |
| Rate limiting global activo | `@fastify/rate-limit` con `global: true` — 100 req/IP/min API; 5/15min auth; 1000/min webhooks; health exento |

---

## Endpoints — Resumen Rápido

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| GET | /api/auth/tenants | JWT | Listar todos los tenants activos del usuario autenticado — para TenantSwitcher dropdown |
| POST | /api/auth/register | No | Registrar usuario — emite cookies `connex_access` + `connex_refresh` |
| POST | /api/auth/login | No | Login — emite cookies HttpOnly `connex_access` (15 min) + `connex_refresh` (7 días) |
| POST | /api/auth/refresh | Cookie `connex_refresh` | Rota `connex_access` sin requerir password — rate limited 5/15min |
| POST | /api/auth/logout | No (lee cookie) | Invalida `refreshTokenStore` y borra ambas cookies del cliente |
| POST | /api/auth/change-password | JWT | Cambiar contraseña |
| GET | /api/health | No | Estado del servidor |
| GET | /api/chat/conversations | JWT | Listar conversaciones — query params: `search`, `status`, `page`, `pageSize`, `filter=mine\|unassigned` |
| GET | /api/chat/conversations/:id | JWT | Ver conversación + mensajes |
| POST | /api/chat/conversations | JWT | Crear conversación |
| POST | /api/chat/conversations/:id/messages | JWT | Enviar mensaje |
| PUT | /api/chat/conversations/:id/assign | JWT | Asignar agente (legacy — tabla agents) |
| POST | /api/chat/conversations/:conversationId/assign-agent | JWT | Asignar miembro tenant — body `{ memberId }` — emite `conversationAssigned` Socket.IO |
| GET | /api/chat/conversations/export | JWT | Exportar CSV — query params opcionales: `from`, `to`, `channel`, `status` — BOM UTF-8, filename `conversaciones-YYYY-MM-DD.csv` |
| PUT | /api/chat/conversations/:id/status | JWT | Cambiar estado de conversación — body `{ status }` — valores: open/resolved/waiting |
| GET | /api/chat/quick-replies | JWT | Lista quick replies del tenant — Fase 6A |
| POST | /api/chat/quick-replies | JWT | Crear quick reply — body `{ shortcut, content }` — Fase 6A |
| DELETE | /api/chat/quick-replies/:id | JWT | Eliminar quick reply — Fase 6A |
| GET | /api/chat/conversation-statuses | JWT | Lista estados configurables del tenant — Fase 6A |
| POST | /api/chat/conversation-statuses | JWT | Crear estado — body `{ name, color }` — Fase 6A |
| PATCH | /api/chat/conversations/:id/status | JWT | Cambiar statusId de conversación — body `{ statusId }` — Fase 6A |
| GET | /api/contacts | JWT | Listar contactos |
| GET | /api/contacts/:id | JWT | Ver contacto |
| POST | /api/contacts | JWT | Crear contacto |
| PUT | /api/contacts/:id | JWT | Actualizar contacto |
| DELETE | /api/contacts/:id | JWT | Eliminar contacto |
| GET | /api/whatsapp/webhook | No | Verificación Meta |
| POST | /api/whatsapp/webhook | No | Mensajes entrantes Meta |
| GET | /api/whatsapp/config | JWT | Config WhatsApp |
| PUT | /api/whatsapp/config | JWT | Guardar config WhatsApp |
| POST | /api/whatsapp/send | JWT | Enviar mensaje WA |
| POST | /api/telegram/webhook | No | Updates Telegram |
| GET | /api/telegram/config | JWT | Config Telegram |
| PUT | /api/telegram/config | JWT | Guardar config Telegram — body solo `{ botToken }`. Backend auto-genera secretToken y webhookUrl desde APP_URL |
| GET | /api/telegram/info | JWT | Info del bot |
| POST | /api/telegram/send | JWT | Enviar mensaje Telegram |
| GET | /api/reports/stats | JWT | Métricas: totales, por canal, por día (query: `?range=day\|week\|month\|year`) |
| POST | /api/reports/generate | JWT | Encolar generación de reporte async — res: `202 { success: true, jobId }` — Sprint Escalabilidad |
| GET | /api/jobs/:jobId/status | JWT | Consultar estado de job async — res: `{ jobId, type, status, createdAt, completedAt, result, error }` — Sprint Escalabilidad |
| GET | /api/analytics/volume | JWT | Volumen conversaciones por día y por canal — Bloque 5 |
| GET | /api/analytics/response-time | JWT | Tiempo promedio primera respuesta global + por agente — Bloque 5 |
| GET | /api/analytics/agent-perf | JWT | Rendimiento por agente: assigned/resolved/pending/resolutionRate — Bloque 5 |
| GET | /api/analytics/messages | JWT | Mensajes enviados/recibidos total + breakdown por canal — Bloque 5 |
| GET | /api/notifications/prefs | JWT | Preferencias de notificación del usuario |
| PUT | /api/notifications/prefs | JWT | Guardar preferencias de notificación |
| GET | /api/channels/status | JWT | Estado de canales: isConnected, lastMessageAt, lastError, sharedQueueDepth |
| GET | /api/ai/config | JWT | Config IA del tenant — `apiKeyConfigured` indica si ANTHROPIC_API_KEY está definida; `hasCustomKey` indica si el tenant tiene BYOK configurado — Fase 3 + BILLING-IA-08 |
| PUT | /api/ai/config | JWT | Actualiza config IA — campos: isEnabled, autoReplyEnabled, escalationEnabled, escalationKeywords, systemPrompt, monthlyTokenLimit, customApiKey (BYOK: undefined/null/string; string requiere plan enterprise) — Fase 3 + BILLING-IA-08 |
| GET | /api/ai/usage | JWT | Tokens usados en el mes: tokensUsed, limit, percentage, resetDate — Fase 3 |
| POST | /api/ai/suggest-reply | JWT | Genera 3 sugerencias de respuesta IA — body: `{ conversationId, currentDraft? }` — res: `{ suggestions: string[] }` — throttle 1500ms/sesión — Fase 3 |
| GET | /api/pipeline/stages | JWT | Listar etapas del pipeline del tenant — Sprint 6 |
| POST | /api/pipeline/stages | JWT+admin/owner | Crear etapa — body: `{ name, color?, sortOrder?, isDefault? }` — Sprint 6 |
| PUT | /api/pipeline/stages/:id | JWT+admin/owner | Actualizar etapa — body: `{ name, color?, sortOrder?, isDefault? }` — Sprint 6 |
| DELETE | /api/pipeline/stages/:id | JWT+admin/owner | Eliminar etapa — 409 si tiene conversaciones asignadas — Sprint 6 |
| PATCH | /api/pipeline/conversations/:id/stage | JWT | Mover conversación a etapa — body: `{ stageId }` (null = quitar del pipeline) — Sprint 6 |
| GET | /api/workflows | JWT | Listar workflows del tenant — Fase 3 |
| GET | /api/workflows/:id | JWT | Ver workflow por ID — Fase 3 |
| POST | /api/workflows | JWT | Crear workflow — triggerType: keyword/channel/all, actionType: auto_reply/assign/tag — Fase 3 |
| PUT | /api/workflows/:id | JWT | Actualizar workflow (merge parcial) — Fase 3 |
| PATCH | /api/workflows/:id/toggle | JWT | Invertir isActive del workflow — Fase 3 |
| DELETE | /api/workflows/:id | JWT | Eliminar workflow — Fase 3 |
| GET | /api/knowledge-base | JWT | Listar artículos activos paginados — query: `?page&limit` — Fase 3 |
| GET | /api/knowledge-base/:id | JWT | Ver artículo por ID — Fase 3 |
| POST | /api/knowledge-base | JWT | Crear artículo — body: `{ title, content, category? }` — Fase 3 |
| PUT | /api/knowledge-base/:id | JWT | Actualizar artículo (merge parcial) — Fase 3 |
| DELETE | /api/knowledge-base/:id | JWT | Soft-delete artículo (isActive=0) — Fase 3 |
| POST | /api/knowledge-base/search | JWT | Buscar artículos por query en title+content — body: `{ query }` — Fase 3 |
| GET | /api/tags | JWT | Listar tags del tenant |
| POST | /api/tags | JWT | Crear tag — body: `{ name, color? }` |
| PUT | /api/tags/:id | JWT | Actualizar tag |
| DELETE | /api/tags/:id | JWT | Eliminar tag y sus asociaciones |
| GET | /api/tags/:id/conversations | JWT | Conversaciones con este tag |
| GET | /api/chat/conversations/:id/tags | JWT | Tags de una conversación |
| POST | /api/chat/conversations/:id/tags | JWT | Asociar tag — body: `{ tagId }` |
| DELETE | /api/chat/conversations/:id/tags/:tagId | JWT | Desasociar tag |
| GET | /api/tenants/:id/assignment-config | JWT | Config de asignación del tenant — incluye businessHours, timezone, afterHoursMessage |
| PUT | /api/tenants/:id/assignment-config | JWT | Actualizar config — `{ assignmentMode, defaultMaxConcurrent, businessHours (JSON string), timezone (IANA), afterHoursMessage, ... }` — Sprint 4 |
| GET | /api/tenants/:id/agent-load | JWT | Snapshot de carga de agentes |
| PUT | /api/agent/status | JWT | Agente actualiza su estado — `{ status: online\|away\|offline }` |
| GET | /api/contacts/:id/channels | JWT | Canales de comunicación del contacto |
| POST | /api/contacts/:id/channels | JWT | Vincular canal — body: `{ channel, channelUserId, channelUserName? }` |
| DELETE | /api/contacts/:id/channels/:channelId | JWT | Desvincular canal |
| GET | /api/contacts/:id/conversations | JWT | Historial 360° paginado — query: `?page&limit&status` |
| GET | /api/contacts/:id/stats | JWT | Métricas calculadas del contacto |
| GET | /api/tenants/:id/contact-fields | JWT | Definiciones de campos custom del tenant |
| POST | /api/tenants/:id/contact-fields | JWT | Crear campo custom — `{ fieldKey, label, fieldType, ... }` |
| PUT | /api/tenants/:id/contact-fields/:fieldId | JWT | Actualizar campo custom |
| POST | /api/pqr | JWT | Crear ticket PQR — body: `{ type, subject, description, contactId?, channel? }` → res: `{ ticket }` |
| GET | /api/pqr | JWT | Listar tickets — query: `?status&page=1&pageSize=20` → res: `{ total, items[], page, pageSize }` — `items` incluye `description`, `resolution`, `resolvedAt`, `closedAt` |
| GET | /api/pqr/:radicado | **Público** | Consultar estado por radicado (sin auth) — res: campos básicos sin description ni notas |
| PATCH | /api/pqr/:id/status | JWT | Cambiar estado — body: `{ status, resolution? }` → res: `{ ticket }` |
| GET | /api/pqr/:id/notes | JWT | Listar notas internas de un ticket → res: `{ notes[] }` |
| POST | /api/pqr/:id/notes | JWT | Agregar nota interna — body: `{ content, isInternal? }` → res: `{ note }` |
| GET | /api/chat/conversations/:id/summary | JWT | Resumen IA de la conversación — Fase 6C |
| GET | /api/chat/conversations/:id/comments | JWT+resolveTenant | Notas internas de la conversación — Fase 6C |
| POST | /api/chat/conversations/:id/comments | JWT+resolveTenant | Agregar nota interna — body: `{ content, mentions? }` — Fase 6C |
| DELETE | /api/chat/conversations/:id/comments/:commentId | JWT+resolveTenant | Eliminar nota interna (solo el autor) — Fase 6C |
| GET | /api/facebook/webhook | No | Verificación Meta (hub.challenge) — Fase 6C |
| POST | /api/facebook/webhook | No | Mensajes entrantes Facebook Messenger — HMAC-SHA256 — Fase 6C |
| GET | /api/facebook/config | JWT | Config Facebook Messenger del tenant — Fase 6C |
| PUT | /api/facebook/config | JWT+resolveTenant | Guardar config Facebook — body: `{ pageId, pageAccessToken, appSecret, verifyToken }` — Fase 6C |
| POST | /api/facebook/send | JWT+resolveTenant | Enviar mensaje por Facebook Messenger — Fase 6C |
| GET | /api/channels/email/config | JWT+resolveTenant | Config Email SMTP/IMAP del tenant — secrets omitidos — Fase 6D |
| POST | /api/channels/email/config | JWT+resolveTenant | Guardar config Email — body: `{ smtpHost, smtpPort, smtpUser, smtpPass, imapHost, imapPort, imapUser, imapPass }` — Fase 6D |
| POST | /api/channels/email/send | JWT+resolveTenant | Enviar email saliente — body: `{ to, subject, text, html? }` — Fase 6D |
| GET | /api/campaigns | JWT+resolveTenant | Listar campañas del tenant — Fase 6D |
| POST | /api/campaigns | JWT+resolveTenant | Crear borrador de campaña — body: `{ name, message, channel?, scheduledAt? }` — Fase 6D |
| POST | /api/campaigns/:id/send | JWT+resolveTenant | Disparar envío de campaña en background — Fase 6D |
| GET | /api/campaigns/:id/stats | JWT+resolveTenant | Estadísticas de envío de la campaña — Fase 6D |
| DELETE | /api/campaigns/:id | JWT+resolveTenant | Eliminar borrador — 409 si campaña activa o completada — Fase 6D |
| PATCH | /api/campaigns/:id/cancel | JWT+resolveTenant | Cancelar campaña en curso — 409 si no está en estado `sending` — DE-05 |
| GET | /api/campaigns/anti-spam-config | JWT+resolveTenant | Config de rate limiting por hora del tenant — NEG-03 |
| PUT | /api/campaigns/anti-spam-config | JWT+resolveTenant | Actualizar `hourlyRateLimit` (1-5000) — body: `{ hourlyRateLimit }` — NEG-03 |
| GET | /api/campaigns/optouts | JWT+resolveTenant | Listar números en lista de exclusión — NEG-03 |
| DELETE | /api/campaigns/optouts/:phone | JWT+resolveTenant | Eliminar opt-out por teléfono (URL-encoded) — NEG-03 |
| GET | /api/onboarding/status | JWT+resolveTenant | Estado del wizard de onboarding — res: `{ channelConnected, teamMemberInvited, quickReplyCreated, isComplete }` — NEG-01 |
| GET | /api/kb/documents | JWT+resolveTenant | Listar documentos KB del tenant — Fase 6B |
| POST | /api/kb/documents | JWT+resolveTenant+requireRole(owner/admin) | Agregar documento con chunking automático — body: `{ title, sourceType, content, sourceUrl? }` — Fase 6B, SEC-KB-01 |
| DELETE | /api/kb/documents/:id | JWT+resolveTenant+requireRole(owner/admin) | Eliminar documento y sus chunks — Fase 6B, SEC-KB-01 |
| GET | /api/kb/agents | JWT+resolveTenant | Listar agentes IA del tenant — Fase 6B |
| POST | /api/kb/agents | JWT+resolveTenant+requireRole(owner/admin) | Crear agente IA — body: `{ name, systemPrompt, isActive? }` — Fase 6B, SEC-KB-01 |
| PUT | /api/kb/agents/:id | JWT+resolveTenant+requireRole(owner/admin) | Actualizar agente IA — Fase 6B, SEC-KB-01 |
| DELETE | /api/kb/agents/:id | JWT+resolveTenant+requireRole(owner/admin) | Eliminar agente IA — Fase 6B, SEC-KB-01 |
| GET | /api/search | JWT+resolveTenant | Búsqueda full-text — query: `?q=texto&index=kb_articles` — no-op si sin Meilisearch — Fase 6E |
| GET | /api/billing/trial-status | JWT+resolveTenant | Estado del período de prueba del tenant — Fase 6E |
| POST | /api/billing/checkout | JWT+resolveTenant | Crear sesión de pago Stripe — body: `{ plan, successUrl, cancelUrl }` — Fase 6E |
| GET | /api/billing/subscription | JWT+resolveTenant | Estado actual de la suscripción Stripe — Fase 6E |
| POST | /api/billing/webhook | No | Webhook Stripe — verificado con STRIPE_WEBHOOK_SECRET — Fase 6E |
| POST | /api/billing/wompi/link | JWT+resolveTenant | Crear link de pago Wompi — body: `{ plan, amountInCents, currency }` — Fase 6E |
| POST | /api/billing/wompi/webhook | No | Webhook Wompi — verificado con HMAC-SHA256 — Fase 6E |
| GET | /api/billing/plans | JWT+resolveTenant | Catálogo de planes + plan activo del tenant — Fase 6E |
| POST | /api/billing/cancel | JWT+resolveTenant | Cancelar suscripción Stripe activa — Fase 6E |

**Rate limit auth:** 5 req/IP/15min en `/login`, `/register` y `/refresh`.

---

## Base de Datos — Tablas Activas

| Tabla | Columnas clave | Notas |
|-------|---------------|-------|
| tenants | id, name, slug, plan, maxAgents, isActive | 'default' pre-insertado |
| users | id, username, email, passwordHash, role | roles: admin/subadmin/tester/user |
| agents | id, name, email, status | status: available/busy/offline |
| tenant_members | id, tenantId↑, userId↑, role, permissions | UNIQUE(tenantId,userId) |
| conversations | id, name, channel, status, statusId↑, pipelineStageId↑, assignedTo↑, assignedToMember, tenantId, priority | pipelineStageId nullable → pipeline_stages (ventas); statusId nullable → conversation_statuses — Sprint 6 |
| quick_replies | id, tenantId↑, shortcut, content, createdAt | Frases pre-guardadas para respuesta rápida con trigger "/" — Fase 6A |
| conversation_statuses | id, tenantId↑, name, color, isDefault, sortOrder, createdAt | Estados configurables con color hex por tenant — Fase 6A |
| pipeline_stages | id, tenantId↑, name, color, sortOrder, isDefault, createdAt | Etapas del pipeline de ventas Kanban. 6 etapas seed para tenant default. DELETE 409 si hay conversaciones asignadas — Sprint 6 |
| messages | id, conversationId↑, senderId, content, messageType, deliveryStatus, metadata, tenantId | messageType: text/image/file/audio/video |
| whatsapp_channels | id, tenantId, phoneNumberId, accessToken⚠️, verifyToken, appSecret, lastMessageAt, lastError | accessToken NUNCA en GET |
| telegram_channels | id, tenantId, botUsername, botToken⚠️, webhookUrl, secretToken, lastMessageAt, lastError | botToken NUNCA en GET |
| instagram_channels | id (NVARCHAR(50) PK), tenantId, pageId, pageAccessToken⚠️, appSecret⚠️, verifyToken, isActive, lastMessageAt, lastError | pageAccessToken y appSecret NUNCA en GET. PK ya es NVARCHAR(50) — AUDIT-BAJO-01 RESUELTO 2026-06-24. |
| contacts | id, tenantId↑, name, email, phone, whatsappPhone, telegramId, company, tags, channel, channelUserId, lastName, jobTitle, leadScore, customerValue, sourceChannel, primaryContactId, deletedAt | status: lead/customer/churned/blocked — UQ_Contacts_ChannelIdentity |
| ai_configs | id, tenantId↑ UNIQUE, isEnabled, provider, modelName, systemPrompt, autoReplyEnabled, escalationEnabled, escalationKeywords(JSON), monthlyTokenLimit, aiPersona, allowGeneralKnowledge, useQuickRepliesAsSource | Config IA por tenant — 1 fila por tenant (upsert) — Fase 3. `aiPersona`(NVARCHAR(2000) NULL)/`allowGeneralKnowledge`(BIT default 1)/`useQuickRepliesAsSource`(BIT default 0) — COMP-03 |
| ai_interactions | id, tenantId↑, conversationId, messageId, prompt, response, tokensUsed, modelUsed, latencyMs, wasEscalated | Log de cada llamada IA — para usage tracking — Fase 3 |
| workflows | id, tenantId↑, name, triggerType, triggerValue, actionType, actionValue, isActive | Automatizaciones — max 20 activos por tenant — Fase 3 |
| knowledge_base | id, tenantId↑, title, content, category, isActive | Artículos RAG — soft-delete (isActive=0) — Fase 3 |
| tags | id, tenantId↑, name, color | Etiquetas por tenant — IX_Tags_Tenant |
| conversation_tags | id, conversationId↑, tagId↑, tenantId | Join table N:M — UQ_ConvTags |
| pqr_tickets | id, radicado UNIQUE, tenantId↑, contactId, type, subject, description, status, slaDeadline, slaBreached, resolution, resolvedAt, closedAt | type: peticion/queja/reclamo — IX_PqrTickets_Tenant_Status |
| agent_capacity | id, memberId↑(tenant_members), tenantId↑, currentStatus, activeConversations, maxConcurrentConversations, lastAssignedAt | currentStatus: online/away/offline/busy — UQ_AgentCapacity_Member |
| tenant_assignment_config | id, tenantId↑ UNIQUE, assignmentMode, defaultMaxConcurrent, maxQueueSize, queueTimeoutMinutes, overflowMessage, afterHoursMessage, businessHours, timezone, assignmentStrategy, roundRobinLastMemberId, newCustomerTeamMemberIds(JSON), returningCustomerTeamMemberIds(JSON) | assignmentMode: manual/automatic — 1 fila por tenant. `assignmentStrategy`(NVARCHAR(20) default `'load_based'`: `load_based`\|`round_robin`\|`shift_based`\|`customer_type`\|`language_based`) ortogonal a `assignmentMode` — COMP-05 |
| contact_channels | id, contactId↑, tenantId↑, channel, channelUserId, channelUserName, isPrimary, isActive, firstContactAt | UQ_ContactChannels_TenantChannelUser (filtered) — IX_ContactChannels_Contact |
| contact_custom_field_definitions | id, tenantId↑, fieldKey, label, fieldType, options, isRequired, displayOrder, isActive | UQ_ContactCustomField_TenantKey — fieldType: text/number/date/boolean/select |
| notification_prefs | id, userId↑, emailAlerts, newConversation, messageReceived, agentAssigned | UNIQUE(userId) — tabla EXISTENTE en initDb.js |
| conversation_audit | id, conversationId↑, userId, action, oldValue, newValue, createdAt | Registro inmutable de cambios de estado |
| roles | id, tenantId↑, name, permissions, isSystem | UNIQUE(tenantId, name) — roles granulares por tenant |
| tenant_invitations | id, tenantId↑, email, role, token (único), expiresAt, acceptedAt, createdBy | Invitaciones por email; token UUID de un solo uso |
| api_tokens | id, tenantId↑, name, tokenHash⚠️, lastUsedAt, expiresAt, createdBy, isActive | tokenHash NUNCA en GET — IX_ApiTokens_Tenant |
| pqr_notes | id, ticketId↑(pqr_tickets), tenantId↑, authorId, authorName, content, isInternal, createdAt | Notas internas de agentes sobre tickets PQR — ON DELETE CASCADE |
| billing_events | id, tenantId↑, eventType, resourceType, resourceId, quantity, metadata, createdAt | Eventos de consumo para billing — IX_BillingEvents_Tenant_Date — Bloque 5 |
| notifications | id, userId↑, tenantId↑, type, title, body, isRead, resourceId, resourceType, createdAt | Notificaciones en tiempo real — IX_Notifications_User_Read — FE-BAJA-01 |
| ai_agents | id, tenantId↑, name, systemPrompt, isActive, updatedAt | Agentes IA configurables por tenant — Fase 6B. Solo uno `isActive=1` por tenant — COMP-01 |
| ai_agent_actions | id, tenantId, agentId↑(ai_agents, CASCADE), actionType, isEnabled, instructions, createdAt, updatedAt | UNIQUE(agentId, actionType) — 5 actionType fijos (`close_conversation`, `assign_to_agent`, `update_lifecycle`, `update_tags`, `add_internal_comment`) — COMP-01 |
| kb_documents | id, tenantId↑, title, sourceType, sourceUrl, content, websiteSourceId | Documentos RAG. sourceType: text/url/pdf/website — Fase 6B. `websiteSourceId`(NVARCHAR(36) NULL) → `kb_website_sources`, sin FK real — COMP-02 |
| document_chunks | id, documentId↑(kb_documents), tenantId↑, chunkIndex, content | Fragmentos para búsqueda semántica — FK en CASCADE — Fase 6B |
| facebook_channels | id, tenantId↑, pageId, pageAccessToken⚠️, appSecret⚠️, verifyToken⚠️, isConnected | pageAccessToken, appSecret, verifyToken NUNCA en GET — Fase 6C |
| contact_pipeline | id, tenantId↑, contactId↑, stageId↑, notes, movedAt | UNIQUE(tenantId, contactId) — pipeline CRM — Fase 6C |
| conversation_comments | id, tenantId↑, conversationId↑, authorId↑, content, mentions(JSON) | Notas internas de agentes; mentions es array de userId — Fase 6C |

| campaign_optouts | id, tenantId↑, phone, optedOutAt, reason | UNIQUE(tenantId, phone) — lista de exclusión de campañas — NEG-03 |
| kb_website_sources | id, tenantId↑, sourceUrl, maxDepth, includeGlobs(JSON), excludeGlobs(JSON), resyncSchedule, status, jobId, lastError, lastSyncedAt, pagesIndexed | "Job padre" del crawler de sitio web para la KB. status: pending/in_progress/completed/failed. resyncSchedule: never/daily/weekly. IX_KbWebsiteSources_Tenant(tenantId,status) — COMP-02 |

**Columnas nuevas en tablas existentes (COMP-02/03/05 — migración `009_competitive_parity_comp02_comp03_comp05.sql`, 2026-07-13):**

| Tabla | Columna nueva | Tipo | Notas |
|-------|--------------|------|-------|
| `tenant_members` | `languages` | `NVARCHAR(MAX) NULL` (JSON array) | Idiomas ISO 639-1 que el agente puede atender, ej. `["es","en"]` — consumido por `assignmentStrategy='language_based'` — COMP-05. **No expuesto todavía por `tenantMembersController.js`** — ver `docs/PENDING.md` → `DEUDA-COMP05-01` |
| `contacts` | `language` | `NVARCHAR(10) NULL` | Idioma detectado/declarado del contacto, comparado contra `tenant_members.languages` — COMP-05 |

**Columnas nuevas en tablas existentes (Sprint 6B-6E):**

| Tabla | Columna nueva | Tipo | Notas |
|-------|--------------|------|-------|
| `conversations` | `aiSummary` | `NVARCHAR(MAX)` | Resumen IA generado al cerrar conversación — Fase 6C |
| `tenants` | `stripeCustomerId` | `NVARCHAR(100)` | ID de cliente en Stripe — Fase 6E |
| `tenants` | `stripeSubscriptionId` | `NVARCHAR(100)` | ID de suscripción activa en Stripe — Fase 6E |
| `tenants` | `trialEndsAt` | `DATETIME2` | Fecha de fin del período de prueba — Fase 6E |

**Columnas nuevas en tablas existentes (NEG-03 — Anti-spam):**

| Tabla | Columna nueva | Tipo | Notas |
|-------|--------------|------|-------|
| `campaigns` | `hourlyRateLimit` | `INT DEFAULT 1000` | Máximo de mensajes por hora que puede enviar la campaña |
| `campaigns` | `blockRate` | `FLOAT DEFAULT 0` | Tasa de bloqueo actual — `campaignBlockRateChecker.js` la actualiza cada 5 min |
| `campaigns` | `templateName` | `NVARCHAR(200) NULL` | Nombre de plantilla aprobada por Meta |
| `campaign_recipients` | `isOptedOut` | `BIT DEFAULT 0` | `1` si el destinatario está en `campaign_optouts` al momento del envío |

**↑** = Foreign Key | **⚠️** = Campo sensible, nunca devolver en GET

---

## Socket.IO — Eventos

| Evento | De→A | Payload |
|--------|------|---------|
| joinConversation | cliente→server | `{ conversationId }` |
| leaveConversation | cliente→server | `{ conversationId }` |
| sendMessage | cliente→server | `{ conversationId, content }` |
| message | server→room | `{ conversationId, message }` |
| agentAssigned | server→room | `{ conversationId, agentId }` |
| conversationAssigned | server→room | `{ conversationId, memberId }` |
| newWhatsAppMessage | server→todos | `{ conversation }` |
| newTelegramMessage | server→todos | `{ conversation }` |
| newInstagramMessage | server→room + broadcast | `{ conversation }` | Nuevo mensaje por Instagram — room `tenant:{tenantId}:conversation:{id}` + broadcast `tenant:{tenantId}` |
| conversationEscalated | server→room + todos | `{ conversationId, reason, sentiment, confidence }` — emitido por aiPipeline cuando sentimiento urgente o keyword de escalado — Fase 3 |

Room naming: `tenant:{tenantId}:conversation:{conversationId}` — los clientes hacen `joinConversation` con este formato. El formato legacy `conversation:{id}` fue eliminado (verificado 2026-06-11).

---

## Bugs Activos

> ⚠️ **Auditoría Integral 2026-07-03 — 9 agentes especializados.** Detectados bugs activos nuevos, incluyendo 1 CRÍTICO de seguridad y 5 CRÍTICOS de producto/datos. **No asumir "sin bugs activos" hasta leer esta tabla completa.** Detalle accionable completo en `docs/PENDING.md` → Deuda Técnica (bloque `AUDIT-*`).

| Severidad | Componente | Descripción |
|-----------|-----------|-------------|
| 🔴 CRÍTICO | `backend/src/controllers/telegramController.js:177` | **SEC-AUDIT-01 — ACTIVO.** `saveConfig` filtra `secretToken` completo en la respuesta de `PUT /api/telegram/config` (solo omite `botToken`). `secretToken` autentica webhooks entrantes de Telegram — su exposición permite falsificarlos. Fix: replicar el patrón ya correcto de `disconnectBot()` línea 129. Detalle en `docs/security/SECURITY.md`. |
| 🔴 CRÍTICO | `frontend/src/components/Inbox.jsx` | **AUDIT-CRIT-01 — ACTIVO.** `chatService` se usa en 5 líneas (101, 604, 714, 789, 814) pero nunca se importa — `ReferenceError` en runtime cuando el backend devuelve lista de conversaciones vacía (escenario típico de tenant nuevo). Además línea 789 llama `chatService.getConversation()`, método inexistente (es `getConversationById()`). Fix: <30 min. |
| 🔴 CRÍTICO | Multi-tenant (`resolveTenant.js`, rutas de config de canal, `tenantUtils.js`) | **AUDIT-MT-BLOCKER — ACTIVO.** `MULTI_TENANT_STRICT=true` rompe 5/12 tests de `multitenant.test.js` (verificado por ejecución real). Además, las rutas `/config` de WhatsApp/Telegram/Instagram/Facebook no usan `resolveTenant` — en modo estricto, cualquier tenant podría leer/sobrescribir credenciales de canal de otro tenant. **No activar `MULTI_TENANT_STRICT=true` en producción.** Detalle en `docs/deployment/MULTITENANT_ACTIVATION_CRITERIA.md` (corregido 2026-07-03). |
| 🔴 CRÍTICO | `backend/src/components/pages/PageLayout.jsx`, `frontend/src/components/Landing.jsx` | **AUDIT-CRIT-02 — ACTIVO.** Cero breakpoints responsive (`sm:`/`md:`/`lg:`) — rompe en cualquier viewport móvil real. Afecta landing + 8 páginas públicas. |
| 🔴 CRÍTICO | `backend/src/services/stripeService.js:215-237`, `wompiService.js:209-240` | **AUDIT-CRIT-03 — ACTIVO.** Pagos aprobados actualizan `tenants.plan` pero nunca insertan en `billing_events` — historial de facturación incompleto. |
| 🔴 CRÍTICO | `backend/src/middleware/authApiToken.js:60-68` vs `stripeService.js`/`wompiService.js` | **AUDIT-CRIT-04 — ACTIVO.** `tenants.subscriptionPlan` (legado, leído por rate limiting de API pública) vs `tenants.plan` (activa, escrita por pagos) — un tenant que hace upgrade sigue con el rate limit del plan gratuito. Bug de datos activo, no solo deuda documental. |
| 🔴 CRÍTICO | `backend/test/billing.test.js`, `backend/src/services/wompiService.js:200` | **AUDIT-CRIT-05 — ACTIVO.** Flujo de pagos Stripe/Wompi sin cobertura de tests de webhook (firma HMAC, payload malformado). `JSON.parse` sin try/catch propio en el webhook de Wompi cae a un catch que no loguea — malformado indetectable en producción. |
| ~~MEDIO~~ | ~~`frontend/src/services/authService.js:15`~~ | ~~BUG-NEW-02~~ **RESUELTO** 2026-06-01 — campo `companyName` corregido a `name`; el backend recibe el campo correcto y lo desestructura en `authController.js:123`. |
| ~~MEDIO~~ | ~~`frontend/src/components/Contacts.jsx`~~ | **RESUELTO** — `NewContactForm` completo con validación frontend (`name` requerido), submit handler con `setSaving`, estado de error en UI, y `contactsService.createContact` conectado al backend. Flujo probado en `contacts.test.js` (12 casos). |
| ~~DEUDA~~ | ~~.env / git history~~ | ~~SEC-01~~ CERRADO — JWT_SECRET y MSSQL_PASSWORD rotados; backend/.env nunca commiteado; .gitignore verificado |
| ~~DEUDA~~ | ~~whatsappController~~ | ~~SEC-05~~ CERRADO — accessToken nunca llega a respuesta HTTP; receiveWebhook solo lee appSecret internamente |
| ~~DEUDA~~ | ~~App.jsx~~ | ~~SEC-09~~ CERRADO — readStoredToken() valida expiración del JWT antes de marcar isAuthenticated=true |
| ~~DEUDA~~ | ~~errorHandler.js~~ | ~~SEC-10~~ CERRADO — errores 5xx devuelven mensaje genérico en producción; detalles solo en logs del servidor |
| ~~DEUDA~~ | ~~authController~~ | **SEC-14 RESUELTO** 2026-06-01 — `POST /api/auth/refresh` implementado; access token 15 min; refresh token 7 días en cookie HttpOnly |
| ~~DEUDA~~ | ~~api.js~~ | **SEC-08 RESUELTO** 2026-06-01 — JWT ya no vive en localStorage; `withCredentials: true`; interceptor silencioso de refresh ante `TOKEN_EXPIRED` |
| ~~CRÍTICO~~ | ~~`backend/src/index.js`~~ | ~~Bug A~~ **RESUELTO** 2026-06-02 — CORS `methods` incluye `'PATCH'`; el preflight del browser ya no bloquea `PATCH /api/chat/conversations/:id/assign`. |
| ~~ALTO~~ | ~~`backend/src/controllers/authController.js`~~ | ~~Bug B~~ **RESUELTO** 2026-06-02 — `refresh()` hace lookup del usuario completo antes de firmar; `request.user.email` y `request.user.role` ya no quedan `undefined` tras el primer refresh. |
| ~~ALTO~~ | ~~`frontend/src/services/socketService.js` + `Inbox.jsx`~~ | ~~BUG-RT-01~~ **RESUELTO** 2026-06-02 — `socketService.on*` acumulaba listeners sin cleanup; reconexión del socket perdía membresía de rooms. `on*` ahora devuelven `off()`; `activeConversationId` + re-join en evento `connect`; `Inbox.jsx` cleanup llama `off*`. |
| ~~DEUDA~~ | ~~sqlServer.js~~ | ~~trustServerCertificate: true hardcodeado~~ — **CERRADO** 2026-06-03 — `process.env.NODE_ENV !== 'production'` |
| ~~ALTA~~ | ~~index.js + socketService.js~~ | ~~SEC-NUEVO-01~~ **RESUELTO** 2026-06-03 — Socket.IO autentica conexiones via cookie `connex_access` en handshake; `socket.userId/email/role` inyectados |
| ~~ALTA~~ | ~~index.js~~ | ~~SEC-NUEVO-02~~ **RESUELTO** 2026-06-03 — `handleSendMessage()` persiste en DB antes del broadcast; emite `error` al emisor si falla |
| ~~MEDIA~~ | ~~authController.js~~ | ~~SEC-NUEVO-03~~ **RESUELTO** 2026-06-03 — `MAX_REFRESH_STORE_SIZE = 10000` + `evictOldestRefreshToken()` |
| ~~BAJA~~ | ~~index.js~~ | ~~SEC-NUEVO-04/05/06~~ **RESUELTOS** 2026-06-03 — CORS RegExp, helmet@11, TLS condicional |
| ~~MENOR~~ | ~~Login.jsx~~ | ~~BUG-MIN01..04~~ **RESUELTOS** 2026-06-03 — Recuérdame funcional (30d cookie), links toast, OAuth toast, companyName persistido |
| ~~STARTUP~~ | ~~index.js, messageQueue.js~~ | ~~START-01..04~~ **RESUELTOS** 2026-06-03 — Socket.IO antes de listen, ioredis sin retry, helmet v11, CORS cualquier puerto localhost |
| ~~MEDIO~~ | ~~`frontend/src/services/reportsService.js`~~ | ~~BUG-M04~~ **RESUELTO** (verificado 2026-06-03) — `reportsService.getStats` ya devuelve `{ totals, byChannel, byDay }` sin doble `res.data.data`. |
| ~~MEDIO~~ | ~~`frontend/src/services/chatService.js`~~ | ~~BUG-M05~~ **RESUELTO** (verificado 2026-06-03) — `chatService` ya es objeto literal con doble export. |
| ~~MEDIO~~ | ~~`backend/src/services/contactsService.js`~~ | ~~BUG-M06~~ **RESUELTO** (verificado 2026-06-03) — `updateContact` hace SELECT tras UPDATE; devuelve registro completo en ambas ramas. |
| ~~MEDIO~~ | ~~`backend/src/services/channelStatusService.js`~~ | ~~BUG-M07~~ **RESUELTO** 2026-06-03 — `queueDepth` → `sharedQueueDepth`; nombre comunica que la cola in-process es global. `ChannelStatusPanel.jsx` y `channels.test.js` actualizados. 52/52 tests. |
| ~~MEDIO~~ | ~~`backend/src/queues/messageQueue.js`~~ | ~~SEC-16/SEC-11~~ **CONFIRMADO RESUELTO** 2026-06-03 — `messageQueue.js` guarda `fastifyServer` en `startWorker(server)`; `emitChannelResult()` emite `emitToRoom`/`emitBroadcast` tras `processIncomingWebhook`; mensajes llegan al frontend con Redis activo. 55/55 tests. |
| ~~BAJO-MEDIO~~ | ~~`backend/src/index.js`~~ | ~~SEC-17/SEC-13~~ **CONFIRMADO RESUELTO** 2026-06-03 — `joinConversation` llama `chatService.getConversationById` antes de `socket.join`; emite `error` si conversación no existe; 3 tests en `channels.test.js`. 55/55 tests. |
| ~~BAJA~~ | ~~`backend/src/utils/devConfigStore.js`~~ | ~~SEC-15~~ **CONFIRMADO RESUELTO** 2026-06-03 — guard `IS_PRODUCTION` en `loadDevConfig`/`saveDevConfig`; `backend/data/` en `.gitignore`. |
| ~~ALTO~~ | ~~`backend/src/controllers/whatsappController.js:65,126`, `backend/src/controllers/telegramController.js:38,120`, `backend/src/queues/messageQueue.js:46`, `backend/src/controllers/chatController.js:90`~~ | **BUG-CRITICO-RT-02 RESUELTO** — Verificado 2026-06-11: todos los archivos ya usan `tenant:${tenantId}:conversation:${id}`. Búsqueda de patrón legacy devuelve 0 resultados en `backend/src/`. Ver PENDING.md para detalle. |
| ~~DEUDA/BAJA~~ | ~~`backend/src/controllers/authController.js`~~ | ~~**SEC-17-refresh / DT-SEC-17**~~ **RESUELTO 2026-06-17** — refresh token store migrado a jerarquía Redis → DB → Map en memoria. `tryInitRedis()` invocada en startup. Activa con `REDIS_URL` en `.env`. |
| ~~DEUDA/MODERADO~~ | ~~`backend/package.json` + `mssql@9.3.2`~~ | ~~**ALTO-04**~~ **RESUELTO 2026-06-17** (3d9b3a3) — `mssql@12.5.5` instalado, CVE GHSA-m5vv-6r4h-3vj9 eliminado, `engines.node` actualizado a `>=18.19.0`. 257/257 tests verdes. |
| ~~DEUDA/ALTO~~ | ~~`backend/package.json` + `fastify@4.24.0`~~ | ~~**ALTO-05**~~ **RESUELTO 2026-06-17** — `fastify@5.8.5` instalado. 7 plugins actualizados a versiones Fastify-5-compat: `@fastify/cookie@10`, `@fastify/cors@11`, `@fastify/helmet@13`, `@fastify/rate-limit@10`, `@fastify/swagger@9`, `@fastify/swagger-ui@5`, `ws@8.21.0` (via npm audit fix). 3 CVEs eliminados (GHSA-mrq3, GHSA-jx2c, GHSA-444r). 257/257 tests verdes. |
| ~~DEUDA/MODERADO~~ | ~~`frontend/package.json` + `vite@4.3.9`~~ | ~~**ALTO-06**~~ **RESUELTO 2026-06-14** — vite@8.0.16 + @vitejs/plugin-react@6.0.2 instalados. `npm audit` → 0 vulnerabilidades. `appType: 'spa'` reemplaza `historyApiFallback`. Build ok. Commit bbdd895. |
| ~~DEUDA/BAJA~~ | ~~8 controllers del backend~~ | ~~**DT-MT-04**~~ **RESUELTO 2026-06-08** — Todos los controllers con routes `[auth, resolveTenant]` usan `request.tenantId` directo. Incluye: `aiController`, `knowledgeBaseController`, `workflowsController`, `tagsController`, `pqrController`, `assignmentController`, `crmContactsController`, `contactsController`, `exportController`, `analyticsController`, `reportsController`, `chatController`. `whatsappController`/`telegramController` mantienen fallback intencional (sus routes no registran `resolveTenant`). 225/225 tests. |
| ~~DEUDA/BAJA~~ | ~~`TenantSwitcher.jsx`~~ | ~~**DT-MT-07-UI**~~ — **RESUELTO 2026-06-08** — `GET /api/auth/tenants` implementado (controller + ruta ya existían), `authService.getTenants()` añadido en frontend, `TenantSwitcher.jsx` reescrito con `useEffect` + patrón `cancelled` + lista dinámica; oculto si `tenants.length < 2`. 227/227 tests. |
| ~~DEUDA/BAJA~~ | ~~`frontend/src/components/OnboardingWizard.jsx`~~ | ~~**DT-MT-06-UI**~~ — **RESUELTO 2026-06-09** (verificado en auditoría) — `AcceptInvitation.jsx` existe con implementación completa. Ruta `/accept-invitation` registrada en `App.jsx:172-174`. Llama `tenantMembersService.acceptInvitation(token)`. Maneja estados: loading, success, error, sin-auth. |
| ~~DEUDA/BAJA~~ | ~~`backend/src/controllers/authController.js:600`~~ | ~~**DT-LOG-01**~~ — **RESUELTO** (verificado 2026-06-11) — `authController.js:600` ya usa `request.log.error({ err }, 'getTenants error')`. Fix ya aplicado en sesión anterior. |
| ~~CRÍTICO~~ | ~~`backend/src/utils/aiPipeline.js` líneas 69,76~~ | ~~**BUG-CRÍTICO-05**~~ — **RESUELTO 2026-06-11** — `persistAiReply` y `buildConversationHistory` ahora propagan `tenantId` a `chatService.addMessage` y `chatService.getConversationById`. 225/225 tests. |
| ~~ALTO~~ | ~~`backend/src/utils/aiPipeline.js` línea 140~~ | ~~**BUG-ALTO-06**~~ — **RESUELTO 2026-06-11** — resuelto junto con BUG-CRÍTICO-05. Historial de conversación IA correcto para todos los tenants. |
| ~~MEDIO~~ | ~~`backend/src/services/aiService.js` línea 252~~ | ~~**BUG-MEDIO-07**~~ — **RESUELTO 2026-06-11** — variable `hasRealId` clarifica la detección `isNew` en `saveAiConfig`. Evita false positive cuando DB falla y luego se restaura. |
| ~~ALTO~~ | ~~`backend/src/routes/whatsappRoutes.js`, `backend/src/controllers/whatsappController.js`~~ | ~~**FIX-MT09-1**~~ — **RESUELTO 2026-06-13** — ruta `/send` ahora usa `preHandler: [auth, resolveTenant]`. `sendReply` usa `request.tenantId` directo en lugar de `request.user?.tenantId` (stale). |
| ~~ALTO~~ | ~~`backend/src/routes/telegramRoutes.js`, `backend/src/controllers/telegramController.js`~~ | ~~**FIX-MT09-2**~~ — **RESUELTO 2026-06-13** — ídem FIX-MT09-1 para canal Telegram. |
| ~~BAJA~~ | ~~`backend/src/controllers/chatController.js`~~ | ~~**FIX-MT09-3**~~ — **RESUELTO 2026-06-13** — `resolveTenantId` usa `??` en lugar de `||` para que string vacío `''` no caiga al default. |
| ~~MEDIO/SEGURIDAD~~ | ~~`backend/src/controllers/authController.js`~~ | ~~**DB-MEDIO-01**~~ **RESUELTO 2026-06-15** — `hashRefreshToken()` SHA-256. `saveRefreshTokenInDb` guarda el hash; `resolveStoredRefreshToken` retorna `{ value, source }`; `refresh()` hashea cookie cuando `source='db'`. Fallback memoria sin cambios. |
| ~~MEDIO/PERFORMANCE~~ | ~~`backend/src/services/chatService.js`~~ | ~~**DB-MEDIO-02**~~ **RESUELTO 2026-06-15** — `fetchConversationsForExport` usa `LEFT JOIN dbo.messages m ON m.conversationId = c.id` + `COUNT(m.id) GROUP BY`. Una sola pasada; predicados WHERE con alias `c.` para compatibilidad con JOIN. |
| ~~MEDIO/UX~~ | ~~`frontend/src/components/Header.jsx`~~ | ~~**FE-MEDIO-01**~~ **RESUELTO 2026-06-15** — `VIEW_TITLES` completo: analytics, pqr, knowledge-base, automations, whatsapp-setup. Detectado auditoría 2026-06-14. |
| ~~MEDIO/UX~~ | ~~`backend/src/services/userService.js:43`, `backend/src/db/initDb.js:95`~~ | ~~**BE-MEDIO-02**~~ **RESUELTO 2026-06-16** — `findUserByIdInDb` filtraba `isActive = 1` excluyendo usuarios pre-migración (isActive=NULL). Fix: condición cambiada a `(isActive = 1 OR isActive IS NULL)`. Migración idempotente `UPDATE dbo.users SET isActive = 1 WHERE isActive IS NULL` agregada en initDb.js para normalizar filas existentes en arranque. Resuelve error "No se pudo guardar en el servidor" en Settings → General. |
| ~~ALTO/QA~~ | ~~`backend/test/channels.test.js`~~ | ~~**QA-ALTO-01**~~ **RESUELTO 2026-06-15** — 6 tests en bloque `Webhook signature validation (QA-ALTO-01)`: WhatsApp sin/con appSecret firma inválida, firma válida; Telegram sin secretToken (403 secure default), token incorrecto (403), token correcto (200). 243/243 tests. |
| ~~ALTO/QA~~ | ~~`backend/src/index.js` — Socket.IO~~ | **QA-ALTO-02** — **RESUELTO 2026-06-16** — 7 tests Socket.IO reales en `backend/test/socketio.test.js`. `socket.io-client@4.8.3` en devDependencies. |
| ~~BAJO~~ | ~~`backend/src/db/sqlServer.js:38`~~ | ~~**BE-BAJO-01**~~ **RESUELTO 2026-06-15** — `encrypt: process.env.NODE_ENV === 'production'`. TLS activo en producción, desactivado en desarrollo. Consistente con `trustServerCertificate`. |
| ~~BAJO~~ | ~~`backend/src/db/initDb.js`~~ | ~~**DB-BAJO-01**~~ **RESUELTO 2026-06-17** — `IX_Users_Email` (UNIQUE sobre `dbo.users(email)`) e `IX_ConvTags_TagId` (sobre `dbo.conversation_tags(tagId)`) agregados en `migrateTenantPhase5Indexes()` en `initDb.js` líneas 1071-1086. |
| ~~MEDIO/UX~~ | ~~`frontend/src/components/PQR.jsx:335`~~ | ~~**FE-MEDIO-03**~~ **RESUELTO 2026-06-17** (commit 8fe6276) — Estado `noteError` en `NotesPanel`; `catch {}` → `setNoteError(...)`; mensaje inline rojo visible al fallar. |
| ~~BAJO/SEGURIDAD~~ | ~~`backend/src/routes/pqrRoutes.js`~~ | ~~**SEC-BAJO-03**~~ **RESUELTO 2026-06-17** — `config: { rateLimit: { max: 20, timeWindow: 60000 } }` agregado al endpoint `GET /api/pqr/:radicado` usando `@fastify/rate-limit`. |
| ~~BAJO~~ | ~~`frontend/src/components/PQR.jsx`~~ | ~~**FE-BAJA-03**~~ **RESUELTO 2026-06-17** — 32 clases `gray-*` migradas a `slate-*` y 14 clases `blue-*` migradas a `indigo-*` en PQR.jsx. |
| ~~BAJA/UX~~ | ~~`frontend/src/components/Header.jsx` — Bell de notificaciones~~ | ~~**FE-BAJA-01**~~ **RESUELTO 2026-06-17** — `NotificationsBell.jsx` con badge contador, dropdown, marcar individual/todas leídas, push en tiempo real. `GET/PUT /api/agent/status` + `GET /api/notifications` + `PATCH /:id/read` + `PATCH /read-all`. Tabla `dbo.notifications` con índices. 10 tests nuevos — 260/260 total. |
| ~~BAJA/UX~~ | ~~`frontend/src/services/knowledgeBaseService.js`, `frontend/src/components/KnowledgeBase.jsx`, `frontend/src/components/Workflows.jsx`, `frontend/src/hooks/useAiConfig.js`~~ | ~~**KB-FE-01/02/03**~~ **RESUELTO 2026-06-17** — (1) Paginación base-0: `page=1` → `page=0` en `knowledgeBaseService.js`; el backend usa `offset = page * pageSize` (base-0), el default 1 saltaba los primeros 20 artículos. (2) Update optimista: `handleModalSaved` ahora hace prepend/replace-in-place en el estado local sin round-trip GET. (3) Deserialización: `res.data?.items` → `res?.items` en KnowledgeBase.jsx, `res.data?.articles` → `res?.articles`, `res.data?.workflows` → `res?.workflows`, `res.data?.config` → `res?.config`; el interceptor de `api.js` ya desenvuelve `response.data` y `sendSuccess` usa spread plano. |
| ~~CRÍTICO/SEGURIDAD~~ | ~~`backend/src/db/testConnection.js:13,27,41`~~ | ~~**SEC-CRIT-01**~~ **RESUELTO** — contraseña hardcodeada eliminada del archivo; archivo movido a `.gitignore`. |
| ~~**ALTO/DATOS**~~ | ~~`backend/src/services/tenantMembersService.js:235-254`~~ | ~~**DB-ALTO-01**~~ **RESUELTO 2026-06-14** — `acceptInvitation` usa `pool.transaction()`. SELECT + UPDATE + INSERT en un solo scope. Rollback si cualquier operación falla. `buildMemberRecord` extraído (DRY). 229/229 tests. |
| ~~**ALTO/DATOS**~~ | ~~`backend/src/services/crmContactsService.js:125-168`~~ | ~~**DB-ALTO-02**~~ **RESUELTO 2026-06-14** — `createContactWithChannel` usa `pool.transaction()`. Los dos INSERTs corren atómicamente. Rollback si el INSERT en `contact_channels` falla. SELECT final fuera de la transacción (ya committed). 229/229 tests. |
| ~~**ALTO/FRONTEND**~~ | ~~`frontend/src/services/apiTokensService.js`~~ | ~~**FE-ALTO-01**~~ **RESUELTO 2026-06-14** — `listTokens` retorna `res.tokens`. `createToken` retorna `res` completo con rawToken/tokenId en raíz. `revokeToken` no retorna valor. `Settings.jsx:965` construye `newTokenEntry` con `result.tokenId` como `id`. Panel API Tokens funcional. |
| ~~MEDIO~~ | ~~`backend/src/controllers/assignmentController.js:39`~~ | ~~**BE-MEDIO-01**~~ **RESUELTO** — `getTeamLoadSnapshot` ya usa `sendSuccess(reply, snapshot)`. |
| ~~MEDIO/PERFORMANCE~~ | ~~`backend/src/services/crmContactsService.js:27-87`~~ | ~~**DB-MEDIO-03**~~ **RESUELTO** — `findOrCreateContactByChannel` consolidado con UNION/LEFT JOIN. |
| ~~MEDIO/PERFORMANCE~~ | ~~`backend/src/services/crmContactsService.js:323-347`~~ | ~~**DB-MEDIO-04**~~ **RESUELTO** — `getContactStats` movido a SQL con `COUNT`/`GROUP BY`. |
| ~~MEDIO/DB~~ | ~~`backend/src/db/initDb.js:972-975`~~ | ~~**DB-MEDIO-05**~~ **RESUELTO 2026-06-15** — `migrateTenantPhase5Indexes` elimina `IX_Contacts_Tenant` con `DROP INDEX IF EXISTS`. Solo permanece `IX_Contacts_Tenant_Status_Created` (filtered). |
| ~~MEDIO/DB~~ | ~~`backend/src/db/initDb.js`~~ | ~~**DB-MEDIO-06**~~ **RESUELTO 2026-06-15** — `migrateTenantPhase5Indexes` crea `IX_Messages_Conversation ON dbo.messages(conversationId, createdAt)`. |
| ~~MEDIO/UX~~ | ~~`frontend/src/components/Analytics.jsx:412-413`~~ | ~~**FE-MEDIO-02**~~ **RESUELTO 2026-06-15** — `VolumeChart` y `ChannelPieChart` renderizan `<ChartEmptyState>` cuando no hay datos. |
| ~~MEDIO/QA~~ | ~~`backend/src/middleware/checkUsageLimits.js`~~ | ~~**QA-MEDIO-01**~~ **RESUELTO 2026-06-15** — `backend/test/billing.test.js` con 8 tests: in-memory skip, DB allow/block 429, fail-open, reset ciclo vencido. Mock pool sin SQL Server real. |
| ~~MEDIO/QA~~ | ~~`backend/src/routes/`~~ | ~~**QA-MEDIO-02**~~ **RESUELTO 2026-06-15** — `GET /api/tenants/:id/usage` registrado en `tenantMembersRoutes.js:18`. `getTenantUsage` en `tenantMembersController.js` retorna `{ usage: {...} }` con fallback a `FREE_PLAN_USAGE_DEFAULTS`. |
| ~~BAJO/SEGURIDAD~~ | ~~`backend/src/services/telegramService.js:39` / `whatsappService.js:40`~~ | ~~**DB-BAJO-02**~~ **RESUELTO 2026-06-14** — `secretToken` en `SENSITIVE_FIELDS` de `telegramService.js`; `verifyToken` en `SENSITIVE_FIELDS` de `whatsappService.js`. `fetchSafeConfig` los omite en todos los GET de config de canal. |
| ~~BAJO/DB~~ | ~~`backend/src/db/initDb.js:935`~~ | ~~**DB-BAJO-03**~~ **RESUELTO 2026-06-14** — `createBillingEventsTable` corregido de `GETUTCDATE()` a `SYSUTCDATETIME()`. |
| ~~BAJO/DB~~ | ~~`backend/src/db/initDb.js:936`~~ | ~~**DB-BAJO-04**~~ **RESUELTO 2026-06-14** — `CREATE INDEX IX_BillingEvents_Tenant_Date` extraído fuera del bloque `IF NOT EXISTS` de la tabla. Usa patrón `IF NOT EXISTS (SELECT FROM sys.indexes...)` independiente. |
| ~~BAJO~~ | ~~`backend/src/services/analyticsService.js:55-74`~~ | ~~**BE-BAJO-03**~~ **RESUELTO 2026-06-14** — `buildFallbackResponseTime()` y `buildFallbackAgentPerf()` usan constantes fijas `DEMO_AGENT_ANA_ID`, `DEMO_AGENT_CARLOS_ID`, `DEMO_AGENT_MARIA_ID`. Import de `uuid` eliminado. IDs estables entre renders. |
| ~~BAJO~~ | ~~`backend/src/services/userService.js:97-100`~~ | ~~**BE-BAJO-04**~~ **RESUELTO 2026-06-15** — `updateProfile` verifica existencia en `inMemoryProfileOverrides` y en `authController.inMemoryUsers`. Si el userId no existe en ninguno, retorna `null`. |
| ~~BAJO/QA~~ | ~~`backend/test/` — 7 archivos~~ | ~~**QA-DEUDA-01**~~ **RESUELTO 2026-06-15** — `extractCookieValue` y `normalizeCookieHeaders` exportadas desde `test/helpers/buildApp.js`. Implementaciones inline eliminadas de 12 archivos de test. |

| ~~MEDIO/UX~~ | ~~`frontend/src/components/channels/TelegramPanel.jsx`, `frontend/src/services/telegramService.js`, `backend/src/controllers/telegramController.js`, `backend/src/services/telegramService.js`~~ | ~~**FIX-TG-01**~~ **RESUELTO 2026-06-22** (commit 575f9d9) — TelegramPanel: botón "Desconectar" visible solo con `isConnected=true`; mensaje de error descriptivo por timeout. `disconnectBot()` en controller limpia toda la config. `callTelegramApi` tiene timeout 25s. `saveConfig` frontend timeout 30s, body solo `{ botToken }` (eliminados `webhookUrl` y `secretToken` legacy). |
| ~~MEDIO/UX~~ | ~~`backend/src/services/chatService.js`, `frontend/src/components/Inbox.jsx`~~ | ~~**FIX-INBOX-01**~~ **RESUELTO 2026-06-22** — `chatService.addMessage` en memoria actualiza `conv.lastMessageAt`. `fetchConversations` en memoria ordena por `lastMessageAt\|\|createdAt` DESC (espeja ORDER BY de SQL Server). `Inbox.jsx` handlers `onNewTelegramMessage`/`onNewWhatsAppMessage` siempre mueven la conversación al tope de la lista. |

> Auditoría integral 2026-06-14 (vigésimoctava pasada): 5 agentes especializados con lectura directa de código fuente. Todos los bugs detectados en esa auditoría fueron RESUELTOS (SEC-CRIT-01, DB-ALTO-01, DB-ALTO-02, FE-ALTO-01, DB-MEDIO-01..06, FE-MEDIO-01/02, QA-MEDIO-01/02, todos los BAJOS). Único ítem diferido de esa ronda: DB-BAJA-01 (consolidar contacts.channel con contact_channels — Fase 6).
>
> ⚠️ **Auditoría integral 2026-07-03 (vigésimonovena pasada): 9 agentes especializados.** El bloqueador `MULTI_TENANT_STRICT`, los 5 CRÍTICOS de producto/datos y los 8 hallazgos `AUDIT-ALTO-01` a `08` detectados en esa auditoría fueron **RESUELTOS Y VERIFICADOS 2026-07-04** (ver `docs/COMPLETED.md`). **Sigue activo:** 1 CRÍTICO de seguridad (Telegram `secretToken` filtrado — `AUDIT-SEC-01`) y los hallazgos MEDIO/BAJO restantes de la misma auditoría (ver `docs/PENDING.md` → Deuda Técnica). Conteo real de tests verificado 2026-07-04: backend 506/506 pass (16/16 en modo `MULTI_TENANT_STRICT=true`), frontend 24/24 pass.

---

## Estado del Proyecto

**Fase actual:** NEG-01/NEG-02/NEG-03 COMPLETADOS 2026-07-01. Sprint Escalabilidad y Seguridad COMPLETADO 2026-06-29 — Fases 1-5 + 6A-6E CERRADAS, **incluida Fase 6B "Conocimiento Base Entrenable"** (backend + UI de frontend completos, cerrada formalmente 2026-07-07 — ver `docs/COMPLETED.md`). Auditoría Integral 2026-07-03: bloqueador Multi-Tenant + 5 CRÍTICOS RESUELTOS 2026-07-04. Auditoría Integral 2026-07-05: CRÍTICO `AUDIT-SEC-01` (Telegram `secretToken` filtrado) y las 14 tareas MEDIO restantes (WhatsApp `verifyToken`, cifrado SMTP/IMAP, transacciones en `deleteStage`/`deleteTag`/`addDocument`, ~20 schemas Fastify endurecidos, rate limit en 4 rutas costosas, límite WhatsApp 1024 chars, dead-letter de `jobQueue.js`, DRY del wrapper https de canales, ConfirmModal/retry/fixes de frontend) RESUELTAS Y VERIFICADAS. Auditoría Integral 2026-07-05 (tarde): los 4 hallazgos BAJO restantes (N+1 en campañas y KB, transacción `deleteDocument`, `getActiveAgent` muerta) RESUELTOS; radicado PQR evaluado como riesgo aceptado. 2026-07-07: `AUDIT-SEC-02` (nodemailer, ALTO) + `SEC-AUDIT-04` (HSTS) cerrados; Conocimiento Base Entrenable cerrada formalmente con `SEC-KB-01` resuelto. **593/593 tests backend + 54/54 tests frontend** (verificado en directo 2026-07-07), `npm audit --production` **0 vulnerabilidades**. Pendiente de aprobación humana: ejecutar el script de backfill de cifrado de email antes del deploy (ver `docs/PENDING.md`). Ver `docs/COMPLETED.md` para historial completo.

**NEG-01 a NEG-03 (commit 2026-07-01) — Resumen:**
- NEG-01: Onboarding wizard 3 pasos — `onboardingService.js`, `onboardingController.js`, `onboardingRoutes.js`, `OnboardingWizard.jsx` rediseñado, `GET /api/onboarding/status`, 16 tests
- NEG-02: Emails transaccionales — `transactionalEmailService.js` (bienvenida/invitación/trial/SLA), hooks en register e invite, no-op sin SMTP, 12 tests
- NEG-03: Anti-spam campañas — tabla `campaign_optouts`, columnas `hourlyRateLimit`/`blockRate`/`templateName`/`isOptedOut`, `campaignAntiSpamService.js`, `campaignBlockRateChecker.js`, 4 endpoints, `CampaignBlockRateAlert.jsx`, 10 tests

**Sprint 6B-6E (commit 9f4eda5) — Resumen:**
- Fase 6B: IA Entrenable — `knowledgeBaseDocumentService.js` (chunking RAG), `aiAgentService.js` (CRUD agentes IA), `kbRoutes.js` (/api/kb), `aiService.js` ampliado con Groq/Cloudflare Workers AI/Gemini + `appendDocumentChunkContext`
- Fase 6C: Canales + CRM + IA — `facebookService.js` (Facebook Messenger HMAC-SHA256), `facebookRoutes.js`, `commentsService.js` (notas internas), `conversationSummaryService.js` (resúmenes IA fire-and-forget), pipelineService ampliado, ContactContextPanel tabs + brand icons
- Fase 6D: Campañas + Email — `campaignService.js` (bulk batch 10, delay 300ms), `emailService.js` (SMTP/IMAP), `emailRoutes.js`, `campaignRoutes.js`
- Fase 6E: Billing + Infra — `stripeService.js`, `wompiService.js`, `plansService.js`, `billingRoutes.js`, `searchService.js` (Meilisearch no-op), `errorTracker.js` (GlitchTip no-op), `logger.js` (Axiom no-op), `AiUsagePanel.jsx`, `billingService.js` (frontend)
- Guards ARQU-01: 10 consumidores de DEFAULT_TENANT_ID protegidos para MULTI_TENANT_STRICT=true
- DB: 6 tablas nuevas (ai_agents, kb_documents, document_chunks, facebook_channels, contact_pipeline, conversation_comments); 4 columnas nuevas (conversations.aiSummary, tenants.stripeCustomerId, tenants.stripeSubscriptionId, tenants.trialEndsAt)

**Fase 5 — Estado por bloque (actualizado 2026-06-22, Sprint fixes Telegram + ngrok + inbox):**

| Bloque | Estado | Detalle |
|--------|--------|---------|
| Bloque 1 — Multi-tenant core (MT-01..10) | COMPLETO | MT-01..MT-09 COMPLETADOS. MT-09 APROBADO CON FIXES (2026-06-13): resolveTenant agregado a preHandler de /send en whatsapp y telegram; chatController usa ?? en lugar de ||. MT-10 COMPLETADO (2026-06-13). |
| Bloque 2 — Roles y permisos | COMPLETO | R-01 COMPLETO (ROLES_AND_PERMISSIONS.md), R-02 COMPLETO (requireRole.js, 8 tests), R-03 COMPLETO (2026-06-13) — RoleSelector + MemberRow con canChangeRole + handleRoleChange en Settings.jsx |
| Bloque 3 — API pública REST + Swagger | COMPLETO | API-01/02/03/04 completados — authApiToken.js, apiTokensService, swagger.js, rate-limiting por plan |
| Bloque 4 — CI/CD | COMPLETO | ci.yml, deploy-staging.yml, Dockerfile, docker-compose.yml, DEVELOPMENT.md actualizado |
| Bloque 5 — Analytics avanzado | COMPLETO | AN-01 (analyticsService + 4 endpoints), AN-02 (Analytics.jsx + recharts), AN-03 (slaBreachChecker.js + setInterval en index.js) |
| Bloque 6 — Mejoras IA | COMPLETO | IA-01 COMPLETO (embeddingHelper.js integrado), IA-02 COMPLETO (aiService.js con provider=openai listo), IA-03 COMPLETO, IA-04 COMPLETO |
| Bloque 7 — Frontend Fase 5 | COMPLETO | FE-01/02/03/04/05/07 COMPLETADOS — Tags, AgentStatus, ApiTokens, Analytics, PQR, AcceptInvitation — MT-07 COMPLETO (TenantSwitcher con switch funcional) — R-03 COMPLETO (2026-06-13) |

| Ítem | Estado |
|------|--------|
| Servidor Fastify + CORS + Socket.IO | Completo |
| Auth: login, register, change-password, refresh, switch-tenant | Completo |
| JWT con tenantId + tenantRole (MT-02) | Completo |
| resolveTenant middleware (MT-01) | Completo — `backend/src/middleware/resolveTenant.js` |
| JWT obligatorio en endpoints privados | Completo |
| Rate limiting en auth | Completo |
| Conversaciones CRUD + paginación | Completo |
| Mensajes REST + Socket.IO real-time | Completo |
| Socket.IO tenant-scoped rooms (MT-05) | Completo — rooms con prefijo `tenant:{id}:conversation:{id}` |
| WhatsApp webhook + config + send | Completo |
| Telegram webhook + config + send | Completo |
| Contacts backend básico | Completo (GET, POST, PUT, DELETE + tests) |
| Landing + Login + Dashboard UI | Completo |
| Multi-tenant base (tabla tenants + tenant_members) | Completo |
| Tenant members CRUD (MT-06) | Completo — list/invite/remove/updateRole/acceptInvitation + fallback in-memory |
| requireRole middleware (R-02) | Completo — `backend/src/middleware/requireRole.js`, 8 tests |
| API tokens CRUD + middleware (API-01/02) | Completo — authApiToken.js, apiTokensService.js, 11 tests |
| Swagger/OpenAPI (API-03) | Completo — UI en /api/docs |
| Reports backend GET /api/reports/stats | Completo (SQL + fallback) |
| Reports frontend conectado | Completo |
| Analytics backend /api/analytics/* (AN-01) | Completo — 4 endpoints, fallback in-memory, 11 tests |
| Analytics frontend Analytics.jsx (AN-02) | Completo — recharts, useAnalytics hook |
| SLA breach checker job (AN-03) | Completo — `backend/src/jobs/slaBreachChecker.js`, setInterval en index.js |
| IA-01 Embeddings vectoriales RAG semántico | Completo — `backend/src/utils/embeddingHelper.js` + knowledgeBaseService.js integrado |
| IA-02 Multi-proveedor IA (OpenAI) | Completo — `aiService.js` soporta provider='openai' con OPENAI_API_KEY |
| IA-03 Workflow actions assign/tag | Completo — assignmentService + tagsService integrados, 4 tests |
| IA-04 Decisión BullMQ | Completo — `docs/DECISION_BULLMQ_IA.md` |
| FE-01 UI Tags en Inbox | Completo — tagsService.js, chips en lista, selector en detalle |
| FE-02 Estado agente en Header | Completo — agentStatusService.js, AgentStatusDropdown |
| FE-03 Panel API tokens en Settings | Completo — apiTokensService.js, tab `api` en Settings.jsx |
| FE-04 Dashboard analytics frontend | Completo — Analytics.jsx con recharts, 4 gráficos |
| FE-05 Panel PQR | Completo — PQR.jsx, pqrService.js, ítem Sidebar |
| Settings.jsx tabs team + api | Completo — panel equipo con invite/remove + panel API tokens |
| TenantSwitcher.jsx (MT-07) | COMPLETO — fetch dinámico con `useEffect`+`cancelled`, lista todos los tenants del usuario, oculto si < 2 membresías, switch funcional |
| CI/CD GitHub Actions | Completo — ci.yml + deploy-staging.yml |
| Docker + docker-compose | Completo — backend/Dockerfile, docker-compose.yml raíz |
| Notifications backend GET/PUT /api/notifications/prefs | Completo |
| Tests — 310 casos en 20+ suites | Completo — 310/310 pasando (Sprint 5: +3 tests ai.test.js) |
| 4 bugs críticos del roadmap | Todos RESUELTOS |
| channelBase.js + webhookQueue.js + webhookHelper.js | Completo — Fase 2 |
| OnboardingWizard 4 pasos (T15) | Completo — paso 2 es UI-only (endpoint pending MT-06-UI) |
| Asignación de conversaciones en tiempo real (T16) | Completo — PATCH + Socket.IO `conversationAssigned` |
| Exportación CSV conversaciones (T17) | Completo — BOM UTF-8, filtros, filename español |
| Socket.IO autenticado | Completo — verifica JWT en handshake; persiste antes de broadcast |
| Headers HTTP seguridad (@fastify/helmet) | Completo — CSP en prod, deshabilitado en dev |
| Tablas Fases 3+4 en initDb.js | Completo — ai_configs, ai_interactions, workflows, knowledge_base, agent_capacity, tenant_assignment_config, contact_channels, contact_custom_field_definitions, tags, conversation_tags, pqr_tickets |
| aiService.js + knowledgeBaseService.js + workflowsService.js | Completo — Fase 3 CERRADA |
| aiPipeline.js + sentimentAnalyzer.js | Completo — Fase 3 CERRADA |
| KnowledgeBase.jsx + Workflows.jsx + useAiConfig.js | Completo — Fase 3 CERRADA |
| F4-1 Asignación automática (T22) | Completo — 11 tests |
| F4-2 CRM Contactos 360° (T23) | Completo — 11 tests |
| F4-3 PQR colombiano | Completo — 18 tests |
| F4-4 Tags y segmentación | Completo — 13 tests |
| MT-04 controllers usando request.tenantId | Completo — todos los controllers con routes [auth, resolveTenant] migrados a request.tenantId. 225/225 tests. |
| MT-03 Services con tenantId parametrizado | COMPLETO — gaps cerrados en whatsappService/telegramService processIncomingWebhook y sendReply controllers. 225/225 tests. |
| MT-09 Code review multi-tenant | COMPLETO — 2026-06-13 (APROBADO CON FIXES: resolveTenant en /send whatsapp+telegram, ?? en chatController) |
| MT-10 Documentación post-MT | COMPLETO — 2026-06-13 |
| R-03 UI roles en Settings | COMPLETO — 2026-06-13 (RoleSelector + MemberRow canChangeRole + handleRoleChange en Settings.jsx) |
| migrateTenantPhase5Indexes (MT-01 DB) | COMPLETO — 4 índices en `initDb.js` líneas 939-971 (ya existía) |
| migrateTenantLimits (MT-01 DB) | COMPLETO — 4 columnas billing en `initDb.js` líneas 922-937 (ya existía) |
| MULTI_TENANT_STRICT en .env.example | COMPLETO — línea 79 de `backend/.env.example` (ya existía) |
| BILLING-01 — tabla billing_events | COMPLETO — 2026-06-14: `createBillingEventsTable()` en `initDb.js`, `docs/business/BILLING.md` creado |
| BILLING-02 — middleware límites + endpoint usage | COMPLETO — 2026-06-14: `checkUsageLimits.js`, `GET /api/tenants/:id/usage`, preHandler en whatsapp+telegram `/send` |
| Flujo UI aceptación de invitaciones | COMPLETO — `AcceptInvitation.jsx` verificado en código 2026-06-09 |
| GET /api/auth/tenants (TenantSwitcher real) | COMPLETO — endpoint verificado en `authRoutes.js:44` + `authController.js:594` 2026-06-09 |
| Fix BUG-CRITICO-RT-02 residual (5 archivos) | RESUELTO (verificado 2026-06-11 — todos los archivos usan formato tenant-scoped) |
| Fix DT-LOG-01: console.error en authController:600 | RESUELTO — verificado 2026-06-11 — ya usa request.log.error |

---

## Checklists para Agentes

### Antes de escribir código:

- [ ] ¿Leí `docs/PENDING.md` para ver bugs activos que podrían afectar mi tarea?
- [ ] ¿El endpoint que necesito ya existe? Ver `docs/reference/API_REFERENCE.md`
- [ ] ¿La tabla que necesito ya existe? Ver `docs/reference/DATABASE.md`
- [ ] ¿El componente que necesito ya existe? Ver `docs/guides/FRONTEND_GUIDE.md`
- [ ] ¿Mi cambio puede romper el fallback en memoria?

### Antes de marcar tarea completa:

- [ ] ¿Funciona el happy path?
- [ ] ¿Funciona cuando el input es inválido?
- [ ] ¿Funciona cuando SQL Server no está disponible (fallback)?
- [ ] ¿Las rutas nuevas tienen `{ preHandler: auth }` si son privadas?
- [ ] ¿Las tablas nuevas están en `initDb.js`?
- [ ] ¿Los campos sensibles no se devuelven en GET?
- [ ] ¿No hay `console.log` de debug (solo `console.error` para errores reales)?
- [ ] ¿Las funciones tienen máximo 30 líneas?
- [ ] ¿Los IDs se generan con `uuidv4()`?

---

## Archivos Clave — Por Tema

| Necesito... | Leer... |
|-------------|---------|
| Agregar endpoint nuevo | `docs/guides/BACKEND_GUIDE.md` |
| Entender un endpoint existente | `docs/reference/API_REFERENCE.md` |
| Agregar columna a una tabla | `docs/reference/DATABASE.md` → sección Migration Strategy |
| Agregar componente frontend | `docs/guides/FRONTEND_GUIDE.md` |
| Revisar tareas pendientes y deuda técnica | `docs/PENDING.md` |
| Ver historial de lo implementado / bugs resueltos | `docs/COMPLETED.md` |
| Setup entorno local | `docs/guides/DEVELOPMENT.md` |
| Deploy a producción | `docs/deployment/DEPLOYMENT.md` (checklist ejecutable en `docs/deployment/DEPLOY_CHECKLIST.md`) |
| Revisar arquitectura general | `docs/architecture/ARCHITECTURE.md` |
| Revisar modelo de seguridad | `docs/security/SECURITY.md` |
| Revisar roles y permisos | `docs/architecture/ROLES_AND_PERMISSIONS.md` |
| Reglas de asignación de conversaciones | `docs/architecture/BUSINESS_RULES_ASSIGNMENT.md` |
| Modelo de datos CRM de contactos | `docs/architecture/CRM_CONTACT_MODEL.md` |
| Diseño multi-tenant (histórico) | `docs/architecture/ARCHITECTURE_MULTITENANT.md` |
| Conectar WhatsApp Business Cloud API | `docs/channel-setup/WHATSAPP_SETUP.md` |
| Conectar Telegram Bot API | `docs/channel-setup/TELEGRAM_SETUP.md` |
| Activar multi-tenant strict | `docs/deployment/MULTITENANT_ACTIVATION_CRITERIA.md` |
| Facturación y planes | `docs/business/BILLING.md` |
| Roadmap post-producción (histórico) | `docs/roadmap/FASE6_POST_PRODUCCION.md` |
| Implementar UX pendiente (Settings, Workflows, Inbox CRM, paleta, etc.) | `docs/ux-specs/UX_SPEC_*.md` |

---

## Canal Instagram — Reglas de Negocio y Activacion

> Documento generado por `product-owner--architect-superior--connex` — PO-01 — 2026-06-24.
> Aplica a ingenieros que deban conectar la app de Meta, configurar el canal en el dashboard, o preparar el alta con Meta App Review.

### Estado actual de implementacion (verificado en codigo fuente)

| Componente | Estado | Archivo |
|-----------|--------|---------|
| Webhook GET (verificacion de suscripcion) | IMPLEMENTADO | `instagramController.js:47` |
| Webhook POST (recepcion de mensajes DM) | IMPLEMENTADO | `instagramController.js:59` |
| HMAC-SHA256 en webhook (x-hub-signature-256) | IMPLEMENTADO — usa `crypto.timingSafeEqual` | `instagramService.js:117` |
| Cola in-process (webhookQueue / messageQueue) | IMPLEMENTADO — encola el job antes de responder 200 | `instagramController.js:102` |
| `processIncomingWebhook` | IMPLEMENTADO — normaliza, deduplica por externalId (prefijo `ig:`), crea conversacion | `instagramService.js:223` |
| Idempotencia de mensajes (`isExternalIdDuplicate`) | IMPLEMENTADO — en memoria + DB | `channelBase.js` |
| `findOrCreateConversationByParticipant` | IMPLEMENTADO — reutiliza `channelBase.js` | `instagramService.js:236` |
| `updateLastMessageAt` | IMPLEMENTADO — actualiza en memoria + DB | `instagramService.js:202` |
| `buildUpdatedConfig` / merge de config | IMPLEMENTADO | `instagramService.js:89` |
| Envio de DM saliente (`sendInstagramMessage`) | IMPLEMENTADO — Graph API v18.0, retry con backoff | `instagramService.js:187` |
| After-hours auto-reply | IMPLEMENTADO — `handleAfterHoursReply` antes del pipeline IA | `instagramController.js:17` |
| Pipeline IA (`runPipeline`) | IMPLEMENTADO — se ejecuta si after-hours no intercepto | `instagramController.js:94` |
| Socket.IO `newInstagramMessage` | IMPLEMENTADO — `emitToRoom` + `emitBroadcast` | `instagramController.js:88-89` |
| Panel de estado de canales (`GET /api/channels/status`) | IMPLEMENTADO — `channelStatusService.js` incluye Instagram (2026-06-25) |
| Panel de configuracion en frontend (`InstagramPanel.jsx`) | IMPLEMENTADO — `frontend/src/components/channels/InstagramPanel.jsx` |
| Entrada en catalogo de canales | IMPLEMENTADO — `frontend/src/data/channelCatalog.js` |
| `instagramService.js` frontend | IMPLEMENTADO — `frontend/src/services/instagramService.js` |
| Entrada en `channelCatalog.js` | NO IMPLEMENTADO — solo WhatsApp y Telegram en el catalogo |
| Tests en suite oficial `npm test` | NO INCLUIDO — `instagram.test.js` (11 tests) excluido del script `npm test` en `backend/package.json` |
| Tabla `instagram_channels` | IMPLEMENTADO — `initDb.js:1134`. PK es `NVARCHAR(50)`. El comentario en `AGENTS_QUICK_REF.md` seccion DB indicaba incorrectamente `UNIQUEIDENTIFIER` — el tipo real es `NVARCHAR(50)` (verificado en codigo). |
| Multi-tenant: config singleton | LIMITACION CONOCIDA — `instagramService.js` usa `DEFAULT_CHANNEL_ID = 'default'` como WhatsApp y Telegram. Una sola config por instalacion. Igual que WhatsApp/Telegram (DT-MT-09-WH). |

### Features pendientes antes de produccion

| Feature | Prioridad | Bloqueante para Meta App Review | Dependencia |
|---------|-----------|--------------------------------|-------------|
| Panel frontend `InstagramPanel.jsx` | ALTA | No — Meta no revisa el dashboard interno | ninguna |
| Entrada en `channelCatalog.js` | ALTA | No | `InstagramPanel.jsx` |
| Incluir Instagram en `channelStatusService.js` | ALTA | No | ninguna |
| Incluir `instagram.test.js` en `npm test` | ALTA | No | ninguna |
| `instagramRoutes.js` registrado en `index.js` | VERIFICAR | Si — el webhook debe responder antes de App Review | leer `index.js` antes de asumir que esta registrado |
| `IG_GRAPH_API_VERSION` actualizado si Meta depreca v18.0 | MEDIA | Si — Meta depreca versiones periodicamente | revision semestral |
| Multi-numero por tenant (una config de Instagram por tenant) | BAJA | No — limitacion aceptable en Fase 5 | Fase 6 |

### Orden de activacion recomendado antes de solicitar Meta App Review

Meta App Review verifica que los permisos solicitados esten siendo usados de forma real y funcional en la aplicacion. El orden siguiente garantiza que cada paso sea verificable de forma independiente.

**Paso 1 — Pre-requisitos tecnicos (sin Meta)**

1. Verificar que `instagramRoutes.js` este registrado en `backend/src/index.js` bajo el prefijo `/api/instagram`. Si no esta, agregarlo siguiendo el patron de `whatsappRoutes.js`.
2. Agregar `instagram.test.js` al script `npm test` en `backend/package.json`. Los 11 tests deben pasar antes de avanzar.
3. Agregar Instagram a `channelStatusService.js` para que `GET /api/channels/status` incluya el canal.
   - Pre-requisito tecnico: la funcion debe consultar `dbo.instagram_channels WHERE tenantId = @tenantId`.
4. Crear `InstagramPanel.jsx` en `frontend/src/components/channels/` con el formulario de config (pageId, pageAccessToken, verifyToken, appSecret opcional).
5. Agregar la entrada de Instagram en `frontend/src/data/channelCatalog.js`.

**Paso 2 — Crear App en Meta for Developers (sin codigo)**

1. Ir a [developers.facebook.com](https://developers.facebook.com) → Crear App → tipo "Business".
2. Agregar el producto "Instagram Graph API" (no "Instagram Basic Display").
3. Agregar el producto "Webhooks".
4. Ir a Webhooks → Instagram → Suscribir al campo `messages` (Direct Messages).
5. Configurar la URL del webhook: `https://tu-dominio.com/api/instagram/webhook`.
6. Configurar el `verifyToken` en Meta con el mismo valor que tienes en CONNEX Settings.
7. Meta hara una llamada `GET /api/instagram/webhook?hub.mode=subscribe&hub.verify_token=...&hub.challenge=...` — la ruta ya responde correctamente.

Pre-requisitos de negocio para este paso:
- La app debe estar conectada a una Pagina de Facebook (no a una cuenta personal).
- La Pagina de Facebook debe tener una cuenta de Instagram Professional vinculada.
- El `pageAccessToken` debe ser un token de larga duracion (60 dias) obtenido via OAuth o via el panel de Meta for Developers.

**Paso 3 — Configurar credenciales en CONNEX**

Campos requeridos (via `PUT /api/instagram/config` o via `InstagramPanel.jsx` cuando este implementado):

| Campo | Donde obtenerlo | Sensible |
|-------|----------------|---------|
| `pageId` | Meta for Developers → App → Instagram → ID de la pagina | No |
| `pageAccessToken` | Meta for Developers → Herramientas → Explorador de la API de Graph | Si — nunca en GET |
| `verifyToken` | Lo define el operador de CONNEX — cadena arbitraria de al menos 16 chars | Si — nunca en GET |
| `appSecret` | Meta for Developers → Configuracion → Basico → Clave secreta de la aplicacion | Si — nunca en GET |

Pre-requisito de seguridad: el `appSecret` es obligatorio en produccion. Sin el, el webhook acepta cualquier POST (modo testing). Con el, verifica la firma HMAC-SHA256 del encabezado `x-hub-signature-256`. Nunca ir a produccion sin `appSecret`.

**Paso 4 — Prueba funcional antes de enviar a App Review**

1. Enviar un DM a la cuenta de Instagram Professional desde otra cuenta.
2. Verificar que el webhook recibe el POST y crea la conversacion en el Inbox de CONNEX.
3. Responder desde el Inbox y verificar que el DM llega al remitente.
4. Verificar que `GET /api/channels/status` muestra Instagram como conectado.
5. Verificar que la firma HMAC rechaza payloads manipulados (test 3 de `instagram.test.js`).

**Paso 5 — Enviar a Meta App Review**

Permisos que CONNEX necesita solicitar:
- `instagram_manage_messages` — para recibir y enviar DMs
- `pages_messaging` — para acceder a la Pagina de Facebook vinculada

Meta exige en la revision:
- Video de pantalla mostrando el flujo completo (recibir DM → responder desde CONNEX).
- Descripcion del caso de uso empresarial (plataforma de atencion al cliente).
- Privacy Policy accesible publicamente (ver AUDIT-MEDIO-19 en PENDING.md — completar datos legales antes).
- La app debe estar en modo "Live" (no "Development") para que usuarios reales puedan enviar mensajes.

### Variables de entorno necesarias

Instagram no requiere variables de entorno propias en el servidor — la config se guarda en `dbo.instagram_channels` via el dashboard o `PUT /api/instagram/config`. No hay variables equivalentes a `WHATSAPP_PHONE_NUMBER_ID` para Instagram.

La unica variable de entorno relevante es `APP_URL` (ya existente) si en el futuro se agrega auto-registro del webhook (similar a Telegram). Actualmente el webhook de Instagram se registra manualmente en Meta for Developers.

### Flags de feature

No existe un flag de feature para Instagram. El canal esta habilitado siempre que `instagramRoutes.js` este registrado en `index.js`. Para deshabilitar el canal sin eliminar codigo, se puede condicionar el registro de rutas a una variable de entorno:

```js
// Patron sugerido en index.js — no implementado aun
if (process.env.INSTAGRAM_ENABLED !== 'false') {
  fastify.register(instagramRoutes, { prefix: '/api/instagram' });
}
```

Variable de entorno sugerida: `INSTAGRAM_ENABLED=true` (default implicito). Agregar a `.env.example` cuando se implemente el panel frontend.

### Bugs activos que afectan Instagram

| ID | Descripcion | Impacto |
|----|------------|---------|
| AUDIT-MEDIO-11 | `updateLastMessageAt` triplicada entre canales — instagramService usa `tenantId` como lookup field mientras los otros usan `id` | Bug silencioso: el UPDATE en DB puede no encontrar el registro si el lookup field es incorrecto |
| AUDIT-BAJO-01 | El comentario en la tabla DB de AGENTS_QUICK_REF indicaba `UNIQUEIDENTIFIER` — el schema real usa `NVARCHAR(50)` (corregido en este documento) | Solo documentacion — no afecta runtime |
| BUG-ALTA-01 | `instagram.test.js` excluido de `npm test` | Los 11 tests del canal no se ejecutan en CI |
