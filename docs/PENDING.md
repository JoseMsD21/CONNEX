# CONNEX — Pendientes y Backlog

> **Propósito:** Solo tareas futuras, deuda técnica activa y próximos pasos.
> El historial de lo resuelto está en `docs/COMPLETED.md`.
> **Última actualización:** 2026-06-29 — Auditoría de estado completada. 365/365 tests. Sin bugs activos.
> **Fase actual:** Fases 1-5 + Sprint Escalabilidad + Fases 6A-6E completados. Pendiente genuino detallado abajo.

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

## Deuda Técnica Activa

### DT-MT-09-WH — Config WhatsApp/Telegram no scopeada por tenant

- **Componente:** `backend/src/services/whatsappService.js`, `backend/src/services/telegramService.js`
- **Problema:** `whatsappService.js` usa `DEFAULT_CHANNEL_ID = 'default'` hardcodeado — todos los tenants comparten la misma fila en `dbo.whatsapp_channels`. Viola la restricción 4 de `ARCHITECTURE_MULTITENANT.md`.
- **Precondición:** MT-03 (services con `tenantId` como parámetro) y MT-04 (controllers con `resolveTenant`) deben completarse primero.
- **Alcance cuando se retome:**
  - `whatsappService.js`: `getFullConfig(tenantId)`, `fetchChannelConfig(tenantId)`, `persistChannelConfig(tenantId, payload)`. `queryFn` filtra `WHERE tenantId = @tenantId AND isActive = 1`. MERGE hace upsert por `(tenantId, phoneNumberId)` con UUID v4.
  - `telegramService.js`: patrón idéntico con `WHERE tenantId = @tenantId`.
  - Controllers: `saveConfig` y `getConfig` pasan `request.tenantId` (disponible vía `resolveTenant`).
  - `receiveWebhook` / `verifyWebhook`: resuelven `tenantId` vía `getChannelByPhoneNumberId(phoneNumberId)`.
  - Fallback en memoria: cambiar objeto singleton a array `inMemoryWhatsappChannels = [{ id, tenantId, phoneNumberId, ... }]`.
- **Prioridad:** Diferida — requiere MT-03 y MT-04 primero.
- **Agente:** `backend--dev--connex`

---

## Tareas Arquitectónicas

### ARQU-02 — Segunda cola ai-pipeline (BullMQ) — DIFERIDA

- **Estado:** No implementar hasta cumplir al menos uno de los criterios de activación.
- **Criterios de activación (cualquiera desencadena la implementación):**
  1. Volumen > 500 msg/min sostenido durante 5 minutos consecutivos
  2. Latencia media del evento Socket.IO `message` > 800ms sostenida durante 10 minutos
  3. Jobs fallidos por timeout del pipeline de IA > 5% del total en una hora
  4. `webhookQueue.getQueueDepth()` > 50 jobs pendientes (`GET /api/channels/status` expone `sharedQueueDepth`)
  5. Más de 3 mensajes perdidos por reinicio del servidor en una semana de producción
- **Archivos a crear cuando se active:** `backend/src/queues/aiPipelineQueue.js`, `backend/src/queues/redisConnection.js`. Modificar `backend/src/queues/messageQueue.js`.
- **Agente:** `data--engineer--connex`

---

## Fase 6B — Pendiente residual

### BILLING-IA-08 — BYOK para Enterprise (Bring Your Own Key)

- **Descripción:** Campo opcional `customApiKey NVARCHAR(500) NULL` en `ai_configs`. En Settings, plan Enterprise puede ingresar su propia API key. `aiService.js` prioriza `customApiKey` sobre la key de CONNEX. La key se guarda encriptada (AES-256 con `ENCRYPTION_KEY` en `.env`).
- **Archivos afectados:**
  - `backend/src/db/initDb.js` — migración `customApiKey` en `ai_configs`
  - `backend/src/services/aiService.js` — usar `customApiKey` si definida
  - `backend/src/controllers/aiController.js` — aceptar `customApiKey` en PUT, nunca devolver en GET
  - `frontend/src/components/Settings.jsx` — campo BYOK visible solo para `plan='enterprise'`
- **Agente:** `seguridad--connex` + `backend--dev--connex`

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

- **Descripción:** `docs/BILLING.md` puede no reflejar la estructura de precios definitiva implementada en `plans.js`. Es documentación de negocio, no código.
- **Responsable:** Propietario del negocio / tech writer.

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

1. **ACCIÓN MANUAL** — Configurar credenciales reales en `.env`: `STRIPE_SECRET_KEY`, `WOMPI_PRIVATE_KEY`, `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`, `GROQ_API_KEY`, `GOOGLE_AI_KEY`, `GLITCHTIP_DSN`, `AXIOM_TOKEN`, `MEILISEARCH_URL`
2. Completar datos legales en `frontend/src/data/companyInfo.js` (TODO-LEGAL)
3. Rotar contraseña `***REMOVED***` en SQL Server
4. Activar `MULTI_TENANT_STRICT=true` — verificar criterios Go/No-Go arriba
5. `cd backend && npm install` — instalar dependencias nuevas (`web-push`, `@google/generative-ai`, `stripe`, `nodemailer`, `imapflow`)
6. Generar VAPID keys: `npx web-push generate-vapid-keys`
7. Deploy con checklist devops: Docker, nginx, CORS, SSL, backup DB — ver `docs/DEPLOYMENT.md`
