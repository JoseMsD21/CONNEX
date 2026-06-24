# CONNEX — Pendientes y Backlog

> Última actualización: 2026-06-24 (quincuagésima cuarta pasada — Tareas arquitectónicas ARQU-01/02/03 completadas: auditoría DEFAULT_TENANT_ID sentinel, ADR-001 BullMQ dual-queue, diseño Inbox three-panel layout.) — **329/329 tests**. **⚠️ Auditoría detectó 14 bugs de severidad ALTA, 23 MEDIOS y 9 BAJOS — ver sección AUDITORÍA INTEGRAL 2026-06-23 debajo.** 3 edge cases de baja prioridad diferidos (EDGE-01, EDGE-04, EDGE-06). 1 vulnerabilidad moderada residual: uuid@9 GHSA-w5hq-g745-h8pq (no explotable — proyecto usa solo v4 sin buf). Acción manual pendiente: rotar contraseña ***REMOVED*** en SQL Server. Fecha última auditoría de código: 2026-06-23.
> Fase actual: **Fase 5 — Empresarial/Multi-tenant COMPLETA (todos los bloques + billing implementado)** · Fases 1, 2, 3 y 4 CERRADAS

---

## TAREAS ARQUITECTÓNICAS — 2026-06-24

> Tareas de diseño y documentación ejecutadas por `arquitecto--connex` y `ux-ui--designer--connex`. Sin cambios de código — solo entregables documentales.

### ARQU-01 — Auditoría DEFAULT_TENANT_ID Sentinel — RESUELTO 2026-06-24
- **Agente:** `arquitecto--connex`
- **Entregable:** `docs/ARCHITECTURE.md` sección `### Multi-Tenant: DEFAULT_TENANT_ID Sentinel` (línea 1389)
- **Resultado:** 25 consumidores auditados. 16 clasificados como SEGUROS (rutas públicas sin JWT). 10 clasificados como REQUIERE GUARD — controllers y services que pueden activar el fallback silenciosamente con JWT real si `MULTI_TENANT_STRICT=true`. Fixes propuestos con código exacto para cada uno. Pendiente de implementar por `backend--dev--connex`.

### ARQU-02 — ADR-001: BullMQ Dual-Queue Architecture — RESUELTO 2026-06-24
- **Agente:** `arquitecto--connex`
- **Entregable:** `docs/ARCHITECTURE.md` sección `### ADR-001: BullMQ Dual-Queue Architecture` (línea 1035)
- **Resultado:** ADR completo con diagrama ASCII, estrategia de retry diferenciada por cola (`incoming-messages`: 3 reintentos rápidos; `ai-pipeline`: backoff exponencial con jitter hasta 5min), fallback a cola in-process cuando Redis no está disponible, threshold de activación con 5 criterios medibles, e impacto en código existente. Descubierto: `backend/src/queues/messageQueue.js` ya existe con BullMQ implementado — lo que falta es la segunda cola `ai-pipeline`.

### ARQU-03 — Inbox: Three-Panel Layout (CRM 360°) — RESUELTO 2026-06-24
- **Agente:** `ux-ui--designer--connex`
- **Entregable:** `docs/FRONTEND_GUIDE.md` sección `### Inbox: Three-Panel Layout` (línea 821)
- **Resultado:** Diseño completo del panel derecho `ContactContextPanel` con 6 secciones especificadas (datos contacto, canales vinculados, conversaciones previas, etiquetas, notas internas, métricas rápidas), mockup ASCII del layout de 3 paneles, comportamiento responsive en 3 breakpoints (>=1280px / 1024-1279px / <1024px), estados de carga/vacío/sin-contacto, e interfaz de props del componente. Listo para implementar por `frontend--dev--connex`.

---

## AUDITORÍA INTEGRAL — 2026-06-23 (quincuagésima tercera pasada — 6 agentes en paralelo)

> 6 agentes especializados auditaron simultáneamente: `db--admin--connex`, `seguridad--connex`, `backend--dev--connex`, `code--reviewer--connex`, `qa--tester--connex`, `frontend--dev--connex`. Ningún cambio de código en esta pasada — solo análisis y documentación. Todos los hallazgos están pendientes de corrección.

---

### ALTOS — Funcionalidad rota o pérdida de datos (14 ítems)

**AUDIT-ALTO-01 — `deleteConversation` no es atómica — mensajes huérfanos posibles**
- **Archivo:** `backend/src/services/chatService.js:430-434`
- **Síntoma:** El DELETE de mensajes y el DELETE de la conversación son dos `pool.request()` independientes sin transacción. Si el proceso muere entre ambos, quedan filas en `dbo.messages` con `conversationId` inexistente (no hay `ON DELETE CASCADE`).
- **Fix:** Envolver ambas operaciones en `pool.transaction()` con rollback en el catch.

**AUDIT-ALTO-02 — `deleteConversation` sin verificación de rol — cualquier agente puede borrar**
- **Archivo:** `backend/src/routes/chatRoutes.js:20` y `backend/src/controllers/chatController.js:140`
- **Síntoma:** El endpoint `DELETE /api/chat/conversations/:id` solo tiene `[auth, resolveTenant]`. El comentario dice "admin/owner only" pero no hay `requireRole(['admin', 'owner'])`. Cualquier agente autenticado puede eliminar conversaciones permanentemente.
- **Fix:** Agregar `requireRole(['admin', 'owner'])` al preHandler de la ruta.

**AUDIT-ALTO-03 — `insertInvitationInDb` usa columna `invitedBy` (debe ser `createdBy`) — rompe invitaciones en modo DB**
- **Archivo:** `backend/src/services/tenantMembersService.js:62`
- **Síntoma:** El INSERT usa la columna `invitedBy`, pero el schema en `initDb.js:467` define la columna como `createdBy`. En modo DB activo, crear cualquier invitación genera error SQL `"Invalid column name 'invitedBy'"`.
- **Fix:** Cambiar `invitedBy` por `createdBy` en el INSERT.

**AUDIT-ALTO-04 — `upsertCustomFieldDefinition` race condition sin transacción**
- **Archivo:** `backend/src/services/crmContactsService.js:462-524`
- **Síntoma:** Patrón SELECT + INSERT/UPDATE en dos requests separados. Dos requests concurrentes con el mismo `fieldKey` pueden chocar con constraint `UQ_ContactCustomField_TenantKey`, generando error 500.
- **Fix:** Usar `MERGE` o envolver en transacción con nivel `SERIALIZABLE`.

**AUDIT-ALTO-05 — `reportsService` usa estados inválidos — contadores siempre en 0 en producción**
- **Archivos:** `backend/src/services/reportsService.js:36-42,53-54`
- **Síntoma:** La query cuenta `WHERE status = 'resolved'` y `'waiting'`, pero el sistema solo tiene `open`, `pending`, `closed`. Esos contadores siempre son 0. El fallback retorna números inventados.
- **Fix:** Cambiar a `SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END) AS resolved` y `'pending' AS waiting`. Fallback debe retornar ceros.

**AUDIT-ALTO-06 — `workflowsService` rama `auto_reply` no envía ningún mensaje**
- **Archivo:** `backend/src/services/workflowsService.js:266-270`
- **Síntoma:** Cuando `actionType === 'auto_reply'`, el service pone `executedReply = true` y retorna `'queued'` pero no envía ningún mensaje. Los workflows de tipo `auto_reply` son silenciosamente ignorados.
- **Fix:** Implementar el envío del `actionValue` como mensaje, o documentar como stub y avisarlo en la UI.

**AUDIT-ALTO-07 — `postMessage` acepta `senderId` del body — falsificación de autoría de mensajes**
- **Archivo:** `backend/src/controllers/chatController.js:64`
- **Síntoma:** `const { content, senderId } = request.body || {}`. El `senderId` viene del cliente, no del JWT. Un agente puede suplantar el `senderId` de otro agente.
- **Fix:** Ignorar `senderId` del body. Usar `request.user.sub` como sender.

**AUDIT-ALTO-08 — `assignConversationToAgent` y `assignConversationToMember` divergen en modo fallback**
- **Archivo:** `backend/src/services/chatService.js:280-344`
- **Síntoma:** Las dos funciones son casi idénticas pero la segunda omite la validación de tenant en el bloque de memoria. El comportamiento en modo fallback diverge silenciosamente.
- **Fix:** Extraer `applyAssignmentToConversation(conversationId, assigneeId, tenantId)` compartido.

**AUDIT-ALTO-09 — Interpolación DDL sin validar en `initDb.js` — patrón SQL injection latente**
- **Archivo:** `backend/src/db/initDb.js:900,992`
- **Síntoma:** `migrateCrmContactFields()` y `migrateTenantLimits()` interpolan `${col}` directamente en SQL sin whitelist. Los valores son hardcodeados hoy (bajo riesgo inmediato), pero si se alimentan de config dinámica, se convierte en ejecución DDL arbitraria.
- **Fix:** Agregar whitelist de nombres de columna antes de interpolar, igual que la validación con `DB_NAME_PATTERN` en línea 24.

**AUDIT-ALTO-10 — Datos de usuario en `localStorage` sin expiración — superficie XSS**
- **Archivo:** `frontend/src/services/authService.js:10,17,41,57,68`
- **Síntoma:** El objeto `connex_user` persiste indefinidamente en `localStorage` con campos `tenantId`, `tenantRole`, `sub`, `email`. Sin fecha de expiración, un script XSS puede leer esta información en cualquier momento futuro.
- **Fix:** Agregar `expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000` al objeto guardado y verificarlo en `getUser()`.

**AUDIT-ALTO-11 — Fallback silencioso a mock data oculta errores de API a agentes**
- **Archivos:** `frontend/src/components/Contacts.jsx:228-233` y `frontend/src/components/Inbox.jsx:589-608`
- **Síntoma:** Cuando la API falla, ambos componentes cargan datos de demo en silencio. Un agente puede tomar decisiones basadas en datos falsos sin saber que el backend está caído.
- **Fix:** En el `catch`, llamar `setError('No se pudieron cargar los datos.')` en lugar de cargar mocks.

**AUDIT-ALTO-12 — Schemas de Fastify sin `required`/`properties` en rutas de auth**
- **Archivo:** `backend/src/routes/authRoutes.js:12,17`
- **Síntoma:** `/register` y `/login` declaran `schema: { body: { type: 'object' } }` sin validación de campos. Fastify no rechaza payloads de 50 MB ni tipos incorrectos antes de que lleguen al controller.
- **Fix:** Definir schema completo con `required: ['email','password']`, `format: 'email'`, `maxLength: 200`.

**AUDIT-ALTO-13 — `reportsRoutes` no registrada en `buildApp.js` — imposible testear `/api/reports`**
- **Archivo:** `backend/test/helpers/buildApp.js`
- **Síntoma:** `GET /api/reports/stats` es inaccesible en el entorno de test. Cualquier regression en este endpoint pasaría desapercibida. Es el mismo endpoint que `Reports.jsx` muestra con datos mock.
- **Fix:** Registrar `reportsRoutes` en `buildApp.js` y agregar tests de integración.

**AUDIT-ALTO-14 — Rate limiting de auth no probado en suite de integración**
- **Archivo:** `backend/test/helpers/buildApp.js:4`
- **Síntoma:** El `buildApp.js` documenta explícitamente que no registra rate-limit. El comportamiento del 6to intento devolviendo 429 no tiene ningún test automatizado.
- **Fix:** Agregar `backend/test/rate_limiting.test.js` con instancia de buildApp con rate-limit habilitado.

---

### MEDIOS — Comportamiento incorrecto no crítico (23 ítems)

**AUDIT-MEDIO-01 — `findOpenConversationByParticipant` sin índice para `(tenantId, channel, participantId)`**
- **Archivo:** `backend/src/services/chatService.js:404-410`
- **Síntoma:** Esta función se llama en cada mensaje entrante de WhatsApp/Telegram. No existe índice que cubra el filtro, lo que genera scan en tablas de alto volumen.
- **Fix:** `CREATE INDEX IX_Conversations_Participant ON dbo.conversations(tenantId, channel, participantId, status)` en `initDb.js`.

**AUDIT-MEDIO-02 — `contacts.status` en fallback usa `'active'` — schema define `'lead'` como default**
- **Archivo:** `backend/src/services/contactsService.js:27`
- **Síntoma:** Contacto demo con `status: 'active'`, pero los valores válidos son `lead/customer/churned/blocked`. `'active'` no existe en el dominio.
- **Fix:** Cambiar a `status: 'lead'` en el contacto demo.

**AUDIT-MEDIO-03 — FK lógicas en `statusId` y `pipelineStageId` sin constraint real**
- **Archivo:** `backend/src/db/initDb.js:1148,1203`
- **Síntoma:** Si se borra un `conversation_status`, las conversaciones quedan con `statusId` huérfano sin detección. No hay validación en `deleteConversationStatus` equivalente a la de `deleteStage`.
- **Fix:** Agregar validación en `deleteConversationStatus` que rechace si hay conversaciones con ese `statusId`.

**AUDIT-MEDIO-04 — `conversation_audit` sin FK CASCADE y sin índice por `userId`**
- **Archivo:** `backend/src/db/initDb.js:930`
- **Síntoma:** FK sin `CASCADE` puede bloquear el DELETE de conversaciones silenciosamente. Sin índice por `userId`, no es posible consultar eficientemente las acciones de un agente.
- **Fix:** Agregar `ON DELETE CASCADE` a la FK o limpiar auditoría dentro de la transacción. Agregar `CREATE INDEX IX_ConvAudit_User ON dbo.conversation_audit(userId, actionAt DESC)`.

**AUDIT-MEDIO-05 — `createConversation` no valida campos obligatorios**
- **Archivo:** `backend/src/controllers/chatController.js:49-58`
- **Síntoma:** Se pueden crear conversaciones con `participantId: null` y `name: null`, rompiendo `findOrCreate` de canales.
- **Fix:** Validar que al menos uno no sea nulo antes de llamar al service.

**AUDIT-MEDIO-06 — Potencial IDOR en `assignmentController` (`tenantId` en URL vs JWT)**
- **Archivo:** `backend/src/routes/assignmentRoutes.js:27`
- **Síntoma:** Las rutas `/tenants/:tenantId/assignment-config` tienen `:tenantId` en la URL. Si el controller usa `request.params.tenantId` en lugar de `request.tenantId`, hay riesgo de acceso cross-tenant.
- **Fix:** Verificar que el controller usa exclusivamente `request.tenantId` del JWT.

**AUDIT-MEDIO-07 — Analytics muestra UUIDs en lugar de nombres de agentes**
- **Archivo:** `backend/src/services/analyticsService.js:176,215`
- **Síntoma:** `agentName: row.agentId` — el panel de analytics en producción muestra UUIDs en lugar de nombres de personas.
- **Fix:** Agregar `LEFT JOIN dbo.users u ON u.id = agentId` para resolver el nombre.

**AUDIT-MEDIO-08 — `console.warn` en `checkUsageLimits` fuera del logger Fastify**
- **Archivo:** `backend/src/middleware/checkUsageLimits.js:91,105`
- **Síntoma:** Los avisos de "SQL not configured" y "DB connection failed" usan `console.warn` directo — en producción se pierden sin request-id ni correlación.
- **Fix:** Cambiar a `request.log.warn({ tenantId }, '...')`.

**AUDIT-MEDIO-09 — `verifyWebhook` WhatsApp usa comparación `===` no timing-safe**
- **Archivo:** `backend/src/controllers/whatsappController.js:73`
- **Síntoma:** `token === config.verifyToken` con `===`, mientras que `receiveWebhook` ya usa `crypto.timingSafeEqual`. Inconsistencia que permite timing attack teórico.
- **Fix:** `crypto.timingSafeEqual(Buffer.from(token), Buffer.from(config.verifyToken))`.

**AUDIT-MEDIO-10 — CSP desactivado en dev sin mecanismo para garantizarlo en staging**
- **Archivo:** `backend/src/index.js:33`
- **Síntoma:** Si staging corre con `NODE_ENV=development`, no tiene CSP.
- **Fix:** Documentar en `docs/DEVELOPMENT.md` que staging debe arrancar con `NODE_ENV=production`.

**AUDIT-MEDIO-11 — `updateLastMessageAt` triplicada entre canales con divergencia en Instagram**
- **Archivos:** `whatsappService.js:185`, `telegramService.js:194`, `instagramService.js:198`
- **Síntoma:** Las tres implementaciones son idénticas. La duplicación ya produjo un bug real: `instagramService` usa `tenantId` como campo de lookup mientras los otros dos usan `id`.
- **Fix:** Mover a `channelConfigBase.js` una función `updateLastMessageAtInDb(pool, tableName, lookupField, lookupValue)`.

**AUDIT-MEDIO-12 — `RANGE_TO_DAYS` y `DEFAULT_RANGE_DAYS` duplicados entre reports y analytics**
- **Archivos:** `reportsService.js:5-6`, `analyticsService.js:8-9`
- **Síntoma:** Definición idéntica en dos archivos. Si se agrega un rango hay que actualizarlo en ambos.
- **Fix:** Mover a `backend/src/config/constants.js`.

**AUDIT-MEDIO-13 — `buildUpdatedConfig` triplicada entre servicios de canal**
- **Archivos:** `whatsappService.js:88-99`, `telegramService.js:85-95`, `instagramService.js:85-95`
- **Síntoma:** El patrón `incoming.field !== undefined ? incoming.field : memory.field` se repite para cada campo de cada canal.
- **Fix:** Agregar `mergeChannelConfig(incoming, memory, fieldNames)` en `channelConfigBase.js`.

**AUDIT-MEDIO-14 — Número mágico `86400000` en `analyticsService`**
- **Archivo:** `backend/src/services/analyticsService.js:36`
- **Fix:** `const MS_PER_DAY = 24 * MINUTES_PER_HOUR * SECONDS_PER_MINUTE * 1000;`

**AUDIT-MEDIO-15 — "Plan Profesional" hardcodeado en Sidebar para todos los tenants**
- **Archivo:** `frontend/src/components/Sidebar.jsx:148`
- **Fix:** Usar `settings.plan || 'Plan Free'` desde `SettingsContext`, o eliminar el campo.

**AUDIT-MEDIO-16 — QuickReplies y ConversationStatuses sin confirmación al eliminar**
- **Archivo:** `frontend/src/components/Settings.jsx:1208-1214`
- **Síntoma:** Botón de eliminar ejecuta la acción directamente sin confirmación. Contrasta con `ApiTokensPanel` que sí tiene modal. Tres patrones distintos para la misma acción destructiva.
- **Fix:** Agregar `pendingDeleteId` state + confirmación inline.

**AUDIT-MEDIO-17 — `console.error` en `Inbox.jsx:790` sin condición DEV — expone info del backend**
- **Archivo:** `frontend/src/components/Inbox.jsx:790`
- **Fix:** `if (import.meta.env.DEV) { console.error(...) }` o eliminar.

**AUDIT-MEDIO-18 — OnboardingWizard paso de invitaciones no conectado al endpoint real**
- **Archivo:** `frontend/src/components/OnboardingWizard.jsx:50`
- **Síntoma:** TODO explícito: el wizard marca el onboarding como completo sin llamar ningún endpoint. El endpoint `POST /api/tenants/:id/invitations` ya existe.
- **Fix:** Conectar al paso a `tenantMembersService.inviteMember()`.

**AUDIT-MEDIO-19 — Páginas legales con NIT/email placeholder — problema legal Ley 1581 Colombia**
- **Archivos:** `frontend/src/components/pages/TerminosPage.jsx:6-9`, `PrivacidadPage.jsx:6-8`, `ContactoPage.jsx:5,64`
- **Síntoma:** NIT falso `900.XXX.XXX-X`, email `legal@connex.io` no real, formulario sin endpoint.
- **Fix:** Crear `frontend/src/data/companyInfo.js` con datos reales. Bloquear merge a producción hasta completar.

**AUDIT-MEDIO-20 — `agentStatusService.getStatus()` doble desenvuelto frágil**
- **Archivo:** `frontend/src/services/agentStatusService.js:27-31`
- **Síntoma:** El interceptor de `api.js` ya retorna `response.data`. La función hace `result.data` sobre un valor ya desenvuelto — dependencia frágil del wrapper `{ success, data: {...} }`.
- **Fix:** Verificar el contrato real del endpoint y usar el nivel de desenvuelto correcto.

**AUDIT-MEDIO-21 — `filterStatus` del Header con valores que no coinciden con backend**
- **Archivo:** `frontend/src/components/Header.jsx:173-179`
- **Síntoma:** Opciones `'resolved'` y `'waiting'` en el selector, pero el backend usa `'closed'` y `'pending'`. Las opciones "Resueltas" y "En espera" nunca mostrarán resultados.
- **Fix:** Alinear los valores con los estados reales del backend.

**AUDIT-MEDIO-22 — Test de búsqueda de contactos es falso positivo potencial**
- **Archivo:** `backend/test/contacts.test.js:47-61`
- **Síntoma:** `[].every(predicate)` devuelve `true` en JavaScript. Si el store está vacío, el test pasa sin que el filtro funcione.
- **Fix:** Crear el contacto de búsqueda antes del test, o afirmar `body.items.length > 0`.

**AUDIT-MEDIO-23 — Tests de analytics con datos de fallback hardcodeados no detectarán regresiones**
- **Archivo:** `backend/test/analytics.test.js`
- **Síntoma:** Los tests verifican longitud del array pero los datos son siempre los mismos hardcodeados. Un cambio en la estructura del fallback no sería detectado.
- **Fix:** Verificar también la estructura de los objetos, no solo la longitud.

---

### BAJOS — Deuda técnica (9 ítems)

**AUDIT-BAJO-01 — `instagram_channels` usa `UNIQUEIDENTIFIER` en vez de `NVARCHAR(50)` como PK**
- **Archivo:** `backend/src/db/initDb.js:1083` — inconsistencia con el estándar del proyecto.

**AUDIT-BAJO-02 — `deleteConversation` no emite evento Socket.IO**
- **Archivo:** `backend/src/controllers/chatController.js:140-150`
- **Fix:** Emitir `'conversationDeleted'` tras el delete exitoso para actualizar el Inbox en tiempo real.

**AUDIT-BAJO-03 — Bearer token activo en producción amplía superficie de ataque**
- **Archivo:** `backend/src/middleware/auth.js:19-20`
- **Fix:** En producción, aceptar solo la cookie. Mantener Bearer únicamente en dev/test.

**AUDIT-BAJO-04 — `authApiToken` sin límite de candidatos en iteración bcrypt (DoS potencial en Fase 5)**
- **Archivo:** `backend/src/middleware/authApiToken.js:117-125`

**AUDIT-BAJO-05 — Frontend sin ningún test unitario o de componente**
- **Síntoma:** No existe ningún archivo `.test.js` en `frontend/src/**`. Flujos críticos como `Inbox.jsx` y `authService.js` sin cobertura.

**AUDIT-BAJO-06 — Toast local en `KnowledgeBase.jsx` duplica el sistema global `useToast()`**
- **Archivo:** `frontend/src/components/KnowledgeBase.jsx:28-38`
- **Fix:** Reemplazar por `const { toast } = useToast()`.

**AUDIT-BAJO-07 — `Header.jsx` escribe directamente a `localStorage` bypass de `agentStatusService`**
- **Archivo:** `frontend/src/components/Header.jsx:43,62`
- **Fix:** Usar `agentStatusService.updateStatus(newStatus)` en lugar de `localStorage.setItem` directo.

**AUDIT-BAJO-08 — `console.warn` para éxito de Redis (semántica incorrecta)**
- **Archivo:** `backend/src/services/authService.js:109`
- **Fix:** Eliminar o envolver en `if (process.env.NODE_ENV !== 'production')`.

**AUDIT-BAJO-09 — `console.error` en chatService donde debería ser `console.warn` (fallback activo)**
- **Archivo:** `backend/src/services/chatService.js:459,487,514`
- **Fix:** Cambiar a `console.warn` en los catch que tienen fallback activo.

---

### Plan de acción — Prioridad de ejecución

#### Resolver antes de cualquier avance (blockers inmediatos — cambios de 1-3 líneas)

1. **AUDIT-ALTO-03** — `invitedBy` → `createdBy` en `tenantMembersService.js:62`
2. **AUDIT-ALTO-02** — `requireRole(['admin', 'owner'])` en `DELETE /conversations/:id`
3. **AUDIT-ALTO-07** — `senderId: request.user.sub` en `postMessage`
4. **AUDIT-ALTO-05** — Corregir estados en `reportsService` a `'closed'`/`'pending'`
5. **AUDIT-ALTO-06** — Implementar `auto_reply` o documentarlo claramente como stub en la UI

#### Sprint de corrección por agente (en paralelo)

| Agente | Ítems asignados |
|--------|----------------|
| `backend--dev--connex` | AUDIT-ALTO-12, AUDIT-MEDIO-05, AUDIT-MEDIO-07, AUDIT-MEDIO-08, AUDIT-BAJO-02 |
| `db--admin--connex` | AUDIT-ALTO-01, AUDIT-ALTO-04, AUDIT-MEDIO-01, AUDIT-MEDIO-02, AUDIT-MEDIO-04 |
| `frontend--dev--connex` | AUDIT-ALTO-10, AUDIT-ALTO-11, AUDIT-MEDIO-17, AUDIT-MEDIO-18, AUDIT-MEDIO-19, AUDIT-MEDIO-21 |
| `seguridad--connex` | AUDIT-ALTO-09, AUDIT-MEDIO-09, AUDIT-BAJO-03 |
| `code--reviewer--connex` | AUDIT-ALTO-08, AUDIT-MEDIO-11, AUDIT-MEDIO-12, AUDIT-MEDIO-13, AUDIT-MEDIO-14 |
| `qa--tester--connex` | AUDIT-ALTO-13, AUDIT-ALTO-14, AUDIT-MEDIO-22 |

#### Diferir a sprint de deuda técnica

- AUDIT-MEDIO-13, AUDIT-MEDIO-15, AUDIT-MEDIO-16, AUDIT-MEDIO-20, AUDIT-MEDIO-23
- AUDIT-BAJO-01 a AUDIT-BAJO-09

---

### Verificaciones confirmadas OK por esta auditoría

| Ítem | Verificado por | Resultado |
|------|---------------|-----------|
| Bug `auth.js` (return faltante en catch) — BUG-SEC-01 | backend--dev--connex | ✅ RESUELTO — `return` existe en ambas ramas |
| `accessToken` filtrado en `whatsappController.saveConfig` | backend--dev--connex | ✅ RESUELTO — destructuring explícito |
| JWT_SECRET guard al startup | backend + seguridad | ✅ error fatal si no definido |
| Cookies HttpOnly + SameSite=Strict en producción | seguridad--connex | ✅ `authService.js:51-53` |
| SQL injection — queries parametrizadas con `.input()` | db + seguridad | ✅ sin concatenación de strings |
| Stack traces nunca en respuesta HTTP en producción | backend--dev--connex | ✅ `errorHandler.js:30-33` |
| CORS restringido al origen del frontend | seguridad--connex | ✅ sin `origin: '*'` |
| Todos los endpoints privados con `preHandler: [auth]` | backend--dev--connex | ✅ lista de endpoints públicos justificados |
| SENSITIVE_FIELDS cubre todos los campos de canales | seguridad--connex | ✅ accessToken, appSecret, verifyToken, botToken, secretToken |
| Fallback dual DB/memoria en todos los services | backend--dev--connex | ✅ 12 services verificados |
| `acceptInvitation` transaccional (DB-ALTO-01) | db--admin--connex | ✅ `pool.transaction()` correcto |
| `createContactWithChannel` transaccional (DB-ALTO-02) | db--admin--connex | ✅ rollback correcto |
| bcrypt 10 rounds en passwords | seguridad--connex | ✅ |
| Socket.IO autenticado con JWT en handshake | seguridad--connex | ✅ |
| Aislamiento multi-tenant en Socket.IO `joinConversation` | seguridad--connex | ✅ |
| IDs con UUID v4 en todos los services | backend--dev--connex | ✅ |
| 329/329 tests en verde — 27 archivos de test, ~340+ casos | qa--tester--connex | ✅ |

---

## SPRINT 7 — UPGRADE DE DEPENDENCIAS Y CORRECCIÓN DE VULNERABILIDADES (2026-06-17 / 2026-06-23)

> **Estado: COMPLETADO — 329/329 tests en verde.**

### Qué se implementó

#### Sprint 7 base (2026-06-17)

- `fastify@5.8.5` instalado junto con 7 plugins actualizados a versiones compatibles con Fastify 5: `@fastify/cookie@10`, `@fastify/cors@11`, `@fastify/helmet@13`, `@fastify/rate-limit@10`, `@fastify/swagger@9`, `@fastify/swagger-ui@5`. 3 CVEs eliminados: GHSA-mrq3, GHSA-jx2c, GHSA-444r.
- `mssql@12.5.5` instalado. CVE GHSA-m5vv-6r4h-3vj9 eliminado. `engines.node` actualizado a `>=18.19.0` en `backend/package.json`.
- 257/257 tests verdes tras el upgrade.

#### Vulnerabilidades residuales del frontend corregidas (2026-06-23)

Único archivo modificado: **`frontend/package-lock.json`** — sin cambios en código de aplicación ni en `package.json`.

| Paquete | Versión anterior | Versión nueva | CVE resuelto |
|---------|-----------------|--------------|--------------|
| `ws` | 8.20.1 | 8.21.0 | GHSA-96hv-2xvq-fx4p (DoS por fragmentos) |
| `form-data` | 4.0.5 | 4.0.6 | GHSA-hmw2-7cc7-3qxx (CRLF injection) |
| `engine.io-client` | 6.6.5 | 6.6.6 | Dependencia transitiva de `ws` |

**Estado de seguridad post-fix (2026-06-23):**
- Frontend: **0 vulnerabilidades** (high / critical / moderadas)
- Backend: **0 high / critical**. 1 moderada diferida (ver VULN-DIFERIDA-01 abajo)

### VULN-DIFERIDA-01 — uuid@9 moderada en backend (diferida, no urgente)

- **CVE:** GHSA-w5hq-g745-h8pq
- **Severidad:** Moderada
- **Paquete:** `uuid@9` en `backend/package.json`
- **Por qué se difiere:** El vector de ataque solo aplica a `uuid.v3()`, `uuid.v5()` y `uuid.v6()` cuando se pasa un argumento `buf` externo controlado por el atacante. CONNEX usa exclusivamente `uuidv4()` — el vector de ataque no aplica al proyecto en su estado actual.
- **Fix disponible:** Actualizar a `uuid@14`, que es ESM puro (breaking change — requiere migración del proyecto a ES Modules). Se difiere hasta la migración general a ESM, que no está planificada en ninguna fase activa.
- **Agente responsable de reevaluar:** `seguridad--connex` antes de cualquier migración a ESM.

---

## SPRINT 6 — PIPELINE DE VENTAS / LIFECYCLE STAGES (2026-06-23)

> **Estado: COMPLETADO — 329/329 tests en verde.**

### Qué se implementó

