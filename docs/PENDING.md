# CONNEX — Pendientes y Backlog

> Última actualización: 2026-06-01 — Migraciones DB sprint: conversation_audit + assignedToMember agregados a initDb.js. Índices IX_Conversations_Tenant e IX_Messages_Tenant y columnas messageType/deliveryStatus/metadata confirmados como ya existentes. Fase 1 CERRADA. Inicio Fase 2.
> Fase actual: **Fase 2 — Canales** (schema de DB preparado — iniciando)

---

## Bugs Activos (bloquean features nuevas)

| Prioridad | Archivo | Bug | Estado |
|-----------|---------|-----|--------|
| ~~CRITICO~~ | `frontend/src/services/whatsappService.js` | `response.data.config` → `response.config` | **RESUELTO** |
| ~~ALTO~~ | `backend/src/services/agentService.js` | `db.mssql.TYPES.NVarChar` → `db.mssql.NVarChar` | **RESUELTO** |
| ~~CRITICO~~ | `frontend/src/components/Settings.jsx` | WhatsApp panel mostraba "próximamente" — el backend existe | **RESUELTO** |
| ~~MEDIO~~ | `backend/src/routes/chatRoutes.js` | GET /conversations sin auth JWT | **RESUELTO** |
| ~~CRÍTICO~~ | `frontend/src/components/Sidebar.jsx:105` | Botón "Cerrar Sesión" sin handler | **RESUELTO** commit `0c0b217` |
| ~~ALTO~~ | `frontend/src/App.jsx:20` | `isAuthenticated` iniciaba en `false` — recarga perdía sesión | **RESUELTO** commit `3cfabb6` |
| ~~ALTO~~ | `frontend/src/hooks/useConversations.js:23` | Parseo `data?.data` incorrecto — Inbox siempre vacío | **RESUELTO** commit `3cfabb6` |
| ~~MEDIO~~ | `frontend/src/components/Reports.jsx` | UI con datos mock — no conecta a ningún endpoint | **RESUELTO** — hook `useReportsStats` conecta a `/api/reports/stats` |
| ~~MEDIO~~ | `frontend/src/components/Sidebar.jsx:71` | Botón "Añadir Canal" sin handler | **RESUELTO** — navega a `settings` con `setCurrentView('settings')` |
| ~~BAJO~~ | `frontend/src/services/reportsService.js:5` | `apiClient.get()` devuelve el objeto axios completo — no desenvuelve `data.data` | **RESUELTO** — `return (await apiClient.get(...)).data.data` |
| MEDIO | `frontend/src/components/Contacts.jsx` | UI sin backend real verificado en pruebas de integración | Abierto — contactsService existe pero UI no ha sido validada end-to-end |
| ~~MEDIO~~ | `backend/src/middleware/auth.js:32` | `catch` sin `return` explícito — ejecución puede continuar tras enviar 401 en algunos edge cases de Fastify | **RESUELTO** |

---

## Fase 1 — Estabilización

### Completado

- [x] Fastify servidor con CORS, Socket.IO y JWT
- [x] Auth: register + login con SQL Server y fallback en memoria
- [x] Seed de 7 usuarios con roles (admin, subadmin, tester, user)
- [x] Conversaciones: CRUD completo + búsqueda + paginación
- [x] Mensajes: envío REST + broadcast Socket.IO en tiempo real
- [x] Asignación de agente a conversación
- [x] WhatsApp: webhook verification + receive + config + sendReply (backend)
- [x] Telegram: webhook receive + config + getBotInfo + setWebhook + sendReply (backend)
- [x] UI de configuración de Telegram en Settings (funcional)
- [x] **UI de WhatsApp en Settings conectada al backend** (panel completo, igual al de Telegram)
- [x] Landing page con React Router y páginas públicas completas
- [x] Flujo de auth frontend: Landing → Login → Dashboard
- [x] Axios interceptor adjunta JWT automáticamente
- [x] SQL Server: 6 tablas con migraciones idempotentes (IF NOT EXISTS)
- [x] Fallback in-memory en todos los services
- [x] **GET /conversations y GET /conversations/:id protegidos con JWT**
- [x] **Rate limiting en auth**: máximo 5 intentos por IP cada 15 minutos (`@fastify/rate-limit` 9.x)
- [x] **Cambio de contraseña**: endpoint `POST /api/auth/change-password` + UI en Settings → Seguridad
- [x] **`.env.example` actualizado** con todas las variables del proyecto
- [x] `agentService.js` refactorizado con tipos SQL correctos y fallback in-memory
- [x] **SEC-03 resuelto** — `FALLBACK_SECRET` eliminado de `auth.js` y `authController.js` — servidor lanza error si `JWT_SECRET` no está definido (commit `a0c12bd`)
- [x] **SEC-02 resuelto** — Query SQL parametrizada en `initDb.js` + validación de nombre de DB (commit `333fe5d`)
- [x] **SEC-04 resuelto** — `passwordFallback` hardcodeados eliminados de `seed.js` — passwords de dev derivados del nombre de la variable de entorno (commit `323ea60`)
- [x] **SEC-06 resuelto** — HMAC-SHA256 verification en webhook de WhatsApp con `crypto.timingSafeEqual` + campo `appSecret` en config + migración DB
- [x] **SEC-07 resuelto** — `secretToken` obligatorio en webhook de Telegram; devuelve 403 si falta o no coincide; validación antes de responder 200

