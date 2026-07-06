-- =============================================================================
-- migrate_default_tenant.sql
--
-- ⚠️  NO EJECUTAR AUTOMÁTICAMENTE. NO forma parte de migrationRunner.js.
-- ⚠️  Requiere: (1) una ventana de mantenimiento coordinada, (2) un UUID v4 real
--     generado con uuidv4() para el tenant destino, (3) un backup de la base de
--     datos tomado inmediatamente antes de ejecutar la sección 3 (transacción de
--     datos), (4) decisión de negocio sobre el nombre/slug/plan del tenant real.
--
-- Vive en migrations/manual/ (no en migrations/) precisamente para que
-- migrationRunner.js NO lo descubra ni lo ejecute automáticamente en ningún
-- arranque de servidor — el runner solo escanea backend/src/db/migrations/
-- (no recursivamente), así que este archivo es inerte para ese mecanismo por
-- diseño. Se ejecuta a mano, una sola vez, con un cliente SQL (sqlcmd, Azure
-- Data Studio, SSMS) apuntando directo a la base de datos real.
--
-- Este script es la versión ejecutable y parametrizada de los pasos 3.1 a 3.4
-- de docs/MULTITENANT_ACTIVATION_CRITERIA.md → "3. Plan de migración del
-- tenant 'default' a un tenant real". Antes tenían placeholders sueltos en
-- Markdown (xxxxxxxx-xxxx-4xxx-...); aquí solo hay que editar los 4 parámetros
-- de la sección siguiente y correr el archivo completo.
--
-- Después de correr este script, todavía falta el paso 3.5 (manual, no es SQL):
-- decidir y aplicar la Opción A o B para DEFAULT_TENANT_ID en
-- backend/src/config/constants.js / .env de producción. Ver esa sección del
-- documento madre para el detalle — no se automatiza aquí porque implica un
-- cambio de código + despliegue, no una migración de datos.
-- =============================================================================


-- =============================================================================
-- SECCIÓN 0 — PARÁMETROS: EDITAR ANTES DE EJECUTAR
-- =============================================================================
-- @nuevoTenantId: UUID v4 real del tenant destino. Generar con uuidv4() del
--   paquete `uuid` de Node (mismo generador que usa toda la app) — nunca
--   incremental, nunca a mano. Ejemplo de cómo generarlo desde una terminal:
--   node -e "console.log(require('uuid').v4())"
-- @empresaNombre / @empresaSlug: datos reales del cliente/empresa.
-- @planInicial: 'free', 'trial', 'professional' o 'business' según el plan
--   contratado — debe coincidir con las claves de AI_DEFAULTS_BY_PLAN en
--   backend/src/config/constants.js.
DECLARE @nuevoTenantId NVARCHAR(50)  = 'REEMPLAZAR-CON-UUID-V4-REAL';
DECLARE @empresaNombre NVARCHAR(200) = 'REEMPLAZAR-CON-NOMBRE-EMPRESA';
DECLARE @empresaSlug   NVARCHAR(100) = 'reemplazar-con-slug-unico';
DECLARE @planInicial   NVARCHAR(50)  = 'professional';

-- Guard: aborta si alguien corre el archivo sin editar los parámetros de arriba.
-- No hay forma de que este script haga daño con los valores placeholder
-- (el INSERT de la sección 1 fallaría igual por longitud/formato), pero este
-- guard da un mensaje de error explícito en vez de un fallo confuso a mitad
-- de la sección 3.
IF @nuevoTenantId = 'REEMPLAZAR-CON-UUID-V4-REAL'
   OR @empresaNombre = 'REEMPLAZAR-CON-NOMBRE-EMPRESA'
   OR @empresaSlug = 'reemplazar-con-slug-unico'
BEGIN
    RAISERROR('migrate_default_tenant.sql: reemplaza los 4 parámetros de la SECCIÓN 0 antes de ejecutar este script. No se modificó ningún dato.', 16, 1);
    RETURN;
END

-- Guard adicional: si el tenant destino ya existe, no tiene sentido continuar
-- con un slug/nombre que ya está en uso — evita un INSERT duplicado confuso.
IF EXISTS (SELECT 1 FROM dbo.tenants WHERE id = @nuevoTenantId)
BEGIN
    PRINT 'AVISO: el tenant ' + @nuevoTenantId + ' ya existe en dbo.tenants — se omite el INSERT de la Sección 1 y se continúa con los pasos 2-4 (idempotentes).';
END


