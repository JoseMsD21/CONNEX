# CONNEX — Pendientes y Backlog

> Última actualización: 2026-06-04 — **Fase 4 CRM Avanzado CERRADA** — F4-1 (asignación automática T22), F4-2 (CRM 360° T23), F4-3 (PQR colombiano), F4-4 (tags/segmentación) completados. 7 tablas nuevas en initDb.js (`tags`, `conversation_tags`, `pqr_tickets`, `contact_channels`, `contact_custom_field_definitions`, `agent_capacity`, `tenant_assignment_config`). 53 tests nuevos. 159/159 tests. 5 bugs corregidos.
> Fase actual: **Fase 4 — CRM Avanzado CERRADA** · Fase 3 en curso (tablas DB listas — servicios y endpoints de IA pendientes) · Fases 1 y 2 CERRADAS

---

## Auditoría Mesa de Trabajo — 2026-06-03

> Plan completo en `docs/PLAN_MAESTRO.md`. Este es el resumen de hallazgos.

### Estado de Issues Post-Auditoría

| ID | Severidad | Estado real | Tarea en Plan Maestro |
|----|-----------|-------------|----------------------|
| ~~SEC-16~~ | ~~MEDIO~~ | **CONFIRMADO RESUELTO 2026-06-03** — `messageQueue.js` emite Socket.IO vía `emitToRoom`/`emitBroadcast` tras `processIncomingWebhook`. Verificado en código y `SECURITY.md` actualizado. | P-01: completado |
| ~~SEC-17~~ | ~~BAJO-MEDIO~~ | **CONFIRMADO RESUELTO 2026-06-03** — `joinConversation` valida `chatService.getConversationById` antes de `socket.join`. 3 tests en `channels.test.js`. `SECURITY.md` actualizado. | P-02: completado |
| ~~DT-03~~ | ~~DEUDA~~ | **RESUELTO 2026-06-03** — `uuidv4()` puro en `createConversation` y `addMessage`; constantes estables para demo en memoria. 55/55 tests. | P-03: completado |
| ~~SEC-18~~ | ~~BAJA~~ | **CONFIRMADO RESUELTO** — `backend/data/` en `.gitignore` línea 16; `dev-config.json` no está tracked en git. | F2-04: completado |
| ~~F2-01~~ | ~~UX~~ | **RESUELTO 2026-06-03** — Pestaña General guarda en localStorage (`connex_user_prefs`). Pestaña Notificaciones conectada a `GET/PUT /api/notifications/prefs`. Loading state y manejo de errores. Claves i18n en ES/EN/PT. | F2-01 completado |
| ~~F2-02~~ | ~~UX~~ | **RESUELTO 2026-06-03** — Dashboard responsive: Sidebar como overlay drawer en mobile con animación, backdrop y botón X. Hamburger en Header. `AuthenticatedLayout` gestiona `sidebarOpen`. Visible permanente en md+. | F2-02 completado |
| ~~F2-03~~ | ~~DEUDA~~ | **CONFIRMADO RESUELTO 2026-06-03** — `channelConfigBase.js` existe en `backend/src/utils/`. `whatsappService.js` y `telegramService.js` importan `fetchSafeConfig`, `getFullConfig`, `persistConfig`, `initializeConfigFromDb`. ~120 líneas de duplicación eliminadas. | F2-03: completado |
| ~~F2-05~~ | ~~DOC~~ | **RESUELTO 2026-06-03** — `SECURITY.md` v1.5 actualizado: SEC-16/17/18/13 marcados resueltos. CORS actualizado a RegExp `LOCALHOST_PATTERN`. Security Debt limpia — solo 3 ítems abiertos reales. | F2-05: completado |
| I-02 | DEUDA | PENDIENTE — Sin GitHub Actions CI | I-02 en Plan Maestro |
| Fase 3 | ROADMAP | En curso — tablas DB creadas (F3-02). Servicios y endpoints pendientes. | Bloque 2 en Plan Maestro |

---

## ~~🔴 CONTINUAR AQUÍ — Bug activo en investigación (2026-06-02)~~

**~~BUG-RT-01~~** — **RESUELTO 2026-06-02**

**Síntoma:** Mensajes en tiempo real no aparecían en el chat abierto del Inbox.

**Tres causas raíz confirmadas y corregidas:**

1. **Acumulación de listeners Socket.IO sin cleanup** — `socketService.on*` llamaba `socket.on(event, cb)` pero nunca `socket.off`. Cada vez que `Inbox.jsx` se desmontaba y remontaba (navegación entre vistas), se apilaban listeners redundantes. Los métodos `onMessage`, `onConversationAssigned`, `onNewTelegramMessage`, `onNewWhatsAppMessage` ahora devuelven una función `off()`. El `useEffect` del Inbox la invoca en su cleanup.

2. **Reconexión del socket perdía membresía de rooms** — cuando el socket se reconectaba, el cliente ya no estaba en `conversation:{id}` aunque la conversación siguiera seleccionada. El `useEffect[selectedConversation?.id]` que emite `joinConversation` solo se re-ejecuta si el `id` cambia. Se agregó `activeConversationId` al módulo del servicio y un listener en el evento `connect` que re-emite `joinConversation` automáticamente tras reconexión.

3. **`leaveConversation` no limpiaba `activeConversationId`** — al deseleccionar una conversación, el estado interno del servicio seguía apuntando a esa room, causando que una reconexión posterior volviera a entrar a una room que ya no debía.

**Archivos modificados:**
- `frontend/src/services/socketService.js` — métodos `on*` devuelven `off()`; `joinConversation`/`leaveConversation` mantienen `activeConversationId`; listener `connect` re-joins tras reconexión
- `frontend/src/components/Inbox.jsx` — `useEffect` captura los `off*` y los invoca en el cleanup

**`npm test` 52/52 — sin regresiones.**

---

## Verificación Auditoría — 2026-06-03

> 7 ítems marcados URGENTE por auditoría externa. Verificados en código fuente. Todos CONFIRMADOS resueltos.

| # | Ítem | Archivo verificado | Resultado |
|---|------|--------------------|-----------|
| 1 | `.env` en `.gitignore` | `.gitignore` línea 11 | CONFIRMADO — `.env`, `.env.local`, `.env.*.local` listados |
| 2 | `FALLBACK_SECRET` eliminado de `auth.js` | `backend/src/middleware/auth.js` líneas 3–13 | CONFIRMADO — lanza `Error` en arranque si `JWT_SECRET` no está definido |
| 3 | SQL Injection en `initDb.js` | `backend/src/db/initDb.js` | CONFIRMADO — queries usan `.input()` parametrizado; `CREATE DATABASE` protegido por regex `DB_NAME_PATTERN` + corchetes |
| 4 | Contraseñas hardcodeadas en `seed.js` | `backend/src/db/seed.js` | CONFIRMADO — `resolvePassword()` lee `process.env[passwordEnvKey]`; lanza error en producción si no está definida |
| 5 | Flujo login→Dashboard en `App.jsx` | `frontend/src/App.jsx` | CONFIRMADO — `isAuthenticated` arranca en `null`; `useEffect` llama `authService.refresh()`; redirige correctamente |
| 6 | Handler Cerrar Sesión en `Sidebar.jsx` | `frontend/src/components/Sidebar.jsx` | CONFIRMADO — botón con `showLogoutConfirm` state, diálogo de confirmación, llama `onLogout` prop |
| 7 | Parseo `data?.data?.items` eliminado | `frontend/src/services/api.js` | CONFIRMADO — interceptor en línea 23 devuelve `response.data`; `res` ya ES el body; no existe patrón `data.data` |

