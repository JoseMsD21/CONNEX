# CONNEX — Criterios de Activacion de MULTI_TENANT_STRICT=true

> **Version:** 1.0
> **Fecha:** 2026-06-24
> **Autor:** `product-owner--architect-superior--connex` — tarea PO-02
> **Owner tecnico:** `arquitecto--connex`
> **Lee antes de activar:** `docs/architecture/ARCHITECTURE_MULTITENANT.md`, `docs/reference/DATABASE.md`, `backend/src/middleware/resolveTenant.js`

Este documento especifica las condiciones exactas que deben cumplirse antes de cambiar `MULTI_TENANT_STRICT=false` a `MULTI_TENANT_STRICT=true` en produccion, el plan de migracion de datos del tenant `'default'` y el rollback plan si algo falla.

---

## 1. Estado actual de MT-01 a MT-10

> ✅ **ACTUALIZACIÓN 2026-07-04 (cierre del bloqueador):** los 3 puntos de la corrección 2026-07-03 (AUDIT-MT-01, AUDIT-MT-02, AUDIT-MT-03) fueron resueltos y verificados. `MULTI_TENANT_STRICT=true node --test test/multitenant.test.js` → **16/16 pass** (antes: 7 pass/5 fail). El criterio G-01 ya se cumple. Detalle completo del fix en `docs/COMPLETED.md` → "Auditoría Integral CONNEX — Cierre de bloqueador Multi-Tenant y 5 hallazgos CRÍTICOS (2026-07-04)". **`MULTI_TENANT_STRICT=true` sigue sin activarse en ningún entorno real** — faltan los criterios G-03 a G-08 (migración de datos del tenant `'default'` a un tenant real, ver sección 3 de este documento) antes de poder activarlo en producción. G-09 y G-10 ya se verificaron cumplidos el 2026-07-04 (ver sección 2).

MT-01 a MT-10 están completados y verificados. La siguiente tabla refleja el estado verificado en codigo fuente al 2026-06-24 (MT-08 corregido y re-verificado 2026-07-04).

| Item | Descripcion | Estado | Archivo clave |
|------|------------|--------|--------------|
| MT-01 | Migraciones DB + middleware `resolveTenant.js` creado. Indices `IX_TenantMembers_User`, `IX_Conversations_TenantStatus`, `IX_Messages_Tenant`, `IX_Contacts_Tenant_Status_Created` agregados en `initDb.js`. `MULTI_TENANT_STRICT` en `.env.example`. | COMPLETO | `backend/src/middleware/resolveTenant.js`, `backend/src/db/initDb.js` |
| MT-02 | `signAccessToken()` incluye `tenantId` y `tenantRole` en el payload JWT. Endpoint `POST /api/auth/switch-tenant` implementado. Login asigna el primer tenant activo del usuario al JWT. | COMPLETO | `backend/src/controllers/authController.js` |
| MT-03 | Todos los services aceptan `tenantId` como parametro en lugar de hardcodear `'default'`. Incluye `chatService`, `contactsService`, `whatsappService`, `telegramService`, `channelBase.js`. | COMPLETO | Verificado en auditoria 2026-06-09 |
| MT-04 | Todos los controllers con rutas `[auth, resolveTenant]` usan `request.tenantId` directamente. Patron `resolveTenantId` duplicado eliminado de 12 controllers. | COMPLETO | `backend/src/controllers/*.js` |
| MT-05 | Socket.IO usa rooms con prefijo `tenant:{tenantId}:conversation:{conversationId}`. `socket.tenantId` inyectado en handshake. `joinConversation` verifica pertenencia antes de hacer `socket.join`. | COMPLETO | `backend/src/index.js` |
| MT-06 | CRUD completo de miembros del tenant: `list`, `invite`, `remove`, `updateRole`, `acceptInvitation`. Tabla `tenant_invitations` implementada. `AcceptInvitation.jsx` en frontend. | COMPLETO | `backend/src/services/tenantMembersService.js`, `frontend/src/components/AcceptInvitation.jsx` |
| MT-07 | `TenantSwitcher.jsx` con fetch dinamico via `GET /api/auth/tenants`. Switch funcional via `POST /api/auth/switch-tenant`. Oculto cuando `tenants.length < 2`. | COMPLETO | `frontend/src/components/TenantSwitcher.jsx` |
| MT-08 | Suite de tests multi-tenant. `MULTI_TENANT_STRICT=true` activado en el entorno de test de esa suite. Tests de aislamiento cross-tenant. | ✅ **COMPLETO — 16/16 tests pasan en modo strict (verificado 2026-07-04)** | `backend/test/multitenant.test.js` |
| MT-09 | Code review de aislamiento cross-tenant aprobado con 3 fixes aplicados: `resolveTenant` en `/send` de WhatsApp y Telegram, operador `??` en `chatController`. | COMPLETO — 2026-06-13 | `backend/src/routes/whatsappRoutes.js`, `telegramRoutes.js`, `chatController.js` |
| MT-10 | Documentacion post-MT actualizada: `ARCHITECTURE.md`, `AGENTS_QUICK_REF.md`, `PENDING.md`. | COMPLETO — 2026-06-13 | `docs/architecture/ARCHITECTURE.md` seccion 11 |