### Completado adicional (verificado 2026-06-01)

- [x] **Reports backend** — `GET /api/reports/stats?range=week|day|month|year` con SQL + fallback en memoria (`backend/src/routes/reportsRoutes.js`, `backend/src/controllers/reportsController.js`, `backend/src/services/reportsService.js`)
- [x] **Reports frontend** — `Reports.jsx` usa `useReportsStats` hook que llama al endpoint real; muestra KPIs, gráfico por canal y gráfico por día; estado de carga y error manejados
- [x] **Tests de integración** — 3 suites con Node test runner nativo (`backend/test/auth.test.js`, `backend/test/chat.test.js`, `backend/test/contacts.test.js`); 20+ casos que cubren happy path + errores + JWT; `backend/test/helpers/buildApp.js` usa fallback in-memory, no requiere SQL Server
- [x] **Script de test en package.json** — `npm test` en `/backend` ejecuta las 3 suites

### Pendiente Fase 1 (restante — bloqueante para cierre formal)

- [x] **Fix reportsService.js** — `return (await apiClient.get(...)).data.data`
- [x] **Notifications backend** — `GET /api/notifications/prefs` + `PUT /api/notifications/prefs` con SQL + fallback en memoria (`notificationsService.js`, `notificationsController.js`, `notificationsRoutes.js`, tabla `notification_prefs` en `initDb.js`)
- [x] **return explícito en auth.js catch** — añadido `return` en middleware

### Pendiente UX/Comercial (audit 2026-05-31, actualizado 2026-06-01)

- [x] **Sistema de Toasts** — `useToast.jsx` + integración en componentes (commit `c6845ec`)
- [x] **Menú de usuario en Header** — `UserMenu.jsx` con nombre/email + "Cerrar Sesión" (commit `c6845ec`)
- [x] **Botón "Añadir Canal" en Sidebar** — navega a `settings` con `setCurrentView('settings')` (verificado en Sidebar.jsx:76)
- [x] **Reports conectado al backend real** — `useReportsStats` hook usa `/api/reports/stats` (verificado en Reports.jsx)
- [x] **Botón "Exportar Reporte"** — marcado "Próximamente" con toast.info() (Reports.jsx:114)
- [x] **Empty States con CTA** — `EmptyStateWithCTA.jsx` existente verificado y correcto; Inbox y panel de selección lo usan
- [x] **Badges de urgencia en Inbox** — badges de urgencia (AlertCircle + "Urgente"), contador de no leídos, agente asignado, timestamp relativo y estado en cada ítem de la lista; `mockConversations.js` enriquecido con `contactName`, `contactAvatar`, `unread`, `agentName`, `timestamp`, `priority`
- [ ] **Settings → Guardar Cambios** — conectar al backend o guardar en `localStorage`
- [ ] **OnboardingWizard** — modal 4 pasos en primer login: bienvenida → canal → mensaje de prueba → tour
- [ ] **Mobile responsive** — Sidebar colapsa a hamburger, Inbox list apilable

### Pendiente Limpieza de Código (audit 2026-05-31)