## Verificación Auditoría — 2026-06-03 (segunda tanda — ítems 13–17)

> 4 ítems de prioridad "esta semana" marcados como resueltos (✅). Verificados en código fuente el 2026-06-03.

| # | Ítem | Claim original | Archivo verificado | Resultado |
|---|------|----------------|--------------------|-----------|
| 13 | Interceptor 401 en `api.js` | `api.js:22-63` detecta 401, intenta refresh y redirige a `/login` | `frontend/src/services/api.js` líneas 22–63 | CONFIRMADO — interceptor completo: detecta `TOKEN_EXPIRED` (401), llama `/auth/refresh`, reintenta la request original con `_isRetry` guard para evitar loop; si refresh falla redirige a `${APP_BASE_PATH}/login`. Redirige también ante cualquier 401 fuera de auth endpoints. Claim 100% correcto. |
| 15 | `useConversations.js` sin dependency array | El archivo no existe — lógica movida a componentes | `frontend/src/hooks/` (glob completo) | CONFIRMADO — el archivo no existe. Glob sobre `frontend/src/hooks/` no encontró ningún `useConversations*`. `PENDING.md` histórico registra que fue ELIMINADO el 2026-06-01 por ser código muerto con memory leak potencial. Claim correcto. |
| 16 | `@fastify/session` no instalado | Nunca se instaló — no aparece en `package.json` | `backend/package.json` + ripgrep en todo el backend | CONFIRMADO — `@fastify/session` no aparece en `dependencies` ni `devDependencies` de `backend/package.json`. Ripgrep sobre el directorio `backend/` no encuentra ninguna referencia. Claim correcto. |
| 17 | Archivos muertos `i18n.js` y `AppError.js` | `i18n.js` se usa en `SettingsContext.jsx`; `AppError.js` no existe | `frontend/src/data/i18n.js`, `frontend/src/context/SettingsContext.jsx`, búsqueda global de `AppError*` | CONFIRMADO CON MATIZ — `i18n.js` existe en `frontend/src/data/i18n.js` y es importado activamente por `SettingsContext.jsx` (línea 2: `import { translations } from '../data/i18n'`): no es código muerto, está en uso. `AppError.js` no existe en ninguna parte del proyecto (ni frontend ni backend). Ambas afirmaciones del claim son correctas: `i18n.js` vive y tiene uso real; `AppError.js` nunca existió o fue eliminado antes de este registro. |

---

## Bugs Resueltos — Sesión 2026-06-03

### Seguridad (todos resueltos en commit `d470ccb`)

| ID | Severidad | Descripción | Fix |
|----|-----------|-------------|-----|
| ~~SEC-NUEVO-01~~ | ~~ALTA~~ | Socket.IO sin autenticación — cualquier cliente sin login podía escuchar y emitir | `io.use(authenticateSocketConnection)` verifica `connex_access` cookie en handshake; `socket.userId/email/role` inyectados; desconecta si token inválido |
| ~~SEC-NUEVO-02~~ | ~~ALTA~~ | `socket.on('sendMessage')` hacía broadcast sin persistir en DB ni verificar auth | `handleSendMessage()` llama `chatService.addMessage()` antes del broadcast; emite `error` al emisor si DB falla |
| ~~SEC-NUEVO-03~~ | ~~MEDIA~~ | `refreshTokenStore` sin límite — DoS potencial por crecimiento ilimitado | `MAX_REFRESH_STORE_SIZE = 10000` + `evictOldestRefreshToken()` elimina la entrada más antigua por insertion order |
| ~~SEC-NUEVO-04~~ | ~~BAJA~~ | CORS de Socket.IO hardcodeaba string distinto al de Fastify | `ALLOWED_ORIGINS` como constante única, reutilizada por `@fastify/cors` y Socket.IO; acepta lista CSV desde env |
| ~~SEC-NUEVO-05~~ | ~~BAJA~~ | `@fastify/helmet` no instalado — faltan headers HTTP de seguridad | `@fastify/helmet@11.1.1` registrado entre `@fastify/cookie` y rate-limit; CSP deshabilitado en dev, habilitado en prod |
| ~~SEC-NUEVO-06~~ | ~~BAJA~~ | `trustServerCertificate: true` hardcodeado en SQL Server | `trustServerCertificate: process.env.NODE_ENV !== 'production'` — valida TLS en prod |

### UX/Frontend (todos resueltos en commit `28f489d`)

| ID | Descripción | Fix |
|----|-------------|-----|
| ~~BUG-MIN01~~ | Checkbox "Recuérdame" sin funcionalidad real | Estado `rememberMe` conectado; backend ajusta `maxAge` de `connex_refresh` a 30d si marcado, session cookie si no |
| ~~BUG-MIN02~~ | Links "Términos" y "¿Olvidaste contraseña?" apuntaban a `href="#"` | Reemplazados por `<button type="button">` con `toast.info('...próximamente')` |
| ~~BUG-MIN03~~ | Botones OAuth Google/GitHub sin handler | `onClick={() => toast.info('Login con Google/GitHub próximamente')}` |
| ~~BUG-MIN04~~ | `companyName` del OnboardingWizard recopilado pero nunca persistido | `authService.setCompanyName()` actualiza `connex_user` en localStorage al completar/saltar el wizard |

### Startup (todos resueltos en commit `cd3ca44` y `49f357a`)

| ID | Descripción | Fix |
|----|-------------|-----|
| ~~START-01~~ | `"The decorator 'io' has been added after start!"` — Socket.IO crasheaba | `setupSocketIO()` movido ANTES de `fastify.listen()` |
| ~~START-02~~ | ioredis spam de `ECONNREFUSED` cuando Redis no está disponible | `retryStrategy: () => null` + `connectTimeout: 3000` en IORedis |
| ~~START-03~~ | `@fastify/helmet@13` requería Fastify 5.x — servidor no arrancaba | Bajado a `@fastify/helmet@^11.0.0` compatible con Fastify 4.x |
| ~~START-04~~ | CORS bloqueaba login cuando Vite usaba puerto 5174/5175 en lugar de 5173 | `ALLOWED_ORIGINS` usa `RegExp /^https?:\/\/(localhost\|127\.0\.0\.1)(:\d+)?$/` en dev |

### Arquitectura

| ID | Descripción | Fix |
|----|-------------|-----|
| ~~ARCH-01~~ | `ARCHITECTURE_MULTITENANT.md` v1.0 inconsistente con código real (cookies vs localStorage) | Actualizado a v2.0 con Amendment 1: 5 brechas resueltas, plan MT-01..10 con precondiciones concretas |

### Seguridad — Verificación final 2026-06-03 (segunda pasada)

| ID | Severidad | Descripción | Fix | Estado |
|----|-----------|-------------|-----|--------|
| ~~SEC-16 (=SEC-11)~~ | ~~MEDIO~~ | BullMQ worker no emitía Socket.IO — mensajes persistidos pero nunca llegaban al frontend con Redis activo | `messageQueue.js`: `fastifyServer` ref guardada en `startWorker(server)`; `emitChannelResult()` llama `emitToRoom`/`emitBroadcast` tras `processIncomingWebhook`; `index.js` pasa instancia `fastify` en startup | **CONFIRMADO RESUELTO** — código verificado |
| ~~SEC-17 (=SEC-13)~~ | ~~BAJO-MEDIO~~ | `joinConversation` no validaba acceso — cualquier usuario autenticado podía suscribirse a rooms arbitrarias | `index.js`: handler llama `chatService.getConversationById(id)` antes de `socket.join(room)`; emite `error` si no existe; 3 tests en `channels.test.js` | **CONFIRMADO RESUELTO** — código verificado |
| ~~SEC-15~~ | ~~BAJA~~ | `devConfigStore` podía persistir tokens reales en disco en producción | `devConfigStore.js`: `IS_PRODUCTION` guard en `loadDevConfig`/`saveDevConfig`; `backend/data/` en `.gitignore` línea 17 | **CONFIRMADO RESUELTO** — código y .gitignore verificados |
| SEC-17-refresh | BAJA | `refreshTokenStore` en memoria no sobrevive reinicios ni escala horizontalmente | Deuda conocida documentada — aceptable para MVP; `MAX_REFRESH_STORE_SIZE = 10000` limita crecimiento; migración a Redis planificada para Fase 5 | **DEUDA DOCUMENTADA** — no es bug, es limitación de diseño conocida |