**Nota MT-08 (resuelta 2026-07-04):** Causa raíz identificada por la auditoría 2026-07-03: `resolveTenant.js` en modo strict llama `tenantMembersService.getMemberByUserId()`, que internamente validaba el `tenantId` con `validateStrictTenantId()` — rechazaba el string `'default'` usado en los fixtures de test. Fix (decisión de arquitecto, Opción A): `getMemberByUserId`/`getTenantMembers` ya no aplican esa validación (funciones de lectura que `resolveTenant` necesita para verificar membresía legítima); `addMember`/`updateMemberRole`/`inviteMember` sí la mantienen. La misma guardia duplicada se corrigió con el mismo criterio en `chatService.js`, `contactsService.js`, `knowledgeBaseService.js`, `reportsService.js` y `workflowsService.js`. `test/helpers/buildApp.js` ahora siembra `inMemoryMembers` con una membresía activa `'owner'` para el tenant `'default'`. Resultado verificado: `MULTI_TENANT_STRICT=true node --test test/multitenant.test.js` → 16/16 pass.

**Dos hallazgos adicionales — ambos resueltos 2026-07-04 (auditoría integral 2026-07-03):**
1. **AUDIT-MT-02 (BD):** `tenantUtils.assertTenantScope()` en modo `MULTI_TENANT_STRICT=false` (el modo actual, default) sigue registrando solo un `warning` y dejando pasar el acceso cross-tenant. Esto quedó documentado como comportamiento **inherente y aceptado** del modo NO estricto — es exactamente lo que el modo estricto existe para endurecer, no requiere fix de código.
2. **AUDIT-MT-03 (rutas):** Los endpoints `GET`/`PUT /api/whatsapp/config`, `/api/telegram/config`, `/api/instagram/config`, `/api/facebook/config` ahora tienen `resolveTenant` en su preHandler. Instagram y Facebook requirieron además refactor de `instagramService.js`/`facebookService.js` (variable escalar única → `Map` en memoria por `tenantId`). Se corrigieron 2 gaps colaterales descubiertos en la verificación: los 4 handlers `sendReply` y `campaignService.sendCampaign` usaban credenciales del tenant `'default'` sin importar el tenant autenticado; `channelStatusService`/`channelsController` no propagaban tenantId. 4 tests nuevos de aislamiento cross-tenant en `multitenant.test.js`.

**Veredicto actualizado 2026-07-04:** los 3 puntos que bloqueaban la activación están resueltos y verificados con tests. **`MULTI_TENANT_STRICT=true` sigue sin activarse en ningún entorno real** — activar en producción todavía requiere completar los criterios G-03 a G-08 de la sección 2 (migración de datos del tenant `'default'` a un tenant real, sección 3 de este documento; el script parametrizado listo para usar está en `backend/src/db/migrations/manual/migrate_default_tenant.sql`). G-09 y G-10 ya se verificaron cumplidos el 2026-07-04. Ver `docs/PENDING.md` → "Decisiones Pendientes de Aprobación Humana" y `docs/COMPLETED.md` para el detalle completo del fix.

---

## 2. Criterios Go / No-Go para activar MULTI_TENANT_STRICT=true

### Go — todas las condiciones deben ser verdaderas

> ✅ G-01, G-02, G-09 y G-10 se cumplen, verificado 2026-07-04. G-03 a G-08 siguen pendientes (requieren migración de datos y pasos manuales en un entorno real).

