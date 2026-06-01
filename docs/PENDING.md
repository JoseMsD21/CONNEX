# CONNEX — Pendientes y Backlog

> Última actualización: 2026-06-01 — SEC-01 RESUELTO: JWT_SECRET y MSSQL_PASSWORD rotados a nuevos valores seguros; .gitignore verificado, backend/.env nunca commiteado. SEC-09 RESUELTO: App.jsx valida expiración del JWT al arrancar con readStoredToken() — limpia localStorage si exp < now. SEC-10 RESUELTO: errorHandler.js oculta mensajes internos en producción (NODE_ENV=production), 5xx devuelven mensaje genérico al cliente. Plan de Fase 2 con diseño arquitectónico aprobado (Bloques A-F).
> Fase actual: **Fase 2 — Canales** (diseño arquitectónico aprobado — implementación iniciando)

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
| ~~BAJO~~ | `frontend/src/services/reportsService.js:5` | `apiClient.get()` devolvía objeto axios completo — no desenvuelve `data.data` | **RESUELTO** — `return res.data.data` verificado en archivo actual |
| ~~MEDIO~~ | `backend/src/middleware/auth.js:32` | `catch` sin `return` explícito | **RESUELTO** — `return` presente en línea 34 del archivo actual |
| MEDIO | `frontend/src/components/Contacts.jsx` | UI sin backend real verificado en pruebas de integración | Abierto — contactsService existe pero UI no ha sido validada end-to-end |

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
- [x] **Reports frontend** — `Reports.jsx` usa `useReportsStats` hook; `reportsService.js` devuelve `res.data.data` correctamente; muestra KPIs, gráfico por canal y gráfico por día; estados de carga y error manejados
- [x] **Tests de integración** — 3 suites con Node test runner nativo (`backend/test/auth.test.js`, `backend/test/chat.test.js`, `backend/test/contacts.test.js`); 20+ casos que cubren happy path + errores + JWT; `backend/test/helpers/buildApp.js` usa fallback in-memory, no requiere SQL Server
- [x] **Script de test en package.json** — `npm test` en `/backend` ejecuta las 3 suites
- [x] **Fix reportsService.js** — `return res.data.data` verificado en código fuente actual
- [x] **Notifications backend** — `GET /api/notifications/prefs` + `PUT /api/notifications/prefs` con SQL + fallback en memoria; tabla `notification_prefs` en `initDb.js` VERIFICADA
- [x] **return explícito en auth.js catch** — `return` presente en línea 34 del archivo actual

### Pendiente UX/Comercial

- [ ] **Settings → Guardar Cambios** — conectar al backend o guardar en `localStorage`
- [ ] **OnboardingWizard** — modal 4 pasos en primer login: bienvenida → canal → mensaje de prueba → tour
- [ ] **Mobile responsive** — Sidebar colapsa a hamburger, Inbox list apilable

### Pendiente Limpieza de Código (deuda técnica)

- [ ] **`channelConfigBase.js`** — extraer lógica duplicada WhatsApp/Telegram a `backend/src/services/channelConfigBase.js` (~120 líneas ahorradas)
- [ ] **`webhookHelper.js`** — extraer `emitSocketEvent()` duplicada a `backend/src/utils/webhookHelper.js`
- [ ] **`socketService.js` logs** — reemplazar `console.log` con `if (import.meta.env.DEV) console.log(...)` (líneas 12, 16, 25, 29)
- [ ] **`useConversations.js`** — verificar si el hook se usa; si no, eliminar el archivo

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

**Veredicto:** Fase 1 CERRADA. En Fase 2.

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
| A1 | Crear `backend/src/utils/webhookHelper.js` con `emitSocketEvent(server, room, event, data)` y `emitBroadcast(server, event, data)`. Actualizar `whatsappController.js` y `telegramController.js` para importarlo. La funcion local `emitSocketEvent` desaparece de ambos controllers. | backend--dev--connex | `npm test` pasa sin cambios. `emitSocketEvent` no existe como funcion local en ninguno de los 2 controllers. | ALTA |
| A2 | Crear `backend/src/utils/channelBase.js` con `normalizeIncomingMessage` y `findOrCreateConversationByParticipant`. Actualizar `whatsappService.js` y `telegramService.js` para usar estas funciones en lugar de `findOrCreateConversationByPhone` y `findOrCreateConversationByChat` respectivamente. | backend--dev--connex | Las funciones duplicadas en los services quedan eliminadas. `npm test` pasa. Fallback in-memory sigue funcionando. | ALTA |