---

## Bugs Activos — Re-Auditoría 2026-06-02

### Prioridad 1 — Corregir antes de cualquier feature nueva

| ID | Severidad | Archivo | Línea | Descripción | Corrección |
|----|-----------|---------|-------|-------------|------------|
| ~~**BUG-M04**~~ | ~~MEDIO~~ | ~~`frontend/src/services/reportsService.js`~~ | ~~6~~ | **RESUELTO** (verificado 2026-06-03) — el archivo ya devuelve `{ totals: res.totals, byChannel: res.byChannel, byDay: res.byDay }` sin doble desenvuelto. | N/A |
| ~~**BUG-MIN05**~~ | ~~MENOR~~ | ~~`frontend/src/components/Settings.jsx`~~ | ~~`EMPTY_FORM`~~ | ~~WhatsApp Panel no incluye `appSecret` en el formulario ni en el payload enviado. Al guardar desde la UI, el backend recibe `appSecret: undefined` → lo persiste como `''`, borrando el App Secret previo. HMAC-SHA256 queda desactivado silenciosamente.~~ | **RESUELTO 2026-06-03** — `appSecret` agregado a `EMPTY_FORM`, a `WhatsAppFormFields` como `<input type="password">` con placeholder contextual, y al reset post-guardado (`accessToken` y `appSecret` se limpian juntos). `whatsappService` en backend ya manejaba el merge correctamente con `buildUpdatedConfig`. |
| ~~**DT-04**~~ | ~~DEUDA~~ | ~~`backend/src/services/telegramService.js`~~ | ~~80–86~~ | **RESUELTO 2026-06-03** — `buildUpdatedConfig` ahora usa `{ ...channelConfigMemory, botToken, botUsername, webhookUrl, secretToken, isConnected }`. `lastMessageAt` y `lastError` se preservan al guardar config desde la UI. Alineado con el patrón de `whatsappService.buildUpdatedConfig`. 52/52 tests. | N/A |
| ~~**SEC-16**~~ | ~~SEGURIDAD/MEDIO~~ | ~~`backend/src/queues/messageQueue.js`~~ | ~~30–45~~ | **RESUELTO 2026-06-03** — `messageQueue.js` almacena referencia `fastifyServer` (seteada en `startWorker(server)`). `emitChannelResult(result, channel)` obtiene `fastifyServer.io` y llama `emitToRoom`/`emitBroadcast` tras `processIncomingWebhook`. `dispatchJobData` invoca `emitChannelResult` antes de retornar. `index.js` pasa `fastify` a `messageQueue.startWorker(fastify)` en startup. 55/55 tests. | N/A |

### Prioridad 2 — Antes de deploy a producción

| ID | Severidad | Archivo | Línea | Descripción | Corrección |
|----|-----------|---------|-------|-------------|------------|
| ~~**BUG-M05**~~ | ~~MEDIO~~ | ~~`frontend/src/services/chatService.js`~~ | ~~4–26~~ | **RESUELTO** (verificado 2026-06-03) — el archivo ya es un objeto literal con `export { chatService }` y `export default chatService`. Sin clase ni try/catch que re-lanza. | N/A |
| ~~**BUG-M06**~~ | ~~MEDIO~~ | ~~`backend/src/services/contactsService.js`~~ | ~~168–183~~ | **RESUELTO** (verificado 2026-06-03) — `updateContact` hace UPDATE seguido de SELECT por id; devuelve `recordset[0]` completo en la rama SQL. Rama in-memory ya devolvía el objeto completo. | N/A |
| ~~**BUG-M07**~~ | ~~MEDIO~~ | ~~`backend/src/services/channelStatusService.js`~~ | ~~18–24~~ | **RESUELTO** 2026-06-03 — `queueDepth` renombrado a `sharedQueueDepth` en `channelStatusService.js`, `ChannelStatusPanel.jsx` y `channels.test.js`. El nombre comunica que la cola in-process es global (no por canal) y que en modo BullMQ el valor es siempre 0. 52/52 tests. Ver DT-05 para la deuda pendiente de la doble cola. |
| ~~**SEC-17**~~ | ~~SEGURIDAD/BAJO-MEDIO~~ | ~~`backend/src/index.js`~~ | ~~156–159~~ | **RESUELTO 2026-06-03** — `joinConversation` llama `chatService.getConversationById(conversationId)` antes de `socket.join(room)`. Si la conversación no existe, emite `error` al cliente y no une la room. 3 tests en `channels.test.js` validan el comportamiento (null para ID inexistente, resolución para ID válido, 404 HTTP para ID inexistente). 55/55 tests. | N/A |
| ~~**BUG-MIN06**~~ | ~~MENOR~~ | ~~`backend/src/services/agentService.js`~~ | ~~4–7~~ | ~~`IN_MEMORY_AGENTS` tiene IDs `'1'` y `'2'` — no son UUIDs v4. Viola patrón del proyecto.~~ | **RESUELTO 2026-06-03** — IDs reemplazados por constantes UUID v4 hardcodeadas (`FALLBACK_AGENT_DEMO_ID`, `FALLBACK_AGENT_SUPPORT_ID`) con formato válido y estables entre reinicios. 52/52 tests. |
| ~~**BUG-MIN10**~~ | ~~MENOR~~ | ~~`frontend/src/services/api.js`~~ | ~~50–54~~ | ~~Redirect a `/login` hardcodeado — se rompe si la app corre bajo un subdirectorio en producción.~~ | **RESUELTO 2026-06-03** — Constante `APP_BASE_PATH` derivada de `import.meta.env.BASE_URL` (expuesta por Vite). El redirect es ahora `` `${APP_BASE_PATH}/login` ``. En dev con `base: '/'` el comportamiento es idéntico al anterior. |

### Prioridad 3 — Deuda técnica antes de Fase 3

| ID | Archivo | Descripción |
|----|---------|-------------|
| ~~**DT-03**~~ | ~~`backend/src/services/chatService.js`~~ | **RESUELTO 2026-06-03** — `createConversation` usa `uuidv4()` puro (eliminado `'conv-' +`); `addMessage` usa `uuidv4()` puro (eliminado `'m-' +`). Demo en memoria usa constantes UUID v4 estables `DEMO_CONVERSATION_ID`/`DEMO_MESSAGE_ID`. 55/55 tests. |
| ~~**DT-05**~~ | ~~`backend/src/utils/webhookQueue.js` + `backend/src/queues/messageQueue.js`~~ | **RESUELTO 2026-06-03** — `messageQueue.js` exporta `getQueueDepth()`: devuelve `bullQueue.getWaitingCount()` en modo BullMQ, o delega a `webhookQueue.getQueueDepth()` en modo in-memory. `channelStatusService.js` ahora consulta `messageQueue.getQueueDepth()` (no `webhookQueue` directamente). `sharedQueueDepth` refleja la profundidad real sea cual sea el backend activo. 52/52 tests. |