| # | Criterio | Como verificar | Estado (2026-07-04) |
|---|---------|---------------|------|
| G-01 | `backend/test/multitenant.test.js` existe y todos sus tests pasan con `MULTI_TENANT_STRICT=true` en el entorno de test | `MULTI_TENANT_STRICT=true node --test test/multitenant.test.js` | ✅ Cumple — 16/16 pass |
| G-02 | El script `npm test` incluye `multitenant.test.js` y pasa 100% | `npm test` en `backend/` — debe ser verde sin saltar el archivo | ✅ Cumple — 506/506 pass |
| G-03 | Existe al menos un tenant real creado en la tabla `dbo.tenants` distinto de `'default'` | `SELECT * FROM dbo.tenants WHERE id != 'default'` |
| G-04 | Los usuarios operativos tienen una fila activa en `dbo.tenant_members` para el tenant real | `SELECT * FROM dbo.tenant_members WHERE tenantId = '<tenant-real-id>' AND isActive = 1` |
| G-05 | El endpoint `POST /api/auth/switch-tenant` funciona correctamente para todos los roles | Test manual con curl o Postman — ver seccion 5 de este documento |
| G-06 | La migracion de datos del tenant `'default'` fue ejecutada y verificada (ver seccion 3) | Query de conteo: `SELECT COUNT(*) FROM dbo.conversations WHERE tenantId = '<tenant-real-id>'` |
| G-07 | `GET /api/channels/status` muestra el estado correcto con el nuevo tenantId (si los canales estan configurados) | Llamada autenticada con JWT del nuevo tenant |
| G-08 | Los tests de regresion de toda la suite pasan con `MULTI_TENANT_STRICT=true` en staging | `npm test` completo en entorno staging con la variable activada |
| G-09 | El acceso por `Bearer` token solo esta activo en dev/test (AUDIT-BAJO-03) — o hay decision explicita de mantenerlo | Revisar `backend/src/middleware/auth.js:19-20` | ✅ Cumple — verificado 2026-07-04. `auth.js:21-22`: `const isProduction = process.env.NODE_ENV === 'production'; const tokenFromHeader = isProduction ? null : extractBearerToken(request);`. En producción solo se acepta la cookie HttpOnly `connex_access`; el header `Authorization: Bearer` queda deshabilitado. |
| G-10 | `AUDIT-MEDIO-06` resuelto: `assignmentController` usa `request.tenantId` (del middleware) y no `request.params.tenantId` (de la URL) | Leer `backend/src/controllers/assignmentController.js` | ✅ Cumple — verificado 2026-07-04. Los 5 handlers (`getAssignmentConfig`, `updateAssignmentConfig`, `getTeamLoadSnapshot`, `getAgentStatus`, `setAgentStatus`) usan `const tenantId = request.tenantId;` con comentario explícito en cada uno: "Use request.tenantId from resolveTenant middleware — NEVER trust request.params.tenantId." Ninguno lee `request.params.tenantId`. |

### No-Go — si alguna de estas condiciones es verdadera, no activar

| # | Condicion bloqueante |
|---|---------------------|
| NG-01 | ~~`multitenant.test.js` no existe o tiene tests fallando con `MULTI_TENANT_STRICT=true`~~ — ✅ ya no aplica, 16/16 pass verificado 2026-07-04 |
| NG-02 | Hay usuarios activos cuya unica fila en `tenant_members` tiene `isActive = 0` o no existe (quedarian sin acceso al activar strict) |
| NG-03 | Los canales de WhatsApp/Telegram/Instagram tienen config guardada con `tenantId='default'` y no se ha migrado ese registro al nuevo tenantId |
| NG-04 | El tenant `'default'` tiene conversaciones o contactos activos que aun se usan (migration incompleta) |
| NG-05 | Staging no esta disponible para probar el cambio antes de produccion |

---

## 3. Plan de migracion del tenant 'default' a un tenant real

Este plan asume que el sistema ha estado operando en modo single-tenant con `tenantId='default'` y ahora se quiere migrar a un tenant real con UUID.

> **ADVERTENCIA:** Ejecutar este plan en una ventana de mantenimiento. Las queries de UPDATE son masivas y pueden bloquear tablas. Usar transacciones.

### 3.1 Crear el tenant real