#### BLOQUE B — Cola de mensajes in-process

| # | Tarea | Agente | Criterio de Exito | Prioridad |
|---|-------|--------|-------------------|-----------|
| B1 | Crear `backend/src/utils/webhookQueue.js`. Implementar `enqueue(jobFn)` con array + setImmediate, `getQueueDepth()`, `isProcessing()`. Procesamiento en serie. Funciona sin SQL Server (no toca DB). | backend--dev--connex | Test unitario con Node --test: encolar 3 funciones async, verificar que se ejecutan en orden y que `getQueueDepth()` llega a 0 tras completarse. | ALTA |
| B2 | Integrar `webhookQueue` en `whatsappController.receiveWebhook` y `telegramController.receiveWebhook`. El reply 200 va antes del enqueue. La validacion de firma/token ocurre ANTES del enqueue. El procesamiento y emision de Socket.IO pasan dentro del job encolado. | backend--dev--connex | Curl a POST /api/whatsapp/webhook devuelve 200 inmediatamente. El mensaje aparece en la conversacion via Socket.IO. `npm test` pasa. | ALTA |

#### BLOQUE C — Logica de retry

| # | Tarea | Agente | Criterio de Exito | Prioridad |
|---|-------|--------|-------------------|-----------|
| C1 | Agregar `retryWithBackoff(asyncFn, maxRetries, baseDelayMs)` en `backend/src/utils/channelBase.js`. Constantes `MAX_SEND_RETRIES = 3` y `RETRY_BASE_DELAY_MS = 1000`. Backoff exponencial x2 por intento. Maximo 30 lineas incluyendo la logica de espera. | backend--dev--connex | Test unitario: funcion que falla 2 veces y pasa en intento 3 — el test verifica que se llamo 3 veces y que se esperaron los delays correctos. | MEDIA |
| C2 | Envolver `postToWhatsAppApi` en `whatsappService.js` con `retryWithBackoff`. Envolver `callTelegramApi` en `telegramService.js` con `retryWithBackoff`. En el ultimo fallo actualizar `channelConfigMemory.lastError`. | backend--dev--connex | Simular error de red: el service reintenta exactamente MAX_SEND_RETRIES veces. `lastError` tiene el mensaje del error tras agotar reintentos. | MEDIA |

#### BLOQUE D — Panel de estado de canales (backend)

| # | Tarea | Agente | Criterio de Exito | Prioridad |
|---|-------|--------|-------------------|-----------|
| D1 | Migracion DB: agregar `lastMessageAt DATETIME2 NULL` y `lastError NVARCHAR(500) NULL` a `whatsapp_channels` y `telegram_channels` en `initDb.js` con patron IF NOT EXISTS. Actualizar `upsertConfigToDb` en ambos services para persistir `lastMessageAt` al recibir webhook. | db--admin--connex | `npm run db:init` no falla. Las 4 columnas existen en SQL Server. El fallback in-memory funciona sin DB (las columnas existen en `channelConfigMemory`). | MEDIA |
| D2 | Crear `backend/src/services/channelStatusService.js`. Expone `getChannelsStatus()` que retorna el array de 2 canales con `{ name, isConnected, lastMessageAt, lastError, queueDepth }`. Usa `webhookQueue.getQueueDepth()`. Fallback in-memory completo. | backend--dev--connex | `getChannelsStatus()` devuelve array de 2 elementos con estructura correcta sin SQL Server. Los campos `queueDepth` reflejan el estado real de la cola. | MEDIA |
| D3 | Crear `backend/src/controllers/channelsController.js` con `getStatus`. Crear `backend/src/routes/channelsRoutes.js` con `GET /` protegido con JWT. Registrar en `index.js` con prefix `/api/channels`. | backend--dev--connex | `curl -H "Authorization: Bearer JWT" http://localhost:4000/api/channels/status` devuelve 200 con payload de 2 canales. Sin JWT devuelve 401. | MEDIA |