---

## Bugs Activos — Histórico (bloquean features nuevas)

| Prioridad | Archivo | Bug | Estado |
|-----------|---------|-----|--------|
| ~~MEDIO~~ | `frontend/src/services/authService.js:15` | Campo `companyName` enviado al backend en lugar de `name` — el backend desestructura `name` en `authController.js:123` | **RESUELTO** 2026-06-01 — corregido a `name` en `authService.js` |
| ~~CRITICO~~ | `frontend/src/services/whatsappService.js` | `response.data.config` → `response.config` | **RESUELTO** |
| ~~ALTO~~ | `backend/src/controllers/whatsappController.js:36` | `receiveWebhook` rechazaba 403 cuando `appSecret` estaba vacío — bloqueaba todas las pruebas sin App Secret configurado | **RESUELTO** 2026-06-02 — si `appSecret` está vacío se salta la verificación HMAC con `request.log.warn` (testing mode). Si `appSecret` está configurado, HMAC sigue siendo obligatorio (SEC-06 intacto). |
| ~~ALTO~~ | `frontend/src/services/whatsappService.js:5,9` | `getConfig` y `saveConfig` usaban `response.config` — el interceptor de `api.js` aplana a `response.data` por lo que la ruta correcta es `response.data.config`. El panel de WhatsApp siempre mostraba "No configurado" incluso después de guardar. | **RESUELTO** 2026-06-02 — corregido a `response.data.config` en ambas funciones. |
| ~~ALTO~~ | `backend/src/services/agentService.js` | `db.mssql.TYPES.NVarChar` → `db.mssql.NVarChar` | **RESUELTO** |
| ~~CRITICO~~ | `frontend/src/components/Settings.jsx` | WhatsApp panel mostraba "próximamente" — el backend existe | **RESUELTO** |
| ~~MEDIO~~ | `backend/src/routes/chatRoutes.js` | GET /conversations sin auth JWT | **RESUELTO** |
| ~~CRÍTICO~~ | `frontend/src/components/Sidebar.jsx:105` | Botón "Cerrar Sesión" sin handler | **RESUELTO** commit `0c0b217` |
| ~~ALTO~~ | `frontend/src/App.jsx:20` | `isAuthenticated` iniciaba en `false` — recarga perdía sesión | **RESUELTO** commit `3cfabb6` |
| ~~ALTO~~ | `frontend/src/hooks/useConversations.js:23` | Parseo `data?.data` incorrecto — Inbox siempre vacío | **RESUELTO** commit `3cfabb6` |
| ~~MEDIO~~ | `frontend/src/components/Reports.jsx` | UI con datos mock — no conecta a ningún endpoint | **RESUELTO** — hook `useReportsStats` conecta a `/api/reports/stats` |
| ~~MEDIO~~ | `frontend/src/components/Sidebar.jsx:71` | Botón "Añadir Canal" sin handler | **RESUELTO** — navega a `settings` con `setCurrentView('settings')` |
| **REABIERTO** | `frontend/src/services/reportsService.js:6` | `return res.data.data` — marcado incorrectamente como resuelto. El interceptor ya aplana a `response.data` por lo que `res` ES el body; `res.data` es `undefined` y `res.data.data` lanza `TypeError`. Vista Reports falla en cada carga. Ver **BUG-M04** en sección activos. | **REABIERTO 2026-06-02** |
| ~~MEDIO~~ | `backend/src/middleware/auth.js:32` | `catch` sin `return` explícito | **RESUELTO** — `return` presente en línea 34 del archivo actual |
| ~~MEDIO~~ | `frontend/src/components/Contacts.jsx` | UI sin backend real verificado en pruebas de integración | **RESUELTO** — `contactsService.js` corregido: `getContacts` devuelve `response.data`, `createContact/getContactById/updateContact` devuelven `response.data.contact`; campos de formulario coinciden con lo que espera el backend |
| ~~MEDIO~~ | `frontend/src/services/channelsService.js:7` | `response.data.channels` — el interceptor ya aplana a `response.data`, la ruta correcta es `response.channels` | **RESUELTO** — corregido a `response.channels` |
| ~~CRITICO~~ | `backend/.env` — SEED_* passwords | Contraseñas del seed en `.env` desincronizadas con la documentación. Los usuarios `subadmin`, `tester1`, `demo` fallaban autenticación porque los hashes guardados no coincidían con las contraseñas documentadas. Bug introducido durante commit `396c3de` al refactorizar el seed. | **RESUELTO** 2026-06-01 — `.env` actualizado con contraseñas canónicas. `node src/db/seed.js` ejecutado para rehashear. `npm test` 52/52. |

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
- [x] SQL Server: tablas con migraciones idempotentes (IF NOT EXISTS)
- [x] Fallback in-memory en todos los services
- [x] **GET /conversations y GET /conversations/:id protegidos con JWT**
- [x] **Rate limiting en auth**: máximo 5 intentos por IP cada 15 minutos (`@fastify/rate-limit` 9.x) en `/login`, `/register` y `/refresh`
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
- [x] **Reports frontend** — `Reports.jsx` usa `useReportsStats` hook; `reportsService.js` devuelve `res.data.data` correctamente; muestra KPIs, gráfico por canal y gráfico por día; estados de carga y error manejados
- [x] **Tests de integración** — 3 suites con Node test runner nativo (`backend/test/auth.test.js`, `backend/test/chat.test.js`, `backend/test/contacts.test.js`); 20+ casos que cubren happy path + errores + JWT; `backend/test/helpers/buildApp.js` usa fallback in-memory, no requiere SQL Server
- [x] **Script de test en package.json** — `npm test` en `/backend` ejecuta las 3 suites
- [x] **Fix reportsService.js** — `return res.data.data` verificado en código fuente actual
- [x] **Notifications backend** — `GET /api/notifications/prefs` + `PUT /api/notifications/prefs` con SQL + fallback en memoria; tabla `notification_prefs` en `initDb.js` VERIFICADA
- [x] **return explícito en auth.js catch** — `return` presente en línea 34 del archivo actual

### Pendiente UX/Comercial

- [ ] **Settings → Guardar Cambios** — conectar al backend o guardar en `localStorage`
- [x] **OnboardingWizard (T15)** — COMPLETADO 2026-06-02 — modal 4 pasos: empresa → invitar agentes → configurar canal → listo con botón "Ir al Inbox". Condición: `localStorage.getItem('connex_onboarding_completed')`. Integrado en `App.jsx`.
  - **DEUDA/BAJA — Paso 2 (invitación de agentes) es UI-only:** los emails capturados en el paso "Invita a tu equipo" no se envían a ningún endpoint (`// UI only — endpoint coming soon` en `OnboardingWizard.jsx:48`). Implementar en Fase 4/5 cuando exista el sistema de roles/miembros completo (`tenant_invitations` tabla ya diseñada, ver MT-06 y `ARCHITECTURE_MULTITENANT.md`).
- [ ] **Mobile responsive** — Sidebar colapsa a hamburger, Inbox list apilable

### Pendiente Limpieza de Código (deuda técnica)