```sql
-- Paso 1: Crear el tenant real (si no existe)
-- Reemplazar 'EMPRESA_NOMBRE' y el UUID con los valores reales.
-- El UUID debe ser generado con uuidv4() — nunca incremental.

DECLARE @nuevoTenantId NVARCHAR(50) = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'; -- reemplazar con UUID real

INSERT INTO dbo.tenants (id, name, slug, plan, maxAgents, isActive, createdAt)
VALUES (
  @nuevoTenantId,
  'EMPRESA_NOMBRE',
  'empresa-slug',  -- slug unico, sin espacios, en minusculas
  'professional',  -- o 'free' segun el plan
  10,
  1,
  SYSUTCDATETIME()
);
```

### 3.2 Migrar usuarios existentes como miembros del tenant

```sql
-- Paso 2: Agregar todos los usuarios existentes como miembros del nuevo tenant
-- Los usuarios con role='admin' en dbo.users se agregan como 'owner'
-- Los usuarios con otros roles se agregan como 'agent'

DECLARE @nuevoTenantId NVARCHAR(50) = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx';

INSERT INTO dbo.tenant_members (id, tenantId, userId, role, isActive, joinedAt)
SELECT
  NEWID(),              -- id UUID del miembro
  @nuevoTenantId,       -- tenant destino
  u.id,                 -- userId
  CASE WHEN u.role = 'admin' THEN 'owner' ELSE 'agent' END,
  1,                    -- isActive = true
  SYSUTCDATETIME()
FROM dbo.users u
WHERE NOT EXISTS (
  SELECT 1 FROM dbo.tenant_members tm
  WHERE tm.tenantId = @nuevoTenantId AND tm.userId = u.id
);
```

### 3.3 Migrar datos de negocio (dentro de una transaccion)

```sql
-- Paso 3: Migrar todos los datos asociados al tenant 'default'
-- EJECUTAR EN UNA SOLA TRANSACCION — si algo falla, hacer ROLLBACK

DECLARE @nuevoTenantId NVARCHAR(50) = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx';

BEGIN TRANSACTION;

-- 3a. Conversaciones
UPDATE dbo.conversations
SET tenantId = @nuevoTenantId
WHERE tenantId = 'default';

-- 3b. Mensajes
UPDATE dbo.messages
SET tenantId = @nuevoTenantId
WHERE tenantId = 'default';

-- 3c. Contactos
UPDATE dbo.contacts
SET tenantId = @nuevoTenantId
WHERE tenantId = 'default';

-- 3d. Canal WhatsApp
UPDATE dbo.whatsapp_channels
SET tenantId = @nuevoTenantId
WHERE tenantId = 'default';

-- 3e. Canal Telegram
UPDATE dbo.telegram_channels
SET tenantId = @nuevoTenantId
WHERE tenantId = 'default';

-- 3f. Canal Instagram
UPDATE dbo.instagram_channels
SET tenantId = @nuevoTenantId
WHERE tenantId = 'default';

-- 3g. Configuracion de asignacion
UPDATE dbo.tenant_assignment_config
SET tenantId = @nuevoTenantId
WHERE tenantId = 'default';

-- 3h. Tags
UPDATE dbo.tags
SET tenantId = @nuevoTenantId
WHERE tenantId = 'default';

-- 3i. Etiquetas de conversacion
UPDATE dbo.conversation_tags
SET tenantId = @nuevoTenantId
WHERE tenantId = 'default';

-- 3j. Config de IA
UPDATE dbo.ai_configs
SET tenantId = @nuevoTenantId
WHERE tenantId = 'default';

-- 3k. Interacciones de IA
UPDATE dbo.ai_interactions
SET tenantId = @nuevoTenantId
WHERE tenantId = 'default';

-- 3l. Workflows
UPDATE dbo.workflows
SET tenantId = @nuevoTenantId
WHERE tenantId = 'default';

-- 3m. Base de conocimiento
UPDATE dbo.knowledge_base
SET tenantId = @nuevoTenantId
WHERE tenantId = 'default';

-- 3n. Tickets PQR
UPDATE dbo.pqr_tickets
SET tenantId = @nuevoTenantId
WHERE tenantId = 'default';

-- 3o. Capacidad de agentes
UPDATE dbo.agent_capacity
SET tenantId = @nuevoTenantId
WHERE tenantId = 'default';

-- 3p. Campos custom de contactos
UPDATE dbo.contact_custom_field_definitions
SET tenantId = @nuevoTenantId
WHERE tenantId = 'default';

-- 3q. Canales de contacto
UPDATE dbo.contact_channels
SET tenantId = @nuevoTenantId
WHERE tenantId = 'default';

-- 3r. Etapas del pipeline
UPDATE dbo.pipeline_stages
SET tenantId = @nuevoTenantId
WHERE tenantId = 'default';

-- 3s. Estados de conversacion configurables
UPDATE dbo.conversation_statuses
SET tenantId = @nuevoTenantId
WHERE tenantId = 'default';

-- 3t. Quick replies
UPDATE dbo.quick_replies
SET tenantId = @nuevoTenantId
WHERE tenantId = 'default';

-- 3u. API tokens
UPDATE dbo.api_tokens
SET tenantId = @nuevoTenantId
WHERE tenantId = 'default';

-- 3v. Roles
UPDATE dbo.roles
SET tenantId = @nuevoTenantId
WHERE tenantId = 'default';

-- 3w. Invitaciones (si hay pendientes)
UPDATE dbo.tenant_invitations
SET tenantId = @nuevoTenantId
WHERE tenantId = 'default';

-- 3x. Notificaciones
UPDATE dbo.notifications
SET tenantId = @nuevoTenantId
WHERE tenantId = 'default';

-- 3y. Billing events
UPDATE dbo.billing_events
SET tenantId = @nuevoTenantId
WHERE tenantId = 'default';

COMMIT TRANSACTION;
```

