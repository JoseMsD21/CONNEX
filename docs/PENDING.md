# CONNEX — Pendientes y Backlog

> Última actualización: 2026-06-01 (bugs #1, #3, #7, #11 marcados resueltos)
> Fase actual: **Fase 1 — Estabilización** (criterios de Fase 2 casi completos)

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
| MEDIO | `frontend/src/components/Contacts.jsx` | UI sin backend — no persiste ni carga contactos reales | Abierto |
| MEDIO | `frontend/src/components/Reports.jsx` | UI con datos mock — no conecta a ningún endpoint | Abierto |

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

### Pendiente Fase 1 (restante)

- [ ] **Contacts backend** — endpoint CRUD básico + tabla `contacts` en DB
- [ ] **Reports backend** — endpoint básico de métricas (conversaciones por día, por canal)
- [ ] **Al menos 1 test de integración** por endpoint crítico (auth, conversaciones)
- [ ] **Notifications backend** — endpoint que guarde preferencias de notificación por usuario

---

## Criterios para pasar a Fase 2 (estado actual)

- [x] UI de WhatsApp funcionando end-to-end
- [x] Cambio de contraseña funcionando (backend + frontend)
- [x] GET /conversations protegido con JWT
- [x] Rate limiting en endpoints de auth
- [x] `.env.example` actualizado
- [ ] Al menos 1 test de integración por endpoint crítico
- [ ] Contacts con backend real (al menos GET + POST)

---

## Fase 2 — Canales

### Completado (backend)

- [x] WhatsApp Business Cloud API — webhook + config + send
- [x] Telegram Bot API — webhook + config + send
- [x] Tablas `whatsapp_channels` y `telegram_channels`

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
| Backend | No hay refresh token — access token dura 7 días | Riesgo si el token es robado |
| Backend | No hay tests automatizados | Riesgo de regresiones silenciosas |
| Frontend | `Contacts.jsx` y `Reports.jsx` con datos hardcodeados | Da falsa impresión de funcionalidad |
| Frontend | `console.error` en servicios — debe eliminarse en producción | Posible exposición de datos |
| DB | `trustServerCertificate: true` hardcodeado | Inseguro en producción |
| DB | No hay migrations versionadas (solo IF NOT EXISTS) | Difícil rastrear cambios de esquema |
| General | No hay CI/CD configurado | Deploy manual propenso a errores |

---

## Próximas Tablas de DB a Crear

| Tabla | Fase | Columnas principales |
|-------|------|---------------------|
| `contacts` | 1-2 | id, name, email, phone, company, tags, tenantId |
| `notification_prefs` | 1 | id, userId, emailAlerts, autoResponder |
| `workflows` | 3 | id, name, trigger, conditions, actions, isActive, tenantId |
| `knowledge_base` | 3 | id, title, content, embedding, tenantId |
| `tenants` | 5 | id, name, plan, isActive, createdAt |
| `api_keys` | 5 | id, tenantId, key (hashed), permissions, lastUsed |