- [ ] **`channelConfigBase.js`** — extraer lógica duplicada WhatsApp/Telegram a `backend/src/services/channelConfigBase.js` (~120 líneas ahorradas)
- [ ] **`webhookHelper.js`** — extraer `emitSocketEvent()` duplicada a `backend/src/utils/webhookHelper.js`
- [x] **`socketService.js` logs** — eliminados 4 `console.log` de debug (líneas 12, 16, 25, 29). Solo queda `console.error` para errores reales de socket.
- [x] **`useConversations.js`** — ELIMINADO (2026-06-01) — cero imports en componentes ni tests; era código muerto con memory leak potencial (cleanup `cancelled` no implementado)

---

## Criterios para pasar a Fase 2 (estado actual — verificado 2026-06-01)

| Criterio | Estado | Evidencia |
|----------|--------|-----------|
| UI de WhatsApp funcionando end-to-end | **COMPLETO** | Settings.jsx conecta a PUT/GET /api/whatsapp/config + HMAC SEC-06 resuelto |
| Cambio de contraseña (backend + frontend) | **COMPLETO** | POST /api/auth/change-password + UI en Settings → Seguridad |
| GET /conversations protegido con JWT | **COMPLETO** | preHandler: auth en chatRoutes.js |
| Rate limiting en endpoints de auth | **COMPLETO** | @fastify/rate-limit 5 req/IP/15min en authRoutes |
| .env.example actualizado | **COMPLETO** | Todas las variables documentadas |
| Al menos 1 test de integración por endpoint crítico | **COMPLETO** | 3 suites: auth (10 casos), chat (7 casos), contacts (8 casos) |
| Reports backend funcional | **COMPLETO** | GET /api/reports/stats con SQL + fallback; registrado en index.js |
| Reports frontend conectado | **COMPLETO** | useReportsStats hook + res.data.data verificado en reportsService.js |
| Contacts con backend real (GET + POST) | **COMPLETO** | contactsRoutes + contactsService + tests de integración pasan |
| Flujo completo auth frontend funcional | **COMPLETO** | Landing → Login → Dashboard sin bugs críticos bloqueantes |

**Veredicto:** Fase 1 CERRADA. Fase 2 CERRADA.

---

## Fase 2 — Canales

> Plan detallado aprobado: 2026-06-01. Arquitectura acordada: `channelBase.js` + `webhookQueue.js` in-process + `channelStatusService.js` + retry con backoff exponencial.

### Completado (backend — adelantado desde Fase 1)

- [x] WhatsApp Business Cloud API — webhook + config + send (con HMAC-SHA256 SEC-06)
- [x] Telegram Bot API — webhook + config + send (con secretToken SEC-07)
- [x] Tablas `whatsapp_channels` y `telegram_channels` en SQL Server con migraciones idempotentes

---

### Diseño Arquitectónico Fase 2 (aprobado 2026-06-01)

#### Estructura de módulos nuevos

```
backend/src/
├── utils/
│   ├── channelBase.js          <- contrato de interfaz + helpers compartidos
│   ├── webhookHelper.js        <- emitSocketEvent() compartido (elimina duplicacion)
│   └── webhookQueue.js         <- cola in-process (array + setImmediate)
├── services/
│   └── channelStatusService.js <- estado unificado de canales
├── routes/
│   └── channelsRoutes.js       <- GET /api/channels/status
└── controllers/
    └── channelsController.js   <- handler del panel de estado
```

#### Contrato de interfaz de canales (channelBase.js)

Todo canal implementa estas funciones con el mismo contrato de retorno:

- `processIncomingWebhook(rawBody)` devuelve `{ conversation, message }` o `null`
- `sendMessage(recipientId, text, config)` lanza si falla tras reintentos
- `fetchChannelConfig()` devuelve config sin tokens (segura para API response)
- `getFullConfig()` devuelve config completa incluyendo tokens (solo uso interno)
- `persistChannelConfig(payload)` devuelve config segura tras guardar

El modulo `channelBase.js` exporta helpers reutilizables:
- `normalizeIncomingMessage({ senderId, text, senderName, channel })` — objeto uniforme
- `findOrCreateConversationByParticipant(participantId, displayName, channel)` — elimina duplicacion entre WA y TG
- `retryWithBackoff(asyncFn, maxRetries, baseDelayMs)` — backoff exponencial compartido

#### Cola de mensajes (webhookQueue.js) — decision in-process

**Decision:** Cola in-process en Fase 2. BullMQ se evalua en Fase 3 si el volumen supera 500 mensajes/minuto sostenido.

**Razon:** BullMQ requiere Redis (infraestructura nueva obligatoria). En Fase 2 la DX es prioritaria — `npm run dev` debe levantar sin dependencias adicionales. La cola in-process cubre el 95% de casos reales de un cliente PYME.

**Contrato de webhookQueue.js:**
- `enqueue(jobFn)` — encola una funcion async para ejecucion posterior via setImmediate
- `getQueueDepth()` — numero de trabajos pendientes (para panel de estado)
- `isProcessing()` — si hay un trabajo ejecutandose ahora

La cola procesa en serie (no paralela) para evitar race conditions en `findOrCreateConversation`. La migracion futura a BullMQ solo cambia la implementacion interna — el contrato no cambia.

#### Flujo de mensaje entrante con cola

```
POST /api/whatsapp/webhook
  |
  v validar firma HMAC (ya existe)
  v reply.status(200).send()  <- responde a Meta ANTES de procesar
  v webhookQueue.enqueue(async () => {
      result = await whatsappService.processIncomingWebhook(body)
      emitSocketEvent(io, room, 'message', result)
      emitBroadcast(io, 'newWhatsAppMessage', result.conversation)
    })
```

#### Logica de retry para envios fallidos

Constantes: `MAX_SEND_RETRIES = 3`, `RETRY_BASE_DELAY_MS = 1000`.
Backoff exponencial: delay = 1000 * 2^(intento-1) → 1s, 2s, 4s.
En el ultimo fallo: actualiza `lastError` en `channelConfigMemory` y en DB.

#### Panel de estado de canales — endpoint nuevo

`GET /api/channels/status` (JWT requerido)

```json
{
  "channels": [
    {
      "name": "whatsapp",
      "isConnected": true,
      "lastMessageAt": "2026-06-01T10:00:00Z",
      "lastError": null,
      "queueDepth": 0
    },
    {
      "name": "telegram",
      "isConnected": false,
      "lastMessageAt": null,
      "lastError": "Invalid bot token",
      "queueDepth": 0
    }
  ]
}
```

#### Migraciones DB Fase 2

| # | Tabla | Columna nueva | Tipo |
|---|-------|---------------|------|
| 1 | `whatsapp_channels` | `lastMessageAt` | DATETIME2 NULL |
| 2 | `whatsapp_channels` | `lastError` | NVARCHAR(500) NULL |
| 3 | `telegram_channels` | `lastMessageAt` | DATETIME2 NULL |
| 4 | `telegram_channels` | `lastError` | NVARCHAR(500) NULL |

#### Decisiones de trade-off

| Trade-off | Decision | Razon |
|-----------|----------|-------|
| Cola in-process vs BullMQ | In-process Fase 2, BullMQ Fase 3 si volumen lo justifica | Zero dependencias extra; migrable sin cambiar contrato |
| channelBase como clase vs modulo de funciones | Modulo de funciones | JS puro sin TypeScript — clases añaden complejidad sin beneficio real |
| webhookHelper compartido vs logica en cada controller | Util compartido `webhookHelper.js` | `emitSocketEvent` esta duplicada hoy en 2 controllers; se extrae antes de agregar mas canales |
| Messenger/Instagram en Fase 2 | Solo ngrok helper; Messenger/IG en Fase 2b | Meta App Review puede tardar semanas; ngrok permite probar WA/TG reales ya |

---

### Tareas Fase 2 — Sprint Actual