### 3.4 Verificar la migracion

```sql
-- Paso 4: Verificar que no quedan registros con tenantId='default' en las tablas de negocio

DECLARE @nuevoTenantId NVARCHAR(50) = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx';

SELECT 'conversations'        AS tabla, COUNT(*) AS registros_default FROM dbo.conversations        WHERE tenantId = 'default'
UNION ALL
SELECT 'messages',                       COUNT(*)                      FROM dbo.messages             WHERE tenantId = 'default'
UNION ALL
SELECT 'contacts',                        COUNT(*)                      FROM dbo.contacts             WHERE tenantId = 'default'
UNION ALL
SELECT 'whatsapp_channels',              COUNT(*)                      FROM dbo.whatsapp_channels   WHERE tenantId = 'default'
UNION ALL
SELECT 'telegram_channels',              COUNT(*)                      FROM dbo.telegram_channels   WHERE tenantId = 'default'
UNION ALL
SELECT 'instagram_channels',             COUNT(*)                      FROM dbo.instagram_channels  WHERE tenantId = 'default'
UNION ALL
SELECT 'ai_configs',                      COUNT(*)                      FROM dbo.ai_configs          WHERE tenantId = 'default'
UNION ALL
SELECT 'workflows',                       COUNT(*)                      FROM dbo.workflows           WHERE tenantId = 'default'
UNION ALL
SELECT 'knowledge_base',                 COUNT(*)                      FROM dbo.knowledge_base      WHERE tenantId = 'default'
UNION ALL
SELECT 'pqr_tickets',                    COUNT(*)                      FROM dbo.pqr_tickets         WHERE tenantId = 'default'
UNION ALL
SELECT 'pipeline_stages',                COUNT(*)                      FROM dbo.pipeline_stages     WHERE tenantId = 'default'
UNION ALL
SELECT 'conversation_statuses',          COUNT(*)                      FROM dbo.conversation_statuses WHERE tenantId = 'default';

-- Resultado esperado: todos los conteos en 0
-- Si alguna tabla tiene conteo > 0, la transaccion del paso 3 fallo — verificar y relanzar.
```

### 3.5 Actualizar DEFAULT_TENANT_ID en la aplicacion

El archivo `backend/src/config/constants.js` define `DEFAULT_TENANT_ID = 'default'`. Esta constante se usa en servicios de canal (WhatsApp, Telegram, Instagram) como fallback cuando el webhook entrante no puede determinar el tenant.

Despues de la migracion, hay dos opciones:

**Opcion A (recomendada para instancia de un solo cliente):** Cambiar `DEFAULT_TENANT_ID` al UUID del tenant real. El fallback de webhooks apuntara siempre al tenant correcto.

```js
// backend/src/config/constants.js
const DEFAULT_TENANT_ID = process.env.DEFAULT_TENANT_ID || 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx';
```

Y agregar en `.env` de produccion: `DEFAULT_TENANT_ID=xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx`.