- [ ] **`channelConfigBase.js`** — extraer lógica duplicada WhatsApp/Telegram a `backend/src/services/channelConfigBase.js` (~120 líneas ahorradas)
- [ ] **`webhookHelper.js`** — extraer `emitSocketEvent()` duplicada a `backend/src/utils/webhookHelper.js`
- [ ] **`socketService.js` logs** — reemplazar `console.log` con `if (import.meta.env.DEV) console.log(...)` (líneas 12, 16, 25, 29)
- [ ] **`useConversations.js`** — verificar si el hook se usa; si no, eliminar el archivo
- [ ] **`auth.js` middleware** — agregar `return` explícito en catch para detener ejecución tras 401 (BUG #9)

---

## Criterios para pasar a Fase 2 (estado actual — audit 2026-06-01)

| Criterio | Estado | Evidencia |
|----------|--------|-----------|
| UI de WhatsApp funcionando end-to-end | **COMPLETO** | Settings.jsx conecta a PUT/GET /api/whatsapp/config + HMAC SEC-06 resuelto |
| Cambio de contraseña (backend + frontend) | **COMPLETO** | POST /api/auth/change-password + UI en Settings → Seguridad |
| GET /conversations protegido con JWT | **COMPLETO** | preHandler: auth en chatRoutes.js |
| Rate limiting en endpoints de auth | **COMPLETO** | @fastify/rate-limit 5 req/IP/15min en authRoutes |
| .env.example actualizado | **COMPLETO** | Todas las variables documentadas |
| Al menos 1 test de integración por endpoint crítico | **COMPLETO** | 3 suites: auth (10 casos), chat (7 casos), contacts (8 casos) |
| Reports backend funcional | **COMPLETO** | GET /api/reports/stats con SQL + fallback; registrado en index.js |
| Reports frontend conectado | **COMPLETO** | useReportsStats hook; pendiente fix menor de desenvuelto de axios |
| Contacts con backend real (GET + POST) | **COMPLETO** | contactsRoutes + contactsService + tests de integración pasan |
| Flujo completo auth frontend funcional | **COMPLETO** | Landing → Login → Dashboard sin bugs críticos bloqueantes |

**Veredicto:** La Fase 1 está lista para cerrarse y entrar a Fase 2. La única tarea bloqueante antes del primer sprint de Fase 2 es el fix de 1 línea en `reportsService.js` (sin ese fix, Reports.jsx muestra pantalla en blanco en lugar de los datos reales).

**No bloqueante para Fase 2:** Notifications backend, return en auth.js catch, deuda técnica SEC-01/SEC-05/SEC-08/SEC-09.

---

## Fase 2 — Canales

> Entrada autorizada una vez resuelto el fix de `reportsService.js`.

### Completado (backend — adelantado desde Fase 1)

- [x] WhatsApp Business Cloud API — webhook + config + send (con HMAC-SHA256 SEC-06)
- [x] Telegram Bot API — webhook + config + send (con secretToken SEC-07)
- [x] Tablas `whatsapp_channels` y `telegram_channels` en SQL Server con migraciones idempotentes

### Pendiente Fase 2

- [ ] **Panel de estado de canales** — vista unificada de canales conectados/desconectados en el dashboard
- [ ] **Reintentos de envío** — lógica de retry si Meta o Telegram devuelven error
- [ ] **Facebook Messenger** — webhook + config + send
- [ ] **Instagram Direct** — webhook + config + send
- [ ] **Cola de mensajes** — manejar alto volumen sin perder mensajes (BullMQ o similar)
- [ ] **Ngrok helper script** — script de desarrollo para exponer backend y registrar webhooks automáticamente

---

## Fase 3 — IA y Automatización

- [ ] **Integración Claude API / OpenAI** — respuestas automáticas configurables por canal
- [ ] **Sistema RAG** — base de conocimiento por empresa (tabla `knowledge_base`)
  - Upload de documentos
  - Embeddings almacenados
  - Búsqueda semántica antes de responder
- [ ] **Workflows visuales** — flujos de automatización tipo "si mensaje contiene X, hacer Y"
- [ ] **Detección de intención** — clasificar mensajes entrantes automáticamente
- [ ] **Análisis de sentimiento** — detectar clientes insatisfechos para escalar a agente humano
- [ ] **Tabla `workflows`** en DB

---

## Fase 4 — CRM Avanzado

- [ ] **Módulo Contactos** — tabla `contacts` con nombre, email, teléfono, empresa, tags
  - Historial unificado por canal (un contacto puede tener WhatsApp + Telegram + web)
  - Búsqueda y segmentación por tags
  - Vista de cliente 360°
- [ ] **PQR Colombia** — módulo de derechos de petición automatizados
- [ ] **Etiquetas y segmentación** — tags en conversaciones y contactos
- [ ] **Exportación de datos** — CSV / Excel

---

## Fase 5 — Empresarial

- [ ] **Multi-tenant** — cada empresa tiene su espacio aislado
  - Tabla `tenants` en DB
  - Columna `tenantId` en todas las tablas de datos
  - Middleware que inyecta `tenantId` desde el JWT
- [ ] **Roles y permisos granulares** — por tenant y por recurso
- [ ] **Analytics avanzado** — tiempo de respuesta, SLA, volumen por canal
- [ ] **API pública** — documentada con Swagger/OpenAPI, protegida por API key
- [ ] **Facturación y planes** — Stripe o similar
- [ ] **Mobile app** — React Native o PWA

---

## Deuda Técnica (actualizada)

| Área | Deuda | Impacto |
|------|-------|---------|
| Seguridad | **SEC-01 pendiente manual** — rotar `JWT_SECRET` y `MSSQL_PASSWORD` en `.env` local; credenciales antiguas siguen en historial de Git | Cualquiera con acceso al historial puede forjar tokens o conectarse a SQL Server |
| Seguridad | **SEC-05** — filtrar `accessToken` de WhatsApp también en el controller (no solo en el service) | Exposición parcial si el flujo de error salta el filtro |
| Seguridad | **SEC-08** — JWT en `localStorage` es vulnerable a XSS; migrar a cookies `HttpOnly` cuando se implemente refresh token | Robo de sesión si hay XSS |
| Seguridad | **SEC-09** — token no se valida por expiración al leerlo de `localStorage`; usuario parece autenticado pero recibe 401 | UX confusa + ventana de ataque si token robado |
| Seguridad | **SEC-10** — stack traces en logs de producción revelan rutas internas | Info disclosure para atacantes |
| Backend | No hay refresh token — access token dura 7 días | Riesgo si el token es robado |
| Backend | No hay tests automatizados | Riesgo de regresiones silenciosas |
| Frontend | `Reports.jsx` con datos mock — no conecta a endpoints reales | Da falsa impresión de funcionalidad |
| Frontend | `console.log` de debug en `socketService.js` — debe condicionarse o eliminarse en producción | Posible exposición de datos |
| DB | `trustServerCertificate: true` hardcodeado | Inseguro en producción |
| DB | No hay migrations versionadas (solo IF NOT EXISTS) | Difícil rastrear cambios de esquema |
| DB | **DB-01** — `conversations.assignedTo` apunta a `dbo.agents` (tabla legacy). `assignedToMember` (sin FK) es la columna destino que apuntará a `dbo.tenant_members`. Migrar `chatService.js` y `chatController.js` para usar `assignedToMember` en Fase 2. | El campo de asignación no refleja usuarios reales hasta completar la migración de código |
| General | No hay CI/CD configurado | Deploy manual propenso a errores |

---

## Migraciones DB — Sprint 2026-06-01

| # | Tarea | Estado | Detalle |
|---|-------|--------|---------|
| 1 | Índice `IX_Conversations_Tenant` en conversations(tenantId, status, createdAt) | EXISTIA — sin cambios | Implementado en `migrateConversationsAudit` (línea 209 de initDb.js) |
| 2 | Índice `IX_Messages_Tenant` en messages(tenantId, conversationId, createdAt) | EXISTIA — sin cambios | Implementado en `migrateMessagesMedia` (línea 245 de initDb.js) |
| 3 | Columnas `messageType`, `deliveryStatus`, `metadata` en messages | EXISTIAN — sin cambios | messageType/deliveryStatus en `migrateMessagesCore`, metadata en `migrateMessagesMedia` |
| 4 | Tabla `conversation_audit` + índice `IX_ConvAudit_Conversation` | IMPLEMENTADO | Función `createConversationAuditTable` en initDb.js; FK hacia conversations |
| 5 | Columna `assignedToMember NVARCHAR(50) NULL` en conversations | IMPLEMENTADO | Función `migrateConversationsAssignedMember` en initDb.js; sin FK (zero-downtime) |

---

## Próximas Tablas de DB a Crear

| Tabla | Fase | Columnas principales |
|-------|------|---------------------|
| `workflows` | 3 | id, name, trigger, conditions, actions, isActive, tenantId |
| `knowledge_base` | 3 | id, title, content, embedding, tenantId |
| `api_keys` | 5 | id, tenantId, key (hashed), permissions, lastUsed |