**Base de datos (`initDb.js`):**
- Nueva tabla `dbo.pipeline_stages` — campos: `id` (UUID PK), `tenantId`, `name`, `color` (hex), `sortOrder` (INT), `isDefault` (BIT), `createdAt`. FK a `dbo.tenants`.
- Índice `IX_PipelineStages_Tenant` — ordenado por `sortOrder`.
- Columna `pipelineStageId NVARCHAR(36) NULL` en `dbo.conversations` con FK lógica a `pipeline_stages`.
- Seed de 6 etapas predeterminadas para `tenantId='default'`: Lead (#3B82F6), Calificado (#8B5CF6), Propuesta (#F59E0B), Negociación (#EF4444), Ganado (#10B981), Perdido (#6B7280).

**Backend:**
- `backend/src/config/constants.js` — `DEFAULT_TENANT_ID` extraído como constante compartida (eliminó duplicación en ~20 archivos).
- `backend/src/services/pipelineService.js` — 5 funciones: `listStagesByTenant`, `createStage`, `updateStage`, `deleteStage` (409 si tiene conversaciones), `assignConversationToStage`. Fallback en memoria con los 6 stages predeterminados.
- `backend/src/controllers/pipelineController.js` — 5 handlers con try/catch, `sendSuccess`/`sendError`, validación de `name` requerido.
- `backend/src/routes/pipelineRoutes.js` — `GET/POST /api/pipeline/stages` + `PUT/DELETE /api/pipeline/stages/:id` + `PATCH /api/pipeline/conversations/:id/stage`. GET y PATCH requieren `[auth, resolveTenant]`; POST/PUT/DELETE requieren `[auth, resolveTenant, requireRole(['admin','owner'])]`.
- `backend/src/services/chatService.js` — función `updateConversationPipelineStageId(conversationId, stageId, tenantId)` — actualiza el campo en DB y en el mapa en memoria.
- `backend/src/index.js` — registra `pipelineRoutes` en `/api/pipeline`.

**Frontend:**
- `frontend/src/services/pipelineService.js` — `getStages()`, `createStage(data)`, `updateStage(id, data)`, `deleteStage(id)`, `assignConversationToStage(conversationId, stageId)`.
- `frontend/src/components/Pipeline.jsx` — tablero Kanban con `overflow-x-auto`. Columna por etapa + columna "Sin etapa". Tarjeta: nombre del contacto, badge de canal (colores de marca), último mensaje truncado a 60 chars, tiempo relativo. Drag & drop HTML5 nativo (`onDragStart`, `onDragOver`, `onDrop`). Actualización optimista: mueve la tarjeta en UI inmediatamente, revierte si el PATCH falla. Estado de carga (`<Loader animate-spin>`) y de error con botón "Reintentar".
- `frontend/src/components/Dashboard.jsx` — `case 'pipeline': return <Pipeline />`.
- `frontend/src/components/Sidebar.jsx` — ítem "Pipeline" con icono `TrendingUp` (lucide-react). Analytics cambiado a icono `LineChart` para evitar duplicado.
- `frontend/src/data/i18n.js` — `nav.pipeline` → `"Pipeline"` en ES, EN y FR.

**Tests:**
- `backend/test/pipeline.test.js` — 7 tests: GET stages sin JWT (401), GET stages con JWT (200 + 6 stages + estructura), POST sin name (400), POST etapa nueva (201), PUT actualizar (200), PUT id inexistente (404), DELETE (200).
- `backend/test/helpers/buildApp.js` — registra `pipelineRoutes` en `/api/pipeline`.
- **Total: 329/329 tests.**

---

## SPRINT 5 — ASISTENTE IA EN TIEMPO REAL PARA AGENTES (2026-06-23)

> **Estado: COMPLETADO — 310/310 tests en verde.**

### Qué se implementó

**Backend:**
- `aiSuggestionsService.js` — genera hasta 3 sugerencias de respuesta usando historial de conversación (últimos 5 mensajes) + KB relevante (hasta 3 artículos via `searchRelevant`). Fail silencioso: devuelve `[]` en cualquier error o cuando no hay API key.
- `POST /api/ai/suggest-reply` en `aiController.js` — throttle de 1500ms por sesión (tenant+userId). Body: `{ conversationId, currentDraft? }`. Response: `{ suggestions: [string, string, string] }`. Logging en `ai_interactions` con `type='[suggestion]'`.
- Ruta registrada en `aiRoutes.js` con `preHandler: [auth, resolveTenant]`.

**Frontend:**
- `frontend/src/services/aiSuggestionsService.js` — llama `POST /api/ai/suggest-reply`, retorna `suggestions ?? []`.
- `frontend/src/components/Inbox.jsx`:
  - Componente `AiSuggestionsPanel` — `bg-slate-800`, `border border-indigo-500/30`, icono Sparkles, skeleton de 3 líneas durante carga, botón "Usar" por sugerencia, botón X para cerrar.
  - Debounce 1500ms sobre el textarea — solo activa cuando draft >= 3 chars y hay al menos un mensaje del cliente.
  - Función `conversationHasClientMessage` — excluye mensajes de 'agent', 'ai', 'system'.
  - Click en "Usar" → `setMessageText(suggestion)`.

**Tests:**
- 3 tests nuevos en `backend/test/ai.test.js` para `POST /api/ai/suggest-reply` (401/400/200).
- **Total: 310/310 tests.**

---

## SPRINT 4 — HORARIO COMERCIAL CON RESPUESTA AUTOMÁTICA — 2026-06-23

**Estado:** COMPLETADO — 2026-06-23

### Qué se implementó

Cuando llega un mensaje entrante (WhatsApp o Telegram), el controller consulta la config de asignación del tenant. Si la hora actual está fuera del horario configurado y hay un `afterHoursMessage`, envía esa respuesta automática al canal, la persiste con `senderId: 'bot'` y la emite por Socket.IO. El pipeline de IA no se ejecuta (return temprano). Si `businessHours` es `null`, el sistema opera en modo 24/7 sin cambios de comportamiento. Si la lógica de horario falla por cualquier causa, el controller emite `console.warn` y continúa normalmente (fail-open).

**Archivos nuevos:**
- `backend/src/utils/businessHoursHelper.js` — 4 funciones puras: `getCurrentTimeInTimezone`, `isDayEnabled`, `isTimeInRange`, `isWithinBusinessHours`
- `frontend/src/services/businessHoursService.js` — `getBusinessHoursConfig(tenantId)`, `saveBusinessHoursConfig(tenantId, {...})`, constantes `ORDERED_DAY_KEYS`, `DEFAULT_BUSINESS_HOURS`, `DEFAULT_TIMEZONE`
- `backend/test/business_hours.test.js` — 18 tests unitarios

**Archivos modificados:**
- `backend/src/controllers/whatsappController.js` — agrega `handleAfterHoursReply` antes de `runPipeline`
- `backend/src/controllers/telegramController.js` — ídem para Telegram
- `frontend/src/components/Settings.jsx` — nueva tab "Horario Comercial" con selector de timezone, tabla de 7 días (enable/disable + open/close por día) y textarea para `afterHoursMessage`

**Schema afectado:** tabla `tenant_assignment_config` — columnas `businessHours` (NVARCHAR MAX — JSON serializado), `timezone` (NVARCHAR), `afterHoursMessage` (NVARCHAR) ya existían desde la definición de la tabla en Fase 4. No hubo migración de DB.

---

### EDGE-01 — Horarios que cruzan medianoche no soportados

**Severidad:** Media
**Archivo:** `backend/src/utils/businessHoursHelper.js` — función `isTimeInRange`
**Síntoma:** Un horario como 22:00–06:00 devuelve siempre `false` porque `isTimeInRange` usa comparación lineal (`currentMinutes >= openMinutes && currentMinutes < closeMinutes`). Cuando `open > close` la condición nunca se cumple.
**Causa raíz:** Diseño deliberadamente simple para el caso más común (horarios de oficina). La comparación no maneja el wrap-around de medianoche.
**Fix conocido:** Detectar cuando `closeMinutes < openMinutes` y aplicar lógica de dos rangos: `currentMinutes >= openMinutes || currentMinutes < closeMinutes`.
**Prioridad diferida:** Baja — los horarios colombianos habituales de atención no cruzan medianoche.

---

### EDGE-04 — afterHoursMessage con solo espacios en blanco se envía vacío

**Severidad:** Baja
**Archivo:** `backend/src/controllers/whatsappController.js:39` y `backend/src/controllers/telegramController.js:29`
**Síntoma:** Si `afterHoursMessage` es `"   "` (solo espacios), la guarda `if (!config?.afterHoursMessage)` no la detecta como vacía y el mensaje se envía al canal como texto en blanco.
**Causa raíz:** Falta llamar `.trim()` en la guarda antes de evaluar el valor.
**Fix conocido:** Cambiar `if (!config?.afterHoursMessage)` por `if (!config?.afterHoursMessage?.trim())`.
**Prioridad diferida:** Baja — requiere guardar deliberadamente un mensaje de solo espacios desde el frontend.

---

### EDGE-06 — Keys de businessHours con mayúscula no coinciden con resultado de Intl

**Severidad:** Baja
**Archivo:** `backend/src/utils/businessHoursHelper.js` — función `isWithinBusinessHours`
**Síntoma:** Si el tenant almacena `businessHours` con claves capitalizadas (`"Monday"` en lugar de `"monday"`), `businessHours[day]` devuelve `undefined` y la función retorna `false` (fuera de horario siempre), aunque el día esté habilitado.
**Causa raíz:** `Intl.DateTimeFormat` devuelve el día en minúsculas (`"monday"`) y `businessHoursHelper` lo usa directamente como key. Si alguien envía el JSON con mayúsculas, no coincide.
**Fix conocido:** Normalizar las keys al leer: `const dayConfig = businessHours[day] ?? businessHours[day.charAt(0).toUpperCase() + day.slice(1)]`.
**Prioridad diferida:** Baja — el frontend (`businessHoursService.js`) usa `ORDERED_DAY_KEYS` con minúsculas; solo puede ocurrir si un cliente de API externo envía el JSON manualmente con formato incorrecto.

---

## SPRINT FIXES — 2026-06-22 (cuadragésima octava pasada)

> Commits: `489dee3` (Instagram DM — Sprint 3), `919ffd6` (ngrok auto-detect + Telegram webhook auto-registro), `575f9d9` (fix Telegram estado falso + timeout). 277/277 tests sin cambios.

### fix(telegram): Estado falso "conectado" + timeout al guardar config

**Estado:** RESUELTO — 2026-06-22
**Commit:** 575f9d9

**Síntomas corregidos:**
- El panel TelegramPanel mostraba estado "conectado" aunque el bot no estuviera activo.
- Guardar la config colgaba indefinidamente si Telegram tardaba en responder.

**Qué cambió:**
- `TelegramPanel.jsx`: Botón "Desconectar" visible solo cuando `isConnected=true`. Mensaje de error descriptivo cuando el guardado falla por timeout.
- `telegramController.js`: Función `disconnectBot()` que limpia todos los campos de la config (`botToken`, `botUsername`, `webhookUrl`, `secretToken`) y devuelve `isConnected: false`. Un `botToken` formado solo por espacios (`!botToken.trim()`) activa el flujo de desconexión.
- `telegramService.js` (backend): `callTelegramApi` aplica timeout de 25s con `req.on('timeout')` para no colgar el proceso si la API de Telegram no responde.
- `telegramService.js` (frontend): `saveConfig` aplica timeout de 30s en la llamada axios. Eliminados params legacy `webhookUrl` y `secretToken` del body — el body solo envía `{ botToken }`.

**Archivos afectados:**
- `frontend/src/components/channels/TelegramPanel.jsx`
- `frontend/src/services/telegramService.js`
- `backend/src/controllers/telegramController.js`
- `backend/src/services/telegramService.js`

---

### feat(dev): ngrok auto-detectado al arrancar + webhook Telegram auto-registrado

**Estado:** COMPLETADO — 2026-06-22
**Commit:** 919ffd6

**Qué cambió:**
- `package.json` (raíz): el script `dev` ahora lanza `ngrok http 4000` en paralelo junto al backend y frontend usando `concurrently`. Ya no es necesario abrir ngrok en una terminal separada.
- `backend/src/index.js`:
  - `detectNgrokUrl(retries=4, delayMs=1500)`: consulta `localhost:4040/api/tunnels` al arrancar; extrae la URL HTTPS del primer túnel activo. Reintenta hasta 4 veces con delay para tolerar el tiempo de arranque de ngrok.
  - `autoRegisterTelegramWebhook(appBaseUrl, log)`: si el bot ya tiene un `botToken` configurado y está marcado como conectado, registra automáticamente el webhook con Telegram apuntando a `${appBaseUrl}/api/telegram/webhook`.
  - Al arrancar: si `APP_URL` no está definida en el entorno y `NODE_ENV !== 'production'`, ejecuta `detectNgrokUrl()` y si encuentra un túnel activo, setea `process.env.APP_URL` dinámicamente y llama `autoRegisterTelegramWebhook()`.

**Impacto en flujo de desarrollo:** El agente solo necesita correr `npm run dev` desde la raíz para tener backend + frontend + ngrok + webhook de Telegram registrado automáticamente.

**Archivos afectados:**
- `package.json` (raíz)
- `backend/src/index.js`

---

### fix(inbox): Mensajes Telegram/WhatsApp no aparecen en la bandeja

**Estado:** RESUELTO — 2026-06-22

**Síntoma:** Los mensajes entrantes de Telegram o WhatsApp creaban la conversación en DB pero no la movían al tope de la lista en la bandeja del Inbox.

**Causas raíz:**
1. `chatService.addMessage` (modo memoria): no actualizaba `conv.lastMessageAt` al agregar el mensaje — la conversación mantenía su posición de creación original.
2. `chatService.fetchConversations` (modo memoria): no ordenaba por `lastMessageAt` — el orden era de inserción en el array.
3. `Inbox.jsx`: los handlers `onNewTelegramMessage`/`onNewWhatsAppMessage` no movían la conversación al tope si ya existía en la lista.

**Qué cambió:**
- `backend/src/services/chatService.js`:
  - `addMessage` en memoria: agrega `conv.lastMessageAt = newMsg.createdAt` al mutar el objeto de conversación.
  - `fetchConversations` en memoria: ordena por `lastMessageAt || createdAt` descendente, espejando el `ORDER BY` del modo SQL Server.
- `frontend/src/components/Inbox.jsx`:
  - `onNewTelegramMessage` y `onNewWhatsAppMessage`: el handler filtra `c.id !== conversation.id` y luego antepone la conversación — siempre la mueve al tope independientemente de si ya estaba en la lista.

**Archivos afectados:**
- `backend/src/services/chatService.js`
- `frontend/src/components/Inbox.jsx`

---

## FASE 2.5 — UX CANALES: CATÁLOGO VISUAL (registrado 2026-06-17)

> Especificación técnica completa en `docs/CHANNEL_CATALOG_SPEC.md`. Esta fase reemplaza la actual sección "Integraciones" de Settings.jsx (formularios planos) por una experiencia de catálogo visual tipo respond.io. No requiere cambios en el backend ni en la base de datos para la versión MVP.

### CC-01 — Instalar react-icons y definir mapa de canales

**ID:** CC-01
**Estado:** COMPLETADO — 2026-06-18
**Prioridad:** ALTA — prerequisito de todos los demás ítems
**Agente:** `frontend--dev--connex`
**Tiempo estimado:** 30 min

**Qué se implementa:**
Instalar `react-icons@5.x` en `frontend/package.json`. Crear el archivo `frontend/src/data/channelCatalog.js` con la definición estática de los canales disponibles en CONNEX.

**Estructura del mapa:**
```js
// frontend/src/data/channelCatalog.js
export const CHANNEL_CATALOG = [
  {
    id: 'whatsapp',
    name: 'WhatsApp Business',
    description: 'Conecta tu número de WhatsApp Business API para recibir y responder mensajes.',
    category: 'messaging',
    categoryLabel: 'Mensajería Empresarial',
    iconLibrary: 'react-icons/si',   // SimpleIcons via react-icons
    iconName: 'SiWhatsapp',
    iconColor: '#25D366',
    badge: 'Popular',
    configTab: 'integrations',       // tab destino en Settings.jsx actual
    docsUrl: '/docs/WHATSAPP_SETUP.md',
    isAvailable: true,
  },
  {
    id: 'telegram',
    name: 'Telegram',
    description: 'Conecta tu bot de Telegram para gestionar conversaciones desde CONNEX.',
    category: 'messaging',
    categoryLabel: 'Mensajería Empresarial',
    iconLibrary: 'react-icons/si',
    iconName: 'SiTelegram',
    iconColor: '#26A5E4',
    badge: null,
    configTab: 'integrations',
    docsUrl: '/docs/TELEGRAM_SETUP.md',
    isAvailable: true,
  },
];

export const CHANNEL_CATEGORIES = [
  { id: 'all',       label: 'Todos' },
  { id: 'messaging', label: 'Mensajería Empresarial' },
];
```

**Criterio de éxito:** `import { SiWhatsapp } from 'react-icons/si'` funciona sin error. El archivo `channelCatalog.js` exporta el array correctamente.

---

### CC-02 — Componente ChannelCard

**ID:** CC-02
**Estado:** COMPLETADO — 2026-06-18
**Prioridad:** ALTA — bloque de construcción del catálogo
**Agente:** `frontend--dev--connex` (requiere diseño de `ux-ui--designer--connex` primero)
**Tiempo estimado:** 1.5 horas
**Archivo:** `frontend/src/components/channels/ChannelCard.jsx` (nuevo)

**Props esperadas:**
```js
ChannelCard({ channel, isConnected, onConnect, onManage })
```
- `channel`: objeto de CHANNEL_CATALOG
- `isConnected`: boolean — viene de `/api/channels/status`
- `onConnect`: función — abre el wizard de conexión
- `onManage`: función — redirige a la config existente

**Qué renderiza:**
- Tarjeta con fondo `bg-slate-800`, borde `border-slate-700`, rounded-2xl
- Logo del canal (react-icons/si) con fondo circular de color de marca
- Badge opcional ("Popular", "Beta") en esquina superior derecha
- Nombre del canal en texto blanco bold
- Descripción en `text-slate-400` de 2 líneas max (line-clamp-2)
- Pill de estado: verde "Conectado" / gris "Sin conectar"
- Botón primario: "Gestionar" si isConnected, "Conectar" si no

**Criterio de éxito:** El componente renderiza correctamente con datos de WhatsApp y Telegram. El estado "Conectado/Sin conectar" se distingue visualmente. Los botones disparan las callbacks.

---

### CC-03 — Componente ChannelCatalogFilters

**ID:** CC-03
**Estado:** COMPLETADO — 2026-06-18
**Prioridad:** MEDIA — UX de filtrado por categoría
**Agente:** `frontend--dev--connex`
**Tiempo estimado:** 45 min
**Archivo:** `frontend/src/components/channels/ChannelCatalogFilters.jsx` (nuevo)

**Props esperadas:**
```js
ChannelCatalogFilters({ categories, activeCategory, onCategoryChange })
```

**Qué renderiza:**
- Fila de tabs pill: "Todos" | "Mensajería Empresarial"
- Tab activo: fondo `bg-indigo-600` texto blanco
- Tab inactivo: `bg-slate-800` texto `text-slate-400`, hover `bg-slate-700`
- Las categorías se derivan dinámicamente de `CHANNEL_CATALOG` — solo se muestran categorías con al menos un canal `isAvailable: true`

**Criterio de éxito:** Al hacer clic en "Mensajería Empresarial", solo se ven WhatsApp y Telegram. Al hacer clic en "Todos", se ven todos.

---

### CC-04 — Componente ChannelCatalogPage (vista principal)

**ID:** CC-04
**Estado:** COMPLETADO — 2026-06-18
**Prioridad:** ALTA — orquesta todo el catálogo
**Agente:** `frontend--dev--connex`
**Tiempo estimado:** 2 horas
**Archivo:** `frontend/src/components/channels/ChannelCatalogPage.jsx` (nuevo)

**Qué implementa:**
- Título "Catálogo de canales" + subtítulo descriptivo
- `ChannelCatalogFilters` en la parte superior
- Grid de `ChannelCard` (3 columnas en desktop, 2 en tablet, 1 en móvil)
- Carga estado de canales desde `GET /api/channels/status` al montar
- Muestra loading skeleton mientras carga (3 tarjetas con pulse)
- Estado vacío si no hay canales en la categoría seleccionada

**Hook interno:** `useChannelStatus` — llama `/api/channels/status`, retorna `{ whatsapp: { isConnected }, telegram: { isConnected } }`.

**Criterio de éxito:** La página carga el estado real de los canales. El grid se ve correcto en los 3 breakpoints. El loading skeleton aparece durante la carga.

---

### CC-05 — Wizard de conexión Telegram (TelegramConnectWizard)

**ID:** CC-05
**Estado:** COMPLETADO — 2026-06-18
**Prioridad:** MEDIA — mejora el flujo de onboarding
**Agente:** `frontend--dev--connex` (requiere diseño de `ux-ui--designer--connex`)
**Tiempo estimado:** 3 horas
**Archivo:** `frontend/src/components/channels/TelegramConnectWizard.jsx` (nuevo)

**Qué implementa:**
Modal con 2 pasos:
- **Paso 1:** Selección — "Crear bot nuevo" | "Conectar bot existente" (cards con radio implícito)
- **Paso 2a (bot nuevo):** Instrucciones de BotFather con steps numerados: buscar @BotFather → /newbot → nombre → copiar token. Campo de token + botón "Conectar".
- **Paso 2b (bot existente):** Campo directo de token + instrucciones de /mybots. Botón "Conectar".
- Ambos pasos llaman a `telegramService.saveConfig({ botToken })` en el submit.
- Loading state durante guardado. Toast de éxito/error.

**Criterio de éxito:** El modal abre al hacer clic en "Conectar" de la card de Telegram. Los dos flujos funcionan. Tras guardar un token válido, la card pasa a estado "Conectado".

---

### CC-06 — Integrar ChannelCatalogPage en Settings.jsx

**ID:** CC-06
**Estado:** COMPLETADO — 2026-06-18
**Prioridad:** ALTA — conecta el nuevo catálogo con la UI existente
**Agente:** `frontend--dev--connex`
**Tiempo estimado:** 1 hora
**Archivo:** `frontend/src/components/Settings.jsx` (modificar)

**Qué implementa:**
- Reemplazar el bloque actual `activeTab === 'integrations'` (líneas 1437-1465 aprox.) por `<ChannelCatalogPage />`
- La nueva página incluye internamente un botón "Configuración avanzada" en cada canal gestionado que abre el panel de formulario existente (WhatsAppPanel / TelegramPanel) como modal o drawer lateral
- La pestaña de Settings sigue siendo "Integraciones" (sin cambio de routing)
- El botón "Gestionar" de ChannelCard abre el panel de config existente en un modal `<Dialog>` overlay

**Criterio de éxito:** Al ir a Settings → Integraciones, se ve el catálogo. Al hacer clic en "Gestionar" de WhatsApp, aparece el formulario actual de configuración.

---

### CC-07 — Actualizar channelsService frontend

**ID:** CC-07
**Estado:** COMPLETADO — 2026-06-18
**Prioridad:** ALTA — prerequisito de CC-04
**Agente:** `frontend--dev--connex`
**Tiempo estimado:** 30 min
**Archivo:** `frontend/src/services/channelsService.js` (nuevo)

**Qué implementa:**
```js
// frontend/src/services/channelsService.js
import apiClient from './api';
const channelsService = {
  getStatus: async () => {
    const res = await apiClient.get('/api/channels/status');
    return res.data.data;
  },
};
export default channelsService;
```

**Criterio de éxito:** `channelsService.getStatus()` retorna `{ whatsapp: { isConnected, lastMessageAt, lastError }, telegram: { isConnected, ... }, sharedQueueDepth }` sin error.

---

### CC-08 — Diseño visual (UX/UI)

**ID:** CC-08
**Estado:** COMPLETADO — 2026-06-18
**Prioridad:** ALTA — debe ir ANTES de CC-02 y CC-05
**Agente:** `ux-ui--designer--connex`
**Tiempo estimado:** 1 hora

**Qué define:**
- Especificación exacta de la ChannelCard: dimensiones, padding, tipografía, estados hover/active/connected
- Layout del grid y breakpoints
- Diseño del wizard de conexión: modal size, steps, colores de acción
- Badge "Popular" y "Beta": colores, posición, tipografía
- Pill de estado "Conectado" / "Sin conectar": colores exactos (verde esmeralda / slate)
- Skeleton de carga: forma y animación pulse

**Criterio de éxito:** El diseño está especificado con clases Tailwind exactas. El agente frontend puede implementar sin tomar decisiones estéticas.

---

### CC-09 — Code review y QA

**ID:** CC-09
**Estado:** COMPLETADO — 2026-06-18
**Prioridad:** ALTA — cierre de la feature
**Agente:** `code--reviewer--connex` + `qa--tester--connex`
**Tiempo estimado:** 1 hora

**Qué verifica:**
- Todos los componentes nuevos usan functional components con hooks
- El patrón `cancelled` está presente en todos los useEffect con async
- No hay console.log de debug
- Los iconos son de react-icons/si (no emojis)
- El fallback de `/api/channels/status` funciona cuando el backend está en modo memoria
- El catálogo se ve correcto en mobile (375px), tablet (768px) y desktop (1280px)

**Criterio de éxito:** Code reviewer aprueba sin observaciones bloqueantes. QA confirma el happy path completo: ver catálogo → hacer clic en conectar → wizard → guardar → card muestra "Conectado".

---

### CC-10 — Documentación técnica

**ID:** CC-10
**Estado:** COMPLETADO — 2026-06-18
**Prioridad:** MEDIA — siempre al final
**Agente:** `tech--writer--connex`
**Tiempo estimado:** 30 min

**Qué actualiza:**
- `docs/AGENTS_QUICK_REF.md`: agregar `channelsService.js` en la lista de services del frontend, agregar `ChannelCatalogPage`, `ChannelCard`, `ChannelCatalogFilters`, `TelegramConnectWizard` en componentes
- `docs/FRONTEND_GUIDE.md`: patrón para agregar un nuevo canal al catálogo
- Marcar CC-01..09 como COMPLETO en esta sección de PENDING.md cuando se terminen

**Criterio de éxito:** Un developer nuevo puede agregar un tercer canal (ej. Facebook Messenger) leyendo solo la guía actualizada.

---

## SPRINT 2A — REFACTOR AUTH Y SIMPLIFICACIÓN TELEGRAM (2026-06-19)

> Commits: `2369579` (Telegram simplification), `2825a78` + `02dbe8b` (auth refactor Sprint 2A). 277/277 tests sin cambios.

### Simplificación API Telegram

**Estado:** COMPLETADO — 2026-06-19
**Commit:** 2369579

**Qué cambió:**
- `PUT /api/telegram/config` ahora acepta **solo `{ botToken }`** en el body. Se eliminaron `webhookUrl` y `secretToken` del contrato de entrada.
- El backend **auto-genera** `secretToken` con `crypto.randomUUID()` (o reutiliza el existente si ya había config guardada).
- El backend **auto-construye** `webhookUrl` = `${APP_URL}/api/telegram/webhook`.
- Si `APP_URL` no está definida en el entorno, el backend guarda el token pero **no registra el webhook** con Telegram y emite un log `warn`.
- **Nueva variable de entorno:** `APP_URL` agregada a `backend/.env.example` en la sección Telegram.
- `TelegramPanel` en `frontend/src/components/channels/TelegramPanel.jsx` simplificado: muestra solo el campo `botToken`. Los campos `webhookUrl` y `secretToken` fueron eliminados del formulario.

**Archivos afectados:**
- `backend/src/services/telegramService.js` — lógica de auto-generación de secretToken y webhookUrl
- `backend/.env.example` — nueva variable `APP_URL=`
- `frontend/src/components/channels/TelegramPanel.jsx` — formulario reducido a un campo

---

### Refactor Auth — Sprint 2A

**Estado:** COMPLETADO — 2026-06-19
**Commits:** 2825a78 + 02dbe8b

**Qué cambió:**
- `backend/src/services/authService.js` **CREADO** — extrae la business logic que estaba en `authController.js`:
  - Generación y verificación de tokens JWT
  - Operaciones bcrypt (hash y comparación de contraseñas)
  - Lifecycle del refresh token (jerarquía Redis → DB → Map en memoria)
  - Helpers de tenant (resolución de tenant activo)
  - Validación de política de contraseñas (`validatePasswordPolicy`)
  - Helpers de cookies (construcción de opciones `connex_access` y `connex_refresh`)
- `backend/src/controllers/authController.js` **REDUCIDO** a 7 HTTP handlers (~342 líneas). Delega toda la lógica a `authService`.
- `backend/src/index.js`, `backend/src/db/seed.js`, `backend/src/services/userService.js` actualizados para importar desde `authService` en lugar de `authController`.
- `backend/test/helpers/buildApp.js` y `backend/test/helpers/buildAppPhase3.js` actualizados: importan `inMemoryUsers` desde `authService`.

**Impacto en tests:** 277/277 en verde — sin cambios de comportamiento observable. El refactor es puramente estructural.

---

## FASE 6A — SPRINT INMEDIATO POST-PRODUCCIÓN (2026-06-14)

> **NOTA SOBRE LOS BUGS:** Los 4 bugs mencionados en el análisis competitivo (SEC-CRIT-01, DB-ALTO-01, DB-ALTO-02, FE-ALTO-01) están **TODOS RESUELTOS** desde 2026-06-14. La única acción manual pendiente sigue siendo rotar la contraseña `***REMOVED***` en SQL Server (ver sección SEC-CRIT-01 abajo).

### UX Quick Win 1 — Login Split-Screen (diseño Rekindle)

**ID:** UX-6A-01
**Estado:** COMPLETADO — 2026-06-19 (pre-existente, verificado)
**Prioridad:** ALTA — primer impacto visual al abrir la aplicación
**Tiempo estimado:** Medio día de frontend
**Archivos:** `frontend/src/components/Login.jsx` + estilos asociados

**Qué se implementa:**
Layout de dos paneles en la pantalla de login. Panel izquierdo (40%): fondo color primario de CONNEX, logo grande centrado, 3 beneficios clave del producto en texto pequeño. Panel derecho (60%): formulario actual sin cambios de lógica. En móvil (< 640px) solo se muestra el panel derecho.

Técnica de animación opcional: anillos CSS (`@keyframes pulse-ring`) alrededor del logo en el panel izquierdo — sin librerías externas.

**Restricciones:**
- Sin cambios en hooks, servicios, ni lógica de autenticación
- Solo cambios visuales en JSX y CSS
- La animación es opcional y no debe afectar rendimiento

**Criterio de completado:** El login se ve con dos paneles en desktop y solo el formulario en móvil. Los campos y la lógica de submit funcionan igual que antes.

---

### UX Quick Win 2 — Tabs de filtro rápido en Inbox

**ID:** UX-6A-02
**Estado:** COMPLETADO — 2026-06-19 (pre-existente, verificado)
**Prioridad:** ALTA — reduce el tiempo de búsqueda para agentes con muchas conversaciones
**Tiempo estimado:** 1 día (backend + frontend)
**Archivos:** `frontend/src/components/Inbox.jsx` (o equivalente) + `backend/src/controllers/chatController.js`

**Qué se implementa:**
Tres tabs encima de la lista de conversaciones: **Todas** / **Mis casos** / **Sin asignar**.

- "Todas" → comportamiento actual (todas las conversaciones del tenant)
- "Mis casos" → `assignedTo = currentUser.id`
- "Sin asignar" → `assignedTo IS NULL`
- El tab activo tiene subrayado y color primario
- Cada tab muestra contador en paréntesis: `Mis casos (3)`

**Backend:** Agregar parámetro `?filter=mine|unassigned` al endpoint `GET /api/chat/conversations`. El parámetro es opcional — sin él, el comportamiento no cambia (retrocompatible).

**Frontend:** Estado local `activeFilter` en el componente de Inbox. `useEffect` re-fetcha al cambiar el filtro. Los contadores se calculan desde los datos cargados.

**Criterio de completado:** Los tres tabs filtran correctamente. El contador refleja el número real. El tab activo es visualmente distinguible.

---

### UX Quick Win 3 — Respuestas rápidas con trigger "/"

**ID:** UX-6A-03
**Estado:** COMPLETADO — 2026-06-19 (pre-existente, verificado con 9 tests, 289/289)
**Prioridad:** ALTA — elimina el 60% del tiempo de escritura para respuestas repetitivas
**Tiempo estimado:** 1 día backend + 1.5 días frontend
**Archivos:** Backend: `chatController.js`, `initDb.js` · Frontend: componente de campo de texto del Inbox

**Qué se implementa:**
Cuando el agente escribe `/` al inicio del campo de texto, aparece un menú flotante con las respuestas rápidas guardadas. Al escribir más, el menú filtra en tiempo real. Al seleccionar una, el texto completo se inserta en el campo y el menú se cierra.

Panel de configuración en **Ajustes → Respuestas Rápidas**: lista con atajo (`/saludo`) y texto completo. Crear / eliminar. Solo el admin puede gestionar las respuestas.

**Nueva tabla en DB:**
```sql
CREATE TABLE dbo.quick_replies (
  id        NVARCHAR(36)  PRIMARY KEY DEFAULT NEWID(),
  tenantId  NVARCHAR(36)  NOT NULL,
  shortcut  NVARCHAR(50)  NOT NULL,   -- 'saludo', 'horario', etc.
  content   NVARCHAR(MAX) NOT NULL,
  createdAt DATETIME2     DEFAULT SYSUTCDATETIME(),
  FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id)
);
```

**Nuevos endpoints:**
```
GET    /api/chat/quick-replies          → lista todas las del tenant
POST   /api/chat/quick-replies          → crear (admin)
DELETE /api/chat/quick-replies/:id      → eliminar (admin)
```

**Criterio de completado:** El agente escribe `/` y aparece el menú. El filtro funciona. Al seleccionar, el texto se inserta. Un admin puede crear y eliminar respuestas en Ajustes.

---

### UX Quick Win 4 — Estados de conversación con colores

**ID:** UX-6A-04
**Estado:** COMPLETADO — 2026-06-19 (tabla conversation_statuses + statusId en initDb.js verificados; UI via constantes en Sprint 1D)
**Prioridad:** MEDIA — mejora la supervisión del equipo
**Tiempo estimado:** 2 días (tabla + backend + frontend)
**Archivos:** Backend: `initDb.js`, `chatController.js`, `chatService.js` · Frontend: Inbox + Settings

**Qué se implementa:**
Reemplazar el sistema actual (`active | closed | pending`) por estados configurables con colores. Al crear un nuevo tenant, se inicializan 7 estados predeterminados:

| Nombre | Color |
|---|---|
| Abierta | `#3B82F6` azul |
| En progreso | `#8B5CF6` morado |
| En revisión | `#F59E0B` naranja |
| En espera | `#92400E` café |
| Dependencia | `#06B6D4` cian |
| Cerrada | `#10B981` verde |
| Reabierta | `#10B981` verde |

En la lista de conversaciones: punto de color junto al nombre de la conversación.
En el header de conversación abierta: selector de estado.
En Ajustes → Estados: lista editable con color picker. El admin puede crear nuevos o editar los nombres y colores.

**Cambio de DB (retrocompatible):**
```sql
CREATE TABLE dbo.conversation_statuses (
  id        NVARCHAR(36)  PRIMARY KEY DEFAULT NEWID(),
  tenantId  NVARCHAR(36)  NOT NULL,
  name      NVARCHAR(100) NOT NULL,
  color     NVARCHAR(7)   NOT NULL,
  isDefault BIT           DEFAULT 0,
  sortOrder INT           DEFAULT 0,
  createdAt DATETIME2     DEFAULT SYSUTCDATETIME()
);

-- Campo nullable para no romper filas existentes
ALTER TABLE dbo.conversations ADD statusId NVARCHAR(36) NULL
  REFERENCES dbo.conversation_statuses(id);
```

**Criterio de completado:** Los estados aparecen con colores en el Inbox. El agente puede cambiar el estado desde el header. Un admin puede editar y crear estados en Ajustes.

---

### Referencia: documento completo de análisis post-producción

Toda la especificación completa de las Fases 6A–6E, el análisis de los 5 competidores (CobroNube, WhatsKo, Rekindle, Respond.io, BotPenguin), los costos, timelines y el diseño del sistema de Agentes IA Entrenables (NotebookLM) está en:

**`docs/FASE6_POST_PRODUCCION.md`**

Leer antes de iniciar cualquier tarea de Fase 6.

---

## AUDITORÍA INTEGRAL — 2026-06-17 (trigésimanovena pasada — 4 agentes especializados en paralelo)

### Corrección de documentación

**Contador de tests incorrecto (DOC-02):** PENDING.md tenía "267/267 tests" en el header. Ejecución real de `npm test` desde `backend/`: **257/257 tests**. El AGENTS_QUICK_REF.md ya tenía el número correcto. La discrepancia era un error de documentación — el header de PENDING.md se actualizó con un conteo optimista nunca validado contra el runner real. Corregido en esta pasada.

**Índice mensajes ya existe (DB-BAJO-01 parcial):** El bug DB-BAJO-01 describía tres índices faltantes. El índice `IX_Messages_Conversation ON dbo.messages(conversationId, createdAt)` **YA EXISTE** en `migrateTenantPhase5Indexes` — fue creado y documentado como DB-MEDIO-06. Solo quedan activos dos: `conversation_tags(tagId)` y `users(email)`.

**Tablas sin documentar en AGENTS_QUICK_REF (DOC-01):** `initDb.js` tiene 28 tablas pero AGENTS_QUICK_REF solo documenta 26. Las dos faltantes son `billing_events` (creada en Bloque 5 billing) y `notifications` (creada en FE-BAJA-01 resuelto 2026-06-17).

### Cambios no commiteados detectados

| Archivo | Cambio |
|---------|--------|
| `backend/src/routes/pqrRoutes.js` | Rutas `GET /:id/notes` y `POST /:id/notes` sin commitear |
| `frontend/src/services/pqrService.js` | Métodos `listNotes()` y `addNote()` sin commitear |

El código es correcto y funcional. Los 7 tests para estas rutas ya existen en `phase4_pqr.test.js` (25 tests totales en el archivo). **Pendiente: commitear ambos archivos.**

### Hallazgos nuevos

#### MEDIO (comportamiento incorrecto no crítico)

- ~~**FE-MEDIO-03**~~ | ~~`frontend/src/components/PQR.jsx:335`~~ | **RESUELTO 2026-06-17** (commit 8fe6276) — Estado `noteError` agregado en `NotesPanel`; `catch {}` reemplazado por `setNoteError('No se pudo agregar la nota. Intenta de nuevo.')`; mensaje rojo visible bajo el textarea cuando falla; `setNoteError(null)` limpia el error en el `try` antes de llamar `addNote`.

#### BAJO / SEGURIDAD

- ~~**SEC-BAJO-03**~~ | ~~`backend/src/routes/pqrRoutes.js`~~ | **RESUELTO 2026-06-17** — `config: { rateLimit: { max: 20, timeWindow: 60000 } }` agregado al endpoint `GET /api/pqr/:radicado` usando el patrón `@fastify/rate-limit` ya instalado. Detectado auditoría 2026-06-17.

#### BAJO / TÉCNICO

- ~~**FE-BAJA-03**~~ | ~~`frontend/src/components/PQR.jsx`~~ | **RESUELTO 2026-06-17** — 32 clases `gray-*` migradas a `slate-*` y 14 clases `blue-*` migradas a `indigo-*` en PQR.jsx. Consistencia visual restaurada con el design system. Detectado auditoría 2026-06-17.
- ~~**FE-BAJA-04**~~ | ~~`frontend/src/services/pqrService.js`~~ | **RESUELTO 2026-06-17** — `listNotes` y `addNote` ahora devuelven el objeto completo sin unwrap. Consumidores en PQR.jsx hacen `.notes ?? []` y `.note` explícitamente. Consistente con el resto de métodos del service. Detectado auditoría 2026-06-17.

### Verificaciones confirmadas (sin cambios)

| Ítem | Verificado por | Resultado |
|------|---------------|-----------|
| SENSITIVE_FIELDS incluye secretToken (Telegram) y verifyToken (WhatsApp) | seguridad--connex | CONFIRMADO — DB-BAJO-02 cerrado |
| 0 console.log en controllers/services/utils del runtime | seguridad--connex | CONFIRMADO |
| SEC-CRIT-01: testConnection.js sin contraseñas hardcodeadas | seguridad--connex | CONFIRMADO — usa process.env.MSSQL_PASSWORD |
| Auth `[auth, resolveTenant]` en `GET/POST /:id/notes` | seguridad--connex | CONFIRMADO — correcto |
| Tabla pqr_notes en initDb.js con FK CASCADE e índice | db--admin--connex | CONFIRMADO — líneas 712-729 |
| Paginación PQR backend base-0 + fallback in-memory en listNotes/addNote | db--admin--connex | CONFIRMADO |
| NotesPanel integrado en PQR.jsx con empty state, loading, 7 tests | frontend--dev--connex + qa--tester--connex | CONFIRMADO |
| ~~FE-BAJA-02~~ require() síncrono en socketService.js:152 | frontend--dev--connex | **RESUELTO 2026-06-17** — joinConversation acepta (conversationId, tenantId) como parámetros explícitos. Inbox.jsx pasa tenantId desde authService.getUser(). |
| DB-BAJA-01 doble modelo de canal en contacts | db--admin--connex + qa--tester--connex | CONFIRMADO ACTIVO |
| ~~DB-BAJO-01~~: IX_Users_Email + IX_ConvTags_TagId | db--admin--connex | **RESUELTO 2026-06-17** — ambos índices agregados en migrateTenantPhase5Indexes() en initDb.js (líneas 1071-1086). |

### Plan de acción

#### Resolver antes del próximo sprint
1. ~~**Commitear** `pqrRoutes.js` + `pqrService.js`~~ — **HECHO** commit 89c7d38
2. ~~**FE-MEDIO-03**~~ — **RESUELTO** commit 8fe6276
3. ~~**DOC-01**~~ — **HECHO** `billing_events` y `notifications` agregadas a AGENTS_QUICK_REF.md en esta pasada

#### Resolver en sprint de deuda técnica
~~4.~~ **~~SEC-BAJO-03~~** — rate limiting en `GET /api/pqr/:radicado` **RESUELTO 2026-06-17**
~~5.~~ **~~DB-BAJO-01~~** (2 índices restantes) — `conversation_tags(tagId)` + `users(email)` en initDb.js **RESUELTO 2026-06-17**
~~6.~~ **~~FE-BAJA-02~~** — reemplazar `require()` síncrono por import dinámico en socketService.js **RESUELTO 2026-06-17**
~~7.~~ **~~FE-BAJA-03~~** — migrar paleta PQR.jsx de gray/blue a slate/indigo **RESUELTO 2026-06-17**

#### Deuda arquitectural (Fase 6)
8. **DB-BAJA-01** — consolidar `contacts.channel/channelUserId` con `contact_channels` como única fuente de verdad
~~9.~~ **~~FE-BAJA-04~~** — estandarizar patrón de unwrap en pqrService.js **RESUELTO 2026-06-17**

---

## AUDITORÍA INTEGRAL — 2026-06-14 (vigésimoquinta pasada — lectura directa de código)

### Hallazgos adicionales — 5 agentes especializados con acceso directo a código fuente

Esta sección complementa la auditoría del orchestrator anterior con los hallazgos detallados de cada agente especializado tras leer el código real.

#### CRÍTICOS (afectan seguridad — acción inmediata)

- ~~**SEC-CRIT-01**~~: **RESUELTO 2026-06-14** — Contraseña hardcodeada en repositorio — `backend/src/db/testConnection.js`. La contraseña `***REMOVED***` fue reemplazada por `process.env.MSSQL_PASSWORD` (con guard de startup que hace `process.exit(1)` si la variable no está definida). El script ahora hace `require('dotenv').config()` y lee `MSSQL_USER` y `MSSQL_PASSWORD` de variables de entorno. **ACCION MANUAL PENDIENTE**: La contraseña estuvo expuesta en el commit `103d271` desde el 2026-02-22. Aunque el repositorio sea privado, debe rotarse la contraseña `***REMOVED***` del usuario `connex_user` en SQL Server SQLEXPRESS local antes de cualquier deploy o exposición del repositorio.

#### ALTOS (funcionalidad rota o pérdida de datos)

- ~~**DB-ALTO-01**~~: **RESUELTO 2026-06-14** — `acceptInvitation` en `tenantMembersService.js` ahora usa `pool.transaction()`. SELECT de invitación, UPDATE de `acceptedAt` e INSERT en `tenant_members` corren en el mismo scope de transacción. Rollback automático ante cualquier fallo. Fallback en memoria usa `buildMemberRecord` (helper DRY extraído). 229/229 tests.
- ~~**DB-ALTO-02**~~: **RESUELTO 2026-06-14** — `createContactWithChannel` en `crmContactsService.js` ahora usa `pool.transaction()`. El INSERT en `contacts` y el INSERT en `contact_channels` corren en el mismo scope. Si el segundo falla (ej. violación de UNIQUE), el contacto no queda huérfano — rollback automático. El SELECT de verificación final corre fuera de la transacción (ya committed). 229/229 tests.
- ~~**FE-ALTO-01**~~: **RESUELTO 2026-06-14** — `apiTokensService.js` corregido: `listTokens` retorna `res.tokens`, `createToken` retorna `res` completo (rawToken/tokenId en raíz), `revokeToken` no necesita valor de retorno. `Settings.jsx:965` corregido: construye `newTokenEntry` con `tokenId` como `id` y campos disponibles del resultado. Panel API Tokens ahora lista, crea y revoca correctamente.

#### MEDIOS (comportamiento incorrecto no crítico)

- ~~**BE-MEDIO-01**~~: **RESUELTO 2026-06-15** — `getTeamLoadSnapshot` en `assignmentController.js` usa `sendSuccess(reply, { agents }, 200)`. Respuesta sigue contrato `{ success: true, data: { agents } }`.
- ~~**DB-MEDIO-03**~~: **RESUELTO 2026-06-15** — `findOrCreateContactByChannel` consolida la búsqueda en `contact_channels` y `contacts.channel` en una sola query UNION. Migración automática a `contact_channels` si se encuentra por columna legacy. Elimina las 3 queries en cascada.
- ~~**DB-MEDIO-04**~~: **RESUELTO 2026-06-15** — `getContactStats` usa `fetchContactStatsFromDb` con `COUNT`/`SUM(CASE WHEN...)` directo en SQL Server. Sin límite de 500 filas en JS. Fallback en memoria retorna stats en cero.
- ~~**DB-MEDIO-05**~~: **RESUELTO 2026-06-15** — `migrateTenantPhase5Indexes` elimina `IX_Contacts_Tenant` con `DROP INDEX IF EXISTS`. Solo permanece `IX_Contacts_Tenant_Status_Created` (filtered). Overhead eliminado en INSERT/UPDATE de `contacts`.
- ~~**DB-MEDIO-06**~~: **RESUELTO 2026-06-15** — `migrateTenantPhase5Indexes` crea `IX_Messages_Conversation ON dbo.messages(conversationId, createdAt)`. Optimiza queries que filtran solo por `conversationId` sin conocer `tenantId`.
- ~~**FE-MEDIO-02**~~: **RESUELTO 2026-06-15** — `VolumeChart` y `ChannelPieChart` renderizan `<ChartEmptyState>` cuando `byDay.length === 0` o `pieData.length === 0`. Componente `ChartEmptyState` muestra ícono `TrendingUp` y texto descriptivo.
- ~~**QA-MEDIO-01**~~: **RESUELTO 2026-06-15** — `backend/test/billing.test.js` con 8 tests: in-memory skip (200 + 401), DB allow (current < max), DB block 429 (current >= max), fail-open (tenant no existe), reset ciclo vencido, fail-open (conexión DB falla), guard 400 sin tenantId. Mock pool sin SQL Server real.
- ~~**QA-MEDIO-02**~~: **RESUELTO 2026-06-15** — `GET /api/tenants/:id/usage` registrado en `tenantMembersRoutes.js:18`. `getTenantUsage` en `tenantMembersController.js` retorna `{ usage: { maxMessagesPerMonth, currentMonthMessages, ... } }` con fallback a `FREE_PLAN_USAGE_DEFAULTS` en modo in-memory.
- ~~**BE-MEDIO-02**~~: **RESUELTO 2026-06-17** — `findUserByIdInDb` en `userService.js` filtraba `AND isActive = 1`, excluyendo usuarios pre-migración con `isActive = NULL` (NULL = 1 evalúa a UNKNOWN en SQL Server). Fix: condición cambiada a `AND (isActive = 1 OR isActive IS NULL)`. Migración idempotente `UPDATE dbo.users SET isActive = 1 WHERE isActive IS NULL` agregada en `initDb.js` para normalizar filas existentes al ejecutar `npm run db:init` (nota: `initDb.js` NO se invoca automáticamente al arrancar el servidor — no hay ningún `require` ni llamada en `backend/src/index.js`; solo se ejecuta con el comando manual). **Causa raíz adicional descubierta 2026-06-17:** el error persistía después del commit porque la contraseña del SQL login `connex_user` estaba desincronizada con el valor en `.env`, lo que hacía que el backend cayera al modo memoria en cada request ("Login failed for user 'connex_user'"). Resolución completa: (1) se reseteó la contraseña del login en SQL Server mediante Windows Auth para que coincida con `.env`; (2) se agregó la columna `isActive` directamente con `sqlcmd` (Windows Auth), ya que `npm run db:init` tampoco podía correr sin credenciales válidas; (3) se reinició el backend para limpiar el pool de conexiones. Resuelve error "No se pudo guardar en el servidor" en Settings → General para usuarios creados antes del `ALTER TABLE dbo.users ADD isActive BIT DEFAULT 1`.

#### BAJOS (deuda técnica nueva)

- ~~**DB-BAJO-02**~~: **RESUELTO 2026-06-14** — `secretToken` agregado a `SENSITIVE_FIELDS` en `telegramService.js`; `verifyToken` agregado a `SENSITIVE_FIELDS` en `whatsappService.js`. `fetchSafeConfig` ahora los omite en todas las respuestas GET de configuración de canal. Previene webhook spoofing si la config fuera filtrada.
- ~~**DB-BAJO-03**~~: **RESUELTO 2026-06-14** — `createBillingEventsTable` en `initDb.js` corregido de `GETUTCDATE()` a `SYSUTCDATETIME()` para consistencia de precisión (100ns) con el resto del schema.
- ~~**DB-BAJO-04**~~: **RESUELTO 2026-06-14** — `CREATE INDEX IX_BillingEvents_Tenant_Date` extraído fuera del bloque `IF NOT EXISTS` de creación de tabla. Ahora usa el patrón independiente `IF NOT EXISTS (SELECT FROM sys.indexes...)` idéntico al resto de índices del proyecto. El índice se crea también en upgrades de DB existente.
- ~~**BE-BAJO-03**~~: **RESUELTO 2026-06-14** — `buildFallbackResponseTime()` y `buildFallbackAgentPerf()` en `analyticsService.js` usan constantes fijas `DEMO_AGENT_ANA_ID`, `DEMO_AGENT_CARLOS_ID`, `DEMO_AGENT_MARIA_ID` (UUIDs `00000000-0000-0000-0000-00000000000x`). Import de `uuid` eliminado. IDs estables entre renders del frontend.
- ~~**BE-BAJO-04**~~: **RESUELTO 2026-06-15** — `updateProfile` en `userService.js` verifica existencia en `inMemoryProfileOverrides` y en `authController.inMemoryUsers` (lazy require para evitar dependencia circular). Si el userId no existe en ninguno, retorna `null`. Comportamiento consistente con el path de DB. 229/229 tests.
- ~~**BE-BAJO-05**~~: **RESUELTO 2026-06-14** — Comentario explicativo en `backend/src/index.js` documenta la distinción: `agentRoutes` (plural `/api/agents`) lista agentes del sistema legacy; `assignmentRoutes` (singular `/api/agent/status`) es self-referencial — el agente autenticado actualiza su propio estado.
- ~~**SEC-BAJO-01**~~: **RESUELTO 2026-06-14** — `checkUsageLimits.js` reemplazó `console.warn` por `request.log.warn({ tenantId }, ...)` en el fail-open de tenant no encontrado. El tenantId ahora aparece en logs estructurados de Fastify con request-id para trazabilidad en producción (Datadog, Loki, etc.).
- ~~**QA-DEUDA-01**~~: **RESUELTO 2026-06-15** — `extractCookieValue` y `normalizeCookieHeaders` exportadas desde `test/helpers/buildApp.js`. Implementaciones inline eliminadas de 12 archivos de test. 229/229 tests pasan.
- ~~**QA-DEUDA-02**~~ **RESUELTO 2026-06-16** — `buildApp.js` extendido con `registerApiSchemas()` (schema ApiToken) y `registerRoutes()` (incluye apiTokensRoutes). `api_tokens.test.js` eliminó su `buildTestApp()` local (65 líneas). 11/11 tests sin cambio de comportamiento.

### Verificaciones confirmadas por los agentes (sin cambios)

| Ítem | Verificado por | Resultado |
|------|---------------|-----------|
| Rooms Socket.IO tenant-scoped en aiPipeline.js y messageQueue.js | backend--dev--connex | CONFIRMADO — 0 instancias del formato legacy |
| tenantId propagado correctamente en todas las funciones de aiPipeline.js | backend--dev--connex | CONFIRMADO — `runPipeline` recibe tenantId explícito desde messageQueue |
| Todos los endpoints privados tienen `preHandler: auth` o `[auth, resolveTenant]` | seguridad--connex | CONFIRMADO — 22 route files revisados |
| SQL parametrizado con `.input()` — 0 concatenaciones | seguridad--connex | CONFIRMADO |
| CORS sin wildcard — usa RegExp o lista CSV | seguridad--connex | CONFIRMADO |
| bcrypt ≥10 rounds + JWT_SECRET startup check | seguridad--connex | CONFIRMADO |
| Rate limiting en auth (5/15min prod) + mensajes genéricos anti-enumeration | seguridad--connex | CONFIRMADO |
| Schema de DB (26 tablas) sincronizado con DATABASE.md | db--admin--connex | CONFIRMADO |
| AcceptInvitation.jsx integrado en App.jsx + return URL en sessionStorage | frontend--dev--connex | CONFIRMADO |
| Refresh token flow con interceptor 401 + retry automático | frontend--dev--connex | CONFIRMADO |
| 0 console.log en frontend/src/ | frontend--dev--connex | CONFIRMADO |
| 229/229 tests en 19 suites | qa--tester--connex | CONFIRMADO (ejecución manual verificada) |
| Aislamiento cross-tenant en multitenant.test.js (QA-01) | qa--tester--connex | CONFIRMADO — 4 tests de aislamiento a nivel de datos |

### Plan de acción actualizado

#### Blockers críticos de seguridad (resolver HOY antes de cualquier avance)
1. ~~**SEC-CRIT-01**~~ — **RESUELTO 2026-06-14** — Contraseña reemplazada con `process.env.MSSQL_PASSWORD` en testConnection.js. **Accion manual restante**: rotar contraseña `***REMOVED***` del usuario `connex_user` en SQL Server (estuvo en historial git commit 103d271 desde 2026-02-22).

#### Altos (resolver antes del próximo sprint)
2. ~~**DB-ALTO-01**~~ **RESUELTO 2026-06-14** — `acceptInvitation` con transacción mssql (`tenantMembersService.js`)
3. ~~**DB-ALTO-02**~~ **RESUELTO 2026-06-14** — `createContactWithChannel` con transacción mssql (`crmContactsService.js`)
4. ~~**FE-ALTO-01**~~ **RESUELTO 2026-06-14** — `apiTokensService.js` corregido: `res.tokens`, `res.rawToken`, `result.tokenId`; `Settings.jsx:965` reconstruye entry correcto

#### Medios (próximo sprint — ya existentes)
- DB-MEDIO-01, DB-MEDIO-02, FE-MEDIO-01 (ya en plan anterior — pendientes)
- ~~BE-MEDIO-01, DB-MEDIO-03, DB-MEDIO-04, DB-MEDIO-05, DB-MEDIO-06, FE-MEDIO-02, QA-MEDIO-01, QA-MEDIO-02~~ **TODOS RESUELTOS 2026-06-15**

---

## AUDITORÍA INTEGRAL PM Orchestrator — 2026-06-14 (vigésimocuarta pasada)

### Estado verificado de fases (auditado 2026-06-14, 5 agentes especializados en paralelo)

| Fase | Estado doc. | Estado real | Notas |
|------|-------------|-------------|-------|
| Fase 1 — Estabilización | CERRADA | VERIFICADO COMPLETO | Auth, JWT HttpOnly, chat, WhatsApp/Telegram, reports, notifications, 229 tests |
| Fase 2 — Canales | CERRADA | VERIFICADO COMPLETO | webhookQueue, channelBase, webhookHelper, rooms tenant-scoped confirmados |
| Fase 3 — IA y Automatización | CERRADA | VERIFICADO COMPLETO | aiPipeline con tenantId propagado correctamente en todas las funciones |
| Fase 4 — CRM Avanzado | CERRADA | VERIFICADO COMPLETO | CRM 360°, PQR, Tags, Asignación automática — todos con tests |
| Fase 5 — Empresarial/Multi-tenant | OPERATIVA | VERIFICADO COMPLETO | MT-01..10, Roles, API pública, CI/CD, Analytics, IA-02, billing — todos implementados |

### Bugs encontrados

#### CRÍTICOS (afectan seguridad o datos de usuarios)
Ninguno.

#### ALTOS (funcionalidad rota o pérdida de datos)

- ~~**QA-ALTO-01**~~: **RESUELTO 2026-06-15** — `channels.test.js` tiene nuevo bloque `describe('Webhook signature validation (QA-ALTO-01)')` con 6 tests: WhatsApp firma inválida sin appSecret (200-skip mode documentado), WhatsApp firma inválida con appSecret (403), WhatsApp firma HMAC-SHA256 válida (200), Telegram sin header sin secretToken configurado (403 — secure default), Telegram token incorrecto (403), Telegram token correcto (200). 243/243 tests.
- ~~**QA-ALTO-02**~~ **RESUELTO 2026-06-16** — `backend/test/socketio.test.js` con 7 tests reales usando `socket.io-client`: handshake válido/inválido/sin-token, joinConversation válida/inexistente, broadcast sendMessage, error sin conversationId. `socket.io-client@4.8.3` en devDependencies. 250/250 tests.

#### MEDIOS (comportamiento incorrecto no crítico)

- ~~**DB-MEDIO-01**~~: **RESUELTO 2026-06-15** — `authController.js` agrega `hashRefreshToken()` con SHA-256. `saveRefreshTokenInDb` guarda el hash; `resolveStoredRefreshToken` retorna `{ value, source }`; en `refresh()` la comparación hashea el token de la cookie cuando `source='db'`. Fallback en memoria sin cambios.
- ~~**DB-MEDIO-02**~~: **RESUELTO 2026-06-15** — `fetchConversationsForExport` en `chatService.js` reemplaza subquery correlacionado por `LEFT JOIN dbo.messages m ON m.conversationId = c.id` con `COUNT(m.id) AS messageCount` y `GROUP BY`. Predicados WHERE actualizados con alias `c.` para ser compatibles con el JOIN. Una sola pasada en lugar de N+1 scans.
- ~~**FE-MEDIO-01**~~: **RESUELTO 2026-06-15** — `VIEW_TITLES` en `Header.jsx` completado con 5 vistas faltantes: `analytics` ('Analytics'), `pqr` ('PQR'), `'knowledge-base'` ('Base de Conocimiento'), `automations` ('Automatizaciones'), `'whatsapp-setup'` ('Configuración de WhatsApp').

#### BAJOS (mejoras y deuda técnica)

- ~~**DB-BAJO-01**~~: **RESUELTO 2026-06-17** — Índices faltantes resueltos: `IX_Users_Email` (UNIQUE sobre `dbo.users(email)`) e `IX_ConvTags_TagId` (sobre `dbo.conversation_tags(tagId)`) agregados en `migrateTenantPhase5Indexes()` en `initDb.js` (líneas 1071-1086). Nota: (a) `IX_Messages_Conversation` ya existía desde DB-MEDIO-06 (2026-06-15).
- ~~**BE-BAJO-01**~~: **RESUELTO 2026-06-15** — `sqlServer.js:38` cambia `encrypt: false` a `encrypt: process.env.NODE_ENV === 'production'`. TLS activo en producción, desactivado en desarrollo. Consistente con `trustServerCertificate`.
- ~~**BE-BAJO-02**~~: **RESUELTO 2026-06-15** — `chatService.js` `updateConversationStatus` catch usa `console.error('...', err.message)`. El objeto `err` de mssql ya no se serializa completo en los logs.
- ~~**FE-BAJA-01**~~: **RESUELTO 2026-06-17** — `NotificationsBell.jsx` con badge contador, dropdown, marcar individual/todas leídas, push Socket.IO. `GET/PUT /api/agent/status` + `GET /api/notifications` + `PATCH /:id/read` + `PATCH /read-all`. Tabla `dbo.notifications` con índices. 10 tests nuevos — 260/260 total.
- ~~**KB-FE-01**~~: **RESUELTO 2026-06-17** — `knowledgeBaseService.js`: `page=1` saltaba los primeros 20 artículos porque el backend usa paginación base-0 (`offset = page * pageSize`). Corregido a `page=0`. Lista ahora carga correctamente al abrir la vista.
- ~~**KB-FE-02**~~: **RESUELTO 2026-06-17** — `KnowledgeBase.jsx`: artículo creado no aparecía en la lista porque `handleModalSaved` hacía un GET completo (que devolvía 0 resultados por KB-FE-01). Reemplazado por actualización optimista — prepend para crear, replace-in-place para editar — sin round-trip al servidor.
- ~~**KB-FE-03**~~: **RESUELTO 2026-06-17** — `KnowledgeBase.jsx` y `Workflows.jsx` y `useAiConfig.js`: accedían a `res.data?.items` / `res.data?.articles` / `res.data?.config` pero el interceptor de `api.js` ya desenvuelve la respuesta (`response.data`), y `sendSuccess` usa spread plano. Corregido a `res?.items`, `res?.articles`, `res?.config`.
- ~~**SEC-PWD-01**~~: **RESUELTO 2026-06-17** — Política de contraseñas reforzada en `backend/src/controllers/authController.js` y `frontend/src/components/Settings.jsx`. `MIN_PASSWORD_LENGTH` de 6 a 8. Nueva función `validatePasswordPolicy()` en backend con 4 reglas: mínimo 8 caracteres, al menos 1 dígito, al menos 1 letra mayúscula, al menos 1 carácter especial del conjunto `-*?!@#$/(){}=.,;%_^+`. `POST /api/auth/change-password` devuelve mensajes específicos por regla faltante. Frontend: `checkPasswordRequirements()` + componente `PasswordRequirements` con checklist visual en tiempo real (4 ítems). Campo "Confirmar nueva contraseña" con ícono de ojo funcional. Placeholder actualizado a "Mínimo 8 caracteres". 257/257 tests.
- ~~**FE-BAJA-02**~~: **RESUELTO 2026-06-17** — `require()` síncrono eliminado de `socketService.joinConversation`. La función ahora acepta `(conversationId, tenantId = 'default')` como parámetros explícitos. `Inbox.jsx` actualizado para pasar `tenantId` desde `authService.getUser()?.tenantId`.
- **DB-BAJA-01**: Duplicación de datos de canal en tabla `contacts` — Las columnas `channel/channelUserId` en `contacts` coexisten con la tabla independiente `contact_channels`. Esto abre riesgo de datos inconsistentes entre ambas estructuras. Deuda de arquitectura conocida de Fase 2. Fix: en Fase 6, migrar `contacts.channel/channelUserId` a usar solo `contact_channels` como fuente de verdad.

### Verificaciones de seguridad 2026-06-14

| Ítem | Resultado |
|------|-----------|
| Todas las rutas privadas tienen preHandler: auth o [auth, resolveTenant] | VERIFICADO — ningún endpoint privado sin auth encontrado |
| SQL parametrizado con .input() | VERIFICADO — 0 instancias de concatenación de strings en queries |
| CORS sin wildcard | VERIFICADO — ALLOWED_ORIGINS usa RegExp o lista CSV explícita |
| bcrypt 10+ rounds | VERIFICADO — authController.js usa bcrypt |
| JWT_SECRET lanza error en startup si no está definido | VERIFICADO — auth.js middleware |
| Rate limiting en auth | VERIFICADO — authRoutes.js con config.rateLimit (5/15min prod) |
| Stack traces no expuestos en producción | VERIFICADO — errorHandler.js usa mensaje genérico en prod |
| passwordHash/tokenHash/botToken/accessToken no expuestos en GET | VERIFICADO — todos filtrados |
| npm audit backend | 0 high/critical. 1 moderada diferida: uuid@9 GHSA-w5hq-g745-h8pq (no explotable — ver VULN-DIFERIDA-01 en Sprint 7). ALTO-04 y ALTO-05 resueltos Sprint 7 (2026-06-17). |
| npm audit frontend | 0 vulnerabilidades (post Sprint 7 cierre 2026-06-23: ws@8.21.0, form-data@4.0.6) |
| refreshToken en texto plano en users tabla | NUEVO HALLAZGO — DB-MEDIO-01 registrado arriba |
| encrypt:false en sqlServer.js | NUEVO HALLAZGO — BE-BAJO-01 registrado arriba |

### Verificaciones de calidad de código 2026-06-14

| Ítem | Resultado |
|------|-----------|
| console.log en código de aplicación | 0 instancias en backend/src/controllers/ y backend/src/services/. Solo en seed.js y testConnection.js (correcto). 0 instancias en frontend/src/. |
| console.warn en fallbacks | CORRECTO — patrón esperado |
| Rooms Socket.IO tenant-scoped | VERIFICADO — grep en backend/src/ muestra 0 instancias del formato legacy |
| TODOs en código | 0 TODOs de código roto. Solo TODOs de datos legales (info empresa, NIT) para launch |
| Fallback in-memory en todos los services | VERIFICADO — todos los services tienen bloque try/catch con fallback |
| aiPipeline.js tenantId propagado | VERIFICADO — todas las funciones reciben y propagan tenantId correctamente |
| VIEW_TITLES en Header.jsx | INCOMPLETO — 4 vistas sin título correcto (analytics, pqr, knowledge-base, automations) |

### Cobertura de tests 2026-06-14

| Flujo | Estado | Notas |
|-------|--------|-------|
| Auth completo (login/register/refresh/logout/change-password) | COMPLETO | 19 archivos, 229/229 tests |
| Chat CRUD + mensajes | COMPLETO | chat.test.js |
| Contactos | COMPLETO | contacts.test.js |
| WhatsApp/Telegram webhook (firma válida) | COMPLETO | channels.test.js — firma válida + firma inválida cubiertos |
| WhatsApp/Telegram webhook (firma inválida) | COMPLETO | QA-ALTO-01 RESUELTO 2026-06-15 — 6 tests en channels.test.js |
| AI pipeline | COMPLETO | ai.test.js |
| Workflows CRUD | COMPLETO | workflows.test.js |
| Knowledge Base | COMPLETO | knowledge_base.test.js |
| PQR (incluye SLA por tipo) | COMPLETO | phase4_pqr.test.js |
| CRM Contactos 360° | COMPLETO | phase4_crm.test.js |
| Tags | COMPLETO | phase4_tags.test.js |
| Asignación automática | COMPLETO | phase4_assignment.test.js |
| Multi-tenant (aislamiento cross-tenant) | COMPLETO | multitenant.test.js |
| Roles + requireRole | COMPLETO | roles.test.js |
| API tokens | COMPLETO | api_tokens.test.js |
| Analytics | COMPLETO | analytics.test.js |
| Socket.IO eventos real-time | SIN TEST | QA-ALTO-02 — fastify.inject() no prueba Socket.IO |
| Rate limiting auth (429 tras 5 intentos) | SIN TEST | buildApp.js desactiva rate limiting en tests |
| Tokens sensibles filtrados en GET config | SIN TEST | accessToken/botToken no tienen assertion de ausencia |

### Plan de acción post-auditoría

#### Blockers para producción (resolver antes de primer deploy)
1. ~~**BE-BAJO-01**~~ **RESUELTO 2026-06-15** — `encrypt` dinámico por `NODE_ENV` en sqlServer.js
2. ~~**ALTO-04**~~ **RESUELTO 2026-06-17** (3d9b3a3) — `mssql@12.5.5` instalado, CVE GHSA-m5vv-6r4h-3vj9 eliminado, engines.node=>=18.19.0
3. **ALTO-05** — `fastify@4.24` → `fastify@5.8.5` — 3 CVEs (1 ALTA, 2 MODERADAS)

#### Próximo sprint (calidad y cobertura)
1. ~~**DB-MEDIO-01**~~ **RESUELTO 2026-06-15** — refreshToken hasheado con SHA-256 en authController.js
2. ~~**QA-ALTO-01**~~ **RESUELTO 2026-06-15** — 6 tests de firma HMAC/secretToken en channels.test.js
3. ~~**FE-MEDIO-01**~~ **RESUELTO 2026-06-15** — VIEW_TITLES completo con 5 vistas en Header.jsx
~~4.~~ **~~DB-BAJO-01~~** — agregar índices faltantes en `initDb.js` (conversation_tags(tagId), users(email) único) **RESUELTO 2026-06-17**

#### Deuda técnica (posponer a sesión dedicada)
- ~~**DB-MEDIO-02**~~ **RESUELTO 2026-06-15** — LEFT JOIN reemplaza subquery N+1 en fetchConversationsForExport
- ~~**FE-BAJA-01**~~ **RESUELTO 2026-06-17** — NotificationsBell funcional + agent status endpoints
- ~~**KB-FE-01/02/03**~~ **RESUELTO 2026-06-17** — Knowledge Base: paginación base-0, optimistic update, toast de éxito, deserialización res.data corregida
- ~~**FE-BAJA-02**~~ — `require()` síncrono en socketService **RESUELTO 2026-06-17**
- **DB-BAJA-01** — Consolidar contacts.channel con contact_channels
- **QA-ALTO-02** — Tests Socket.IO con socket.io-client real
- ~~**DT-SEC-17**~~ — ~~refreshTokenStore a Redis (escala multi-instancia)~~ **RESUELTO 2026-06-17** — jerarquía Redis → DB → Map en memoria. `tryInitRedis()` en startup.
- **DT-MT-07** — tenantName en JWT payload
- ~~**ALTO-04**~~ **RESUELTO 2026-06-17** — mssql@12.5.5, CVE eliminado
- **ALTO-05** — upgrade fastify@5 (cuando se confirme entorno de producción Node.js >=18.19.0)

---

## Mesa de Trabajo Integral — 2026-06-14 (vigésimotercera pasada)

### Auditoría código vs documentación — Hallazgos

| Item doc anterior | Estado real en código | Verificación |
|-------------------|----------------------|--------------|
| AUD-01: errorHandler.js usa console.error | **RESUELTO** — línea 29 usa `request.log.error({...})` con pipeline Fastify | errorHandler.js leído completo |
| AUD-02: resolveTenant.js usa console.error | **RESUELTO** — línea 37 usa `request.log.error({message}, ...)` | resolveTenant.js leído completo |
| AUD-03: analyticsService Math.random() | **RESUELTO** — usa constantes fijas DEMO_WHATSAPP/TELEGRAM/WEB | confirmado en nota PENDING.md línea 118 |
| AUD-06: window.confirm en KnowledgeBase/Workflows | **RESUELTO** — grep en components/ → 0 instancias; KnowledgeBase.jsx:230-260 tiene `loadArticles` async con signal pattern; Workflows.jsx:320-350 tiene modal `DeleteConfirmModal` styled | grep output + lecturas directas |
| DT-MT-03: contactsService fallback no filtra tenantId | **RESUELTO** — línea 113: `inMemoryContacts.filter(c => c.tenantId === tenantId)` | contactsService.js leído completo |
| R-03-UI: Settings.jsx sin dropdown de rol | **RESUELTO** — `RoleSelector` (líneas 634-669) + `MemberRow` con `canChangeRole` prop + `handleRoleChange` async | Settings.jsx líneas 580-820 leídas |
| QA-01: tests aislamiento cross-tenant | **RESUELTO** — `describe('Cross-tenant data isolation (QA-01)')` en multitenant.test.js con 2 tests implementados | multitenant.test.js leído |
| QA-02: test GET /api/auth/tenants | **RESUELTO** — 2 tests en auth.test.js (200 con JWT válido + 401 sin JWT) | auth.test.js grep confirmado |

### Conclusión de la auditoría

**0 bugs activos. 0 deuda funcional. 0 pendientes técnicos en Fases 1-5.**

La brecha entre documentación y código se cerró: todos los ítems que aparecían como pendientes en el plan anterior ya estaban implementados en sesiones previas. Los docs no se habían actualizado en sincronía con el código.

### Plan Maestro actualizado — Solo deuda diferida a producción

| ID | Severidad | Descripción | Agente | Prerequisito | Criterio de Éxito |
|----|-----------|-------------|--------|-------------|-------------------|
| ~~ALTO-04~~ | ~~ALTO/DIFERIDO~~ | ~~`mssql@9.x` → `mssql@12.5.5` — CVE GHSA-m5vv-6r4h-3vj9 en @azure/identity~~ | — | — | **RESUELTO 2026-06-17** commit 3d9b3a3 — 257/257 tests verdes |
| ~~ALTO-05~~ | ~~ALTO/DIFERIDO~~ | ~~`fastify@4.24` → `fastify@5.8.5` — 3 CVEs DoS y bypass (GHSA-mrq3, GHSA-jx2c, GHSA-444r). Actualizados 7 plugins: @fastify/cookie v10, @fastify/cors v11, @fastify/helmet v13, @fastify/rate-limit v10, @fastify/swagger v9, @fastify/swagger-ui v5 + ws via npm audit fix~~ | — | — | **RESUELTO 2026-06-17** — fastify@5.8.5 + 6 plugins Fastify-5-compat. 257/257 tests verdes. 1 vulnerabilidad moderada residual en uuid@9 (GHSA-w5hq-g745-h8pq, solo afecta v3/v5/v6 con buf externo — no usado en este proyecto). |
| ~~DT-SEC-17~~ | ~~DEUDA/MEDIA~~ | ~~`refreshTokenStore` en memoria — no sobrevive reinicios ni escala multi-instancia~~ | — | — | **RESUELTO 2026-06-17** — refresh token store migrado a jerarquía Redis → DB → Map en memoria. `tryInitRedis()` invocada en startup. Activa con `REDIS_URL` en `.env`. |
| DT-MT-07 | DEUDA/BAJA | `tenantName` ausente en JWT — TenantSwitcher hace fetch extra en cada render | `backend--dev--connex` + `frontend--dev--connex` | Ninguno | TenantSwitcher no hace request extra al backend |
| DT-MT-09-WH | DEUDA/BAJA | `getConfig`/`saveConfig` WhatsApp/Telegram no scopeadas por tenant — config singleton por instalación | `arquitecto--connex` | Decisión de Fase 6 sobre multi-número por tenant | Diseño aprobado antes de implementar |
| TODO-LEGAL | BAJA | Datos de empresa en Landing/Contacto/Privacidad/Términos (NIT, email, dirección, redes sociales) | Propietario del negocio | Información real disponible | Páginas legales con datos reales |

### Orden de ejecución recomendado para deploy productivo

1. ~~Confirmar entorno de producción (Node.js >=18.19.0, OS, RAM, DB SQL Server)~~ — **Node.js 22.16.0 confirmado**
2. ~~ALTO-04: upgrade mssql@12.5.5 + ajustar engines en package.json~~ — **RESUELTO 2026-06-17**
3. ~~ALTO-05: upgrade fastify@5 + plugins~~ — **RESUELTO 2026-06-17**
~~4. DT-SEC-17: migrar refreshTokenStore a Redis o tabla DB~~ — **RESUELTO 2026-06-17**
5. Completar datos legales (TODO-LEGAL)
6. DT-MT-07: incluir tenantName en JWT payload (optimización, no bloqueante)
7. Deploy con checklist devops (Docker, nginx, CORS, SSL, backup DB)

---

## Correcciones Bug — Sesión 2026-06-13 (MT-09)

| ID | Severidad | Componente | Descripción | Fix |
|----|-----------|-----------|-------------|-----|
| FIX-MT09-1 | ALTO | `whatsappRoutes.js`, `whatsappController.js` | `/send` usaba `request.user?.tenantId` (stale, del JWT directo) en lugar de `request.tenantId` inyectado por el middleware `resolveTenant`. En escenarios de switch-tenant el controlador podía operar sobre el tenant incorrecto. | **RESUELTO 2026-06-13** — `resolveTenant` agregado al `preHandler` de la ruta `/send` en `whatsappRoutes.js`; `sendReply` en `whatsappController.js` usa `request.tenantId` directo. |
| FIX-MT09-2 | ALTO | `telegramRoutes.js`, `telegramController.js` | Mismo problema que FIX-MT09-1 para el canal Telegram. | **RESUELTO 2026-06-13** — `resolveTenant` agregado al `preHandler` de la ruta `/send` en `telegramRoutes.js`; `sendReply` en `telegramController.js` usa `request.tenantId` directo. |
| FIX-MT09-3 | BAJA | `chatController.js` | `resolveTenantId` usaba `||` en lugar de `??` — un `tenantId` de string vacío `''` caía al valor por defecto `'default'` en lugar de ser rechazado correctamente. | **RESUELTO 2026-06-13** — operador cambiado a `??` para que solo `null`/`undefined` activen el fallback. |

### Deuda técnica nueva registrada en MT-09

| ID | Severidad | Componente | Descripción |
|----|-----------|-----------|-------------|
| DT-MT-09-WH | DEUDA/BAJA | `whatsappController.js`, `telegramController.js` | `getConfig`/`saveConfig` no están scopeadas por tenant — hay una sola config WhatsApp/Telegram por instalación. Limitación de Fase 2 correcta para un solo tenant. Requiere refactor en Fase 6 cuando se soporten múltiples números por tenant. |

---

## AUDITORÍA INTEGRAL PM Orchestrator — 2026-06-11 (vigésima pasada)

### Estado verificado de fases (auditado 2026-06-11)

#### Fase 1 — Estabilización: VERIFICADO COMPLETO
- Auth completo (register, login, refresh, logout, change-password, rate limiting) — VERIFICADO en authRoutes.js + authController.js
- JWT via cookies HttpOnly (connex_access 15min + connex_refresh 7d) — VERIFICADO en auth.js middleware
- Chat: conversaciones CRUD + mensajes + Socket.IO real-time autenticado — VERIFICADO en chatRoutes.js + chatController.js
- WhatsApp webhook + config + send con HMAC-SHA256 — VERIFICADO en whatsappController.js
- Telegram webhook + config + send con secretToken — VERIFICADO en telegramController.js
- Landing + Login + Dashboard UI — VERIFICADO en App.jsx, Landing.jsx, Login.jsx, Dashboard.jsx
- Reports backend + frontend — VERIFICADO en reportsRoutes.js + reportsService.js + Reports.jsx
- Notifications backend — VERIFICADO en notificationsRoutes.js + notificationsService.js
- Tests de integración — VERIFICADO: 229/229 tests (subió de 225 a 229)
- @fastify/helmet headers de seguridad HTTP — VERIFICADO en index.js
- Socket.IO autenticado: verifica JWT en handshake — VERIFICADO en index.js authenticateSocketConnection
- Fallback in-memory en TODOS los services — VERIFICADO con lista completa en sesión 2026-06-07

#### Fase 2 — Canales: VERIFICADO COMPLETO
- webhookQueue.js, channelBase.js, webhookHelper.js — VERIFICADOS en backend/src/utils/
- GET /api/channels/status con panel de estado — VERIFICADO en channelsRoutes.js
- lastMessageAt + lastError en tablas de canales — VERIFICADO en initDb.js
- Asignación PATCH + Socket.IO conversationAssigned — VERIFICADO en chatController.js:90
- Exportación CSV — VERIFICADO en exportRoutes.js
- OnboardingWizard modal 4 pasos — VERIFICADO en OnboardingWizard.jsx
- Rooms tenant-scoped en TODOS los archivos — VERIFICADO 2026-06-11: 0 instancias del formato legacy `conversation:{id}` sin prefijo en backend/src/

#### Fase 3 — IA y Automatización: VERIFICADO COMPLETO
- aiService.js, knowledgeBaseService.js, workflowsService.js — VERIFICADOS
- aiPipeline.js con tenantId propagado correctamente — VERIFICADO (BUG-CRÍTICO-05 resuelto)
- sentimentAnalyzer.js, embeddingHelper.js — VERIFICADOS

#### Fase 4 — CRM Avanzado: VERIFICADO COMPLETO
- F4-1 asignación automática, F4-2 CRM 360°, F4-3 PQR, F4-4 tags — VERIFICADOS
- Todos los endpoints con [auth, resolveTenant] — VERIFICADO en routes correspondientes

#### Fase 5 — Empresarial/Multi-tenant: OPERATIVA
- Bloque 1 (MT-01..10): COMPLETO — MT-09 APROBADO CON FIXES (2026-06-13), MT-10 COMPLETADO (2026-06-13)
- Bloque 2 (Roles): COMPLETO — R-01/R-02/R-03 COMPLETADOS (R-03: 2026-06-13)
- Bloques 3/4/5/6/7: COMPLETOS — verificado en AGENTS_QUICK_REF.md

### Hallazgos de la auditoría (ninguno es bloqueante — solo deuda técnica)

| ID | Severidad | Componente | Descripción | Estado |
|----|-----------|-----------|-------------|--------|
| AUD-01 | DEUDA/BAJA | `backend/src/middleware/errorHandler.js:28` | Usa `console.error` en lugar de `fastify.log.error`. En producción ambos logean al mismo destino (stdout JSON de Fastify), pero la convención del proyecto establece usar el logger Fastify para trazabilidad de request-id. No es un bug funcional. | DEUDA DOCUMENTADA — corregir antes de deploy productivo |
| AUD-02 | DEUDA/BAJA | `backend/src/middleware/resolveTenant.js:38` | Usa `console.error` en lugar de `fastify.log.error` para el fallo de membership lookup. Mismo patrón que AUD-01. | DEUDA DOCUMENTADA |
| AUD-03 | DEUDA/INFO | `backend/src/services/analyticsService.js:26-28` | `buildFallbackVolume` usa `Math.random()` para generar datos demo de volumen. Los valores cambian en cada llamada — los gráficos del dashboard parpadean si el usuario recarga sin DB. No es un bug de seguridad ni de datos reales. | DEUDA CONOCIDA — documentada en sesión 2026-06-07 como "aceptable para analytics demo" |
| AUD-04 | DEUDA/BAJA | `docs/PENDING.md` — sección "migrateTenantLimits" | El ítem decía que `migrateTenantLimits()` estaba PENDIENTE en initDb.js. Verificado en código: la función YA EXISTE en `initDb.js` líneas 922-930 y se invoca en línea 1015. El registro era falso positivo — CERRADO. | INEXISTENTE — ya implementado |
| AUD-05 | DEUDA/BAJA | `docs/PENDING.md` — sección "migrateTenantPhase5Indexes" | Mismo caso: la función `migrateTenantPhase5Indexes()` YA EXISTE en `initDb.js` líneas 939-971. Los 4 índices (`IX_WhatsappChannels_Tenant`, `IX_TelegramChannels_Tenant`, `IX_Contacts_Tenant`, `IX_TenantMembers_User`) están definidos. El registro era falso positivo — CERRADO. | INEXISTENTE — ya implementado |
| AUD-06 | DEUDA/BAJA | `frontend/src/components/KnowledgeBase.jsx:246` y `Workflows.jsx:336` | Botones de eliminar usan `window.confirm()` en lugar de un diálogo de confirmación styled con el design system del proyecto. Es funcional pero inconsistente con el patrón de `showLogoutConfirm` en Sidebar.jsx. | DEUDA UX — baja prioridad, no bloquea funcionalidad |
| AUD-07 | INFO | `docs/AGENTS_QUICK_REF.md` — sección "Room naming" | Documenta `conversation:{conversationId}` como Room naming. CORREGIDO en esta sesión: la sección dice `tenant:{tenantId}:conversation:{conversationId}` — formato correcto ya documentado. | CERRADO — ya correcto en doc |
| AUD-08 | INFO | Tests — contador desactualizado | PENDING.md y AGENTS_QUICK_REF.md registraban 225/225 tests. El runner real devuelve 229/229. La diferencia son 4 tests nuevos en suites existentes agregados en sesiones recientes sin actualizar el registro. | CORREGIDO en esta sesión — registros actualizados a 229/229 |
| AUD-09 | DEUDA/BAJA | `backend/src/routes/` — sin `agentService` equivalente en frontend | El frontend llama `/agents` (sin `/api/` porque el baseURL ya lo incluye) → el backend lo recibe como `GET /api/agents/`. La ruta existe en `agentRoutes.js` registrada con prefix `/api/agents`. El contrato es correcto. Nota para documentación: `agentService.js` del frontend no tiene `agentStatusService.js` como alternativa confusa — son servicios distintos con propósitos distintos (listar agentes vs actualizar estado propio). | INFORMATIVO — no es bug |

### Verificaciones de seguridad 2026-06-11

| Ítem | Resultado |
|------|-----------|
| Todas las rutas privadas tienen `preHandler: auth` o `[auth, resolveTenant]` | VERIFICADO — revisados todos los archivos en `backend/src/routes/`. Solo son públicas: GET /api/health, POST /api/auth/login, POST /api/auth/register, GET /api/whatsapp/webhook, POST /api/whatsapp/webhook, POST /api/telegram/webhook, GET /api/pqr/:radicado (correcto — ciudadanos sin auth). |
| `passwordHash` nunca expuesto en respuestas | VERIFICADO — `buildPublicUser()` en authController.js retorna solo `id, email, name, role, tenantId, tenantName, tenantRole` |
| `accessToken` WhatsApp, `botToken` Telegram nunca en GET | VERIFICADO — `fetchSafeConfig` con `omitFields` en channelConfigBase.js |
| JWT_SECRET lanza error en startup si no está definido | VERIFICADO — auth.js líneas 3-13 |
| Rate limiting en auth endpoints | VERIFICADO — authRoutes.js con `config.rateLimit` (5 en prod, 20 en dev) |
| CORS configurado para origen frontend | VERIFICADO — ALLOWED_ORIGINS con RegExp en dev, lista CSV en prod |
| Stack traces no expuestos en producción | VERIFICADO — errorHandler.js usa mensaje genérico en prod para 5xx |
| SQL parametrizado con `.input()` | VERIFICADO — grep en services no encontró concatenación de strings en queries |
| Rutas públicas correctas | VERIFICADO — GET /api/pqr/:radicado es la única ruta de datos sin auth, intencionalmente pública |

### Verificaciones de calidad de código 2026-06-11

| Ítem | Resultado |
|------|-----------|
| `console.log` en código de aplicación | 0 instancias en backend/src/controllers/ y backend/src/services/. Solo en seed.js y testConnection.js (scripts utilitarios — correcto). 0 instancias en frontend/src/. |
| `console.warn` en fallbacks | CORRECTO — patrón esperado: services usan `console.warn('DB failed, using memory:', err.message)` |
| `console.error` en errores reales | CORRECTO — services y utils solo en catch de errores genuinos |
| Fallback in-memory en todos los services | VERIFICADO — lista completa en sección 2026-06-07 más abajo. Todos los services tienen fallback. |
| Rooms Socket.IO tenant-scoped | VERIFICADO — todos los archivos usan `tenant:${tenantId}:conversation:${id}`. 0 instancias del formato legacy. |
| TODOs en código | Solo TODOs de datos legales/producción (textos de empresa, contacto, NIT) y MT-06 UI ya documentados. No hay TODOs de código roto. |

### Plan de acción post-auditoría (2026-06-11)

#### Blockers (resolver antes de continuar a producción)
1. **MT-09** — Code review multi-tenant — **RESUELTO 2026-06-13** (APROBADO CON FIXES — ver sección "Correcciones Bug Sesión 2026-06-13")
2. **MT-10** — Documentación post-MT — **RESUELTO 2026-06-13**
3. **R-03** — UI de roles en Settings — **RESUELTO 2026-06-13**

#### Fase 5 completada (2026-06-13)
- MT-09: Code review multi-tenant APROBADO — 3 fixes de seguridad aplicados en whatsappRoutes, telegramRoutes y chatController
- MT-10: Documentación actualizada — ARCHITECTURE.md, AGENTS_QUICK_REF.md, PENDING.md
- R-03: RoleSelector + MemberRow con canChangeRole + handleRoleChange en Settings.jsx

#### Deuda técnica (posponer a preparación de producción)
- ~~AUD-01/02: Migrar `console.error` de errorHandler.js y resolveTenant.js a `fastify.log.error`~~ **RESUELTO** — verificado 2026-06-13: errorHandler.js:29 y resolveTenant.js:38 ya usan `request.log.error`.
- ~~AUD-06: Reemplazar `window.confirm()` en KnowledgeBase.jsx y Workflows.jsx por diálogos styled~~ **RESUELTO** — verificado 2026-06-13: ninguna instancia de `window.confirm` en components/.
- ~~AUD-03: Estabilizar datos demo de analyticsService fallback (reemplazar Math.random por datos fijos)~~ **RESUELTO** — verificado 2026-06-13: analyticsService.js usa constantes fijas DEMO_WHATSAPP/TELEGRAM/WEB. 229/229 tests.
- ~~ALTO-06: `vite@4.3` → `vite@8.0` (solo dev server afectado — 1 hora)~~ **RESUELTO 2026-06-14** — vite@8.0.16, @vitejs/plugin-react@6.0.2, `historyApiFallback` reemplazado por `appType: 'spa'`. `npm audit` → 0 vulnerabilidades. Commit bbdd895.
- ALTO-04: `mssql@9.x` → `mssql@12.5.5` (requiere Node.js >=18.19.0 confirmado en prod)
- ALTO-05: `fastify@4.24` → `fastify@5.8.5` (requiere actualizar 6 plugins — 2-3 días)
- ~~DT-SEC-17: `refreshTokenStore` a Redis para multi-instancia~~ **RESUELTO 2026-06-17** — jerarquía Redis → DB → Map en memoria. `tryInitRedis()` en startup.

---

## Correcciones Bug — Sesión 2026-06-11 (decimonovena pasada)

| ID | Severidad | Componente | Descripción | Estado |
|----|-----------|-----------|-------------|--------|
| ~~BUG-CRÍTICO-05~~ | ~~CRÍTICO~~ | `backend/src/utils/aiPipeline.js` líneas 69,76 | `persistAiReply` y `buildConversationHistory` llamaban a `chatService.addMessage` y `chatService.getConversationById` sin pasar `tenantId`, defaulteando siempre a `'default'`. Mensajes de IA persistidos con tenantId incorrecto en entornos multi-tenant. | **RESUELTO 2026-06-11** — `buildConversationHistory(conversationId, tenantId)` y `persistAiReply(conversationId, content, tenantId)` ahora reciben y propagan `tenantId`. También corregido en `handleWorkflowAutoReply`. 225/225 tests. |
| ~~BUG-ALTO-06~~ | ~~ALTO~~ | `backend/src/utils/aiPipeline.js` línea 140 | `buildConversationHistory` forzaba `tenantId='default'` al no pasarlo a `getConversationById`. Para tenants no-default, devolvía null → historial vacío → IA respondía sin contexto. | **RESUELTO 2026-06-11** — como parte del fix de BUG-CRÍTICO-05: `tenantId` fluye desde `runPipeline` hasta `chatService.getConversationById`. 225/225 tests. |
| ~~BUG-MEDIO-07~~ | ~~MEDIO~~ | `backend/src/services/aiService.js` línea 252 | `isNew = existing.id === DEFAULT_AI_CONFIG.id && !aiConfigMemory.has(tenantId)` — ante fallo de DB seguido de restauración, `aiConfigMemory` tenía valor (segundo operando `false`) pero DB estaba vacía; el UPDATE fallaba silenciosamente y se perdía la persistencia. La variable `isNew` quedaba `false` cuando debía ser `true`. | **RESUELTO 2026-06-11** — variable intermedia `hasRealId = existing.id !== DEFAULT_AI_CONFIG.id` clarifica la intención: solo se considera existente si el ID es un UUID real (no el sentinel `'ai-config-default'`). 225/225 tests. |
| ~~BUG-BAJO-08~~ | ~~BAJO~~ | `backend/src/controllers/authController.js` línea 600 | `getTenants` usaba `console.error` en lugar de `request.log.error`. | **INEXISTENTE** — verificado en código: ya usa `request.log.error({ err }, 'getTenants error')`. Fix aplicado en sesión anterior (registrado en DT-LOG-01). Sin cambios necesarios. |

---

## Auditoría Mesa de Trabajo Integral — 2026-06-09 (decimoséptima pasada)

### Hallazgos nuevos detectados en código fuente

| Hallazgo | Archivo(s) | Impacto | Estado |
|----------|-----------|---------|--------|
| ~~BUG-CRITICO-RT-02 RESIDUAL~~ | ~~`whatsappController.js:65,126`, `telegramController.js:38,120`, `chatController.js:90`, `messageQueue.js:46`~~ | ~~ALTO — mensajes de webhooks no llegan al Inbox en tiempo real~~ | **RESUELTO** (verificado 2026-06-11 — todos los archivos usan `tenant:${tenantId}:conversation:${id}`) |
| BE-03 ya implementado — `GET /api/auth/tenants` existe en `authRoutes.js:44` + `authController.js:594` | `authRoutes.js`, `authController.js` | NINGUNO — item cerrado | CERRADO |
| FE-07 ya implementado — `AcceptInvitation.jsx` completo + ruta en `App.jsx:172-174` | `AcceptInvitation.jsx`, `App.jsx` | NINGUNO — item cerrado | CERRADO |
| MT-07 COMPLETO — `TenantSwitcher.jsx` usa `useEffect` con `cancelled` + llama `GET /api/auth/tenants` | `TenantSwitcher.jsx` | NINGUNO — documentación corregida | CERRADO |
| `console.error` en `authController.js:600` — violación de regla de calidad (debe ser logger de Fastify) | `authController.js` | BAJO — deuda de calidad | PENDIENTE |
| ~~`chatController.js:90` usa room `conversation:${conversationId}` en evento `agentAssigned` — formato legacy~~ | ~~`chatController.js`~~ | ~~MEDIO — el evento agentAssigned llega a rooms inexistentes~~ | **RESUELTO** (verificado 2026-06-11 — `chatController.js:90` usa `tenant:${tenantId}:conversation:${conversationId}`) |

---

## Auditoría Integral PM Orchestrator — 2026-06-07 (decimosexta pasada)

### BUG-CRITICO-RT-02 — Room naming inconsistente: mensajes de IA y webhooks perdidos en multi-tenant

**Severidad:** ALTO (funcional, no de seguridad — afecta cuando MULTI_TENANT_STRICT=true o en entornos multi-tenant reales)

**Descripción:** `index.js` (Socket.IO handlers) usa `tenant:${tenantId}:conversation:${id}` como nombre de room. Sin embargo, los siguientes archivos siguen usando el formato legacy `conversation:${id}` sin prefijo:

| Archivo | Línea(s) | Room usado |
|---------|---------|-----------|
| `backend/src/utils/aiPipeline.js` | 124, 155 | `` `conversation:${conversation.id}` `` |
| `backend/src/controllers/whatsappController.js` | 61, 123 | `` `conversation:${result.conversation.id}` `` |
| `backend/src/controllers/telegramController.js` | 34, 117 | `` `conversation:${result.conversation.id}` `` |
| `backend/src/queues/messageQueue.js` | 46 | `` `conversation:${conversation.id}` `` |
| `backend/src/controllers/chatController.js` | 66, 88 | `` `conversation:${id}` `` |

Los clientes hacen `joinConversation` que los ubica en `tenant:{tenantId}:conversation:{id}`. Cuando llega un mensaje vía webhook de WhatsApp/Telegram o vía pipeline de IA, el `emitToRoom` intenta el room legacy — que no tiene ningún cliente suscrito. El mensaje se pierde silenciosamente.

**Impacto en modo actual (MULTI_TENANT_STRICT=false, tenant='default'):** Los tests pasan porque en modo in-memory no hay Socket.IO real. En pruebas manuales con el server corriendo, los mensajes entrantes de WhatsApp/Telegram NO aparecen en el Inbox del browser aunque se persistan en DB. Los mensajes enviados por el pipeline de IA tampoco aparecen en tiempo real.

**Fix requerido:** En `aiPipeline.js`, `whatsappController.js`, `telegramController.js`, `messageQueue.js` y `chatController.js`, cambiar el formato de room a `tenant:${tenantId}:conversation:${id}`. El `tenantId` ya está disponible en todos estos contextos (`conversation.tenantId` o `socket.tenantId`).

**Archivos a modificar:**
- `backend/src/utils/aiPipeline.js` — pasar `tenantId` a `emitToRoom`/`emitBroadcast` rooms
- `backend/src/controllers/whatsappController.js` — usar room con prefijo tenant
- `backend/src/controllers/telegramController.js` — usar room con prefijo tenant
- `backend/src/queues/messageQueue.js` — usar room con prefijo tenant
- `backend/src/controllers/chatController.js` — usar room con prefijo tenant (ya tiene `request.tenantId` disponible)

**Agente:** `backend--dev--connex`
**Criterio de éxito:** Un mensaje entrante de WhatsApp aparece en el Inbox del browser sin recargar la página. El pipeline de IA emite `conversationEscalated` y el Inbox muestra el banner sin recarga.

---

### Verificación de TODOs y pendientes ocultos — 2026-06-07

| Tipo | Archivo | Descripción | Acción requerida |
|------|---------|-------------|-----------------|
| TODO (datos producción) | `frontend/src/components/Landing.jsx:226` | Links de redes sociales reales | Reemplazar antes de launch |
| TODO (dato legal) | `frontend/src/components/pages/ContactoPage.jsx:5,64` | Datos de contacto reales + endpoint de formulario | Completar antes de launch |
| TODO (dato legal) | `frontend/src/components/pages/PrivacidadPage.jsx:6,7,8` | COMPANY_NAME, COMPANY_EMAIL, COMPANY_NIT | Completar antes de launch |
| TODO (dato legal) | `frontend/src/components/pages/TerminosPage.jsx:6,7,8,9` | COMPANY_NAME, COMPANY_NIT, COMPANY_ADDRESS, COMPANY_EMAIL | Completar antes de launch |
| TODO (endpoint) | `frontend/src/components/OnboardingWizard.jsx:50` | `POST /api/tenants/:id/invitations` pendiente MT-06-UI | Ya documentado en MT-06 |

**Conclusión:** Los TODOs son de datos de producción (información legal) y de UI pendiente ya documentada. No hay TODOs de código roto ni de funcionalidad crítica no documentada.

---

### Verificación del fallback in-memory — 2026-06-07

| Service | Fallback verificado | Filtra por tenantId | Estado |
|---------|--------------------|--------------------|--------|
| `chatService.js` | SI — `conversations` array | SI — `fetchConversations` filtra | OK |
| `reportsService.js` | SI — `buildFallbackStats()` | NO — devuelve stats hardcodeadas sin filtrar | DEUDA CONOCIDA (DT-MT-03) |
| `contactsService.js` | SI — `inMemoryContacts` array | PARCIAL — getContacts no filtra en memoria | CUBRIR EN BE-02 |
| `whatsappService.js` | SI — `channelConfigMemory` | N/A (singleton, no multi-tenant aún) | OK para fase actual |
| `tenantMembersService.js` | SI — `inMemoryMembers` array | SI — filtra por `tenantId` | OK |
| `aiService.js` | SI — config defaults | SI — `getAiConfig(tenantId)` crea config por tenant | OK |
| `workflowsService.js` | SI — `inMemoryWorkflows` | SI — filtra por `tenantId` | OK |
| `knowledgeBaseService.js` | SI — `inMemoryArticles` | SI — filtra por `tenantId` | OK |
| `analyticsService.js` | SI — datos mock estáticos | NO — devuelve mismos datos para todo tenant | DEUDA (aceptable para analytics) |
| `pqrService.js` | SI — `inMemoryTickets` | SI — filtra por `tenantId` | OK |
| `tagsService.js` | SI — `inMemoryTags` | SI — filtra por `tenantId` | OK |
| `assignmentService.js` | SI — `inMemoryCapacity` | SI — filtra por `tenantId` | OK |
| `notificationsService.js` | SI — `inMemoryPrefs` | N/A — es por `userId`, no por tenant | OK |

---

### Verificación de seguridad de campos sensibles — 2026-06-07

| Campo | Ruta | Verificado | Estado |
|-------|------|-----------|--------|
| `accessToken` WhatsApp | `GET /api/whatsapp/config` | `fetchChannelConfig` usa `SENSITIVE_FIELDS=['accessToken','appSecret']` con `fetchSafeConfig` que llama `omitFields` | SEGURO |
| `appSecret` WhatsApp | `PUT /api/whatsapp/config` (respuesta) | `const { accessToken: _omitToken, appSecret: _omitSecret, ...safeConfig } = saved` en línea 103 | SEGURO |
| `botToken` Telegram | `GET /api/telegram/config` y `PUT` | `fetchChannelConfig` usa `SENSITIVE_FIELDS=['botToken']` + destructuring en `saveConfig` | SEGURO |
| `tokenHash` API tokens | `GET /api/tokens` | `listTokens` excluye `tokenHash` según comentario en `apiTokensController.js:20` | SEGURO |
| `passwordHash` usuarios | Todos los GET de usuarios | `buildPublicUser` solo retorna `id, email, name, role, tenantId, tenantName, tenantRole` | SEGURO |
| JWT_SECRET en logs | `authController.js`, `auth.js` | No se loguea. Lanza Error en startup si no está definido | SEGURO |

---

### Verificación de console.log de debug — 2026-06-07

| Área | Resultado |
|------|-----------|
| `backend/src/controllers/` | 0 ocurrencias |
| `backend/src/services/` | 0 ocurrencias |
| `backend/src/utils/` | 1 ocurrencia en `channelConfigBase.js:47` — es `console.warn` (correcto) |
| `backend/src/db/` | `testConnection.js` — 10 ocurrencias (script utilitario, no código de aplicación) |
| `backend/src/db/seed.js` | 14 ocurrencias — script de seeding, no código de aplicación |
| `frontend/src/` | 0 ocurrencias |

**Conclusión:** Código de aplicación limpio. Solo `console.warn` en fallbacks (patrón correcto) y `console.error` en errores reales.

---

## Bugs Evaluados — Sesión 2026-06-07 (decimocuarta pasada)

| ID | Severidad | Descripción | Resultado | Archivos |
|----|-----------|-------------|-----------|---------|
| ~~BAJO-01~~ | ~~BAJA~~ | `DEFAULT_TENANT_ID = 'default'` duplicado en ~20 archivos del backend. Violación de DRY. | **RESUELTO** — Extraído a `backend/src/config/constants.js`. Los 20 archivos importan desde ahí. Sin cambio de valor ni de comportamiento observable. 223/223 tests. | `backend/src/config/constants.js` (nuevo), 11 controllers, 8 services, 1 util |
| ~~BAJO-02~~ | ~~BAJA/DEUDA~~ | ~~`refreshTokenStore` en memoria no sobrevive reinicios.~~ | **RESUELTO 2026-06-17** — refresh token store migrado a jerarquía Redis → DB → Map en memoria. `tryInitRedis()` invocada en startup. Activa con `REDIS_URL` en `.env`. Ver DT-SEC-17. | `backend/src/controllers/authController.js`, `backend/src/index.js` |
| BAJO-03 | BAJA | Pipeline IA síncrono — posible bloqueo del event loop. | **VERIFICADO SIN PROBLEMA** — `callClaude` y `callOpenAi` usan `async/await` y devuelven Promises. No hay llamadas síncronas bloqueantes (sin `fs.readFileSync`, sin loops CPU-intensivos). El pipeline corre dentro del job de `webhookQueue.enqueue()` que usa `setImmediate` — el event loop de Fastify no se bloquea. Sin acción necesaria. | `backend/src/services/aiService.js`, `backend/src/utils/aiPipeline.js` |
| BAJO-04 | BAJA/DEUDA | OnboardingWizard paso 2 sin endpoint — emails capturados pero no enviados. | **DEUDA DOCUMENTADA, NO BUG ROTO** — El paso 2 muestra aviso explícito al usuario ("las invitaciones no se envían todavía") y tiene `TODO (MT-06)` en el código. La tabla `tenant_invitations` ya existe en DB. Solo falta `POST /api/tenants/:id/invitations`. La UI no falla ni engaña al usuario. Implementación pendiente en Fase 5 (MT-06). | `frontend/src/components/OnboardingWizard.jsx:51` |
| BAJO-05 | BAJA | picomatch con ReDoS — posible vulnerabilidad en dependencia transitiva. | **FALSO POSITIVO** — `picomatch@2.3.2` instalado (el fix para ReDoS se introdujo en `2.3.1`). No aparece en `npm audit` de backend ni de frontend. La versión actual no está en ningún rango vulnerable activo. Sin acción necesaria. | `node_modules/picomatch` (transitivo de nodemon y tailwindcss) |

---

## Verificación — Sesión 2026-06-07 (undécima pasada)

| Tarea | Estado | Archivos |
|-------|--------|---------|
| IA-01 — embeddings vectoriales RAG semántico | **YA IMPLEMENTADO** (sesión anterior) | `backend/src/utils/embeddingHelper.js`, `backend/src/services/knowledgeBaseService.js` |
| FE-03 — Panel API tokens en Settings | **YA IMPLEMENTADO** (sesión anterior) | `frontend/src/services/apiTokensService.js`, `frontend/src/components/Settings.jsx` (tab `api`, `ApiTokensPanel`, `RawTokenModal`), `frontend/src/data/i18n.js` |
| FE-04 — Dashboard analytics frontend | **YA IMPLEMENTADO** (sesión anterior) | `frontend/src/components/Analytics.jsx`, `frontend/src/hooks/useAnalytics.js` |
| FIX: `tab.team` ausente en i18n.js | **CORREGIDO** esta sesión | `frontend/src/data/i18n.js` — clave `tab.team` agregada en ES ("Equipo"), EN ("Team"), PT ("Equipe") |

---

## Investigación de Bugs — Sesión 2026-06-07 (duodécima pasada)

| ID | Severidad | Componente | Descripción | Resultado |
|----|-----------|-----------|-------------|-----------|
| ~~MEDIO-04~~ | ~~MEDIO~~ | `backend/src/index.js` + `frontend/src/services/agentStatusService.js` | Posible discrepancia entre `/api/agent` (singular) y `/api/agents` (plural). | **BUG INEXISTENTE** en codebase actual. `agentStatusService.js` llama `PUT /api/agent/status`. Ese endpoint está en `assignmentRoutes.js` (línea 29–33) registrado con prefix `/api` en `index.js` (línea 102) → ruta final correcta `PUT /api/agent/status`. `agentRoutes.js` con prefix `/api/agents` solo define `GET /` (listar agentes del legacy system) — son rutas distintas con propósito diferente. Sin inconsistencia. Sin cambios necesarios. |
| ~~MEDIO-05~~ | ~~MEDIO~~ | `ws` (WebSocket) — backend + frontend | Vulnerabilidad memory disclosure en librería `ws`. | **BUG INEXISTENTE** en codebase actual. `ws@8.20.1` está instalado en backend (vía `socket.io@4.8.3` y `openai@6.42.0`) y en frontend (vía `socket.io-client@4.8.3`). `npm audit` en ambos entornos NO reporta `ws` como vulnerable. La versión `8.20.1` tiene la memoria disclosure parcheada. El reporte original se refería a versiones `< 8.17.1` (GHSA-3h5q-q39x-f9x3). Sin overrides necesarios. Sin cambios en `package.json`. |

---

## Sesión 2026-06-07 (decimotercera pasada) — Correcciones técnicas priorizadas

### B1-01 — npm audit fix backend y frontend (sin breaking changes)

**Fecha:** 2026-06-07

**Backend — resultado de `npm audit fix`:**

| CVE / Advisory | Severidad | Paquete afectado | Fix sin --force | Fix con --force (breaking) | Estado |
|----------------|-----------|-----------------|-----------------|---------------------------|--------|
| GHSA-m5vv-6r4h-3vj9 | Moderada | `@azure/identity <= 4.13.0` (via mssql→tedious) | NO | `mssql@12.5.5` + Node>=18.19.0 | Deuda — ALTO-04 |
| GHSA-mrq3-vjjr-p77c | Alta | `fastify <= 5.8.2` (sendWebStream DoS) | NO | `fastify@5.8.5` | Deuda — ALTO-05 |
| GHSA-jx2c-rxcm-jvmq | Alta | `fastify <= 5.8.2` (Content-Type bypass) | NO | `fastify@5.8.5` | Deuda — ALTO-05 |
| GHSA-444r-cwp2-x5xf | Moderada | `fastify <= 5.8.2` (X-Forwarded spoofing) | NO | `fastify@5.8.5` | Deuda — ALTO-05 |
| GHSA-w5hq-g745-h8pq | Moderada | `uuid < 11.1.1` (buffer bounds check) | NO | `uuid@14.0.0` | Deuda — ver nota |

**Nota uuid:** El proyecto usa `uuidv4()` que genera IDs v4 con Math.random — NO usa el parámetro `buf` que es el vector afectado. Riesgo real: bajo. El `uuid` transitivo en `@azure/identity` lo hereda mssql — se resuelve junto con ALTO-04.

**Frontend — resultado de `npm audit fix`:**

| CVE / Advisory | Severidad | Paquete afectado | Fix sin --force | Fix con --force (breaking) | Estado |
|----------------|-----------|-----------------|-----------------|---------------------------|--------|
| GHSA-67mh-4wv8-2f99 | Moderada | `esbuild <= 0.24.2` (dev server requests) | NO | `vite@8.0.16` (instala esbuild@0.25.x) | **RESUELTO 2026-06-14** — vite@8.0.16 instalado. Commit bbdd895. |
| (alta transitiva) | Alta | `vite <= 6.4.1` (depende de esbuild afectado) | NO | `vite@8.0.16` | **RESUELTO 2026-06-14** — idem. `npm audit` → 0 vulnerabilidades. |

**Nota esbuild:** GHSA-67mh-4wv8-2f99 afecta el SERVIDOR DE DESARROLLO de Vite — no la build de producción. Un sitio malicioso puede hacer requests al puerto de Vite (5173) y leer la respuesta. Mitigación inmediata: no abrir el dev server en redes no confiables. No es explotable en producción.

**Resultado final:** `npm test` → **223/223 en verde**. `npm audit fix` no cambió nada en ninguno de los dos entornos (todas las vulnerabilidades sin `--force` ya estaban resueltas por el override de `fast-uri` en sesiones anteriores).

---

### ALTO-05 — Evaluación Completa: fastify@4.24 → fastify@5.8.5

**Fecha de evaluación:** 2026-06-07

**CVEs que requieren fastify@5.x:**

| Advisory | Severidad | Descripción | Vector |
|----------|-----------|-------------|--------|
| GHSA-mrq3-vjjr-p77c | Alta | `sendWebStream` — unbounded memory allocation (DoS). Solo aplica si se usa `reply.sendWebStream()` — CONNEX NO usa esta API. Riesgo real: cero. | AV:N/AC:L/PR:N/UI:N — remotamente explotable SOLO si se usa sendWebStream |
| GHSA-jx2c-rxcm-jvmq | Alta | Content-Type tab character permite bypass de validación del body schema. CONNEX no tiene Fastify schemas con validación de body activados en rutas críticas. Riesgo real: bajo. | AV:N — remotamente explotable si hay schemas de validación estricta |
| GHSA-444r-cwp2-x5xf | Moderada | `request.protocol` / `request.host` spoofables via X-Forwarded-Proto/Host sin lista de proxies confiables. Solo relevante detrás de un proxy. En dev sin proxy: no explotable. | AV:N/PR:N — requiere proxy en el path |

**Breaking changes fastify@4 → fastify@5:**

| Cambio | Impacto en CONNEX |
|--------|-----------------|
| `@fastify/cookie` necesita v9+ (actualmente v8.x) | MEDIO — requiere actualizar `@fastify/cookie` y verificar `request.cookies` API |
| `@fastify/cors` necesita v11+ (actualmente v8.x) | MEDIO — API de `origin` puede cambiar; el RegExp de ALLOWED_ORIGINS debe re-verificarse |
| `@fastify/helmet` necesita v13+ (actualmente v11.x) — ya probado en ALTO-01: **rompe Fastify 4** | ALTO — se intentó en sesión anterior, causó error de startup |
| `@fastify/rate-limit` necesita v10+ (actualmente v9.x) | MEDIO — API de `errorResponseBuilder` puede cambiar |
| `@fastify/swagger` necesita v9+ (actualmente v8.x) | MEDIO — cambios en `registerSwagger` |
| `@fastify/swagger-ui` necesita v5+ (actualmente v4.x) | MEDIO |
| `request.server` API | Sin breaking changes conocidos |
| `fastify.decorate` API | Sin breaking changes conocidos |
| Plugin registration con `await` requerido en v5 | ALTO — el patrón sin `await` en `fastify.register()` genera warnings o errores en v5 |

**Esfuerzo estimado de migración:** 2–3 días de trabajo. Requiere actualizar 6 plugins, re-verificar todos los tests (223), y probar startup completo.

**Decisión:** DIFERIR a Fase 5 / preparación de producción. Riesgo real de las CVEs es bajo para el perfil de uso actual (no usa sendWebStream, schemas opcionales, no hay proxy en dev). La migración debe hacerse como tarea planificada, no como hotfix.

**Condición de activación:** Cuando se decida desplegar a producción detrás de un proxy reverso (nginx/Caddy), ejecutar la migración ANTES del primer deploy productivo.

---

### ~~ALTO-06~~ — RESUELTO 2026-06-14: Vite@4.3 → Vite@8.0

**Fecha de ejecución:** 2026-06-14 | **Commit:** bbdd895

**Resultado:**
- `vite` actualizado de `^4.3.9` → `^8.0.16`
- `@vitejs/plugin-react` actualizado de `^4.0.0` → `^6.0.2`
- `vite.config.js`: `historyApiFallback: true` (opción de webpack, ignorada por Vite) reemplazado por `appType: 'spa'` a nivel raíz (equivalente nativo de Vite para SPA routing)
- `npm run build` exitoso — output en `dist/` en 1.69s
- `npm audit` → **0 vulnerabilidades** — GHSA-67mh-4wv8-2f99 y GHSA-gv7w-rqvm-qjhr eliminados
- 229/229 tests backend siguen pasando

---

### Bloque 3 — Deuda Técnica Diferida (registrada, no implementada)

| ID | Descripción | Archivo(s) afectados | Plan de implementación |
|----|-------------|---------------------|------------------------|
| DT-MT-03 | `DEFAULT_TENANT_ID = 'default'` hardcodeado en múltiples controllers y services (7 archivos). Viola principio DRY — cada file tiene su propia copia de la constante. | `aiController.js`, `knowledgeBaseController.js`, `workflowsController.js`, `tagsController.js`, `crmContactsController.js`, `pqrController.js`, `assignmentController.js` | Mover a `backend/src/config/constants.js` (archivo nuevo) + importar desde ahí. Ejecutar durante MT-03 cuando se parametrice `tenantId` en services — el refactor elimina la necesidad de la constante global al pasar el valor desde el middleware. |
| ~~DT-SEC-17~~ | ~~`refreshTokenStore` en memoria no sobrevive reinicios del servidor ni escala horizontalmente en multi-instancia. Deuda conocida desde 2026-06-03. `MAX_REFRESH_STORE_SIZE = 10000` limita el crecimiento.~~ | ~~`backend/src/controllers/authController.js`~~ | **RESUELTO 2026-06-17** — refresh token store migrado a jerarquía Redis → DB → Map en memoria. `tryInitRedis()` invocada en startup. Activa con `REDIS_URL` en `.env`. |
| DT-MT-07 | `tenantName` ausente en JWT — `TenantSwitcher.jsx` hace un fetch extra al backend para obtener el nombre del tenant activo cada vez que renderiza. Genera una request innecesaria por refresh de componente. | `backend/src/controllers/authController.js` (signAccessToken), `frontend/src/components/TenantSwitcher.jsx` | Incluir `tenantName` en el payload JWT en `signAccessToken()` durante MT-02 completo. El frontend lee `authService.getUser().tenantName` sin fetch adicional. |

---

## Bugs Resueltos — Sesión 2026-06-07 (décima pasada)

| ID | Severidad | Componente | Descripción | Fix |
|----|-----------|-----------|-------------|-----|
| ~~ALTO-03~~ | ~~ALTO~~ | `frontend/src/components/PQR.jsx` | Clase CSS `hover:bg-gray-750` reportada como inexistente en Tailwind CSS (solo existe `gray-700` y `gray-800`). Impacto visual: hover sin efecto. | Verificado con grep en todo el proyecto — la clase `hover:bg-gray-750` NO existe en ningún archivo del codebase. La línea 150 de `PQR.jsx` ya usa `hover:bg-gray-700` (clase Tailwind válida). Bug inexistente en la versión actual del código. Sin cambios necesarios. |
| ALTO-04 | ALTO | `backend/package.json` + `mssql@9.3.2` | CVE moderado (`@azure/identity <= 4.13.0`, GHSA-m5vv-6r4h-3vj9): Elevation of Privilege via race condition en MSAL. Cadena: `mssql@9.x` → `tedious@15.x` → `@azure/identity <= 4.13.0`. No existe versión estable de `@azure/identity` fuera del rango vulnerable (la `latest` es `4.13.1` que también está marcada como afectada). Fix definitivo requiere `mssql@12.5.5` + Node.js >=18.19.0. Deuda documentada — sin solución via overrides. Evaluación completa abajo. | **Deuda documentada.** No hay acción de código disponible sin actualizar a `mssql@12.x` (breaking change). Ver evaluación completa abajo. 223/223 tests pasan. Fallback en memoria opera sin depender de `@azure/identity`. |

---

### ALTO-04 — Evaluación Completa: mssql@9.x → mssql@12.5.5

**Fecha de evaluación:** 2026-06-07

**CVEs confirmados via `npm audit`:**

| Paquete | CVE | Severidad | Descripción | Rango afectado |
|---------|-----|-----------|-------------|----------------|
| `@azure/identity` | GHSA-m5vv-6r4h-3vj9 | Moderada (CVSS 5.5) | Azure Identity Libraries Elevation of Privilege via race condition (CWE-362). Vector: local (AV:L), requiere usuario con bajos privilegios. Exposición: confidencialidad alta, no integridad ni disponibilidad. | `<= 4.13.0` |
| `@azure/msal-node` | (transitivo via uuid) | Moderada | Depende de `uuid < 11.1.1` que tiene buffer bounds check faltante. | `<= 5.1.4` |
| `uuid` | GHSA-w5hq-g745-h8pq | Moderada (CVSS 7.5) | Missing buffer bounds check en v3/v5/v6 cuando se provee `buf`. | `< 11.1.1` |

**Cadena de dependencias:**
```
mssql@9.3.2 → tedious@~15.x → @azure/identity@<=4.13.0 → @azure/msal-node@<=5.1.4 → uuid@<=11.1.0
```

**Fix recomendado por npm:** `mssql@12.5.5` (isSemVerMajor: true)

**Evaluación de breaking changes mssql@9.x → mssql@12.5.5:**

| Factor | Detalle | Impacto |
|--------|---------|---------|
| Node.js requerido | mssql@11.x requiere `>=18`, mssql@12.x requiere `>=18.19.0`. El proyecto declara `>=16.x` en engines. | BLOQUEANTE si se despliega en Node 16. En la máquina de desarrollo corre Node.js 22.16.0 — compatible. |
| API core: `mssql.connect()` | Mantiene la misma firma en v10, v11, v12. Sin breaking change. | Seguro. |
| API tipos: `mssql.NVarChar`, `mssql.Int`, `mssql.Bit`, `mssql.DateTime2`, `mssql.MAX` | Todos estos tipos mantienen la misma API en v12. 418 usos en el codebase. | Seguro. |
| API pool: `.request().input().query()` | Sin cambios en v10–12. | Seguro. |
| Dependencia `tedious` | v9→`tedious@15.x`, v12→`tedious@19.x`. La migración tedious@15→19 puede tener cambios en opciones de conexión. | Bajo (no se usan opciones avanzadas de tedious directamente — solo el config estándar en `sqlServer.js`). |
| `@tediousjs/connection-string` | v9→`^0.5.0`, v12→`^1.0.0`. Solo se usa internamente. | Transparente. |

**Decisión:** El upgrade directo a `mssql@12.5.5` es **técnicamente seguro** para la API que usa CONNEX (connect + request + input + query + tipos estándar), pero requiere ajustar la declaración de engines de `>=16.x` a `>=18.19.0` para ser honesta. Si existe algún entorno de Fase 5 con Node 16, el upgrade rompe el startup.

**Solución disponible más simple:** Upgrade a `mssql@12.5.5` + ajustar `engines` en `package.json` a `>=18.19.0`.

**Por qué no se aplica ahora:** Requiere confirmar que todos los entornos de despliegue corren Node.js >= 18.19.0. En desarrollo se usa Node.js 22.16.0 — compatible. Pendiente confirmación de entorno de producción antes de actualizar.

**Solución via overrides descartada:** Se intentó `"overrides": { "@azure/identity": "^4.2.1" }` pero npm instaló `@azure/identity@4.13.1` que es la versión `latest` y sigue en el rango vulnerable según el advisory. No existe versión estable de `@azure/identity` fuera del rango afectado — las versiones `>4.13.0` son todas pre-release (betas). Override no viable.

**Evaluación de riesgo real:** El CVE requiere acceso local con bajos privilegios (AV:L/PR:L). El impacto es sobre confidencialidad solamente (C:H/I:N/A:N). En un servidor backend sin acceso multi-usuario local, el riesgo efectivo es bajo. No es explotable remotamente.

**Notas adicionales del `npm audit` completo:**
- `fastify@4.x` también tiene 3 CVEs propios (1 alto: GHSA-jx2c-rxcm-jvmq body validation bypass; 2 moderados). Fix disponible solo en `fastify@5.x` — breaking change mayor. Documentado como deuda separada.
- `uuid@9.x` directo del proyecto (no solo transitivo) está en el rango afectado. Fix requiere `uuid@14.x` (breaking change). Uso del proyecto: solo `uuidv4()` del módulo `uuid` — la función v4 no usa el parámetro `buf` afectado. Riesgo real: bajo.

---

## Bugs Resueltos — Sesión 2026-06-07 (novena pasada)

| ID | Severidad | Componente | Descripción | Fix |
|----|-----------|-----------|-------------|-----|
| ~~ALTO-01~~ | ~~ALTO~~ | `backend/package.json` + `node_modules/fast-uri` | `fast-uri <= 3.1.1` tenía dos CVEs: path traversal via percent-encoded dot segments (GHSA-q3j6-qgpj-74h6) y host confusion via percent-encoded authority delimiters (GHSA-v39h-62p7-jpjc). El upgrade a Fastify 5 no era seguro ahora: habría requerido actualizar 6 plugins a versiones major nuevas (@fastify/cookie 9→11, @fastify/cors 8→11, @fastify/helmet 11→13, @fastify/rate-limit 9→10, @fastify/swagger 8→9, @fastify/swagger-ui 4→5) con cambios de API sin cobertura de tests. | Aplicado `"overrides": { "fast-uri": "^3.1.2" }` en `backend/package.json`. npm install instala `fast-uri@3.1.2` en toda la cadena de dependencias. `fast-uri` ya no aparece en `npm audit`. 223/223 tests. Fastify 4 se mantiene estable. Nota: quedan 6 vulnerabilidades en @azure/identity/mssql y en fastify itself — no relacionadas con fast-uri; requieren breaking changes de mssql@12 o fastify@5 para resolverse (deuda documentada). |
| ~~ALTO-02~~ | ~~ALTO~~ | `frontend/src/components/PQR.jsx` | `loadTickets` declarada con `useCallback` (línea 71 original) nunca era invocada — el `useEffect` (línea 84 original) tenía su propia función `load` inline con lógica idéntica. Código muerto que además importaba `useCallback` sin uso real. | Eliminada la función `loadTickets` completa (12 líneas). Eliminado `useCallback` del import de React. El `useEffect` con `load` inline y `cancelled` guard sigue siendo el único punto de carga de tickets — patrón correcto per `docs/FRONTEND_GUIDE.md`. Componente renderiza sin cambios de comportamiento observable. |

---

## Bugs Resueltos — Sesión 2026-06-04 (segunda pasada)

| ID | Severidad | Archivo | Descripción | Fix |
|----|-----------|---------|-------------|-----|
| ~~MEDIO-3~~ | ~~MEDIO~~ | `backend/src/services/contactsService.js` | IDs demo `'ct-1'`, `'ct-2'`, `'ct-3'` en el array `inMemoryContacts` no eran UUID v4 — violaban la regla del proyecto. | Reemplazados por constantes estables `DEMO_CONTACT_MARIA_ID`, `DEMO_CONTACT_JUAN_ID`, `DEMO_CONTACT_ANA_ID` con valores UUID v4 hardcodeados. Estabilidad entre reinicios garantizada. Sin referencias cruzadas a los IDs viejos. 159/159 tests. |
| ~~MEDIO-4~~ | ~~MEDIO~~ | `backend/package.json` | `"name": "converso"` y `"description": "Backend for Converso application"` — nombre anterior del proyecto. | Corregido a `"name": "connex"` y `"description": "Backend for CONNEX application"`. `package.json` raíz y `frontend/package.json` ya tenían el nombre correcto. |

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
| ~~SEC-17-refresh~~ | ~~BAJA~~ | ~~`refreshTokenStore` en memoria no sobrevive reinicios ni escala horizontalmente~~ | — | **RESUELTO 2026-06-17** — refresh token store migrado a jerarquía Redis → DB → Map en memoria. `tryInitRedis()` invocada en startup. Activa con `REDIS_URL` en `.env`. |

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

- [x] **Settings → Guardar Cambios** — `PATCH /api/users/me` con `userService.js` (dual DB/memory), `userController.js`, `usersRoutes.js`; frontend con `userProfileService.js`; fallback a localStorage si backend falla. RESUELTO como parte de MEDIO-2.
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

> Plan completo y detallado con hallazgos de auditoría en la sección **"Fase 5 — Plan Maestro Estructurado"** más abajo en este archivo.
> Diseño técnico: `docs/ARCHITECTURE_MULTITENANT.md` — leer antes de codificar cualquier tarea MT.
> Tablas base YA EXISTEN: `tenants`, `tenant_members`, `tenant_invitations`, `roles`, `api_tokens`, columnas `tenantId` en todas las tablas de datos.
> Primer archivo a crear: `backend/src/middleware/resolveTenant.js` (tarea MT-01).

---

## Fase 3 — IA y Automatización — CERRADA 2026-06-04

- [x] **Integración Claude API** — `aiService.js` con prompt caching, modo demo sin API key, logInteraction para usage tracking
- [x] **Sistema RAG** — `knowledgeBaseService.js`: CRUD artículos + `searchRelevant()` para construir contexto KB antes de llamar a Claude. Búsqueda LIKE en SQL, case-insensitive en memoria.
- [x] **Workflows visuales** — `workflowsService.js`: CRUD + `evaluateWorkflows()` + cache TTL 60s. TriggerTypes: keyword/channel/all. ActionTypes: auto_reply/assign/tag. Max 20 activos por tenant.
- [x] **Análisis de sentimiento** — `sentimentAnalyzer.js`: classify via Claude API → positive/neutral/negative/urgent. Retorna neutral con confidence=0 si no hay API key.
- [x] **Pipeline IA** — `aiPipeline.js`: workflows → KB context → sentimiento → Claude reply → persist → Socket.IO emit → logInteraction
- [x] **Tablas DB** — `ai_configs`, `ai_interactions`, `workflows`, `knowledge_base` en `initDb.js`
- [x] **Frontend** — KnowledgeBase.jsx (CRUD + búsqueda debounced), Workflows.jsx (CRUD + toggle), useAiConfig.js, 3 services frontend
- [x] **Settings tab Brain** — panel config IA: habilitar/deshabilitar, system prompt, keywords escalación, límite tokens
- [x] **Inbox** — badge IA en mensajes enviados por IA, banner `conversationEscalated`
- [x] **Tests** — ai.test.js (7 tests), workflows.test.js (12 tests), knowledge_base.test.js. 159/159 total.
- [x] **Evento Socket.IO** — `conversationEscalated` emitido por `aiPipeline.js` cuando sentimiento urgente o keyword detectado

### Deuda Técnica Fase 3 (conocida — documentada)

| ID | Descripción | Impacto | Plan |
|----|-------------|---------|------|
| DT-F3-01 | Búsqueda KB es LIKE (keyword), no semántica (embeddings) | Precisión limitada en RAG | Implementar embeddings en Fase 5 con pgvector o similar |
| DT-F3-02 | `ai_configs.provider` es inmutable — solo 'claude' soportado | Sin multi-proveedor | Agregar OpenAI como opción en Fase 5 si se requiere |
| ~~DT-F3-03~~ | ~~Workflows de tipo `assign` y `tag` no ejecutan la acción — solo registran en `executedActions`~~ | **CERRADO 2026-06-07** — `executeAction` en `workflowsService.js` llama `assignmentService.autoAssignConversation` y `tagsService.addTagToConversation`. Lazy require previene dependencias circulares. 4 tests nuevos. |

---

## Fase 4 — CRM Avanzado — CERRADA 2026-06-04

- [x] **F4-4 Etiquetas y segmentación (tags)** — COMPLETADO 2026-06-04 — CRUD de tags por tenant con colores. Asociar/desasociar tags a conversaciones. Filtrar conversaciones por tag. Tablas: `tags`, `conversation_tags`. Endpoints: `GET/POST/PUT/DELETE /api/tags`, `GET/POST/DELETE /api/chat/conversations/:id/tags`, `GET /api/tags/:id/conversations`. Fallback in-memory. 13 tests.
- [x] **F4-1 Asignación automática por carga de agente (T22)** — COMPLETADO 2026-06-04 — Motor least-loaded con round-robin de desempate. Estados de agente: online/away/offline/busy. Cola de espera en overflow. Drena cola al resolver conversaciones. Tablas: `agent_capacity`, `tenant_assignment_config`. Endpoints: `GET/PUT /api/tenants/:id/assignment-config`, `GET /api/tenants/:id/agent-load`, `PUT /api/agent/status`. Integración con `chatController` y `channelBase.js`. Fallback in-memory completo. 11 tests.
- [x] **F4-2 CRM Contactos 360° (T23)** — COMPLETADO 2026-06-04 — Perfil unificado de contacto multi-canal. `findOrCreateContactByChannel` con backfill de canal legado. Tabla `contact_channels` para canales adicionales. Historial paginado de conversaciones por `primaryContactId`. Métricas calculadas (totalConversations, channelBreakdown, dominantChannel). Campos personalizados por tenant en tabla `contact_custom_field_definitions`. 13 columnas nuevas en `contacts` (lastName, jobTitle, address, country, leadScore, customerValue, sourceChannel, primaryContactId, mergedAt, mergedBy, deletedAt, ...). Soft delete. Endpoints: `GET/POST/DELETE /api/contacts/:id/channels`, `GET /api/contacts/:id/conversations`, `GET /api/contacts/:id/stats`, `GET/POST/PUT /api/tenants/:id/contact-fields`. Fallback in-memory. 11 tests.
- [x] **F4-3 PQR colombiano automatizado** — COMPLETADO 2026-06-04 — Registro de Peticiones, Quejas y Reclamos con radicado único `PQR-{YYYY}-{tenant[:4]}-{seq:05d}`. SLA por tipo: petición 30 días hábiles, queja 15, reclamo 10. Estados: recibido→en_proceso→resuelto→cerrado. Endpoint público de consulta por radicado (sin auth). Tabla: `pqr_tickets`. Endpoints: `POST /api/pqr`, `GET /api/pqr`, `GET /api/pqr/:radicado` (público), `PATCH /api/pqr/:id/status`. Cálculo SLA omite fines de semana. Fallback in-memory. 18 tests.
- [x] **Exportación de datos — CSV (T17)** — COMPLETADO 2026-06-02 — `GET /api/chat/conversations/export` con auth JWT, query params opcionales `from/to/channel/status`, BOM UTF-8 para Excel, filename `conversaciones-YYYY-MM-DD.csv`, campos: id, channel, status, participantName, participantId, assignedAgentName, messageCount, createdAt, updatedAt, lastMessage. Fallback in-memory funcional.

---

## Bugs Resueltos — Sesión 2026-06-04 (tercera pasada)

| ID | Severidad | Componente | Descripción | Fix |
|----|-----------|-----------|-------------|-----|
| ~~MEDIO-1~~ | ~~MEDIO~~ | `whatsappController.js`, `telegramController.js`, `messageQueue.js` | `runPipeline` se invocaba sin `tenantId` explícito — el pipeline usaba el default `'default'` hardcodeado en lugar del tenant real de la conversación. Preparación para aislamiento Fase 5. | `jobFn` en ambos controllers extrae `result.conversation.tenantId \|\| 'default'` y lo pasa a `runPipeline`. `dispatchJobData` en `messageQueue.js` llama `runAiPipelineForResult(result)` con el mismo patrón en el path BullMQ. |
| ~~MEDIO-2~~ | ~~MEDIO~~ | `Settings.jsx`, sin endpoint de usuario | Settings → General guardaba solo en `localStorage` sin persistir en el servidor. | **Backend:** `userService.js` (patrón dual DB/memory), `userController.js`, `usersRoutes.js`, registrada en `index.js` como `PATCH /api/users/me` con `auth` middleware. **Frontend:** `userProfileService.js`, `handleGeneralSave` en `Settings.jsx` llama al endpoint real; si falla, persiste en `localStorage` como fallback con mensaje de error al usuario. 5 tests en `users.test.js`. |

---

## Auditoría Mesa de Trabajo — 2026-06-04

> Auditoría multi-agente ejecutada. Hallazgos consolidados a continuación. Plan Maestro Fase 5 en la sección siguiente.

### Resumen de hallazgos por dominio

#### Backend (backend--dev--connex)

**Estado general: BUENO.** El patrón routes → controllers → services → db se cumple consistentemente en todas las fases. El fallback in-memory existe y es funcional en todos los services.

**Hallazgos críticos:**

1. `backend/src/middleware/resolveTenant.js` NO EXISTE. Es el archivo más importante de MT-01 y todavía no se ha creado. Confirmado con búsqueda glob — cero resultados.

2. `signAccessToken()` en `authController.js` (línea 63–68) NO incluye `tenantId` ni `tenantRole` en el payload JWT. Esto bloquea MT-02 directamente. El payload actual es `{ sub, email, role }`.

3. `buildPublicUser()` en `authController.js` (línea 77–82) NO incluye `tenantId` ni `tenantRole`. El frontend no puede leer el tenant activo desde el objeto usuario.

4. `socket.tenantId` NO se inyecta en `index.js`. El handler `authenticateSocketConnection` solo inyecta `userId`, `userEmail`, `userRole`. `socket.tenantId` es `undefined` en todos los handlers de Socket.IO — bloquea MT-05.

5. Patrón `resolveTenantId` duplicado en 7 controllers distintos (`aiController.js`, `knowledgeBaseController.js`, `workflowsController.js`, `tagsController.js`, `crmContactsController.js`, `pqrController.js`, `assignmentController.js`). Todos hacen `request.user?.tenantId || DEFAULT_TENANT_ID`. Deuda DRY para MT-04 cuando se implemente `resolveTenant` como middleware.

6. `chatService.js`, `contactsService.js`, `reportsService.js`, `channelBase.js` todavía usan `tenantId: 'default'` hardcodeado internamente — confirmado por búsqueda. Estos son los targets exactos de MT-03.

7. `whatsappService.js` y `telegramService.js` usan `DEFAULT_CHANNEL_ID = 'default'` y operan como singleton. Para multi-tenant deben admitir múltiples registros por tenant. MT-03 y MT-04 los deben refactorizar.

**Sin problemas activos:** todos los services tienen fallback in-memory, todos los IDs usan `uuidv4()`, no hay `console.log` de debug en código de aplicación (seed.js y testConnection.js son excepciones correctas).

#### Base de datos (db--admin--connex)

**Estado general: EXCELENTE.** `initDb.js` crea las 30+ tablas y migraciones de Fases 1–4 de forma idempotente y en orden correcto. Todas las tablas requeridas existen.

**Hallazgos:**

1. Índices de la arquitectura multi-tenant del documento `ARCHITECTURE_MULTITENANT.md` sección 3.2 NO están en `initDb.js`. Faltan: `IX_WhatsappChannels_Tenant`, `IX_TelegramChannels_Tenant`, `IX_Contacts_Tenant`, `IX_TenantMembers_User`. Tarea MT-01 los debe agregar.

2. ~~Columnas de límites del tenant (`maxMessagesPerMonth`, `maxKnowledgeBaseItems`, `currentMonthMessages`, `billingCycleResetAt`) no están en `initDb.js`.~~ **RESUELTO 2026-06-14** — `migrateTenantLimits()` ya las agrega idempotentemente. Tabla `billing_events` también creada (BILLING-01). Middleware `checkUsageLimits` y endpoint `GET /api/tenants/:id/usage` implementados (BILLING-02).

3. `api_tokens` tabla YA EXISTE en `initDb.js` con el nombre correcto — nota en `PENDING.md` que decía "pendiente (renombrado a api_tokens — ya creado)" es correcta y el item puede marcarse como completo.

4. `tenant_invitations` YA EXISTE en `initDb.js` creada en la función `createTenantInvitationsTable`. Lista para usar en MT-06.

5. `roles` tabla YA EXISTE creada en `createRolesTable`. Lista para Bloque 2 de Roles.

6. No hay migrations versionadas — deuda documentada. Para Fase 5 se recomienda evaluar `migrationRunner.js` (ya existe en `backend/src/db/`) para llevar un registro de migraciones aplicadas.

#### Seguridad (seguridad--connex)

**Estado general: BUENO para MVP, necesita preparación para multi-tenant.**

**Hallazgos:**

1. `joinConversation` en `index.js` NO verifica `tenantId` — un usuario autenticado de Tenant A puede unirse a rooms de Tenant B si conoce el `conversationId`. Esto es aceptable ahora porque todos los datos son del mismo tenant `'default'`, pero es un bloqueante de seguridad para MT-05.

2. `refreshTokenStore` en memoria es una deuda conocida documentada (SEC-17-refresh). Para Fase 5 con múltiples instancias de servidor, debe migrarse a Redis o tabla DB. Sin esto no escala horizontalmente.

3. `api_tokens` tabla tiene `tokenHash` con bcrypt — correcto. Falta el middleware de autenticación por API token para Bloque 3. El middleware debe verificar el hash, actualizar `lastUsedAt` y extraer el `tenantId` del token.

4. `MULTI_TENANT_STRICT` variable de entorno no está en `.env.example`. Debe agregarse en MT-01.

5. `SameSite=Lax` en cookies de desarrollo es correcto para cross-port. `SameSite=Strict` en producción es correcto. Sin cambios necesarios.

6. Superadmin protection (sección 2.5 de ARCHITECTURE_MULTITENANT.md): no hay middleware que bloquee a `role='admin'` de la tabla `users` para acceder a datos de tenants. Esto debe implementarse en MT-04 dentro del middleware `resolveTenant` o como un check adicional en el controller de datos.

#### Frontend (frontend--dev--connex)

**Estado general: COMPLETO para Fases 1–4. Sin componentes de Fase 5.**

**Hallazgos:**

1. Cero componentes de Fase 5 existen: no hay `TenantSwitcher`, no hay panel de gestión de miembros, no hay panel de API tokens, no hay dashboard de analytics avanzado, no hay panel de roles/permisos.

2. `authService.js` NO tiene función `switchTenant()`. El frontend no puede cambiar de tenant sin logout. Bloquea MT-07.

3. `socketService.js` ya usa `withCredentials: true` — confirmado en el archivo. Correcto para MT-05.

4. `App.jsx` no lee `tenantId` del objeto usuario. El estado `activeTenant` no existe. Necesario para MT-05 y MT-07.

5. No hay `channelsService.js` para el nuevo endpoint `GET /api/tenants/:id/members` ni para el endpoint `POST /api/auth/switch-tenant`. Necesarios para MT-06/MT-07.

6. `Settings.jsx` no tiene sección de gestión de miembros del workspace ni de API tokens. Ambas son pantallas de Fase 5.

7. `Dashboard.jsx` no tiene acceso a pantallas de analytics avanzado ni a un panel de roles.

8. Componentes de Fase 4 (tags en Inbox, estado de agente, PQR panel) no existen en el frontend — la API backend de Fase 4 está completa pero sin UI conectada. Esta es deuda de UX que puede abordarse en paralelo con Fase 5.

#### QA / Tests (qa--tester--connex)

**Estado general: 159/159 tests pasan. Cobertura buena para Fases 1–4. Gaps identificados.**

**Hallazgos:**

1. No existe `backend/test/multitenant.test.js`. Es la tarea MT-08 y es requisito para activar `MULTI_TENANT_STRICT=true`.

2. No existe `backend/test/integration.test.js` como suite de integración end-to-end (existe el archivo pero puede estar vacío o con pocos casos — verificar).

3. Cobertura de Fase 4 frontend: cero tests de frontend para los 53 endpoints nuevos de Fase 4 (tags, PQR, CRM 360°, asignación automática). El backend tiene tests pero la integración frontend-backend no está cubierta.

4. Los tests de `phase4_assignment.test.js`, `phase4_crm.test.js`, `phase4_pqr.test.js`, `phase4_tags.test.js` son tests de service layer — correcto. Para MT-08 se necesitan tests que simulen dos tenants distintos.

5. No hay tests para `tenantMembersService.js` — el service que gestiona membresías es crítico para multi-tenant y no tiene cobertura.

#### Data Engineering / Colas (data--engineer--connex)

**Estado general: ADECUADO para carga actual.**

**Hallazgos:**

1. La cola in-process (`webhookQueue.js`) sigue siendo adecuada. 159 tests pasan sin Redis. El umbral de evaluación BullMQ (500 msg/min sostenido) no se ha alcanzado.

2. `aiPipeline.js` procesa síncronamente dentro del job de la cola — si Claude API tarda >10s aumenta la latencia de todos los mensajes en cola. En Fase 5 con alto volumen, el pipeline IA debería tener su propia cola separada con timeout configurable.

3. `sentimentAnalyzer.js` hace una llamada extra a Claude por cada mensaje cuando `escalationEnabled=true`. Con muchos tenants activos esto puede aumentar costos. Considerar batching o cache de sentimiento por mensaje.

4. El campo `embedding` en `knowledge_base` existe como `NVARCHAR(MAX)` para JSON de floats — correcto para implementar embeddings en Fase 5 sin migración adicional.

#### UX/UI (ux-ui--designer--connex)

**Estado general: UI de Fases 1–4 completa y consistente. Fase 5 sin pantallas.**

**Hallazgos — pantallas faltantes para Fase 5:**

1. `TenantSwitcher` — componente en `Header.jsx` para cambiar de tenant. Dropdown visible solo si el usuario tiene múltiples membresías. Muestra nombre del tenant activo y lista de otros tenants.

2. Panel de gestión de miembros — dentro de `Settings.jsx` o como pantalla nueva. Lista de miembros activos, botón invitar (genera token de invitación), botón remover, badge de rol. Tablas `tenant_members` y `tenant_invitations` ya existen.

3. Panel de API tokens — dentro de `Settings.jsx`. Crear token (muestra el raw token UNA sola vez), listar tokens activos (sin mostrar el hash), revocar. Tabla `api_tokens` ya existe.

4. Dashboard de analytics avanzado — extensión de `Reports.jsx` o pantalla nueva. Tiempo de respuesta promedio por agente, SLA cumplimiento, volumen por canal por período, comparativa de períodos.

5. Panel de roles y permisos — dentro de `Settings.jsx`. Visualizar los 4 roles (owner/admin/agent/viewer) con sus capacidades. En Fase 5 avanzado: editor de permisos granulares por rol custom.

6. Pantallas de Fase 4 sin UI: tags en Inbox (chips de color), estado del agente en Header (badge online/away/offline), PQR panel (lista + detalle de tickets), selector de modo de asignación en Settings.

#### Code Review (code--reviewer--connex)

**Estado general: Código de Fase 4 sigue los patrones. Deuda DRY identificada.**

**Hallazgos:**

1. El helper `resolveTenantId` está duplicado en 7 controllers. Debe extraerse a `backend/src/utils/tenantHelper.js` (o similar) en MT-04 cuando se implemente el middleware. Mientras tanto es deuda baja.

2. Funciones en `assignmentService.js` y `crmContactsService.js` superan 30 líneas en varios casos — verificar antes de MT-03 cuando se modifiquen esos archivos.

3. `DEFAULT_TENANT_ID = 'default'` duplicado en 6 service files. En MT-03 se elimina al parametrizar `tenantId`.

4. `seed.js` tiene `console.log` — correcto para un script de seed (no es código de aplicación).

#### DevOps (devops--connex)

**Estado general: Sin CI/CD. Docker no configurado. Setup local documentado.**

**Hallazgos:**

1. No hay `.github/workflows/` en el proyecto. CI/CD es deuda documentada (I-02).

2. No hay `Dockerfile` ni `docker-compose.yml`. Para Fase 5 SaaS se necesita dockerizar el backend al menos.

3. `.env.example` no tiene `MULTI_TENANT_STRICT` — debe agregarse en MT-01.

4. No hay scripts de deploy ni de rollback. Para Fase 5 con múltiples tenants, un rollback defectuoso puede afectar a todos.

5. `migrationRunner.js` existe en `backend/src/db/` — el mecanismo está disponible. Solo falta el proceso de CI/CD que lo ejecute automáticamente en deploy.

#### Tech Writer (tech--writer--connex)

**Estado general: Documentación actualizada hasta Fase 4. Gaps para Fase 5.**

**Hallazgos:**

1. `ARCHITECTURE.md` dice `Status: Fase 2 CERRADA — Fase 3 pendiente` en la cabecera (versión 2.4, línea 7). Está desactualizado — Fases 3 y 4 están cerradas.

2. `API_REFERENCE.md` — no incluye los endpoints de Fase 4 (tags, PQR, CRM 360°, asignación). Necesita actualización con ~25 endpoints nuevos.

3. `DATABASE.md` — no incluye tablas de Fase 4 creadas: `agent_capacity`, `tenant_assignment_config`, `contact_channels`, `contact_custom_field_definitions`, `tags`, `conversation_tags`, `pqr_tickets`.

4. `AGENTS_QUICK_REF.md` está correctamente actualizado a Fase 4. Solo necesita actualización menor cuando Fase 5 esté completa (MT-10).

5. `SECURITY.md` versión 1.5 no incluye la sección de seguridad multi-tenant para Fase 5 (cross-tenant isolation, API token auth middleware). Debe actualizarse antes o durante MT-04.

6. `PENDING.md` (este archivo) — la sección de Fase 5 ahora está completamente planificada en el Plan Maestro a continuación.

---

## Fase 5 — Plan Maestro Estructurado

> LEER ANTES DE CODIFICAR: `docs/ARCHITECTURE_MULTITENANT.md` (diseño aprobado v2.0).
> Tablas base YA EXISTEN: `tenants`, `tenant_members`, `tenant_invitations`, `roles`, `api_tokens`, columnas `tenantId` en todas las tablas de datos.
> Estado inicial: 159/159 tests. Sin bugs activos. `resolveTenant.js` NO existe todavía.

### Restricciones no negociables

- Un request autenticado NUNCA puede acceder a datos de un tenant al que el usuario no pertenece
- Toda tabla nueva de Fase 5 requiere `tenantId NOT NULL`
- El superadmin de plataforma (role='admin' en tabla users) NO puede leer conversaciones, mensajes ni contactos de ningún tenant
- El fallback in-memory siempre filtra por `tenantId`
- Todo cambio en services que parametrice `tenantId` debe actualizar también el bloque fallback
- Cada tarea MT termina con `npm test` pasando todos los tests existentes

---

### Bloque 1 — Multi-tenant core (MT-01..MT-10) — SECUENCIAL

> Este bloque es la columna vertebral de Fase 5. Las tareas deben ejecutarse en orden estricto.
> Prerequisito de lectura para TODAS las tareas de este bloque: `docs/ARCHITECTURE_MULTITENANT.md`.

---

#### MT-01 — Migraciones DB + middleware resolveTenant

**Agente:** `db--admin--connex` (migraciones) + `backend--dev--connex` (middleware)
**Prerequisito:** Ninguno. Primera tarea ejecutable.
**Sesión independiente:** SI.

**Archivos a crear:**
- `backend/src/middleware/resolveTenant.js` (archivo nuevo)

**Archivos a modificar:**
- `backend/src/db/initDb.js` — agregar función `migrateTenantPhase5Indexes()` con los 4 índices faltantes y función `migrateTenantLimits()` con las 4 columnas nuevas en `tenants`. Llamar ambas en `initDb()`.
- `backend/.env.example` — agregar línea `MULTI_TENANT_STRICT=false`

**Contenido de `resolveTenant.js`:** seguir el pseudocódigo exacto de `docs/ARCHITECTURE_MULTITENANT.md` sección 5.2. Flag `MULTI_TENANT_STRICT` desde env (default false). En modo no-estricto: acepta `tenantId='default'` sin consultar DB. En modo estricto: verifica en `tenant_members`.

**Migraciones a agregar en `initDb.js`:**
```
migrateTenantPhase5Indexes():
  IF NOT EXISTS IX_WhatsappChannels_Tenant → CREATE INDEX ON whatsapp_channels(tenantId)
  IF NOT EXISTS IX_TelegramChannels_Tenant → CREATE INDEX ON telegram_channels(tenantId)
  IF NOT EXISTS IX_Contacts_Tenant         → CREATE INDEX ON contacts(tenantId, status, createdAt)
  IF NOT EXISTS IX_TenantMembers_User      → CREATE INDEX ON tenant_members(userId, isActive)

migrateTenantLimits():
  IF NOT EXISTS maxMessagesPerMonth        → ALTER TABLE tenants ADD maxMessagesPerMonth INT DEFAULT 10000
  IF NOT EXISTS maxKnowledgeBaseItems      → ALTER TABLE tenants ADD maxKnowledgeBaseItems INT DEFAULT 100
  IF NOT EXISTS currentMonthMessages       → ALTER TABLE tenants ADD currentMonthMessages INT DEFAULT 0
  IF NOT EXISTS billingCycleResetAt        → ALTER TABLE tenants ADD billingCycleResetAt DATETIME2 NULL
```

**Criterio de éxito:**
- `npm run db:init` termina sin errores
- `require('./middleware/resolveTenant')` importa sin error en Node REPL
- `MULTI_TENANT_STRICT=false` en `.env.example`
- `npm test` pasa todos los tests existentes (159+)

**Verificación curl:**
```
node -e "const r = require('./backend/src/middleware/resolveTenant'); console.log(typeof r)"
# debe imprimir: function
```

---

#### MT-02 — authController: tenantId en JWT + endpoint switch-tenant

**Agente:** `backend--dev--connex`
**Prerequisito:** MT-01 completado.
**Sesión independiente:** SI (no modifica rutas, solo controller y service).

**Archivos a modificar:**
- `backend/src/controllers/authController.js`
- `backend/src/routes/authRoutes.js`
- `backend/src/db/seed.js`

**Cambios en `authController.js`:**
1. `signAccessToken(user, membership)` — agregar `tenantId` y `tenantRole` al payload JWT. Ver sección 3.1 de ARCHITECTURE_MULTITENANT.md para el payload exacto.
2. `buildPublicUser(user, membership)` — agregar `tenantId` y `tenantRole` al objeto retornado.
3. `login()` — consultar `tenant_members` para el usuario. Si no tiene membresías → 403. Si tiene una → usarla. Si tiene varias → usar la primera (frontend pedirá switch-tenant después). Agregar arrays `inMemoryTenants` e `inMemoryMemberships` para fallback.
4. `register()` — crear tenant + membresía `owner` de forma atómica tras registrar el usuario. Ver Brecha 2 de ARCHITECTURE_MULTITENANT.md para generación de slug y manejo de colisiones.
5. `refresh()` — incluir `tenantId`, `tenantRole` en el nuevo access token. Ver Riesgo 2 de ARCHITECTURE_MULTITENANT.md.
6. `switchTenant()` — función nueva. Verificar membresía del nuevo tenantId. Llamar `setAuthCookies()`. Body: `{ tenantId, tenantRole }`.
7. `issueSessionForUser()` — recibir `membership` como parámetro adicional.

**Cambios en `authRoutes.js`:**
- Registrar `POST /switch-tenant` con `preHandler: auth` llamando `authController.switchTenant`.

**Cambios en `seed.js`:**
- Agregar función `seedTenantMemberships(pool, userIds)` que inserta membresías en `tenant_members` para los 7 usuarios del seed en el tenant `'default'`. Mapeo: `admin → owner`, `subadmin → admin`, `tester → agent`, `user → agent`. Idempotente.

**Criterio de éxito:**
- `curl -c cookies.txt -X POST localhost:4000/api/auth/login -d '{"email":"admin@connex.app","password":"..."}' -H "Content-Type: application/json"` — response body incluye `user.tenantId`
- `curl -b cookies.txt -X POST localhost:4000/api/auth/switch-tenant -d '{"tenantId":"default"}'` — response incluye `{ tenantId, tenantRole }`
- `npm test` pasa todos los tests existentes

---

#### ~~MT-03 — Services: tenantId como parámetro real~~ — COMPLETADO 2026-06-09

**Resultado:** Todos los services core ya tenían tenantId parametrizado desde sesiones anteriores (chatService, contactsService, reportsService, channelBase). Los gaps reales encontrados y corregidos:
- `whatsappService.processIncomingWebhook(body, tenantId)` — tenantId añadido; pasado a `findOrCreateConversationByParticipant` y `chatService.addMessage`
- `telegramService.processIncomingWebhook(body, tenantId)` — mismo fix
- `whatsappController.receiveWebhook` — extrae `webhookTenantId = config.tenantId || DEFAULT_TENANT_ID` y lo pasa a `processIncomingWebhook`
- `whatsappController.sendReply` — pasa `replyTenantId = request.tenantId || request.user?.tenantId || DEFAULT_TENANT_ID` a `chatService.addMessage`
- `telegramController.receiveWebhook` y `sendReply` — mismo patrón
- `DEFAULT_TENANT_ID` importado desde `constants.js` en ambos controllers de canal

**Invariante verificada:** Ninguna función de fallback in-memory devuelve datos sin filtrar por `tenantId`.
**Tests:** 225/225 — 0 fallos.

---

#### MT-04 — Controllers, Routes y webhooks: activar resolveTenant

**Agente:** `backend--dev--connex`
**Prerequisito:** MT-03 completado.
**Sesión independiente:** SI. IMPORTANTE: primer commit de esta tarea debe ser actualizar `buildApp.js`.

**Orden de commits dentro de esta tarea (crítico):**
1. Primero: actualizar `backend/test/helpers/buildApp.js` — incluir `tenantId: 'default'` y `tenantRole: 'owner'` en el JWT que genera para tests. Sin esto, al agregar `resolveTenant` a las rutas todos los tests fallan con 400.
2. Segundo: aplicar `[auth, resolveTenant]` a las rutas.

**Archivos a modificar:**
- `backend/test/helpers/buildApp.js` — agregar `tenantId: 'default'` al payload JWT de test (PRIMER CAMBIO)
- `backend/src/routes/chatRoutes.js` — cambiar `preHandler: auth` a `preHandler: [auth, resolveTenant]`
- `backend/src/routes/contactsRoutes.js` — mismo cambio
- `backend/src/routes/reportsRoutes.js` — mismo cambio
- `backend/src/routes/notificationsRoutes.js` — mismo cambio
- `backend/src/routes/channelsRoutes.js` — mismo cambio
- `backend/src/routes/aiRoutes.js` — mismo cambio
- `backend/src/routes/knowledgeBaseRoutes.js` — mismo cambio
- `backend/src/routes/workflowsRoutes.js` — mismo cambio
- `backend/src/routes/tagsRoutes.js` — mismo cambio
- `backend/src/routes/assignmentRoutes.js` — mismo cambio
- `backend/src/routes/crmContactsRoutes.js` — mismo cambio
- `backend/src/routes/pqrRoutes.js` — mismo cambio
- `backend/src/controllers/chatController.js` — cambiar `request.user?.tenantId || 'default'` a `request.tenantId` (del middleware)
- `backend/src/controllers/contactsController.js` — mismo cambio
- `backend/src/controllers/reportsController.js` — mismo cambio
- `backend/src/controllers/whatsappController.js` — resolver tenantId desde `phoneNumberId` en webhook público. Agregar `whatsappService.getChannelByPhoneNumberId(phoneNumberId)` (función nueva en whatsappService).
- `backend/src/controllers/telegramController.js` — resolver tenantId desde `secretToken` en webhook público. Agregar `telegramService.getChannelBySecretToken(secretToken)` (función nueva en telegramService).
- Los 7 controllers con `resolveTenantId` helper duplicado pueden eliminarlo y usar `request.tenantId` directamente tras aplicar el middleware a sus rutas.

**Criterio de éxito:**
- `curl GET /api/chat/conversations` sin cookie JWT válida → 401
- `curl GET /api/chat/conversations` con JWT sin `tenantId` → 400 "Tenant no seleccionado"
- `curl GET /api/chat/conversations` con JWT válido incluyendo `tenantId: 'default'` → 200 solo con conversaciones de ese tenant
- `npm test` pasa todos los tests existentes (incluyendo `buildApp.js` actualizado)

---

#### MT-05 — Socket.IO multi-tenant + Frontend base

**Agente:** `backend--dev--connex` + `frontend--dev--connex`
**Prerequisito:** MT-04 completado.
**Sesión independiente:** SI (backend y frontend pueden ir en el mismo commit o en commits separados).

**Archivos a modificar (backend):**
- `backend/src/index.js`:
  - `authenticateSocketConnection` — agregar extracción de `tenantId` del JWT decodificado: `socket.tenantId = decoded.tenantId`.
  - Handler `joinConversation` — verificar `socket.tenantId === tenantId` solicitado. Room naming: `tenant:${tenantId}:conversation:${conversationId}`. Ver sección 8.2 de ARCHITECTURE_MULTITENANT.md.
  - `handleSendMessage` — usar room con prefijo tenant.

**Archivos a modificar (frontend):**
- `frontend/src/services/authService.js` — agregar función `switchTenant(tenantId)`. Ver sección 11.1 y Amendment 1 Brecha 1a de ARCHITECTURE_MULTITENANT.md para el patrón exacto con cookies HttpOnly.
- `frontend/src/services/socketService.js` — `joinConversation` debe incluir `tenantId` en el payload: `socket.emit('joinConversation', { conversationId, tenantId })`. Leer `tenantId` de `authService.getUser().tenantId`.
- `frontend/src/App.jsx` — leer `tenantId` y `tenantRole` de `authService.getUser()` al montar. Manejar el caso en que `tenantId` sea null (usuario sin tenant → redirigir a pantalla de selección o mostrar error).

**Criterio de éxito:**
- Un socket conectado con JWT de Tenant A no puede hacer join a rooms de Tenant B (recibe `error` event)
- Los mensajes de Tenant A no aparecen en Tenant B
- `socket.tenantId` está definido en todos los event handlers
- `authService.switchTenant('default')` devuelve `{ tenantId, tenantRole }` sin error
- `npm test` pasa todos los tests existentes

---

#### MT-06 — CRUD de gestión de miembros del tenant

**Agente:** `backend--dev--connex`
**Prerequisito:** MT-05 completado.
**Sesión independiente:** SI.

**Archivos a crear:**
- `backend/src/controllers/tenantMembersController.js`
- `backend/src/routes/tenantMembersRoutes.js`

**Archivos a modificar:**
- `backend/src/services/tenantMembersService.js` — extender con funciones CRUD completas: `listMembers(tenantId)`, `inviteMember(tenantId, email, role, invitedBy)`, `removeMember(tenantId, memberId)`, `updateMemberRole(tenantId, memberId, role)`, `acceptInvitation(token, userId)`.
- `backend/src/index.js` — registrar `tenantMembersRoutes` con prefix `/api/tenants`.

**Endpoints a implementar:**
```
GET  /api/tenants/:id/members           JWT + resolveTenant — lista miembros activos
POST /api/tenants/:id/members/invite    JWT + resolveTenant — crea tenant_invitations registro
DELETE /api/tenants/:id/members/:membId JWT + resolveTenant — removedAt = now
PUT  /api/tenants/:id/members/:membId  JWT + resolveTenant — actualizar rol
POST /api/auth/accept-invitation        Público (bearer token de invitación) — acepta invitación
```

**Criterio de éxito:**
- `POST /api/tenants/default/members/invite` con `{ email, role }` → 200 con `{ invitationId, expiresAt }`
- `DELETE /api/tenants/default/members/:id` → 200. Segundo `GET /api/tenants/default/members` no incluye al miembro removido
- `npm test` pasa todos los tests existentes

---

#### MT-07 — UI TenantSwitcher + UI Gestión de miembros

**Agente:** `ux-ui--designer--connex` (diseño) + `frontend--dev--connex` (implementación)
**Prerequisito:** MT-05 completado (frontend base). MT-06 completado (endpoints disponibles).
**Sesión independiente:** SI. El diseñador define primero, el developer implementa.

**Archivos a crear:**
- `frontend/src/components/TenantSwitcher.jsx` — dropdown en Header mostrando tenant activo. Lista otros tenants. Al seleccionar llama `authService.switchTenant(tenantId)` y recarga el estado de la app (conversaciones, contactos).
- `frontend/src/services/tenantMembersService.js` — service frontend para los endpoints de MT-06.

**Archivos a modificar:**
- `frontend/src/components/Header.jsx` — integrar `TenantSwitcher` (visible solo si usuario tiene 2+ membresías).
- `frontend/src/components/Settings.jsx` — agregar tab o sección "Equipo" con lista de miembros, botón invitar, botón remover, badge de rol.

**Criterio de éxito:**
- Usuario con una sola membresía: `TenantSwitcher` no aparece en el Header
- Usuario con dos membresías: `TenantSwitcher` muestra dropdown con los dos tenants
- Al cambiar de tenant: URL no cambia, inbox se vacía y recarga con datos del nuevo tenant, badge de tenant activo en Header se actualiza
- Panel de equipo en Settings lista miembros con nombre, email y rol

---

#### MT-08 — Tests de integración multi-tenant

**Agente:** `qa--tester--connex`
**Prerequisito:** MT-06 completado. `MULTI_TENANT_STRICT=true` activado solo en el entorno de test de esta suite.
**Sesión independiente:** SI.

**Archivos a crear:**
- `backend/test/multitenant.test.js`
- `backend/test/tenantMembers.test.js`

**Casos de test obligatorios en `multitenant.test.js`:**
1. Login como usuario con membresía en Tenant A → JWT contiene `tenantId` correcto
2. Con JWT de Tenant A: `GET /api/chat/conversations` → solo devuelve conversaciones de Tenant A
3. Con JWT de Tenant A: `GET /api/chat/conversations` con conversaciones de Tenant B en DB → NO las devuelve
4. `POST /api/auth/switch-tenant` con tenantId al que el usuario NO pertenece → 403
5. `POST /api/auth/switch-tenant` con tenantId válido → nuevo JWT con el tenantId correcto
6. Webhook WhatsApp con payload de Tenant A → conversación creada con `tenantId = Tenant A`
7. Webhook Telegram con `secretToken` de Tenant B → conversación creada con `tenantId = Tenant B`
8. Socket.IO: join a room de Tenant A con JWT de Tenant B → recibe event `error`
9. `GET /api/contacts` como Tenant A → no devuelve contactos de Tenant B aunque existan en DB

**Activación:** en este test usar `MULTI_TENANT_STRICT=true` explícitamente (no en `.env` global hasta que MT-09 apruebe).

**Criterio de éxito:**
- `npm test` pasa todos los tests (159 anteriores + nuevos multi-tenant)
- Cero leaks de datos cross-tenant detectados en los tests

---

#### MT-09 — Code review de aislamiento cross-tenant ✅ COMPLETADO — 2026-06-13

**Agente:** `code--reviewer--connex`
**Prerequisito:** MT-08 completado con todos los tests pasando.
**Sesión independiente:** SI.

**Scope del review (auditoria de 10 services + 2 controllers):**
- chatService.js, contactsService.js, crmContactsService.js, tagsService.js,
  assignmentService.js, pqrService.js, knowledgeBaseService.js, workflowsService.js,
  reportsService.js, analyticsService.js
- chatController.js (primeras 100 líneas), contactsController.js (completo)

**Veredicto final auditoría: NO LISTO (3 bloqueantes) → CORREGIDOS → ✅ APROBADO**

**Bloqueantes encontrados y corregidos (commit 858685f — 2026-06-13):**
1. `pqrService.js` — `fetchTicketById(id)` sin `WHERE tenantId`. **Fix:** firma cambiada a `fetchTicketById(id, tenantId)`, query SQL con `AND tenantId = @tenantId`, in-memory con `&& t.tenantId === tenantId`. Callers internos `createPqrTicket` y `updateTicketStatus` actualizados.
2. `tagsService.js` — `getTagsForConversation(conversationId)` sin tenantId en SQL ni in-memory. **Fix:** firma cambiada a `getTagsForConversation(conversationId, tenantId)`, query SQL con `AND t.tenantId = @tenantId`, in-memory con `&& t.tenantId === tenantId`. Caller en `tagsController.getConversationTags` actualizado.
3. `assignmentService.js` — `onConversationResolved` SELECT sin `AND tenantId`. **Fix:** agregado `.input('tenantId', ...)` y `AND tenantId = @tenantId` al SELECT.
4. `tagsService.js` — `deleteTag` cascada sin verificar tenant. **Fix:** DELETE reemplazado por `DELETE ct FROM dbo.conversation_tags ct JOIN dbo.tags t ON ct.tagId = t.id WHERE ct.tagId = @tagId AND t.tenantId = @tenantId`.

**Advertencias pendientes (deuda técnica, no bloquean producción):**
- `assignmentService.js`: fallback memory `getAssignmentConfig` devuelve `assignmentConfigMemory[0]` como default global — comportamiento incorrecto en modo memory con múltiples tenants, no leak real.
- `analyticsService.js` + `reportsService.js`: fallbacks in-memory devuelven datos de demo genéricos sin filtrar por tenant — no hay leak de datos reales, solo semánticamente incorrecto.

**Estado:** ✅ APROBADO — listo para `MULTI_TENANT_STRICT=true`. MT-10 desbloqueado.

---

#### MT-10 — Actualización de documentación post-MT — COMPLETADO 2026-06-13

**Agente:** `tech--writer--connex`
**Prerequisito:** MT-09 completado y aprobado.
**Sesión independiente:** SI.

**Archivos actualizados:**
- `docs/ARCHITECTURE.md` — sección 11 reescrita con flujo verificado, middleware chain, aislamiento de datos, Socket.IO multi-tenant y tabla de componentes MT. Encabezado actualizado a "Fase 5 OPERATIVA". Executive Overview actualizado.
- `docs/AGENTS_QUICK_REF.md` — estado del proyecto actualizado a "Fase 5 OPERATIVA". Bloques 1 y 2 marcados COMPLETO. MT-09/10/R-03 marcados completos. Bugs activos de FIX-MT09-1/2 registrados como resueltos.
- `docs/PENDING.md` — este archivo — correcciones MT-09 registradas, estado de Fase 5 actualizado, deuda DT-MT-09-WH documentada.

**Criterio de éxito:** CUMPLIDO
- Todos los documentos reflejan el estado real del código
- Un agente nuevo puede operar la arquitectura multi-tenant leyendo solo los docs

---

### Bloque 2 — Roles y permisos granulares

**Prerequisito de bloque:** MT-06 completado (tenant_members CRUD disponible).
**Orden de ejecución:** Puede ejecutarse en paralelo con Bloques 3, 4 y 6 una vez MT-06 esté completo.

#### ~~R-01~~ — ~~Definir permisos por rol en `tenant_members`~~ — COMPLETADO 2026-06-04

**Agente:** `product-owner--architect-superior--connex`
**Archivos creados:** `docs/ROLES_AND_PERMISSIONS.md` — matriz completa de permisos (endpoint × rol) para los 4 roles (owner/admin/agent/viewer). Cubre 14 grupos de endpoints. Incluye reglas de negocio, resumen visual y criterios de aceptación para R-02 y R-03.

#### ~~R-02~~ — ~~Middleware de verificación de rol~~ — COMPLETADO 2026-06-04

**Agente:** `backend--dev--connex`
**Archivos creados:**
- `backend/src/middleware/requireRole.js` — factory `requireRole(allowedRoles)` → Fastify preHandler. Lee `request.tenantRole`. Retorna 403 si rol no está en lista o si `tenantRole` es undefined/null. Usa `sendError` de `utils/response.js`.
- `backend/test/roles.test.js` — 8 casos unitarios. No requieren Fastify app ni DB.
**Modificaciones:** `backend/package.json` — `roles.test.js` agregado a `npm test`.
**Resultado:** 8/8 tests roles + 172/172 total. Sin regresiones.
**IMPORTANTE:** `requireRole.js` es standalone. Las rutas existentes NO incluyen `requireRole` en `preHandler` todavía. La integración a rutas requiere MT-01 + MT-04 completados.

#### ~~R-03~~ — ~~UI de roles en Settings~~ — COMPLETADO 2026-06-13

**Agente:** `ux-ui--designer--connex` + `frontend--dev--connex`
**Prerequisito:** R-02 integrado en rutas (requiere MT-04 completado) + MT-06 completado (endpoints `/api/tenants/:id/members` disponibles) + MT-02 completado (`tenantRole` en JWT y objeto usuario frontend).
**Archivos modificados:**
- `frontend/src/components/Settings.jsx` — nuevo componente `RoleSelector`; `MemberRow` acepta props `canChangeRole` y `onRoleChange`; `TeamTab` implementa `handleRoleChange` que llama `PATCH /api/tenants/:tenantId/members/:membId/role`. El owner no puede ser degradado (dropdown deshabilitado). Actualización local del array `members` sin recarga completa.
**Criterio de éxito:** CUMPLIDO — Un usuario con `tenantRole='viewer'` no ve los controles de administración. El owner tiene el dropdown de rol deshabilitado.
**Estado:** COMPLETADO 2026-06-13

---

### Bloque 3 — API pública REST + Swagger — CERRADO 2026-06-05

**Prerequisito de bloque:** MT-08 completado (multi-tenant funcionando, datos aislados por tenant).
**Orden de ejecución:** Paralelo con Bloques 2 y 4.

#### ~~API-01~~ — ~~Middleware de autenticación por API token~~ — COMPLETADO 2026-06-05

**Archivos creados:**
- `backend/src/middleware/authApiToken.js` — extrae Bearer token del header `Authorization`, itera candidatos activos con `findAllActiveCandidates()`, verifica hash con `bcrypt.compare`, actualiza `lastUsedAt` (fire-and-forget), inyecta `request.tenantId`, `request.tenantRole` y `request.apiRateLimit` (API-04 incluido).
- `backend/src/services/apiTokensService.js` — CRUD completo (`createToken`, `listTokens`, `revokeToken`, `findAllActiveCandidates`, `updateLastUsedAt`). `createToken` devuelve rawToken UNA SOLA VEZ; solo guarda el hash bcrypt 10 rounds. Fallback in-memory completo.

#### ~~API-02~~ — ~~Endpoints CRUD de api_tokens~~ — COMPLETADO 2026-06-05

**Archivos creados:**
- `backend/src/controllers/apiTokensController.js` — `listTokens`, `createToken`, `revokeToken` con `sendSuccess`/`sendError`.
- `backend/src/routes/apiTokensRoutes.js` — `GET/POST/DELETE /api/tokens` con `preHandler: [auth, resolveTenant]`. Registrado en `index.js`.
- `backend/test/api_tokens.test.js` — 11 tests: 401 sin JWT, lista vacía, 400 sin name, 201 crea token con rawToken, lista sin tokenHash, middleware inválido 401, middleware válido inyecta tenantId, 404 ID inexistente, 200 revoca, token revocado no aparece en lista, 401 tras revocar. **219/219 tests.**

#### ~~API-03~~ — ~~Documentación Swagger/OpenAPI~~ — COMPLETADO 2026-06-05

**Archivos creados:**
- `backend/src/swagger.js` — `registerSwagger(fastify)` con `@fastify/swagger@8.x` + `@fastify/swagger-ui@4.x`. UI en `GET /api/docs`. Spec JSON en `GET /api/docs/json`. SecuritySchemes: `BearerAuth` (API token) y `CookieAuth` (JWT). Tags: tokens, conversations, messages, contacts.
- Registrado en `index.js` con `registerSwagger(fastify).catch(...)` antes de las rutas.

#### ~~API-04~~ — ~~Rate limiting diferenciado por tier~~ — COMPLETADO 2026-06-05

**Implementado dentro de `authApiToken.js`:**
- `RATE_LIMITS_BY_PLAN`: `free=100`, `starter=1000`, `pro=10000`, `enterprise=Infinity`
- `fetchSubscriptionPlan(tenantId)` consulta `tenants.subscriptionPlan`; fallback a `'free'` si DB no disponible
- `request.apiRateLimit` inyectado por el middleware para que el rate-limiter de Fastify lo use

---

### Bloque 4 — CI/CD (I-02) — COMPLETADO 2026-06-05

**Prerequisito de bloque:** Ninguno. INDEPENDIENTE — puede ejecutarse en cualquier momento.
**Orden de ejecución:** Paralelo con cualquier otro bloque.

#### ~~CI-01~~ — ~~GitHub Actions: lint + test en cada PR~~ — COMPLETADO 2026-06-05

**Agente:** `devops--connex`
**Archivos creados/modificados:**
- `.github/workflows/ci.yml` — reescrito. Trigger: solo `pull_request` a main. Concurrency group para cancelar runs anteriores del mismo PR. Matrix `node-version: [18, 20]` en job `backend-test`. Job `frontend-build` verifica `npm run build` (ESLint no configurado todavía). JWT_SECRET inyectado en el env del job de tests.
**Criterio de éxito:** Abrir un PR al repositorio → GitHub Actions ejecuta los tests automáticamente en Node 18 y 20. Un test fallido bloquea el merge.

#### ~~CI-02~~ — ~~Deploy automático a staging en merge a main~~ — COMPLETADO 2026-06-05

**Agente:** `devops--connex`
**Archivos creados:**
- `.github/workflows/deploy-staging.yml` — trigger `push: main`. Job `test` (pre-deploy con fallback en memoria). Job `build` que construye la imagen Docker `connex-backend:{sha}`. Step de deploy como placeholder documentado con instrucciones para SSH + docker-compose o registry push.
- `backend/Dockerfile` — multi-stage (builder → production). Base `node:20-alpine`. `USER node` (no root). Expone puerto 4000. `CMD ["node", "src/index.js"]`.
- `backend/.dockerignore` — excluye `node_modules`, `.env`, `test/`, `scripts/`, `data/`, `*.md`, `.git`.
- `docker-compose.yml` — backend + SQL Server 2019 Express. `env_file: ./backend/.env`. `healthcheck` en sqlserver. Volumen persistente `sqlserver-data`. `HOST: 0.0.0.0` override en backend service.
**Secrets requeridos en GitHub:** `JWT_SECRET`, `MSSQL_PASSWORD`, `ANTHROPIC_API_KEY`, `CORS_ORIGIN`.

#### ~~CI-03~~ — ~~Variables de entorno documentadas para producción~~ — COMPLETADO 2026-06-05

**Agente:** `devops--connex` + `tech--writer--connex`
**Archivos modificados:**
- `backend/.env.example` — agregadas variables: `OPENAI_API_KEY` (Bloque 6 IA-02), `STRIPE_SECRET_KEY`/`STRIPE_WEBHOOK_SECRET` (Bloque 7 futuro), `HOST=0.0.0.0` (Docker). `REDIS_URL` y `MULTI_TENANT_STRICT` ya existían — no duplicadas.
- `docs/DEVELOPMENT.md` — v1.4. Nueva sección "Deploy a producción" con: checklist de seguridad (13 ítems), tabla de variables requeridas en producción, instrucciones `docker-compose`, tabla de GitHub Secrets, instrucciones de rollback con `git revert`.
**Criterio de éxito:** Un developer nuevo puede hacer deploy a producción siguiendo solo `docs/DEVELOPMENT.md`.

---

### Bloque 5 — Analytics avanzado

**Prerequisito de bloque:** MT-03 completado (servicios filtran por tenantId correctamente).
**Orden de ejecución:** Paralelo con Bloques 3 y 6 una vez MT-03 esté completo.

#### AN-01 — Endpoints de analytics por tenant

**Agente:** `backend--dev--connex`
**Archivos a crear:** `backend/src/services/analyticsService.js`, `backend/src/controllers/analyticsController.js`, `backend/src/routes/analyticsRoutes.js`.
**Endpoints:**
```
GET /api/analytics/response-time   JWT — avg tiempo de primera respuesta por agente, por período
GET /api/analytics/sla             JWT — % conversaciones resueltas dentro del SLA, por tipo
GET /api/analytics/volume          JWT — volumen de mensajes por canal, por día/semana/mes
GET /api/analytics/agent-perf      JWT — ranking de agentes por conversaciones resueltas
```
**Criterio de éxito:** `curl GET /api/analytics/response-time?range=week` con JWT válido → JSON con datos por agente.

#### AN-02 — Dashboard de analytics en frontend

**Agente:** `ux-ui--designer--connex` + `frontend--dev--connex`
**Prerequisito:** AN-01 completado.
**Archivos a crear:** `frontend/src/components/Analytics.jsx`, `frontend/src/services/analyticsService.js`.
**Archivos a modificar:** `frontend/src/components/Sidebar.jsx` — agregar ítem de navegación para Analytics. `frontend/src/components/Dashboard.jsx` — registrar ruta `/analytics`.
**Criterio de éxito:** Pantalla de Analytics muestra gráficos de tiempo de respuesta, SLA y volumen por canal con datos reales del backend.

#### AN-03 — SLA en pqr_tickets (automático)

**Agente:** `backend--dev--connex`
**Prerequisito:** AN-01. Requiere que `pqr_tickets.slaBreached` se actualice automáticamente.
**Descripción:** Agregar job periódico (cada hora) que actualiza `slaBreached=1` en tickets donde `slaDeadline < SYSUTCDATETIME()` y `status NOT IN ('resuelto', 'cerrado')`.
**Archivos a crear:** `backend/src/jobs/slaBreachChecker.js` — función `checkSlaBreaches(tenantId)`. Se invoca con `setInterval` en `index.js` al startup.
**Criterio de éxito:** Ticket con `slaDeadline` en el pasado y `status='en_proceso'` tiene `slaBreached=1` en la próxima ejecución del job.

---

### Bloque 6 — Mejoras IA Fase 5

**Prerequisito de bloque:** Ninguno. INDEPENDIENTE de los bloques MT.
**Orden de ejecución:** Paralelo con Bloques 4 y 5.

#### IA-01 — Embeddings vectoriales para RAG semántico

**Agente:** `data--engineer--connex` + `backend--dev--connex`
**Descripción:** Reemplazar búsqueda LIKE en `knowledgeBaseService.searchRelevant()` por búsqueda semántica con embeddings. Ver DT-F3-01.
**Decisión de arquitectura:** La columna `knowledge_base.embedding` ya existe como `NVARCHAR(MAX)` (JSON de floats). El cambio es:
1. Al crear/actualizar artículo: generar embedding con `anthropic.embeddings.create()` o equivalente. Guardar como JSON en la columna.
2. En `searchRelevant(query, tenantId)`: generar embedding del query. Calcular similitud coseno en memoria contra los embeddings de los artículos activos del tenant.
**Archivos a modificar:** `backend/src/services/knowledgeBaseService.js`, `backend/src/utils/aiPipeline.js`.
**Criterio de éxito:** `POST /api/knowledge-base/search` con `{ query: "política de devoluciones" }` devuelve artículos semánticamente relacionados aunque no contengan las palabras exactas.

#### IA-02 — Multi-proveedor IA (OpenAI como alternativa)

**Agente:** `backend--dev--connex`
**Descripción:** Agregar soporte para `provider='openai'` en `ai_configs`. Ver DT-F3-02.
**Archivos a modificar:** `backend/src/services/aiService.js` — refactorizar para soportar múltiples providers. Extraer `callClaude()` y agregar `callOpenAI()` con la misma firma de retorno `{ content, tokensUsed }`.
**Variables de entorno nuevas:** `OPENAI_API_KEY` (opcional).
**Criterio de éxito:** Tenant con `ai_configs.provider='openai'` recibe respuestas generadas por OpenAI. Tenant con `provider='claude'` continúa usando Claude. Tests pasan para ambos providers.

#### ~~IA-03~~ — ~~Workflow actions: assign y tag~~ — COMPLETADO 2026-06-07

**Agente:** `backend--dev--connex`
**Descripción:** Handlers de acciones `assign` y `tag` implementados en `workflowsService.evaluateWorkflows()`.
**Cambios aplicados:**
- Función `executeAction(workflow, conversation, tenantId)` nueva en `workflowsService.js`.
- Función `executeAssignAction` — lazy require de `assignmentService`, llama `autoAssignConversation`. Retorna `assigned:<memberId>` o `assign:no-agent-available`.
- Función `executeTagAction` — lazy require de `tagsService`, parsea `actionValue.tagId`, llama `addTagToConversation`. Retorna `tagged:<tagId>`.
- Imports lazy (require dentro de la función) previenen dependencias circulares.
- `executedActions` ahora contiene `[{ type, result }]` en lugar de solo strings.
- 4 tests nuevos en `backend/test/workflows.test.js`: executeAction assign, executeAction tag con tagId, tag sin tagId, evaluateWorkflows completo.
**Resultado:** 223/223 tests. DT-F3-03 cerrado.

#### ~~IA-04~~ — ~~Evaluar BullMQ para pipeline IA de alto volumen~~ — COMPLETADO 2026-06-07

**Agente:** `data--engineer--connex`
**Deliverable:** `docs/DECISION_BULLMQ_IA.md` creado.
**Resumen:** Umbral real de saturación con IA habilitada = ~180 msg/min (vs. 500 sin IA). El código ya soporta BullMQ cuando `REDIS_URL` está definido (`messageQueue.js`). **Recomendación: stay in-process.** No se crea IA-05 — la acción requerida es operacional (definir `REDIS_URL` en staging/producción), no de desarrollo.

---

### Bloque 7 — Frontend Fase 5

**Prerequisito de bloque:** MT-05 completado (Frontend base multi-tenant). Los bloques 7 pueden ejecutarse en paralelo con sus dependencias de backend una vez que los endpoints estén disponibles.

#### ~~FE-01~~ — ~~UI Tags en Inbox~~ — COMPLETADO 2026-06-07

**Agente:** `frontend--dev--connex`
**Archivos creados:** `frontend/src/services/tagsService.js` — `getTags()`, `getConversationTags()`, `addTag()`, `removeTag()`.
**Archivos modificados:** `frontend/src/components/Inbox.jsx` — chips de color en Row 3 de la lista (hasta 2 tags); panel de detalle con chips + botón `+ Tag` + dropdown selector; `handleAddTag` / `handleRemoveTag`; `useEffect` lazy para cargar tags de la conversación seleccionada.

#### ~~FE-02~~ — ~~Estado del agente en Header~~ — COMPLETADO 2026-06-07

**Agente:** `frontend--dev--connex`
**Archivos creados:** `frontend/src/services/agentStatusService.js` — `updateStatus(status)` (llama `PUT /api/agent/status`), `getStoredStatus()` (lee localStorage).
**Archivos modificados:** `frontend/src/components/Header.jsx` — componente `AgentStatusDropdown` con badge de color (verde/amarillo/rojo), dropdown con 3 estados, click-away overlay, persistencia en localStorage `connex_agent_status`.

#### FE-03 — Panel de API tokens en Settings

**Agente:** `frontend--dev--connex`
**Prerequisito:** API-02 completado.
**Archivos a modificar:** `frontend/src/components/Settings.jsx` — nuevo tab o sección "API". Lista tokens activos. Botón "Crear token" muestra modal con nombre y expiración. Al crear, muestra el raw token UNA SOLA VEZ con instrucción clara de copiarlo.
**Criterio de éxito:** Token creado aparece en la lista. El raw token se muestra exactamente una vez en el modal. Al cerrar el modal no hay forma de recuperar el raw token.

#### FE-04 — Dashboard analytics avanzado

**Agente:** `frontend--dev--connex`
**Prerequisito:** AN-02 completado.
**Descripción:** Pantalla Analytics con gráficos de: tiempo de respuesta promedio, SLA por tipo de PQR, volumen por canal, ranking de agentes.
**Ver:** Tarea AN-02 para detalles.

#### ~~FE-05~~ — ~~Panel de PQR~~ — COMPLETADO 2026-06-07

**Agente:** `frontend--dev--connex`
**Archivos creados:** `frontend/src/components/PQR.jsx` (3 vistas: TicketList, TicketForm, TicketDetail + StatusBadge + SlaSemaphore), `frontend/src/services/pqrService.js` (`listTickets`, `createTicket`, `getTicket`, `updateStatus`).
**Archivos modificados:** `frontend/src/components/Sidebar.jsx` — ítem `pqr` con ícono `FileText`; `frontend/src/components/Dashboard.jsx` — `case 'pqr': return <PQR />`; `frontend/src/data/i18n.js` — clave `nav.pqr` en ES/EN/PT.
**Semáforo SLA:** verde (>2 días), naranja (≤2 días), rojo (slaBreached).

---

### Orden de ejecución recomendado — Fase 5

```
MT-01 (sin prereq)
  └─ MT-02 (necesita MT-01)
       └─ MT-03 (necesita MT-02)
            └─ MT-04 (necesita MT-03) ──── AN-01 puede arrancar aquí
                 └─ MT-05 (necesita MT-04)
                      ├─ MT-06 (necesita MT-05)
                      │    ├─ MT-07 (necesita MT-06)
                      │    ├─ R-01 → R-02 → R-03
                      │    └─ MT-08 (necesita MT-06)
                      │         └─ MT-09 (necesita MT-08)
                      │              └─ MT-10 (necesita MT-09)
                      └─ FE-01, FE-02, FE-05 (necesitan MT-05, APIs de F4 ya listas)

CI-01 (independiente, cualquier momento)
  └─ CI-02 (necesita CI-01)
       └─ CI-03 (necesita CI-01)

IA-01, IA-02, IA-03, IA-04 (independientes entre sí, paralelos con MT)

API-01 → API-02 → API-03, API-04 (después de MT-08)
  └─ FE-03 (necesita API-02)

AN-01 → AN-02 → AN-03 (después de MT-03)
  └─ FE-04 (necesita AN-02)
```

---

### Criterios de "done" para Fase 5 completa

| Criterio | Cómo verificar |
|----------|----------------|
| Tenant A no puede leer datos de Tenant B | `multitenant.test.js` pasa 100% |
| switch-tenant funciona sin logout | `POST /api/auth/switch-tenant` + cookies nuevas en browser |
| Socket.IO aislado por tenant | Prueba manual: 2 browsers, 2 tenants, mensajes no se mezclan |
| Invitación por email funciona end-to-end | `POST /api/tenants/:id/members/invite` + `POST /api/auth/accept-invitation` |
| API tokens autentican correctamente | `curl -H "Authorization: Bearer <token>"` en endpoints privados |
| CI/CD ejecuta tests en cada PR | Abrir PR en GitHub y verificar workflow verde |
| Analytics muestra datos reales del tenant | Dashboard con datos de 7+ días en staging |
| `npm test` pasa 200+ tests | Todos los tests de Fases 1–5 en verde |
| Documentación actualizada | Un agente nuevo puede completar MT-01 sin leer código |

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
| ~~General~~ | ~~No hay CI/CD configurado~~ | **CERRADO 2026-06-05** — CI-01/CI-02/CI-03 completados. `ci.yml` (matrix Node 18/20), `deploy-staging.yml`, `Dockerfile`, `docker-compose.yml`, `DEVELOPMENT.md` sección Deploy, `.env.example` ampliado. |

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
| ~~`api_keys`~~ | ~~5~~ | ~~id, tenantId, key (hashed), permissions, lastUsed~~ | **CREADA** como `api_tokens` — tabla existe en `initDb.js` con `tokenHash`, `lastUsedAt`, `expiresAt`, `createdBy`, `isActive`. Índice `IX_ApiTokens_Tenant`. Solo falta el middleware de autenticación (Bloque 3 API-01). |

---

## Tareas de Especificación — Estado

| Tarea | Descripción | Estado | Documento |
|-------|-------------|--------|-----------|
| T22 | Reglas de negocio: asignación automática de conversaciones por carga de agente | **IMPLEMENTADO** 2026-06-04 | `docs/BUSINESS_RULES_ASSIGNMENT.md` |
| T23 | Modelo de datos completo CRM contactos 360° | **IMPLEMENTADO** 2026-06-04 | `docs/CRM_CONTACT_MODEL.md` |

---

## PLAN DE TRABAJO PRÓXIMA ITERACIÓN

> Actualizado en Mesa de Trabajo Integral — 2026-06-09 (auditoría + docs + plan generado en paralelo).
> Estado base: **225/225 tests pasando.**
> BUG-CRITICO-RT-02 residual: bug activo ALTO — 4 instancias del formato legacy de room pendientes de corregir.
> Bloque 1 MT-core parcialmente completo. Bloques 2 (parcial), 3, 4, 5, 6 CERRADOS. Bloque 7 mayormente completo.
> Leer `docs/ARCHITECTURE_MULTITENANT.md` antes de ejecutar cualquier tarea MT.

---

### Hallazgos clave de la auditoría 2026-06-09

| Dominio | Hallazgo | Impacto | Estado |
|---------|----------|---------|--------|
| Backend | BUG-CRITICO-RT-02 RESIDUAL — 4 instancias legacy de room en `whatsappController.js:65,126`, `telegramController.js:38,120`, `chatController.js:90`, `messageQueue.js:46` | ALTO — mensajes en tiempo real no funcionan en multi-tenant | PENDIENTE — ALTA PRIORIDAD |
| Backend | `console.error` en `authController.js:600` — viola regla de calidad | BAJO — debe usar `request.log.error` | PENDIENTE |
| Backend | `initDb.js` no tiene `migrateTenantPhase5Indexes()` ni `migrateTenantLimits()` | MEDIO — necesario para Fase 5 completa | PENDIENTE |
| Backend | `GET /api/auth/tenants` CONFIRMADO EN CÓDIGO — `authRoutes.js:44` + `authController.js:594` | NINGUNO — item BE-03 cerrado | CERRADO |
| Frontend | `AcceptInvitation.jsx` CONFIRMADO EN CÓDIGO con implementación completa + ruta en App.jsx | NINGUNO — item FE-07 cerrado | CERRADO |
| Frontend | `TenantSwitcher.jsx` CONFIRMADO EN CÓDIGO con fetch dinámico y lista de tenants | NINGUNO — MT-07 cerrado | CERRADO |
| DB | 4 índices de Fase 5 y 4 columnas de billing | NINGUNO — `migrateTenantPhase5Indexes` + `migrateTenantLimits` ya en `initDb.js` (verificado 2026-06-14) | CERRADO |
| Seguridad | Todos los campos sensibles verificados — accessToken/botToken/tokenHash/passwordHash nunca en respuestas GET | NINGUNO | SEGURO |
| Tests | 225/225 pasando — ninguna regresión | NINGUNO | OK |

---

## [DB--ADMIN--CONNEX]

### Tarea DB-01: Completar migraciones DB para MT-01 (Fase 5 core)

- **Objetivo:** Agregar las 4 migraciones de índices y las 4 migraciones de columnas de billing que MT-01 planificó pero nunca se implementaron en `initDb.js`.
- **Criterios de aceptación:**
  - `initDb.js` contiene función `migrateTenantPhase5Indexes()` que crea `IX_WhatsappChannels_Tenant`, `IX_TelegramChannels_Tenant`, `IX_Contacts_Tenant`, `IX_TenantMembers_User` (todas idempotentes con IF NOT EXISTS).
  - `initDb.js` contiene función `migrateTenantLimits()` que agrega `maxMessagesPerMonth INT DEFAULT 10000`, `maxKnowledgeBaseItems INT DEFAULT 100`, `currentMonthMessages INT DEFAULT 0`, `billingCycleResetAt DATETIME2 NULL` a tabla `tenants`.
  - Ambas funciones son llamadas en el flujo principal de `initDb()`.
  - `npm test` sigue pasando 225/225.
- **Dependencias:** Ninguna — primera tarea ejecutable de Fase 5 pendiente.
- **Archivos afectados:** `backend/src/db/initDb.js`
- **Estimación:** S (Small — <2h)

### Tarea DB-02: Agregar MULTI_TENANT_STRICT al .env.example

- **Objetivo:** Documentar la variable de entorno para que nuevos developers sepan que existe.
- **Criterios de aceptación:** `backend/.env.example` contiene línea `MULTI_TENANT_STRICT=false` con comentario explicativo.
- **Dependencias:** Ninguna.
- **Archivos afectados:** `backend/.env.example`
- **Estimación:** S (Small — 5 minutos)

---

## [BACKEND--DEV--CONNEX]

### ~~Tarea BE-01: Completar MT-04 — Controllers leen request.tenantId del middleware~~

**COMPLETADO 2026-06-08** — Todos los controllers con routes `[auth, resolveTenant]` migrados a `request.tenantId`. Controllers afectados: `aiController`, `knowledgeBaseController`, `workflowsController`, `tagsController`, `pqrController`, `assignmentController`, `crmContactsController`, `contactsController`, `exportController`, `analyticsController`, `reportsController`, `chatController`. `whatsappController`/`telegramController` mantienen fallback intencional (sus routes no registran `resolveTenant`). Funciones `resolveTenantId` con `request.user?.tenantId` eliminadas en todos los controllers migrados. `npm test` 225/225.

### Tarea BE-02: Completar MT-03 — Services con tenantId parametrizado

- **Objetivo:** Parametrizar `tenantId` en `chatService.js`, `contactsService.js`, `reportsService.js` y `channelBase.js` para que todas las queries tengan `WHERE tenantId = @tenantId` y los fallbacks en memoria filtren por `tenantId`.
- **Criterios de aceptación:**
  - `chatService.fetchConversations({ tenantId, ... })` — ya tiene tenantId — verificar que TODAS las funciones del service (incluyendo `getConversationById`, `addMessage`) filtran por tenantId.
  - `contactsService.getContacts(tenantId)`, `createContact(tenantId, data)`, etc.
  - `reportsService.getStats(tenantId, range)`.
  - `channelBase.findOrCreateConversationByParticipant(participantId, displayName, channel, tenantId)`.
  - Todos los arrays de fallback in-memory filtran con `.filter(item => item.tenantId === tenantId)`.
  - `DEFAULT_TENANT_ID` puede eliminarse de estos services (el valor viene del parámetro).
  - `npm test` sigue pasando 225/225.
- **Dependencias:** BE-01 (controllers deben pasar request.tenantId antes de que los services lo reciban).
- **Archivos afectados:** `chatService.js`, `contactsService.js`, `reportsService.js`, `channelBase.js`, sus controllers correspondientes.
- **Estimación:** L (Large — >4h)

### ~~Tarea BE-03: Endpoint GET /api/auth/tenants para TenantSwitcher~~ — COMPLETADO (verificado 2026-06-09)

**COMPLETADO** — Verificado en código fuente: `authRoutes.js:44` registra `GET /tenants` con `preHandler: auth`. `authController.js:594` implementa `exports.getTenants` que llama `tenantMembersService.getUserMemberships(userId)`. No requiere implementación adicional.

### ~~Tarea BE-04: Fix BUG-CRITICO-RT-02 residual — Room naming en 4 archivos~~ — COMPLETADO (verificado 2026-06-11)

**COMPLETADO** — Verificado en código fuente el 2026-06-11. Búsqueda exhaustiva del patrón legacy `` `conversation:${id}` `` (sin prefijo tenant) devuelve 0 resultados en `backend/src/`. Los 5 archivos afectados ya usan el formato correcto `tenant:${tenantId}:conversation:${id}`:

| Archivo | Línea(s) | Room actual |
|---------|---------|------------|
| `whatsappController.js` | 65 | `` `tenant:${tenantId}:conversation:${result.conversation.id}` `` |
| `whatsappController.js` | 126 | `` `tenant:${replyTenantId}:conversation:${conversationId}` `` |
| `telegramController.js` | 38 | `` `tenant:${tenantId}:conversation:${result.conversation.id}` `` |
| `telegramController.js` | 120 | `` `tenant:${replyTenantId}:conversation:${conversationId}` `` |
| `messageQueue.js` | 47 | `` `tenant:${tenantId}:conversation:${conversation.id}` `` |
| `chatController.js` | 68 | `` `tenant:${tenantId}:conversation:${id}` `` |
| `chatController.js` | 90 | `` `tenant:${tenantId}:conversation:${conversationId}` `` |
| `aiPipeline.js` | 125, 157 | `` `tenant:${tenantId}:conversation:${conversation.id}` `` |

225/225 tests. BUG-CRITICO-RT-02 cerrado completamente.

### Tarea BE-05: Fix DT-LOG-01 — console.error en authController

- **Objetivo:** Reemplazar `console.error('getTenants error:', err)` en `authController.js:600` por el logger de Fastify para mantener consistencia y cumplir la regla de calidad.
- **Criterios de aceptación:** La línea 600 usa `request.log.error({ err }, 'getTenants error')`. Ningún otro `console.log/error/warn` en código de aplicación (seeds y scripts son excepción).
- **Dependencias:** Ninguna.
- **Archivos afectados:** `backend/src/controllers/authController.js`.
- **Estimación:** S (Small — 5 minutos)
- **Agente:** `backend--dev--connex`

---

## [FRONTEND--DEV--CONNEX]

### ~~Tarea FE-06: Completar TenantSwitcher con lista real de tenants~~ — COMPLETADO (verificado 2026-06-09)

**COMPLETADO** — Verificado en código fuente: `TenantSwitcher.jsx` implementa `useEffect` con patrón `cancelled`, llama `authService.getTenants()` que llama `GET /api/auth/tenants`. Oculto si `tenants.length < 2`. Switch funcional. MT-07 cerrado.

### ~~Tarea FE-07: Pantalla de aceptación de invitaciones~~ — COMPLETADO (verificado 2026-06-09)

**COMPLETADO** — Verificado en código fuente: `AcceptInvitation.jsx` existe con implementación completa (4 vistas: Loading, Success, Error, NotAuth). Ruta `/accept-invitation` registrada en `App.jsx:172-174`. Llama `tenantMembersService.acceptInvitation(token)`. Preserva URL de retorno en `sessionStorage`. DT-MT-06-UI cerrado.

### Tarea FE-08: UI de roles en Settings (R-03)

- **Objetivo:** Mostrar el rol de cada miembro en el panel de equipo de Settings. Solo `owner/admin` ven controles de administración. El `owner` ve el botón de invitar.
- **Criterios de aceptación:**
  - Panel "Equipo" en `Settings.jsx` muestra badge de rol por miembro (owner/admin/agent/viewer).
  - Usuario con `tenantRole='viewer'` no ve botones de invitar, remover ni cambiar rol.
  - Usuario con `tenantRole='agent'` solo ve la lista — sin controles de admin.
  - `tenantRole` se lee de `authService.getUser().tenantRole`.
- **Dependencias:** MT-02 completo (ya lo está — `tenantRole` en JWT y `buildPublicUser`).
- **Archivos afectados:** `frontend/src/components/Settings.jsx`.
- **Estimación:** S (Small — <2h)
- **Agente:** `ux-ui--designer--connex` (diseño del badge) + `frontend--dev--connex` (implementación)

---

## [QA--TESTER--CONNEX]

### Tarea QA-01: Tests para BE-01 y BE-02 (MT-03 + MT-04 completos)

- **Objetivo:** Verificar que después de BE-01 y BE-02, los datos están correctamente aislados por tenant en modo MULTI_TENANT_STRICT=false.
- **Criterios de aceptación:**
  - En `multitenant.test.js`: agregar casos que verifiquen que `GET /api/chat/conversations`, `GET /api/contacts`, `GET /api/tags` solo devuelven datos del tenant del JWT.
  - En `tenantMembers.test.js`: agregar caso que verifique que un usuario puede hacer `POST /api/auth/switch-tenant` y luego el nuevo JWT tiene el nuevo tenantId.
  - `npm test` sigue pasando todos los tests (225+).
- **Dependencias:** BE-01 y BE-02 completos.
- **Archivos afectados:** `backend/test/multitenant.test.js`, `backend/test/tenantMembers.test.js`.
- **Estimación:** M (Medium — 2-3h)
- **COMPLETADO:** 2026-06-13 — 4 tests de aislamiento cross-tenant en `describe('Cross-tenant data isolation (QA-01)')` dentro de `multitenant.test.js`. Estrategia: user-b registrado como miembro activo de tenant-b en el store in-memory, verificando aislamiento a nivel de servicio (no solo rechazo 403 en middleware). Cubre: listado de conversaciones, acceso a conversación individual (404), listado de contactos y listado de tags. Suite completa: 229/229 pass.

### Tarea QA-02: Test para BE-03 (endpoint GET /api/auth/tenants)

- **Objetivo:** Cubrir el nuevo endpoint con tests de integración.
- **Criterios de aceptación:**
  - 401 sin JWT, 200 con JWT válido devuelve array con al menos 1 tenant.
  - La estructura `{ tenants: [{ tenantId, tenantName, tenantRole }] }` es correcta.
- **Dependencias:** BE-03 completo.
- **Archivos afectados:** `backend/test/auth.test.js` (agregar casos) o nuevo `auth_tenants.test.js`.
- **Estimación:** S (Small — <2h)
- **COMPLETADO:** 2026-06-13 — 2 tests agregados al final de `auth.test.js` (ok 15 y ok 16): GET /api/auth/tenants con JWT válido → 200 con `body.tenants` como array donde cada item tiene `tenantId` y `role`; GET /api/auth/tenants sin JWT → 401. Suite auth: 16/16 pass.

---

## [CODE--REVIEWER--CONNEX]

### Tarea CR-01: Review de MT-03 + MT-04 (aislamiento de datos)

- **Objetivo:** Verificar que BE-01 y BE-02 no introducen leaks de datos cross-tenant y que el patrón es consistente en todos los archivos modificados.
- **Criterios de aceptación:**
  - Cero queries SQL sin `WHERE tenantId = @tenantId` en los services modificados.
  - Cero arrays de fallback que devuelvan datos sin filtrar por `tenantId`.
  - Cero controllers que lean `request.user?.tenantId` directamente (deben leer `request.tenantId`).
  - Todas las observaciones del review resueltas antes de marcar completo.
- **Dependencias:** BE-01, BE-02 y QA-01 completados.
- **Archivos afectados:** Los mismos de BE-01 y BE-02.
- **Estimación:** M (Medium — 2-3h)
- **COMPLETADO:** 2026-06-11 — VEREDICTO: BLOQUEADO — 12 hallazgos (9 BLOQUEANTES + 3 ADVERTENCIAS) en 4 archivos: pqrService.js, tagsService.js, assignmentService.js, crmContactsService.js. Ningún controller lee tenantId de request.body ni de request.user directamente. Ver reporte completo en historial de conversación CR-01.

---

## [TECH--WRITER--CONNEX]

### Tarea TW-01: Actualizar API_REFERENCE.md con endpoints faltantes

- **Objetivo:** Documentar endpoints implementados que no están en `docs/API_REFERENCE.md`.
- **Criterios de aceptación:**
  - `PATCH /api/tenants/:id/members/:membId/role` documentado.
  - `POST /api/tenants/invitations/accept` (la ruta real, no la que decía PENDING.md incorrectamente como `/api/auth/accept-invitation`).
  - `GET /api/auth/tenants` documentado (cuando BE-03 esté completo).
  - Nota en todos los endpoints privados: "requiere tenantId en JWT (MT-02)".
- **Dependencias:** BE-03 completo (para documentar ese endpoint). Puede hacer el resto antes.
- **Archivos afectados:** `docs/API_REFERENCE.md`.
- **Estimación:** M (Medium — 2-3h)
- **COMPLETADO:** 2026-06-11 — Documentados 3 endpoints en API_REFERENCE.md: GET /api/auth/tenants, PATCH /api/tenants/:tenantId/members/:membId/role, POST /api/tenants/invitations/accept.

### Tarea TW-02: Actualizar ARCHITECTURE.md encabezado

- **Objetivo:** El encabezado de `ARCHITECTURE.md` dice "Fase 2 CERRADA — Fase 3 pendiente". Está desactualizado.
- **Criterios de aceptación:** Encabezado actualizado a "Fases 1, 2, 3 y 4 CERRADAS — Fase 5 EN PROGRESO".
- **Dependencias:** Ninguna.
- **Archivos afectados:** `docs/ARCHITECTURE.md`.
- **Estimación:** S (Small — 10 minutos)

### Tarea TW-03: Actualizar MT-09 (documentación post-MT completo)

- **Objetivo:** Una vez MT-03, MT-04 y CR-01 estén completos, actualizar toda la documentación final de Fase 5 (MT-10).
- **Criterios de aceptación:** Ejecutar la tarea MT-10 del Plan Maestro — mismos criterios que allí.
- **Dependencias:** CR-01 completado y aprobado.
- **Archivos afectados:** `docs/API_REFERENCE.md`, `docs/DATABASE.md`, `docs/AGENTS_QUICK_REF.md`, `docs/SECURITY.md`, `docs/ARCHITECTURE.md`, `docs/PENDING.md`.
- **Estimación:** L (Large — >4h por la cantidad de archivos)

---

## Orden de ejecución recomendado — Próxima iteración (actualizado 2026-06-09)

```
PRIORIDAD ALTA — Ejecutar primero (bloqueante para demos multi-tenant):
BE-04 (sin prereq) — Fix BUG-CRITICO-RT-02 residual en 4 archivos
  └─ QA verificación manual: mensaje WA/TG aparece en Inbox sin recargar

PRIORIDAD MEDIA — Ejecutar en paralelo con BE-04:
BE-05 (sin prereq) — Fix console.error en authController
DB-01 (sin prereq) — migraciones initDb.js (4 índices + 4 columnas billing)
DB-02 (sin prereq) — MULTI_TENANT_STRICT en .env.example
TW-02 (sin prereq) — fix ARCHITECTURE.md encabezado (ya actualizado a v2.6)

PRIORIDAD MEDIA — Después de BE-04:
BE-02 (necesita BE-04 resuelto para datos coherentes) — services con tenantId parametrizado completo
  └─ QA-01 (necesita BE-02) — tests aislamiento cross-tenant
       └─ CR-01 (necesita QA-01) — review MT-03+MT-04 aislamiento
            └─ TW-01 (necesita CR-01) — API_REFERENCE.md actualizado
                 └─ TW-03 (necesita TW-01) — MT-10 documentación completa

PRIORIDAD BAJA — Puede ir en paralelo:
FE-08 (sin prereq) — UI roles en Settings (R-03)
QA-02 (sin prereq — BE-03 ya completado) — tests para GET /api/auth/tenants
```

**Primera tarea a ejecutar:** `BE-04` (fix BUG-RT-02 residual) — es el único bug activo ALTO y bloquea la demostración del sistema multi-tenant en tiempo real.

**Segunda prioridad (paralelo con BE-04):** `BE-05` + `DB-01` + `DB-02` — son tareas independientes de bajo riesgo.

**Agente que debe ejecutar primero:** `backend--dev--connex` con BE-04 porque el BUG-RT-02 residual es el único bug activo ALTO.

---

## Bugs identificados en Auditoría 2026-06-23

### CRÍTICO

**~~BUG-CRIT-01: Pérdida silenciosa de mensajes Instagram con BullMQ activo~~ — RESUELTO 2026-06-24**
- **Archivo:** `backend/src/queues/messageQueue.js`
- **Fix aplicado:** Agregado branch `else if (channel === 'instagram')` en `dispatchJobData` que llama a `instagramService.processIncomingWebhook`. También se refactorizó `emitChannelResult` para usar el mapa `CHANNEL_BROADCAST_EVENTS` (elimina el ternario frágil y agrega soporte a `newInstagramMessage`).
- **Tarea:** `BACK-01` CERRADA

**~~BUG-CRIT-02: DELETE /api/chat/conversations/:id sin requireRole~~ — RESUELTO 2026-06-24**
- **Archivo:** `backend/src/routes/chatRoutes.js`
- **Fix aplicado:** Importado `requireRole` y creado `deletePreHandler = [auth, resolveTenant, requireRole(['admin', 'owner'])]`. La ruta DELETE ahora usa `deletePreHandler` en lugar del `preHandler` genérico. Agentes con rol `agent` o `viewer` reciben 403.
- **Tarea:** `BACK-02` CERRADA

### ALTA

~~**BUG-ALTA-01: 28 tests excluidos del script npm test**~~ — RESUELTO 2026-06-24
- **Archivo:** `backend/package.json` (script `test`)
- **Fix aplicado:** `pipeline.test.js` y `agent_notifications.test.js` agregados al script `npm test`. (`instagram.test.js` ya estaba incluido.) El script ahora cubre los 27 archivos de test.
- **Tarea:** `QA-01` CERRADA

~~**BUG-ALTA-02: Dashboard no pasa onNavigateToSettings a Inbox**~~ — RESUELTO 2026-06-24
- **Archivo:** `frontend/src/components/Dashboard.jsx`
- **Fix aplicado:** Prop `onNavigateToSettings={() => setCurrentView?.('settings')}` añadido en ambos puntos de renderizado de Inbox (case 'inbox' y case default).
- **Tarea:** `FRONT-01` CERRADA

~~**BUG-ALTA-03: notificationsItemService double-unwrap**~~ — RESUELTO 2026-06-24
- **Archivo:** `frontend/src/services/notificationsItemService.js`
- **Fix aplicado:** `return result.data` cambiado a `return result` en las 3 funciones (getNotifications, markAsRead, markAllAsRead).
- **Tarea:** `FRONT-02` CERRADA

### MEDIA

~~**BUG-MEDIA-01: console.error de debug en Inbox.jsx:790**~~ — RESUELTO 2026-06-24
- **Archivo:** `frontend/src/components/Inbox.jsx:790`
- **Fix aplicado:** Línea `console.error('[Inbox] Failed to update built-in status:', _err)` eliminada. El error ya se muestra al usuario vía `setError`; el `console.error` era redundante.
- **Tarea:** `FRONT-03` CERRADA — commit 63bd806

~~**BUG-MEDIA-02: Quick Replies eliminación sin confirmación**~~ — RESUELTO 2026-06-24
- **Archivo:** `frontend/src/components/Settings.jsx` (QuickRepliesPanel.handleDelete)
- **Fix aplicado:** Modal de confirmación agregado con estado `deleteConfirm`. El usuario debe confirmar antes de que se llame a `quickRepliesService.remove`.
- **Tarea:** `FRONT-04` CERRADA — commit 63bd806

~~**BUG-MEDIA-03: Workflow toggle no revierte en error**~~ — RESUELTO 2026-06-24
- **Archivo:** `frontend/src/components/Workflows.jsx:389`
- **Fix aplicado:** Optimistic update con rollback: `handleToggle` guarda `previousWorkflows` antes del PATCH y restaura el estado con `setWorkflows(previousWorkflows)` en el catch.
- **Tarea:** `FRONT-05` CERRADA — commit 63bd806

~~**BUG-MEDIA-04: Canal Instagram no aparece en ChannelStatusPanel**~~ — RESUELTO 2026-06-24
- **Archivo:** `frontend/src/components/ChannelStatusPanel.jsx:8-11`
- **Fix aplicado:** `Instagram` importado de `lucide-react` y agregado a `CHANNEL_ICONS` y `CHANNEL_LABELS`. El estado de Instagram ahora aparece en el panel cuando el canal está conectado.
- **Tarea:** `FRONT-06` CERRADA — commit 63bd806

~~**BUG-MEDIA-05: instagram_channels usa UNIQUEIDENTIFIER incompatible**~~ — RESUELTO 2026-06-24
- **Archivo:** `backend/src/db/initDb.js` (tabla instagram_channels)
- **Fix aplicado:** `instagram_channels.id` migrado de `UNIQUEIDENTIFIER DEFAULT NEWID()` a `NVARCHAR(50)`. `instagramService.js` ahora genera `uuidv4()` antes del INSERT, consistente con el resto del schema.
- **Tareas:** `DB-03`, `BACK-05` CERRADAS — commit 63bd806

~~**BUG-MEDIA-06: Pipeline IA y after-hours no aplican a Instagram**~~ — RESUELTO 2026-06-24
- **Archivo:** `backend/src/controllers/instagramController.js`
- **Fix aplicado:** jobFn de Instagram actualizado para llamar `handleAfterHoursReply` y `runPipeline`, igualando el comportamiento de WhatsApp y Telegram.
- **Tarea:** `BACK-03` CERRADA — commit 63bd806

### BAJA

~~**BUG-BAJA-01: Swagger UI expuesto sin auth en producción**~~
- ~~**Archivo:** `backend/src/index.js:52`~~
- ~~**Fix:** Envolver en `if (process.env.NODE_ENV !== 'production')`.~~
- ~~**Tarea:** `BACK-06` / `SEC-02`~~
- **RESUELTO 2026-06-24** — `registerSwagger(fastify)` envuelto en `if (process.env.NODE_ENV !== 'production')` en `backend/src/index.js`. Swagger UI y /api/docs/json no se registran en producción.

~~**BUG-BAJA-02: Frontend sin Dockerfile para deploy**~~
- ~~**Descripción:** El docker-compose.yml no incluye el frontend. No hay estrategia de deploy del frontend documentada para containerización.~~
- ~~**Tarea:** `DEVOPS-01` / `FRONT-10`~~
- **RESUELTO 2026-06-24** — Creados `frontend/Dockerfile` (multi-stage: builder Node 20 Alpine + producción nginx 1.27 Alpine) y `frontend/nginx.conf` (SPA routing con try_files, caché inmutable para assets hasheados). Servicio `frontend` agregado a `docker-compose.yml` con `build args` para `VITE_API_URL` y `VITE_WS_URL`.

~~**BUG-BAJA-03: Puerto 1433 expuesto en docker-compose.yml**~~
- ~~**Archivo:** `docker-compose.yml`~~
- ~~**Descripción:** `ports: - '1433:1433'` expone SQL Server a la red del host en producción.~~
- ~~**Tarea:** `DEVOPS-03`~~
- **RESUELTO 2026-06-24** — `ports: - '1433:1433'` reemplazado por `expose: - '1433'` en el servicio `sqlserver` de `docker-compose.yml`. SQL Server solo es accesible desde dentro de la red Docker interna.

~~**BUG-BAJA-04: VITE_WS_URL no está en frontend/.env.example**~~
- ~~**Descripción:** La variable existe en el código pero no en el ejemplo. Desarrolladores nuevos no la configuran.~~
- ~~**Tarea:** `DEVOPS-05`~~
- **RESUELTO 2026-06-24** — `VITE_WS_URL=http://localhost:4000` agregado a `frontend/.env.example` con comentario explicativo.

---

## PLAN DE TRABAJO — Sesión de Mesa de Trabajo 2026-06-23

### arquitecto--connex

#### ARQU-01: Definir plan de migración de DEFAULT_TENANT_ID sentinel
- **Objetivo:** Auditar todos los fallbacks `|| DEFAULT_TENANT_ID` para verificar que ninguno pueda activarse con JWT de tenant real en modo `MULTI_TENANT_STRICT=true`
- **Archivos:** `backend/src/config/constants.js`, todos los services que usan DEFAULT_TENANT_ID
- **Criterio:** Documento de decisión en `docs/ARCHITECTURE.md` con los fallbacks seguros vs. los que requieren guard
- **Sesión estimada:** media

#### ARQU-02: Diseñar separación de colas incoming-messages vs. ai-pipeline
- **Objetivo:** Definir arquitectura de dos colas BullMQ separadas para no bloquear ingesta durante llamadas a Claude API
- **Criterio:** ADR documentado en `docs/ARCHITECTURE.md` con diagrama de flujo actualizado
- **Dependencias:** Requiere decisión antes de que backend-dev implemente BullMQ obligatorio
- **Sesión estimada:** media

#### ARQU-03: Diseñar panel lateral derecho del Inbox para CRM 360°
- **Objetivo:** Definir layout de 3 paneles (lista | chat | contexto-contacto) antes de que frontend lo implemente
- **Criterio:** Mockup en texto + especificación de qué datos muestra el panel derecho
- **Sesión estimada:** rápida

---

### backend--dev--connex

#### ~~BACK-01: Corregir BUG-CRIT-01 — Instagram en dispatcher BullMQ~~ — CERRADO 2026-06-24
- **Archivo:** `backend/src/queues/messageQueue.js`
- **Cambio aplicado:** Branch `else if (channel === 'instagram')` agregado en `dispatchJobData`. Mapa `CHANNEL_BROADCAST_EVENTS` reemplaza el ternario frágil de `emitChannelResult`.

#### ~~BACK-02: Corregir BUG-CRIT-02 — requireRole en DELETE conversaciones~~ — CERRADO 2026-06-24
- **Archivo:** `backend/src/routes/chatRoutes.js`
- **Cambio aplicado:** `requireRole` importado. `deletePreHandler = [auth, resolveTenant, requireRole(['admin', 'owner'])]` aplicado a la ruta DELETE.

#### ~~BACK-03: Agregar after-hours y runPipeline a Instagram controller~~ — CERRADA 2026-06-24
- **Archivo:** `backend/src/controllers/instagramController.js`
- **Cambio aplicado:** `handleAfterHoursReply` y `runPipeline` agregados al jobFn de Instagram, replicando el comportamiento de WhatsApp y Telegram.
- **Criterio:** CUMPLIDO — Mensajes Instagram pasan por el pipeline de IA y respuesta fuera de horario. Commit 63bd806.

#### ~~BACK-04: Agregar schemas de validación Fastify en rutas críticas (SEC-NEW-01)~~ — CERRADA 2026-06-24
- **Archivos:** `backend/src/routes/authRoutes.js`, `backend/src/routes/chatRoutes.js`
- **Cambio aplicado:** Schemas completos con `required`, `maxLength` y `additionalProperties: false` en `/register` (email+password requeridos, MAX_EMAIL_LENGTH=254, MAX_PASSWORD_LENGTH=128), `/login`, `/change-password`, `/switch-tenant` en auth; y `createConversationSchema`, `postMessageSchema` (MAX_CONTENT_LENGTH=10000), `assignMemberSchema`, `updateStatusSchema` en chat. Constantes con nombre para todos los límites.
- **Criterio:** CUMPLIDO — POST /api/auth/login con email de 10000 chars devuelve 400 sin alcanzar el controller. 327/327 tests.

#### ~~BACK-05: Corregir idempotencia de IDs en quick_replies y conversation_statuses~~ — CERRADA 2026-06-24
- **Archivos:** `backend/src/db/initDb.js`, `backend/src/services/instagramService.js`
- **Cambio aplicado:** `instagram_channels.id` migrado de `UNIQUEIDENTIFIER DEFAULT NEWID()` a `NVARCHAR(50)`; `instagramService.js` genera `uuidv4()` antes del INSERT.
- **Criterio:** CUMPLIDO — El service conoce el ID antes del INSERT, consistente con el resto del schema. Commit 63bd806.

#### ~~BACK-06: Proteger Swagger UI en producción (SEC-NEW-02)~~ — CERRADA 2026-06-24
- **Archivo:** `backend/src/index.js:52`
- **Cambio aplicado:** `registerSwagger(fastify)` envuelto en `if (process.env.NODE_ENV !== 'production')`. Swagger UI y `/api/docs/json` no se registran en producción.
- **Criterio:** CUMPLIDO — GET /api/docs devuelve 404 con NODE_ENV=production. Commit 82bdcc0.

#### ~~BACK-07: Agregar idempotencia por externalId en ingesta de mensajes~~ — CERRADA 2026-06-24
- **Archivos:** `backend/src/utils/channelBase.js`, `backend/src/services/whatsappService.js`, `backend/src/services/telegramService.js`, `backend/src/services/instagramService.js`, `backend/src/services/chatService.js`, `backend/src/db/initDb.js`
- **Cambio aplicado:** Columna `externalId NVARCHAR(200) NULL` + índice `UQ_Messages_ExternalId` (filtrado WHERE externalId IS NOT NULL) agregados a `dbo.messages` vía `migrateMessagesExternalId()`. Funciones `isExternalIdDuplicate()` y `markExternalIdSeen()` en `channelBase.js` con fallback en `Set` acotado (MAX_SEEN_EXTERNAL_IDS=10000). Cada service extrae el ID del proveedor (WA: `msg.id`, TG: `tg:{update_id}`, IG: `ig:{event.mid}`), verifica duplicado antes de `addMessage` y lo registra en memoria tras la inserción. `chatService.addMessage` persiste `externalId` en la columna.
- **Criterio:** CUMPLIDO — El mismo webhook recibido dos veces no crea mensajes duplicados (verificado con fallback en memoria y en DB via unique index). 327/327 tests.

#### ~~BACK-08: Activar Redis como requerido para producción + agregar a docker-compose~~ — CERRADA 2026-06-24
- **Archivos:** `backend/src/queues/messageQueue.js`, `docker-compose.yml`, `backend/.env.example`
- **Cambio aplicado:** Servicio `redis:7-alpine` agregado a `docker-compose.yml` con volumen `redis-data`, healthcheck `redis-cli ping`, y `expose: 6379` (sin acceso desde el host). Backend: `depends_on.redis: service_healthy` + `REDIS_URL: redis://redis:6379` en environment (sobreescribe .env al correr en compose). `messageQueue.js` documenta `REDIS_URL` como obligatoria en producción con ejemplos con y sin contraseña. `.env.example` actualizado con advertencia clara.
- **Criterio:** CUMPLIDO — Con REDIS_URL definida apuntando al servicio redis del compose, BullMQ activa y procesa los 3 canales. Sin REDIS_URL, fallback in-process funciona normalmente. 327/327 tests.
- **Dependencias:** BACK-01, BACK-03 (ya cerradas)

---

### frontend--dev--connex

#### ~~FRONT-01: Corregir BUG-ALTA-02 — pasar onNavigateToSettings a Inbox~~ — CERRADA 2026-06-24
- **Archivo:** `frontend/src/components/Dashboard.jsx`
- **Cambio aplicado:** Prop `onNavigateToSettings={() => setCurrentView?.('settings')}` añadido en case 'inbox' y case default.
- **Criterio:** CUMPLIDO — Clic en "Conectar canal" navega a Settings.

#### ~~FRONT-02: Corregir BUG-ALTA-03 — double-unwrap en notificationsItemService~~ — CERRADA 2026-06-24
- **Archivo:** `frontend/src/services/notificationsItemService.js`
- **Cambio aplicado:** `return result.data` → `return result` en las 3 funciones (getNotifications, markAsRead, markAllAsRead).
- **Criterio:** CUMPLIDO — El bell de notificaciones muestra la lista correctamente.

#### ~~FRONT-03: Eliminar console.error de debug en Inbox.jsx:790~~ — CERRADA 2026-06-24
- **Archivo:** `frontend/src/components/Inbox.jsx:790`
- **Cambio aplicado:** Línea `console.error('[Inbox] Failed to update built-in status:', _err)` eliminada.
- **Criterio:** CUMPLIDO — El error ya se muestra al usuario vía `setError`. Commit 63bd806.

#### ~~FRONT-04: Agregar confirmación de borrado en Quick Replies~~ — CERRADA 2026-06-24
- **Archivo:** `frontend/src/components/Settings.jsx` (QuickRepliesPanel)
- **Cambio aplicado:** Modal de confirmación agregado con estado `deleteConfirm`. El usuario debe confirmar antes de que se llame a `quickRepliesService.remove`.
- **Criterio:** CUMPLIDO — Mismo patrón de confirmación que el resto de eliminaciones destructivas en la app. Commit 63bd806.

#### ~~FRONT-05: Revertir estado visual de toggle en Workflows cuando falla~~ — CERRADA 2026-06-24
- **Archivo:** `frontend/src/components/Workflows.jsx:389`
- **Cambio aplicado:** `handleToggle` guarda `previousWorkflows` antes del PATCH y restaura el estado con `setWorkflows(previousWorkflows)` en el catch (optimistic update con rollback).
- **Criterio:** CUMPLIDO — Un toggle rechazado por el backend regresa visualmente a su posición original. Commit 63bd806.

#### ~~FRONT-06: Agregar Instagram a ChannelStatusPanel~~ — CERRADA 2026-06-24
- **Archivo:** `frontend/src/components/ChannelStatusPanel.jsx:8-11`
- **Cambio aplicado:** `Instagram` importado de `lucide-react` y agregado a `CHANNEL_ICONS` y `CHANNEL_LABELS`.
- **Criterio:** CUMPLIDO — El estado de Instagram aparece en el panel cuando el canal está conectado. Commit 63bd806.

#### ~~FRONT-07: Unificar sistema de toasts — migrar KnowledgeBase a useToast global~~ — CERRADA 2026-06-24
- **Archivo:** `frontend/src/components/KnowledgeBase.jsx`
- **Cambio aplicado:** Componente `Toast` local eliminado junto con `toastTimerRef`, `TOAST_DURATION_MS` y el estado `toast`. Importado `useToast` del sistema global. Las tres llamadas a `showToast(msg)` reemplazadas por `toast.success(msg)`. El import de `CheckCircle` eliminado (ya no se usa). El `DeleteConfirmModal` local de KnowledgeBase también fue reemplazado por `ConfirmModal` (bonus de limpieza).
- **Criterio:** CUMPLIDO — Los toasts de KnowledgeBase usan el mismo sistema global que Reports y Settings: mismo estilo, misma posición, misma duración configurable.

#### ~~FRONT-08: Migración de paleta de colores gray→slate, blue→indigo~~ — CERRADA 2026-06-24
- **Archivos migrados:** `App.jsx`, `Header.jsx`, `Inbox.jsx`, `Sidebar.jsx`, `Reports.jsx`, `Contacts.jsx`, `KnowledgeBase.jsx`, `Workflows.jsx`
- **Archivos sin cambio:** `Dashboard.jsx` (sin clases de color Tailwind inline — solo layout). `Settings.jsx` estaba fuera del scope indicado.
- **Cambio aplicado:** `replace_all` de `gray-` → `slate-` y `blue-` → `indigo-` en todas las clases Tailwind inline de los 8 archivos. Se preservaron colores semánticos de marca (green-500 WhatsApp, yellow-500 estado ausente, red-500 estado offline, purple-400, orange-400). No se tocaron variables CSS ni tokens de tema.
- **Criterio:** CUMPLIDO — La paleta visual usa slate/indigo de forma consistente en todos los componentes del scope indicado.

#### ~~FRONT-09: Crear ConfirmModal reutilizable~~ — CERRADA 2026-06-24
- **Archivo creado:** `frontend/src/components/ConfirmModal.jsx`
- **Props:** `isOpen`, `title`, `message` (acepta JSX), `onConfirm`, `onCancel`, `confirmLabel` (default "Eliminar"), `cancelLabel` (default "Cancelar").
- **Adopción:** Reemplaza el modal inline de `QuickRepliesPanel` en `Settings.jsx`. También reemplaza `DeleteConfirmModal` local en `KnowledgeBase.jsx` y en `Workflows.jsx`.
- **Criterio:** CUMPLIDO — Un solo componente para todas las confirmaciones destructivas. Tres usos activos: Settings (quick replies), KnowledgeBase (artículos), Workflows (automatizaciones).

#### ~~FRONT-10: Agregar Dockerfile y nginx.conf para el frontend~~ — CERRADA 2026-06-24
- **Cambio aplicado:** `frontend/Dockerfile` multi-stage creado (builder Node 20 Alpine + producción nginx 1.27 Alpine) y `frontend/nginx.conf` creado (SPA routing con try_files, caché inmutable para assets hasheados). Servicio `frontend` agregado a `docker-compose.yml`.
- **Criterio:** CUMPLIDO — `docker-compose up -d` levanta backend y frontend servido por nginx. Commit 82bdcc0.

---

### db--admin--connex

#### ~~DB-01: Crear índice crítico conversations(tenantId, channel, participantId, status)~~ — CERRADA 2026-06-24
- **Archivo:** `backend/src/db/initDb.js`
- **Cambio aplicado:** `CREATE INDEX IX_Conversations_ParticipantChannel ON dbo.conversations(tenantId, channel, participantId, status)` en función `migratePerformanceIndexes()`.
- **Criterio:** CUMPLIDO — findOpenConversationByParticipant deja de hacer full scan. Índice idempotente con IF NOT EXISTS.

#### ~~DB-02: Crear índice en users(refreshToken)~~ — CERRADA 2026-06-24
- **Archivo:** `backend/src/db/initDb.js`
- **Cambio aplicado:** `CREATE INDEX IX_Users_RefreshToken ON dbo.users(refreshToken) WHERE refreshToken IS NOT NULL` en función `migratePerformanceIndexes()`.
- **Criterio:** CUMPLIDO — lookup de refresh token deja de hacer full scan. Índice filtrado excluye filas sin token.

#### ~~DB-03: Corregir tipo UNIQUEIDENTIFIER en instagram_channels~~ — CERRADA 2026-06-24
- **Archivo:** `backend/src/db/initDb.js`
- **Cambio aplicado:** `id UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID()` migrado a `id NVARCHAR(50)` en la tabla `instagram_channels`. `instagramService.js` genera el UUID con `uuidv4()` antes del INSERT.
- **Criterio:** CUMPLIDO — JOINs con otras tablas no generan conversión de tipos. Commit 63bd806.

#### ~~DB-04: Agregar índices en conversations(assignedToMember) y (pipelineStageId)~~ — CERRADA 2026-06-24
- **Archivo:** `backend/src/db/initDb.js`
- **Cambio aplicado:** `CREATE INDEX IX_Conversations_AssignedToMember ON dbo.conversations(assignedToMember)` y `CREATE INDEX IX_Conversations_PipelineStageId ON dbo.conversations(pipelineStageId)` en función `migratePerformanceIndexes()`.
- **Criterio:** CUMPLIDO — filtros de Inbox por agente asignado y deleteStage por etapa de pipeline dejan de hacer full scan. Ambos índices idempotentes con IF NOT EXISTS.

---

### qa--tester--connex

#### ~~QA-01: Agregar los 3 archivos de test al script npm test~~ — CERRADA 2026-06-24
- **Archivo:** `backend/package.json`
- **Cambio aplicado:** `pipeline.test.js` y `agent_notifications.test.js` añadidos al script `test`. `instagram.test.js` ya estaba presente.
- **Criterio:** CUMPLIDO — `npm test` ahora ejecuta los 27 archivos de test.

#### QA-02: Test de rate limiting en POST /api/auth/login
- **Archivo:** `backend/test/auth.test.js`
- **Cambio:** Agregar test que envía 6 requests a /api/auth/login, el 6to debe devolver 429
- **Criterio:** Verifica la regla de seguridad documentada (5 intentos máx por IP/15min)
- **Sesión estimada:** rápida

#### QA-03: Test de DELETE /api/contacts/:id
- **Archivo:** `backend/test/contacts.test.js`
- **Cambio:** Agregar test de eliminación de contacto con auth y verificar 200, luego GET del contacto devuelve 404
- **Sesión estimada:** rápida

#### QA-04: Tests unitarios para aiSuggestionsService
- **Archivo:** `backend/test/aiSuggestionsService.test.js` (nuevo)
- **Cambio:** Tests para `parseSuggestionsFromResponse` con JSON malformado, JSON sin campo `suggestions`, array vacío
- **Criterio:** La función no swallows errores silenciosamente ante inputs inesperados
- **Sesión estimada:** media

#### QA-05: Test de PATCH /api/pipeline/conversations/:id/stage
- **Archivo:** `backend/test/pipeline.test.js`
- **Cambio:** Agregar test de mover conversación entre etapas
- **Sesión estimada:** rápida

#### QA-06: Test de idempotencia de mensajes (externalId)
- **Archivo:** `backend/test/channels.test.js` (nuevo test)
- **Cambio:** Simular el mismo webhook dos veces y verificar que solo se crea 1 mensaje
- **Dependencias:** BACK-07 debe completarse primero
- **Sesión estimada:** media

---

### seguridad--connex

~~#### SEC-01: Implementar schemas Fastify completos en authRoutes y chatRoutes~~
~~- **Archivos:** `backend/src/routes/authRoutes.js`, `backend/src/routes/chatRoutes.js`~~
~~- **Cambio:** Schema con `required`, `maxLength` (email: 255, password: 128, content: 10000), `additionalProperties: false`~~
~~- **Criterio:** Request con campo extra desconocido devuelve 400~~
- **RESUELTO 2026-06-24** — Schemas completos implementados en commit cf030a4. `registerSchema`, `loginSchema`, `changePasswordSchema`, `switchTenantSchema` en authRoutes.js; `createConversationSchema`, `postMessageSchema`, `assignAgentSchema`, `assignMemberSchema`, `updateStatusSchema` en chatRoutes.js. Todos con `additionalProperties: false` y `maxLength`.

~~#### SEC-02: Validar JWT_SECRET no sea el valor de ejemplo en startup~~
~~- **Archivo:** `backend/src/index.js` o `backend/src/config/`~~
~~- **Cambio:** Al startup, si `JWT_SECRET === <valor del .env.example>`, lanzar error y no arrancar~~
~~- **Criterio:** El servidor no inicia en producción con el JWT_SECRET por defecto~~
- **RESUELTO 2026-06-24** — `validateStartupSecrets()` en `backend/src/index.js` lines 11-37. Compara contra el valor exacto del .env.example y llama `process.exit(1)` si coincide o si JWT_SECRET está ausente. Aplica en todos los entornos.

~~#### SEC-03: Validar CORS_ORIGIN en startup de producción~~
~~- **Archivo:** `backend/src/index.js:15-17`~~
~~- **Cambio:** Si `NODE_ENV=production` y `CORS_ORIGIN` no está definida, lanzar error de inicio~~
- **RESUELTO 2026-06-24** — Incluido en `validateStartupSecrets()` en `backend/src/index.js`. En `NODE_ENV=production`, si `CORS_ORIGIN` es `*` o está ausente, llama `process.exit(1)` con mensaje descriptivo. 327/327 tests verdes.

---

### devops--connex

#### ~~DEVOPS-01: Crear frontend/Dockerfile y agregar servicio al docker-compose~~ — CERRADA 2026-06-24
- **Archivos:** `frontend/Dockerfile`, `frontend/nginx.conf`, `docker-compose.yml`
- **Cambio aplicado:** `frontend/Dockerfile` multi-stage (builder Node 20 Alpine + producción nginx 1.27 Alpine) y `frontend/nginx.conf` creados. Servicio `frontend` agregado a `docker-compose.yml` con `build args` para `VITE_API_URL` y `VITE_WS_URL`.
- **Criterio:** CUMPLIDO — `docker-compose up -d` levanta la app completa. Commit 82bdcc0.

#### DEVOPS-02: Corregir healthcheck de SQL Server en docker-compose
- **Archivo:** `docker-compose.yml`
- **Cambio:** Verificar ruta correcta (`mssql-tools18` vs `mssql-tools`) y corregir
- **Criterio:** `docker-compose up --wait` termina sin timeout
- **Sesión estimada:** rápida

#### ~~DEVOPS-03: Remover puerto 1433 expuesto en docker-compose para producción~~ — CERRADA 2026-06-24
- **Archivo:** `docker-compose.yml`
- **Cambio aplicado:** `ports: - '1433:1433'` reemplazado por `expose: - '1433'` en el servicio `sqlserver`. SQL Server solo es accesible desde dentro de la red Docker interna.
- **Criterio:** CUMPLIDO — Puerto 1433 no expuesto al host en producción. Commit ab3dee2.

#### DEVOPS-04: Implementar paso de deploy real en deploy-staging.yml
- **Archivo:** `.github/workflows/deploy-staging.yml`
- **Cambio:** Reemplazar el placeholder `echo "Add your deploy command here"` con el comando real de deploy (Railway CLI, SSH + docker-compose pull, o equivalente)
- **Sesión estimada:** media

#### ~~DEVOPS-05: Agregar VITE_WS_URL a frontend/.env.example~~ — CERRADA 2026-06-24
- **Archivo:** `frontend/.env.example`
- **Cambio aplicado:** `VITE_WS_URL=http://localhost:4000` agregado con comentario explicativo.
- **Criterio:** CUMPLIDO — Desarrolladores nuevos ven la variable al clonar el repo. Commit ab3dee2.

---

### ux-ui--designer--connex

#### UX-01: Definir spec de migración de paleta gray→slate antes de FRONT-08
- **Cambio:** Crear mapa de tokens: qué `gray-N` se convierte en qué `slate-N`, qué `blue-N` en qué `indigo-N`
- **Criterio:** El frontend-dev tiene un mapa exacto sin ambigüedad
- **Sesión estimada:** rápida

#### UX-02: Diseñar el panel lateral derecho del Inbox para CRM 360°
- **Cambio:** Especificación de layout de 3 paneles (lista | chat | contexto) con los datos exactos a mostrar en el panel derecho
- **Dependencias:** Requiere ARQU-03 primero
- **Sesión estimada:** media

#### UX-03: Diseñar workflow builder visual (reemplazo del modal actual)
- **Cambio:** Especificación del builder de nodos "si X entonces Y" para reemplazar el WorkflowModal de formulario de texto
- **Sesión estimada:** larga

#### UX-04: Diseñar agrupación de Settings en categorías
- **Cambio:** Propuesta de cómo agrupar los 10+ tabs de Settings cuando se agreguen más en Fase 3 (ej: Perfil, Automatización, Equipo, Integraciones)
- **Sesión estimada:** rápida

---

### data--engineer--connex

#### DATA-01: Agregar límite de tamaño a webhookQueue.js
- **Archivo:** `backend/src/utils/webhookQueue.js`
- **Cambio:** Constante `MAX_QUEUE_SIZE = 10000`, rechazo con log cuando se supere
- **Criterio:** La cola no crece sin límite durante picos
- **Sesión estimada:** rápida

#### DATA-02: Agregar persistencia de rawPayload en messages
- **Archivos:** `backend/src/db/initDb.js`, `backend/src/services/chatService.js`
- **Cambio:** Columna `rawPayload NVARCHAR(MAX) NULL` en tabla `messages`, persistir en `addMessage`
- **Criterio:** Mensajes de media o payloads especiales tienen el cuerpo completo persistido para auditoría
- **Sesión estimada:** media

#### DATA-03: Implementar verificación de externalId antes de addMessage
- **Archivos:** `backend/src/utils/channelBase.js`, 3 controllers de canal
- **Cambio:** Verificar que el externalId del mensaje no existe antes de insertar
- **Dependencias:** Coordinar con BACK-07
- **Sesión estimada:** media

---

### product-owner--architect-superior--connex

#### PO-01: Definir reglas de negocio del canal Instagram
- **Cambio:** Documentar qué features debe tener Instagram (after-hours, pipeline IA, status panel) y en qué orden activarlos antes del alta con Meta App Review
- **Criterio:** Documento en `docs/AGENTS_QUICK_REF.md` sección Instagram
- **Sesión estimada:** rápida

#### PO-02: Definir criterios de activación de MULTI_TENANT_STRICT=true
- **Cambio:** Especificar qué debe estar completo (MT-01 a MT-10) antes de activar el modo strict en producción, y cuál es el proceso de migración de datos del tenant `'default'`
- **Sesión estimada:** media

---

*Plan generado en Mesa de Trabajo 2026-06-23. Revisión sugerida antes de iniciar cada sesión.*