-- =============================================================================
-- SECCIÓN 1 — Crear el tenant real (paso 3.1 del documento madre)
-- =============================================================================
IF NOT EXISTS (SELECT 1 FROM dbo.tenants WHERE id = @nuevoTenantId)
BEGIN
    INSERT INTO dbo.tenants (id, name, slug, [plan], maxAgents, isActive, createdAt)
    VALUES (
        @nuevoTenantId,
        @empresaNombre,
        @empresaSlug,
        @planInicial,
        10,
        1,
        SYSUTCDATETIME()
    );
END


-- =============================================================================
-- SECCIÓN 2 — Migrar usuarios existentes como miembros del nuevo tenant
-- (paso 3.2 del documento madre)
-- Usuarios con role='admin' en dbo.users pasan a 'owner'; el resto a 'agent'.
-- Idempotente: NOT EXISTS evita duplicar membresías si el script se corre 2 veces.
-- =============================================================================
INSERT INTO dbo.tenant_members (id, tenantId, userId, role, isActive, joinedAt)
SELECT
    NEWID(),
    @nuevoTenantId,
    u.id,
    CASE WHEN u.role = 'admin' THEN 'owner' ELSE 'agent' END,
    1,
    SYSUTCDATETIME()
FROM dbo.users u
WHERE NOT EXISTS (
    SELECT 1 FROM dbo.tenant_members tm
    WHERE tm.tenantId = @nuevoTenantId AND tm.userId = u.id
);


-- =============================================================================
-- SECCIÓN 3 — Migrar datos de negocio del tenant 'default' al tenant real
-- (paso 3.3 del documento madre)
--
-- Envuelta en TRY/CATCH + transacción explícita: si cualquier UPDATE falla
-- (FK violation, timeout, deadlock), se hace ROLLBACK completo y ningún dato
-- queda en un estado intermedio (mitad migrado, mitad en 'default').
-- =============================================================================
BEGIN TRY
    BEGIN TRANSACTION;

    UPDATE dbo.conversations                    SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
    UPDATE dbo.messages                         SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
    UPDATE dbo.contacts                         SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
    UPDATE dbo.whatsapp_channels                SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
    UPDATE dbo.telegram_channels                SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
    UPDATE dbo.instagram_channels                SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
    UPDATE dbo.tenant_assignment_config         SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
    UPDATE dbo.tags                              SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
    UPDATE dbo.conversation_tags                SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
    UPDATE dbo.ai_configs                        SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
    UPDATE dbo.ai_interactions                   SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
    UPDATE dbo.workflows                         SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
    UPDATE dbo.knowledge_base                    SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
    UPDATE dbo.pqr_tickets                       SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
    UPDATE dbo.agent_capacity                    SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
    UPDATE dbo.contact_custom_field_definitions  SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
    UPDATE dbo.contact_channels                  SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
    UPDATE dbo.pipeline_stages                   SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
    UPDATE dbo.conversation_statuses             SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
    UPDATE dbo.quick_replies                     SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
    UPDATE dbo.api_tokens                        SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
    UPDATE dbo.roles                             SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
    UPDATE dbo.tenant_invitations                SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
    UPDATE dbo.notifications                     SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
    UPDATE dbo.billing_events                    SET tenantId = @nuevoTenantId WHERE tenantId = 'default';

    COMMIT TRANSACTION;
    PRINT 'SECCIÓN 3: migración de datos de negocio completada y confirmada (COMMIT).';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;

    DECLARE @errMsg NVARCHAR(4000) = ERROR_MESSAGE();
    DECLARE @errLine INT = ERROR_LINE();
    RAISERROR('SECCIÓN 3: migración de datos falló y se hizo ROLLBACK completo. Ningún dato quedó a medio migrar. Error original (línea %d): %s', 16, 1, @errLine, @errMsg);
END CATCH