#### BLOQUE E — Herramienta de desarrollo

| # | Tarea | Agente | Criterio de Exito | Prioridad |
|---|-------|--------|-------------------|-----------|
| E1 | Crear `backend/scripts/ngrok-setup.js`. El script: (1) verifica si ngrok esta instalado, (2) si esta, lanza `ngrok http 4000` y captura la URL publica, (3) imprime instrucciones paso a paso para registrar el webhook en Meta y Telegram. Falla con mensaje claro si ngrok no esta instalado — no es dependencia obligatoria. | backend--dev--connex | `node backend/scripts/ngrok-setup.js` imprime URL publica o mensaje de error claro. El backend levanta normalmente si el script no se ejecuta. | BAJA |

#### BLOQUE F — Tests y documentacion

| # | Tarea | Agente | Criterio de Exito | Prioridad |
|---|-------|--------|-------------------|-----------|
| F1 | Crear `backend/test/channels.test.js` con Node --test. Casos minimos: `channelStatusService.getChannelsStatus()` retorna estructura correcta; `webhookQueue` procesa tareas en orden; `retryWithBackoff` reintenta N veces correctamente. No requiere SQL Server. | qa--tester--connex | `npm test` incluye el nuevo suite y todos los casos pasan. | ALTA |
| F2 | Actualizar `docs/API_REFERENCE.md` con `GET /api/channels/status`. Actualizar `docs/AGENTS_QUICK_REF.md` (secciones Endpoints y Estructura de Carpetas). Actualizar `docs/ARCHITECTURE.md` (seccion Channel Architecture con diagrama de cola y refactoring). | tech--writer--connex | Los 3 docs reflejan el estado real del codigo. No hay endpoints documentados que no existan ni viceversa. | BAJA |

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

### Criterio de "done" para Fase 2

- [ ] `GET /api/channels/status` con JWT devuelve estado real de WA y Telegram
- [ ] Mensaje entrante por WhatsApp aparece en Inbox en tiempo real via Socket.IO
- [ ] Mensaje entrante por Telegram aparece en Inbox en tiempo real via Socket.IO
- [ ] Error de envio a Meta: el sistema reintenta 3 veces con backoff antes de fallar
- [ ] `emitSocketEvent` no esta duplicada — existe solo en `webhookHelper.js`
- [ ] `findOrCreateConversationByPhone/Chat` no esta duplicada — existe solo en `channelBase.js`
- [ ] `npm test` pasa todas las suites incluyendo `channels.test.js`
- [ ] El backend levanta con `npm run dev` sin Redis, sin ngrok, sin ninguna dependencia nueva obligatoria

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

## Deuda Técnica (actualizada 2026-06-01)

| Área | Deuda | Impacto |
|------|-------|---------|
| Seguridad | ~~**SEC-01**~~ — **CERRADO** — `backend/.env` NUNCA fue commiteado. Valores comprometidos estaban solo en `docs/auditoria/` (docs de ejemplo). JWT_SECRET y MSSQL_PASSWORD rotados a nuevos valores criptográficamente seguros. `.gitignore` verificado. | N/A |
| Seguridad | ~~**SEC-05**~~ — **CERRADO** — `receiveWebhook` llama `getFullConfig()` solo para leer `appSecret` en verificación HMAC. `accessToken` nunca se serializa ni aparece en la respuesta HTTP. | N/A |
| Seguridad | ~~**SEC-09**~~ — **CERRADO** — `readStoredToken()` en `App.jsx` decodifica el payload JWT y compara `exp` con `Date.now()/1000`; limpia `localStorage` proactivamente si el token expiró; el usuario no aparece autenticado con token vencido. | N/A |
| Seguridad | ~~**SEC-10**~~ — **CERRADO** — `errorHandler.js` detecta `NODE_ENV === 'production'`; los errores 5xx devuelven `'Error interno del servidor'` al cliente; el mensaje real solo aparece en los logs del servidor. | N/A |
| Seguridad | **SEC-08** — JWT en `localStorage` es vulnerable a XSS; migrar a cookies `HttpOnly` cuando se implemente refresh token | Robo de sesión si hay XSS |
| Backend | No hay refresh token — access token dura 7 días | Riesgo si el token es robado |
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