#### BLOQUE A — Refactoring base (sin cambiar comportamiento observable)

| # | Tarea | Agente | Criterio de Exito | Prioridad |
|---|-------|--------|-------------------|-----------|
| ~~A1~~ | ~~Crear `backend/src/utils/webhookHelper.js`~~ | backend--dev--connex | **COMPLETADO** — `emitToRoom` y `emitBroadcast` en webhookHelper.js. `emitSocketEvent` eliminada de ambos controllers. `npm test` 37/37. | ALTA |
| ~~A2~~ | ~~Crear `backend/src/utils/channelBase.js`~~ | backend--dev--connex | **COMPLETADO** — `findOrCreateConversationByParticipant` y `normalizeIncomingMessage` en channelBase.js. Funciones duplicadas eliminadas. `npm test` 37/37. | ALTA |

#### BLOQUE B — Cola de mensajes in-process

| # | Tarea | Agente | Criterio de Exito | Prioridad |
|---|-------|--------|-------------------|-----------|
| ~~B1~~ | ~~Crear `backend/src/utils/webhookQueue.js`~~ | backend--dev--connex | **COMPLETADO** — `enqueue/getQueueDepth/isProcessing` implementados. Test verifica orden FIFO y vaciado de cola. `npm test` 37/37. | ALTA |
| ~~B2~~ | ~~Integrar `webhookQueue` en controllers~~ | backend--dev--connex | **COMPLETADO** — Reply 200 antes de enqueue. Validación HMAC/secretToken antes de enqueue. Procesamiento y Socket.IO dentro del job. `npm test` 37/37. | ALTA |

#### BLOQUE C — Logica de retry

| # | Tarea | Agente | Criterio de Exito | Prioridad |
|---|-------|--------|-------------------|-----------|
| ~~C1~~ | ~~Agregar `retryWithBackoff` en `channelBase.js`~~ | backend--dev--connex | **COMPLETADO** — `retryWithBackoff(asyncFn, maxRetries=3, baseDelayMs=1000)` implementado. Test verifica 3 intentos, éxito en intento 3, y lanza error tras agotar reintentos. | MEDIA |
| ~~C2~~ | ~~Envolver sends con `retryWithBackoff`~~ | backend--dev--connex | **COMPLETADO** — `sendWhatsAppMessage` y `sendTelegramMessage` envueltos con retry. `lastError` actualizado en `channelConfigMemory` tras agotar reintentos. | MEDIA |

#### BLOQUE D — Panel de estado de canales (backend)

| # | Tarea | Agente | Criterio de Exito | Prioridad |
|---|-------|--------|-------------------|-----------|
| ~~D1~~ | ~~Migracion DB: lastMessageAt + lastError en tablas de canales~~ | db--admin--connex | **COMPLETADO** — `migrateChannelStatusColumns()` en initDb.js (IF NOT EXISTS). `lastMessageAt`/`lastError` en `channelConfigMemory` de ambos services. `processIncomingWebhook` actualiza DB y memoria. | MEDIA |
| ~~D2~~ | ~~Crear `channelStatusService.js`~~ | backend--dev--connex | **COMPLETADO** — `getChannelsStatus()` retorna array de 2 canales con estructura correcta. Fallback in-memory funcional. Test verifica estructura. | MEDIA |
| ~~D3~~ | ~~Crear channelsController + channelsRoutes + registro en index.js~~ | backend--dev--connex | **COMPLETADO** — GET /api/channels/status devuelve 200 con JWT, 401 sin JWT. Test de integración verifica ambos casos. | MEDIA |

#### BLOQUE E — Herramienta de desarrollo

| # | Tarea | Agente | Criterio de Exito | Prioridad |
|---|-------|--------|-------------------|-----------|
| ~~E1~~ | ~~Crear `backend/scripts/ngrok-setup.js`~~ | backend--dev--connex | **COMPLETADO** — Detecta ngrok, lanza tunnel, imprime instrucciones WA+TG. Falla con mensaje claro si ngrok no está instalado. No es dependencia obligatoria. | BAJA |

#### BLOQUE F — Tests y documentacion

| # | Tarea | Agente | Criterio de Exito | Prioridad |
|---|-------|--------|-------------------|-----------|
| ~~F1~~ | ~~Crear `backend/test/channels.test.js`~~ | qa--tester--connex | **COMPLETADO** — 9 casos: channelStatusService (3), webhookQueue (3), retryWithBackoff (3). `npm test` 37/37, 0 fallos. | ALTA |
| ~~F2~~ | ~~Actualizar docs: API_REFERENCE, AGENTS_QUICK_REF, ARCHITECTURE~~ | tech--writer--connex | **COMPLETADO** — GET /api/channels/status documentado. Estructura de carpetas actualizada. Channel Architecture con diagramas de cola, retry y panel de estado. | BAJA |

---

### Orden de ejecucion y dependencias Fase 2

```
A1 (paralelo con A2) --------------------+
A2 (paralelo con A1) --------------------+
                                         |
B1 (necesita A1, A2) --------------------+
B2 (necesita B1) -------------------------+
                                          |
C1 (puede ir en paralelo con B1) ---------+
C2 (necesita C1) --------------------------+
                                           |
D1 (puede ir en paralelo con B) -----------+
D2 (necesita D1 y C2) ---------------------+
D3 (necesita D2) ---------------------------+
                                            |
E1 (independiente — cualquier momento) -----+
                                            |
F1 (necesita B2, C2, D3 — al final) --------+
F2 (necesita D3, F1 — ultima tarea) ---------+
```

### Completado adicional (actualizado 2026-06-02)

- [x] **Asignación de conversaciones a agentes (T16)** — COMPLETADO 2026-06-02 — `PATCH /api/chat/conversations/:id/assign` con auth JWT, body `{ memberId }`, emite `conversationAssigned` via Socket.IO. `Inbox.jsx` escucha `conversationAssigned` para actualizar UI en tiempo real sin recarga. CORS actualizado para incluir `PATCH` en los methods permitidos. `agentService.assignConversation` en frontend usa el endpoint correcto.
- [x] **Bug A — CORS PATCH** — RESUELTO 2026-06-02 — `methods` en `@fastify/cors` ahora incluye `'PATCH'`. Preflight del browser ya no bloquea el endpoint de asignación.
- [x] **Bug B — Refresh token pierde claims** — RESUELTO 2026-06-02 — `authController.refresh()` hace lookup del usuario completo antes de firmar el nuevo access token. `request.user.email` y `request.user.role` ya no quedan `undefined` después del primer refresh.

### Criterio de "done" para Fase 2

- [x] `GET /api/channels/status` con JWT devuelve estado real de WA y Telegram
- [x] Mensaje entrante por WhatsApp aparece en Inbox en tiempo real via Socket.IO (cola + emitToRoom)
- [x] Mensaje entrante por Telegram aparece en Inbox en tiempo real via Socket.IO (cola + emitToRoom)
- [x] Error de envio a Meta: el sistema reintenta 3 veces con backoff antes de fallar
- [x] `emitSocketEvent` no esta duplicada — existe solo en `webhookHelper.js` (como `emitToRoom`/`emitBroadcast`)
- [x] `findOrCreateConversationByPhone/Chat` no esta duplicada — existe solo en `channelBase.js`
- [x] `npm test` pasa todas las suites incluyendo `channels.test.js` — 40/40
- [x] El backend levanta con `npm run dev` sin Redis, sin ngrok, sin ninguna dependencia nueva obligatoria
- [x] `ChannelStatusPanel` en Dashboard: badge conexión, tiempo relativo, error truncado, queueDepth, polling 30s, fallback "desconocido" si API falla
- [x] `channelsService.js` frontend: `getChannelsStatus()` llama `GET /api/channels/status` con JWT automático vía interceptor
- [x] DB-01 verificada completa: `assignedToMember` en `initDb.js` (migración idempotente) + `chatService.js` (SELECT, UPDATE, memoria)
- [x] `contacts.test.js` extendido a 12 casos: PUT 200, PUT 404, PUT 401 añadidos