**Opcion B (para instancias multi-cliente reales):** Dejar `DEFAULT_TENANT_ID = 'default'` y asegurarse de que el tenant `'default'` siga existiendo en `dbo.tenants` como tenant especial de fallback (solo para webhooks sin contexto de tenant). En este caso, los datos de negocio reales deben estar todos en tenants con UUID, y `'default'` permanece vacio. Esta opcion requiere la implementacion de multi-webhook (un webhook URL por tenant), que es parte de Fase 6.

> ✅ **DECISIÓN TOMADA (2026-07-05):** Opción B. El dueño del producto confirmó que CONNEX operará como plataforma multi-cliente real (no una instancia de un solo cliente), por lo tanto se mantiene `DEFAULT_TENANT_ID = 'default'` sin cambios en `constants.js`/`.env`. Se ejecutó `migrate_default_tenant.sql` contra el entorno de desarrollo (`connex_dev`) creando el primer tenant real **`CONNEX`** (`ecb1ce3e-0715-41c0-837a-1fdf8d3ade56`, slug `connex`, plan `professional`) con sus 9 usuarios existentes migrados como miembros (2 owners, 7 agents) — 0 usuarios sin membresía activa. El tenant `'default'` permanece como fallback vacío de webhooks hasta que se implemente multi-webhook por tenant (Fase 6, ver fila `DT-MT-09-WH` en la sección 7). **Nota:** en este entorno de desarrollo no había datos de negocio reales que migrar (conversations/messages/contacts estaban vacías), por lo que la Sección 3 del script no tuvo filas que mover — el mismo script debe re-ejecutarse en el entorno de producción real cuando haya datos que migrar.

### 3.6 Activar MULTI_TENANT_STRICT=true

Una vez que la migracion de datos y los criterios Go/No-Go esten satisfechos:

1. En `.env` de staging: cambiar `MULTI_TENANT_STRICT=false` a `MULTI_TENANT_STRICT=true`.
2. Reiniciar el servidor de staging.
3. Ejecutar la suite completa de tests con el entorno staging apuntado.
4. Probar manualmente el flujo Login → seleccion de tenant → Inbox → envio de mensaje.
5. Si todo pasa, replicar el cambio en produccion.

---

## 4. Riesgos y mitigaciones

| Riesgo | Probabilidad | Impacto | Mitigacion |
|--------|-------------|---------|-----------|
| Usuario sin fila activa en `tenant_members` queda sin acceso tras activar strict | ALTA si la migracion del paso 3.2 no se ejecuto completa | CRITICO — lockout de usuarios | Ejecutar el SELECT de verificacion del paso 3.2 antes de activar. Nunca activar strict sin que todos los usuarios tengan membresía activa. |
| Webhook entrante de WhatsApp/Telegram/Instagram usa `DEFAULT_TENANT_ID='default'` que ya no tiene datos | MEDIA | ALTO — mensajes perdidos en produccion | Ejecutar el paso 3.5 antes de activar strict. |
| Los tests de la suite principal fallan con strict=true por datos hardcodeados a 'default' | MEDIA | MEDIO — tests rojos en CI | Los tests usan el tenant 'default' que sigue existiendo. `resolveTenant` acepta 'default' en modo strict si el usuario tiene membresía activa en ese tenant. Verificar que el seed.js crea la fila en `tenant_members`. |
| `resolveTenant` rechaza requests del scheduler de SLA (`slaBreachChecker.js`) que no tienen JWT | BAJA | BAJO — el checker usa servicios directamente sin HTTP, no pasa por `resolveTenant` | Verificar que `slaBreachChecker.js` llama `pqrService` directamente, no via HTTP. Confirmado en codigo — no hay riesgo. |
| Regresion en Socket.IO: rooms con formato incorrecto despues de activar strict | BAJA | MEDIO — mensajes no llegan en tiempo real | Verificar con los tests de `socketio.test.js`. El formato de rooms ya fue migrado a `tenant:{tenantId}:conversation:{id}` en 2026-06-11. |
| `DT-MT-09-WH` — config de canales singleton: un tenant nuevo no puede tener su propia config de WhatsApp/Telegram | ALTA (limitacion conocida) | BAJO si la instalacion tiene un solo cliente | No activar multi-cliente real hasta que Fase 6 implemente multi-webhook por tenant. Este riesgo es aceptable para Fase 5. |

---

## 5. Rollback plan

Si despues de activar `MULTI_TENANT_STRICT=true` en produccion se detecta un problema critico:

**Rollback inmediato (menos de 5 minutos):**

1. Cambiar `MULTI_TENANT_STRICT=true` de vuelta a `MULTI_TENANT_STRICT=false` en el `.env` de produccion.
2. Reiniciar el servidor (los procesos del servidor leen la variable de entorno al arrancar, no en tiempo real).
3. El sistema vuelve a aceptar `tenantId='default'` sin verificar membresía.
4. Verificar con `GET /api/health` que el servidor responde.
5. Verificar que el Login y el Inbox funcionan normalmente.

**No hay rollback de datos necesario** — activar/desactivar `MULTI_TENANT_STRICT` no modifica datos en la base de datos. Solo afecta el comportamiento del middleware `resolveTenant.js` en runtime.

**Si la migracion de datos (paso 3.3) se ejecuto y se quiere revertir:** hacer el UPDATE inverso (cambiar el `nuevoTenantId` de vuelta a `'default'`) dentro de una transaccion. Sin embargo, si el servidor ya proceso mensajes con el nuevo tenantId, esos mensajes tendran el UUID del tenant nuevo — considerar si revertir los datos tiene sentido o si es mejor dejar los datos migrados y solo revertir la variable de entorno.

---

## 6. Checklist de verificacion pre-activacion

Ejecutar este checklist en orden. No marcar un item como OK sin verificarlo.

```
[ ] G-01: multitenant.test.js pasa 100% con MULTI_TENANT_STRICT=true
[ ] G-02: npm test completo verde — multitenant.test.js incluido en el script
[ ] G-03: EXISTS SELECT * FROM dbo.tenants WHERE id != 'default' -- al menos 1 fila
[ ] G-04: Todos los usuarios tienen fila activa en tenant_members para el tenant real
[ ] G-05: POST /api/auth/switch-tenant funciona para cada rol (owner, admin, agent)
[ ] G-06: Verificacion de conteo post-migracion: todas las tablas muestran 0 registros con tenantId='default'
[ ] G-07: GET /api/channels/status con JWT del tenant real devuelve estado correcto
[ ] G-08: npm test completo verde en STAGING con MULTI_TENANT_STRICT=true activado
[x] G-09: Revision de auth.js:19-20 — decision sobre Bearer token en produccion documentada — ✅ Cumple (verificado 2026-07-04): auth.js:21-22 deshabilita el Bearer token en produccion (isProduction ? null : extractBearerToken(request))
[x] G-10: assignmentController usa request.tenantId, no request.params.tenantId (AUDIT-MEDIO-06 resuelto) — ✅ Cumple (verificado 2026-07-04): los 5 handlers de assignmentController.js usan request.tenantId con comentario explicito "NEVER trust request.params.tenantId"
[ ] DEFAULT_TENANT_ID actualizado en constants.js o en .env de produccion (paso 3.5)
[ ] Ventana de mantenimiento coordinada con el equipo
[ ] Backup de la base de datos realizado antes de ejecutar el paso 3.3
[ ] Plan de comunicacion a usuarios si el acceso falla durante la ventana
```

---

## 7. Deudas tecnicas conocidas que no bloquean la activacion

Estos items son deuda tecnica documentada. No bloquean `MULTI_TENANT_STRICT=true` pero deben estar en el backlog de Fase 6.

| ID | Descripcion | Archivo | Fase target |
|----|------------|---------|------------|
| DT-MT-09-WH | Config de canales WhatsApp/Telegram/Instagram singleton — una sola config por instalacion, no por tenant | `whatsappController.js`, `telegramController.js`, `instagramController.js` | Fase 6 |
| DT-MT-07 | `tenantName` ausente en JWT — `TenantSwitcher.jsx` hace fetch extra al backend por render | `authController.js` `signAccessToken()` | Fase 6 |
| AUDIT-BAJO-03 | Bearer token activo en produccion — en strict mode, solo la cookie deberia ser valida | `backend/src/middleware/auth.js:19-20` | Fase 6 |
| AUDIT-MEDIO-06 | Potencial IDOR en `assignmentController` si usa `params.tenantId` en vez de `request.tenantId` | `assignmentController.js` | Antes de activar strict (Go G-10) |
| DB-BAJA-01 | Columna `contacts.channel` duplica informacion de `contact_channels` — consolidar en Fase 6 | `contactsService.js` | Fase 6 |