-- =============================================================================
-- SECCIÓN 4 — Verificar la migración (paso 3.4 del documento madre)
-- Resultado esperado: todos los conteos en 0. Si alguna tabla tiene conteo > 0,
-- la transacción de la Sección 3 no llegó a esa tabla o falló — revisar el
-- mensaje de la Sección 3 antes de reintentar.
-- =============================================================================
SELECT 'conversations'                  AS tabla, COUNT(*) AS registros_default FROM dbo.conversations                   WHERE tenantId = 'default'
UNION ALL
SELECT 'messages',                                COUNT(*)                     FROM dbo.messages                        WHERE tenantId = 'default'
UNION ALL
SELECT 'contacts',                                 COUNT(*)                     FROM dbo.contacts                        WHERE tenantId = 'default'
UNION ALL
SELECT 'whatsapp_channels',                       COUNT(*)                     FROM dbo.whatsapp_channels              WHERE tenantId = 'default'
UNION ALL
SELECT 'telegram_channels',                       COUNT(*)                     FROM dbo.telegram_channels              WHERE tenantId = 'default'
UNION ALL
SELECT 'instagram_channels',                      COUNT(*)                     FROM dbo.instagram_channels             WHERE tenantId = 'default'
UNION ALL
SELECT 'tenant_assignment_config',                COUNT(*)                     FROM dbo.tenant_assignment_config       WHERE tenantId = 'default'
UNION ALL
SELECT 'tags',                                     COUNT(*)                     FROM dbo.tags                            WHERE tenantId = 'default'
UNION ALL
SELECT 'conversation_tags',                       COUNT(*)                     FROM dbo.conversation_tags              WHERE tenantId = 'default'
UNION ALL
SELECT 'ai_configs',                               COUNT(*)                     FROM dbo.ai_configs                     WHERE tenantId = 'default'
UNION ALL
SELECT 'ai_interactions',                         COUNT(*)                     FROM dbo.ai_interactions                WHERE tenantId = 'default'
UNION ALL
SELECT 'workflows',                                COUNT(*)                     FROM dbo.workflows                      WHERE tenantId = 'default'
UNION ALL
SELECT 'knowledge_base',                          COUNT(*)                     FROM dbo.knowledge_base                 WHERE tenantId = 'default'
UNION ALL
SELECT 'pqr_tickets',                             COUNT(*)                     FROM dbo.pqr_tickets                    WHERE tenantId = 'default'
UNION ALL
SELECT 'agent_capacity',                          COUNT(*)                     FROM dbo.agent_capacity                 WHERE tenantId = 'default'
UNION ALL
SELECT 'contact_custom_field_definitions',        COUNT(*)                     FROM dbo.contact_custom_field_definitions WHERE tenantId = 'default'
UNION ALL
SELECT 'contact_channels',                        COUNT(*)                     FROM dbo.contact_channels               WHERE tenantId = 'default'
UNION ALL
SELECT 'pipeline_stages',                         COUNT(*)                     FROM dbo.pipeline_stages                WHERE tenantId = 'default'
UNION ALL
SELECT 'conversation_statuses',                   COUNT(*)                     FROM dbo.conversation_statuses          WHERE tenantId = 'default'
UNION ALL
SELECT 'quick_replies',                           COUNT(*)                     FROM dbo.quick_replies                  WHERE tenantId = 'default'
UNION ALL
SELECT 'api_tokens',                              COUNT(*)                     FROM dbo.api_tokens                     WHERE tenantId = 'default'
UNION ALL
SELECT 'roles',                                    COUNT(*)                     FROM dbo.roles                          WHERE tenantId = 'default'
UNION ALL
SELECT 'tenant_invitations',                      COUNT(*)                     FROM dbo.tenant_invitations             WHERE tenantId = 'default'
UNION ALL
SELECT 'notifications',                           COUNT(*)                     FROM dbo.notifications                  WHERE tenantId = 'default'
UNION ALL
SELECT 'billing_events',                          COUNT(*)                     FROM dbo.billing_events                 WHERE tenantId = 'default';

-- =============================================================================
-- SECCIÓN 5 — Verificar membresía activa (mitigación del riesgo #1 de la tabla
-- "Riesgos y mitigaciones" del documento madre: usuario sin fila activa en
-- tenant_members queda sin acceso tras activar MULTI_TENANT_STRICT=true).
-- Resultado esperado: 0 filas (ningún usuario sin membresía activa en el tenant real).
-- =============================================================================
SELECT u.id, u.username, u.email
FROM dbo.users u
WHERE NOT EXISTS (
    SELECT 1 FROM dbo.tenant_members tm
    WHERE tm.userId = u.id AND tm.tenantId = @nuevoTenantId AND tm.isActive = 1
);

-- =============================================================================
-- PRÓXIMO PASO MANUAL (no es SQL, no está en este archivo):
-- Aplicar el paso 3.5 de docs/MULTITENANT_ACTIVATION_CRITERIA.md — decidir
-- Opción A (DEFAULT_TENANT_ID = UUID real, instancia de un solo cliente) u
-- Opción B (mantener 'default' como tenant especial de fallback de webhooks,
-- requiere multi-webhook por tenant) y aplicar el cambio correspondiente en
-- backend/src/config/constants.js / .env de producción.
-- =============================================================================