---

## Arquitectura Multi-Tenant — Implementación (Fase 5)

> Diseño completo aprobado: `docs/ARCHITECTURE_MULTITENANT.md` — leer antes de codificar cualquier tarea MT.
> El sistema ya tiene las tablas (`tenants`, `tenant_members`) y columnas `tenantId` en todas las tablas de datos. Lo que falta es **activar** el flujo end-to-end.

| # | Tarea | Agente | Prerequisito | Criterio de éxito |
|---|-------|--------|-------------|-------------------|
| MT-01 | Migraciones DB (índices + `tenant_invitations`) + crear `middleware/resolveTenant.js` | `db--admin--connex` + `backend--dev--connex` | Ninguno | `npm run db:init` sin errores. Middleware importable. `npm test` 40/40. |
| MT-02 | `authController`: incluir `tenantId`+`tenantRole` en JWT + endpoint `POST /api/auth/switch-tenant` | `backend--dev--connex` | MT-01 | `curl POST /api/auth/login` devuelve token con `tenantId`. Switch-tenant devuelve token nuevo. |
| MT-03 | Services (`chatService`, `contactsService`, `reportsService`, `channelBase`) — reemplazar `'default'` hardcodeado por parámetro `tenantId` real | `backend--dev--connex` | MT-02 | Queries SQL tienen `WHERE tenantId = @tenantId`. Fallback filtra por tenantId. `npm test` 40/40. |
| MT-04 | Controllers y Routes — extraer `request.tenantId`, agregar `[auth, resolveTenant]` a todas las rutas privadas. Webhooks públicos resuelven tenant por `phoneNumberId`/`secretToken` | `backend--dev--connex` | MT-03 | Sin JWT con tenantId → 400. Con JWT de tenant válido → solo datos de ese tenant. |
| MT-05 | Socket.IO rooms con `tenant:{tenantId}:conversation:{id}`. Decorar socket con `tenantId` del JWT. Frontend: enviar token en handshake + `joinConversation` con tenantId | `backend--dev--connex` + `frontend--dev--connex` | MT-04 | Cliente de tenant A no recibe eventos de tenant B. |
| MT-06 | Endpoints CRUD de gestión de members del tenant (`tenant_members`) | `backend--dev--connex` | MT-05 | `POST /api/tenants/:id/members` invita, `DELETE` remueve, `GET` lista. |
| MT-07 | Componente `TenantSwitcher` en el Header (solo visible con múltiples membresías) | `ux-ui--designer--connex` + `frontend--dev--connex` | MT-05 | Usuario con 2 tenants ve selector y puede cambiar sin logout. |
| MT-08 | Tests de integración multi-tenant (`backend/test/multitenant.test.js`) | `qa--tester--connex` | MT-06 | Test A no puede leer datos de tenant B. Switch-tenant emite nuevo JWT. Webhook resuelve tenant correcto. |
| MT-09 | Code review completo de la implementación MT antes de marcar como completa | `code--reviewer--connex` | MT-08 | Sin vulnerabilidades de cross-tenant data leakage. |
| MT-10 | Actualizar `API_REFERENCE.md`, `DATABASE.md`, `AGENTS_QUICK_REF.md` con estado multi-tenant completo | `tech--writer--connex` | MT-09 | Los 3 docs reflejan endpoints y schema actuales. |

**Restricciones no negociables (ver `docs/ARCHITECTURE_MULTITENANT.md` sección 15):**
- Un request autenticado NUNCA puede acceder a datos de un tenant al que el usuario no pertenece
- Toda tabla nueva de Fase 3 en adelante requiere `tenantId NOT NULL`
- El superadmin de plataforma NO puede leer conversaciones ni contactos de ningún tenant
- El fallback in-memory siempre filtra por `tenantId`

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

## Fase 4 — CRM Avanzado — CERRADA 2026-06-04

- [x] **F4-4 Etiquetas y segmentación (tags)** — COMPLETADO 2026-06-04 — CRUD de tags por tenant con colores. Asociar/desasociar tags a conversaciones. Filtrar conversaciones por tag. Tablas: `tags`, `conversation_tags`. Endpoints: `GET/POST/PUT/DELETE /api/tags`, `GET/POST/DELETE /api/chat/conversations/:id/tags`, `GET /api/tags/:id/conversations`. Fallback in-memory. 13 tests.
- [x] **F4-1 Asignación automática por carga de agente (T22)** — COMPLETADO 2026-06-04 — Motor least-loaded con round-robin de desempate. Estados de agente: online/away/offline/busy. Cola de espera en overflow. Drena cola al resolver conversaciones. Tablas: `agent_capacity`, `tenant_assignment_config`. Endpoints: `GET/PUT /api/tenants/:id/assignment-config`, `GET /api/tenants/:id/agent-load`, `PUT /api/agent/status`. Integración con `chatController` y `channelBase.js`. Fallback in-memory completo. 11 tests.
- [x] **F4-2 CRM Contactos 360° (T23)** — COMPLETADO 2026-06-04 — Perfil unificado de contacto multi-canal. `findOrCreateContactByChannel` con backfill de canal legado. Tabla `contact_channels` para canales adicionales. Historial paginado de conversaciones por `primaryContactId`. Métricas calculadas (totalConversations, channelBreakdown, dominantChannel). Campos personalizados por tenant en tabla `contact_custom_field_definitions`. 13 columnas nuevas en `contacts` (lastName, jobTitle, address, country, leadScore, customerValue, sourceChannel, primaryContactId, mergedAt, mergedBy, deletedAt, ...). Soft delete. Endpoints: `GET/POST/DELETE /api/contacts/:id/channels`, `GET /api/contacts/:id/conversations`, `GET /api/contacts/:id/stats`, `GET/POST/PUT /api/tenants/:id/contact-fields`. Fallback in-memory. 11 tests.
- [x] **F4-3 PQR colombiano automatizado** — COMPLETADO 2026-06-04 — Registro de Peticiones, Quejas y Reclamos con radicado único `PQR-{YYYY}-{tenant[:4]}-{seq:05d}`. SLA por tipo: petición 30 días hábiles, queja 15, reclamo 10. Estados: recibido→en_proceso→resuelto→cerrado. Endpoint público de consulta por radicado (sin auth). Tabla: `pqr_tickets`. Endpoints: `POST /api/pqr`, `GET /api/pqr`, `GET /api/pqr/:radicado` (público), `PATCH /api/pqr/:id/status`. Cálculo SLA omite fines de semana. Fallback in-memory. 18 tests.
- [x] **Exportación de datos — CSV (T17)** — COMPLETADO 2026-06-02 — `GET /api/chat/conversations/export` con auth JWT, query params opcionales `from/to/channel/status`, BOM UTF-8 para Excel, filename `conversaciones-YYYY-MM-DD.csv`, campos: id, channel, status, participantName, participantId, assignedAgentName, messageCount, createdAt, updatedAt, lastMessage. Fallback in-memory funcional.

---

## Fase 5 — Empresarial

- [ ] **Multi-tenant** — diseño APROBADO en `docs/ARCHITECTURE_MULTITENANT.md`. Implementación en tareas MT-01 a MT-10 (ver sección Arquitectura Multi-Tenant arriba). Las tablas `tenants`, `tenant_members` y columnas `tenantId` ya existen.
- [ ] **Roles y permisos granulares** — 4 roles definidos (`owner`, `admin`, `agent`, `viewer`) en el campo `role` de `tenant_members`. Permisos granulares via campo `permissions` JSON (Fase 5).
- [ ] **Analytics avanzado** — tiempo de respuesta, SLA, volumen por canal
- [ ] **API pública** — documentada con Swagger/OpenAPI, protegida por API key
- [ ] **Facturación y planes** — Stripe o similar
- [ ] **Mobile app** — React Native o PWA

---

## Deuda Técnica (actualizada 2026-06-02)

| Área | Deuda | Impacto |
|------|-------|---------|
| ~~Arquitectura~~ | ~~**DT-05**~~ — **RESUELTO 2026-06-03** — `messageQueue.js` exporta `getQueueDepth()`: devuelve `bullQueue.getWaitingCount()` en modo BullMQ o delega a `webhookQueue.getQueueDepth()` en modo in-memory. `channelStatusService` ahora consulta `messageQueue.getQueueDepth()` en lugar de `webhookQueue` directamente. `sharedQueueDepth` refleja la profundidad real sea cual sea el backend activo. 52/52 tests. | N/A |
| ~~Backend~~ | ~~**DT-04**~~ — **RESUELTO 2026-06-03** — `telegramService.buildUpdatedConfig` preserva `lastMessageAt`/`lastError` con spread. Ver entrada en sección Prioridad 1. | N/A |
| ~~Backend~~ | ~~**DT-03**~~ — **RESUELTO 2026-06-03** — `createConversation` usa `uuidv4()` puro (eliminado prefijo `conv-`); `addMessage` usa `uuidv4()` puro (eliminado prefijo `m-`). IDs del fallback demo son constantes UUID v4 estables (`DEMO_CONVERSATION_ID`, `DEMO_MESSAGE_ID`). Bug ya no es reproducible. 59/59 tests. | N/A |
| Seguridad | ~~**SEC-01**~~ — **CERRADO** — `backend/.env` NUNCA fue commiteado. Valores comprometidos estaban solo en `docs/auditoria/` (docs de ejemplo). JWT_SECRET y MSSQL_PASSWORD rotados a nuevos valores criptográficamente seguros. `.gitignore` verificado. | N/A |
| Seguridad | ~~**SEC-05**~~ — **CERRADO** — `receiveWebhook` llama `getFullConfig()` solo para leer `appSecret` en verificación HMAC. `accessToken` nunca se serializa ni aparece en la respuesta HTTP. | N/A |
| Seguridad | ~~**SEC-09**~~ — **CERRADO** — `readStoredToken()` en `App.jsx` decodifica el payload JWT y compara `exp` con `Date.now()/1000`; limpia `localStorage` proactivamente si el token expiró; el usuario no aparece autenticado con token vencido. | N/A |
| Seguridad | ~~**SEC-10**~~ — **CERRADO** — `errorHandler.js` detecta `NODE_ENV === 'production'`; los errores 5xx devuelven `'Error interno del servidor'` al cliente; el mensaje real solo aparece en los logs del servidor. | N/A |
| ~~Seguridad~~ | ~~**SEC-08**~~ — **CERRADO** 2026-06-01 — `authController.js` emite cookies `HttpOnly SameSite=Strict`: `connex_access` (15 min) y `connex_refresh` (7 días). `auth.js` lee `request.cookies.connex_access` primero; Bearer como fallback. `api.js` usa `withCredentials: true`. JWT ya no se guarda en `localStorage`. | N/A |
| ~~Backend~~ | ~~No hay refresh token — access token dura 7 días~~ — **CERRADO** 2026-06-01 — `POST /api/auth/refresh` implementado en `authController.js` (`exports.refresh`). Lee `connex_refresh` cookie, verifica contra `refreshTokenStore`, rota `connex_access`. Rate-limited a 5 req/IP/15min. Frontend intercepta `TOKEN_EXPIRED` y reintenta silenciosamente. | N/A |
| ~~Frontend~~ | ~~`console.log` de debug en `socketService.js`~~ — **CERRADO** — 4 `console.log` eliminados de `socketService.js`; 19 `console.log` de bootstrap eliminados de `initDb.js` (resumen final convertido a `console.warn`). Código de aplicación en `src/` tiene cero `console.log`. | N/A |
| ~~DB~~ | ~~`trustServerCertificate: true` hardcodeado~~ — **CERRADO** 2026-06-03 — ahora `process.env.NODE_ENV !== 'production'` | N/A |
| DB | No hay migrations versionadas (solo IF NOT EXISTS) | Difícil rastrear cambios de esquema |
| ~~DB~~ | ~~**DB-01**~~ — **CERRADO** — `assignedToMember NVARCHAR(50) NULL` añadida a `conversations` en `initDb.js` (`migrateConversationsAssignedMember`). `chatService.js` actualizado para leer y escribir `assignedToMember`. `assignedTo` (FK→agents) se mantiene por compatibilidad retroactiva. | N/A |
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

| Tabla | Fase | Columnas principales | Estado |
|-------|------|---------------------|--------|
| ~~`workflows`~~ | ~~3~~ | ~~id, name, trigger, conditions, actions, isActive, tenantId~~ | **CREADA** F3-02 |
| ~~`knowledge_base`~~ | ~~3~~ | ~~id, title, content, embedding, tenantId~~ | **CREADA** F3-02 |
| ~~`agent_capacity`~~ | ~~4~~ | ~~id, memberId, tenantId, currentStatus, activeConversations, maxConcurrentConversations, lastAssignedAt~~ | **CREADA** F4-1 2026-06-04 |
| ~~`tenant_assignment_config`~~ | ~~4~~ | ~~id, tenantId, assignmentMode, defaultMaxConcurrent, maxQueueSize, businessHours, timezone~~ | **CREADA** F4-1 2026-06-04 |
| ~~`contact_channels`~~ | ~~4~~ | ~~id, contactId, tenantId, channel, channelUserId, isPrimary, isActive, firstContactAt~~ | **CREADA** F4-2 2026-06-04 |
| ~~`contact_custom_field_definitions`~~ | ~~4~~ | ~~id, tenantId, fieldKey, label, fieldType, options, isRequired, displayOrder~~ | **CREADA** F4-2 2026-06-04 |
| ~~`tags`~~ | ~~4~~ | ~~id, tenantId, name, color~~ | **CREADA** F4-4 2026-06-04 |
| ~~`conversation_tags`~~ | ~~4~~ | ~~id, conversationId, tagId, tenantId~~ | **CREADA** F4-4 2026-06-04 |
| ~~`pqr_tickets`~~ | ~~4~~ | ~~id, radicado, tenantId, type, subject, description, status, slaDeadline~~ | **CREADA** F4-3 2026-06-04 |
| `api_keys` | 5 | id, tenantId, key (hashed), permissions, lastUsed | Pendiente (renombrado a api_tokens — ya creado) |

---

## Tareas de Especificación — Estado

| Tarea | Descripción | Estado | Documento |
|-------|-------------|--------|-----------|
| T22 | Reglas de negocio: asignación automática de conversaciones por carga de agente | **IMPLEMENTADO** 2026-06-04 | `docs/BUSINESS_RULES_ASSIGNMENT.md` |
| T23 | Modelo de datos completo CRM contactos 360° | **IMPLEMENTADO** 2026-06-04 | `docs/CRM_CONTACT_MODEL.md` |
