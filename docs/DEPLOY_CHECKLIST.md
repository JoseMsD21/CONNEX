# CONNEX — Deploy Checklist de Produccion

> **Propósito:** Guía ejecutable paso a paso para preparar un servidor de producción nuevo.
> Lee `docs/DEPLOYMENT.md` para contexto adicional y `docs/SECURITY.md` para el checklist de seguridad completo.
> **Ultima actualización:** 2026-07-01

---

## Bloque 1 — Variables de Entorno de Produccion (.env)

**Nunca sobreescribas el archivo `.env` con este contenido.** Crea un archivo nuevo llamado `backend/.env` a partir de `backend/.env.example`:

```bash
cp backend/.env.example backend/.env
```

Luego edita `backend/.env` con los valores reales. A continuación se documenta qué es obligatorio y qué es opcional.

### 1.1 Variables OBLIGATORIAS (el servidor no arranca o es inseguro sin ellas)

| Variable | Cómo obtenerla | Notas |
|----------|---------------|-------|
| `NODE_ENV` | Establecer literalmente a `production` | Activa flag `Secure` en cookies, TLS en SQL Server y headers de seguridad estrictos |
| `HOST` | Establecer literalmente a `0.0.0.0` | En Docker / VPS / Railway: expone el puerto del contenedor |
| `PORT` | Establecer a `4000` (o el que uses) | Puerto en que escucha Fastify |
| `JWT_SECRET` | `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` | Mínimo 32 caracteres. El servidor no arranca si falta. Debe ser diferente al valor que haya existido en git. |
| `CORS_ORIGIN` | URL exacta del frontend en producción | Ejemplo: `https://app.tuempresa.com`. Sin trailing slash. Nunca usar `*`. Para múltiples dominios separar con coma. |
| `MSSQL_SERVER` | Hostname del servidor SQL Server | En Docker Compose: `sqlserver`. En VPS externo: dirección IP o hostname. |
| `MSSQL_DATABASE` | Nombre de la base de datos de producción | Recomendado: `connex_prod` |
| `MSSQL_USER` | Usuario SQL Server con permisos mínimos | Nunca usar `sa` en producción |
| `MSSQL_PASSWORD` | Contraseña segura (mín. 8 chars, mayús+minús+dígito+símbolo) | Diferente a la de desarrollo |
| `MULTI_TENANT_STRICT` | `false` para single-tenant; `true` para multi-tenant con membresías verificadas | Ver Bloque 3 antes de activar `true` |

### 1.2 Variables OPCIONALES — IA (fallan silenciosamente si no están definidas)

| Variable | Para qué sirve | Cómo obtenerla |
|----------|---------------|----------------|
| `ANTHROPIC_API_KEY` | Respuestas automáticas con Claude. Sin esta variable el módulo IA corre en modo demo. | https://console.anthropic.com |
| `AI_DEFAULT_MODEL` | Modelo Claude a usar. Default: `claude-sonnet-4-6` | Opciones: `claude-haiku-4-5` (más económico), `claude-sonnet-4-6` (recomendado) |
| `AI_MAX_TOKENS_PER_REPLY` | Límite de tokens por respuesta. Default: `500` | Reducir para controlar costos |
| `OPENAI_API_KEY` | Solo si un tenant usa `ai_configs.provider = 'openai'` | https://platform.openai.com/api-keys |
| `GROQ_API_KEY` | Proveedor IA para planes Trial y Básico | https://console.groq.com/keys |
| `GOOGLE_AI_KEY` | Proveedor Gemini para el plan Profesional | https://aistudio.google.com/app/apikey |

### 1.3 Variables OPCIONALES — Canales de mensajería

| Variable | Canal | Notas |
|----------|-------|-------|
| `WHATSAPP_PHONE_NUMBER_ID` | WhatsApp | También configurable desde Settings → Integraciones |
| `WHATSAPP_BUSINESS_ACCOUNT_ID` | WhatsApp | — |
| `WHATSAPP_ACCESS_TOKEN` | WhatsApp | Nunca devolver en GET |
| `WHATSAPP_VERIFY_TOKEN` | WhatsApp | Lo define el operador; Meta lo usa para verificar el webhook |
| `TELEGRAM_BOT_TOKEN` | Telegram | Obtener de @BotFather. Nunca devolver en GET |
| `TELEGRAM_WEBHOOK_SECRET` | Telegram | Token secreto para validar que los updates son de Telegram |
| `APP_URL` | Telegram | URL pública del backend. Ejemplo: `https://api.tudominio.com`. Requerida para auto-registrar el webhook de Telegram. |
| `FACEBOOK_PAGE_ID` | Facebook Messenger | — |
| `FACEBOOK_ACCESS_TOKEN` | Facebook Messenger | Nunca devolver en GET |
| `FACEBOOK_VERIFY_TOKEN` | Facebook Messenger | Lo define el operador |
| `FACEBOOK_APP_SECRET` | Facebook Messenger | Para verificación HMAC-SHA256 |

### 1.4 Variables OPCIONALES — Billing (Stripe y Wompi)

Los features de pago fallan silenciosamente si estas variables no están definidas. No bloquean el arranque.

| Variable | Notas |
|----------|-------|
| `STRIPE_SECRET_KEY` | Usar `sk_live_...` en producción, nunca `sk_test_...` |
| `STRIPE_WEBHOOK_SECRET` | Obtener desde Stripe Dashboard al crear el endpoint |
| `STRIPE_PRICE_FREE` | Price ID del plan Free en Stripe (modo live) |
| `STRIPE_PRICE_PRO` | Price ID del plan Pro en Stripe (modo live) |
| `STRIPE_PRICE_BUSINESS` | Price ID del plan Business en Stripe (modo live) |
| `STRIPE_PRICE_ENTERPRISE` | Price ID del plan Enterprise en Stripe (modo live) |
| `WOMPI_PRIVATE_KEY` | Usar `prv_prod_...` en producción, nunca `prv_test_...` |
| `WOMPI_PUBLIC_KEY` | — |
| `WOMPI_EVENTS_SECRET` | Secreto para verificar firmas HMAC-SHA256 de webhooks Wompi |
| `WOMPI_ENV` | `sandbox` en staging; `production` en producción |

### 1.5 Variables OPCIONALES — Infraestructura y Observabilidad

| Variable | Para qué sirve | Si no está definida |
|----------|---------------|---------------------|
| `REDIS_URL` | BullMQ para cola de mensajes + refreshTokenStore persistente | Cola in-process (sin persistencia entre reinicios); sesiones se pierden al reiniciar |
| `MEILISEARCH_URL` | Búsqueda full-text en `/api/search` | Módulo no-op: responde con resultados vacíos |
| `MEILISEARCH_MASTER_KEY` | Autenticación del servidor Meilisearch | Sin ella Meilisearch no arranca con autenticación |
| `GLITCHTIP_DSN` | Error tracking (alternativa a Sentry) | Módulo no-op: errores solo van a stdout |
| `AXIOM_TOKEN` | Logs centralizados en Axiom | Logs solo van a stdout |
| `ENCRYPTION_KEY` | Cifrado AES-256-CBC para API keys BYOK Enterprise | `encryptApiKey()` lanza error si un tenant intenta guardar su API key propia. Generar: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |

### 1.6 Variables para el Seed de usuarios (ver Bloque 5)

Solo necesarias cuando se ejecuta `npm run seed`. En producción con `NODE_ENV=production`, el script falla con error explícito si alguna falta:

```
SEED_ADMIN_PASSWORD=<contraseña-segura>
SEED_SUBADMIN_PASSWORD=<contraseña-segura>
SEED_BACKUP_ADMIN_PASSWORD=<contraseña-segura>
SEED_TESTER1_PASSWORD=<contraseña-segura>
SEED_TESTER2_PASSWORD=<contraseña-segura>
SEED_DEMO_PASSWORD=<contraseña-segura>
SEED_TEST_USER_PASSWORD=<contraseña-segura>
```

---

## Bloque 2 — Instalar Dependencias del Backend

En el servidor de producción (o dentro del contenedor), instalar dependencias con:

```bash
cd backend && npm install
```

Si el entorno es limpio y no existe `node_modules/`:

```bash
cd backend && npm install --omit=dev
```

Verificar que el motor de Node.js cumple el requisito mínimo antes de instalar:

```bash
node --version
# Debe ser >= 18.19.0
```

En Docker el `Dockerfile` de `backend/` ya ejecuta `npm install` automáticamente durante el build. En Railway la imagen se construye con el `Dockerfile` del directorio `backend/` al hacer push a `main`.

---

## Bloque 3 — Migracion del Tenant 'default'

> **Cuándo ejecutar este bloque:** Solo si quieres activar `MULTI_TENANT_STRICT=true` (modo multi-tenant real). Si vas a operar en modo single-tenant con `MULTI_TENANT_STRICT=false`, este bloque es opcional.

### Paso 0 — Inicializar la base de datos (obligatorio siempre)

Este paso es necesario antes del primer arranque del servidor, independientemente del modo multi-tenant. Crea todas las tablas si no existen (idempotente):

```bash
# Fuera de Docker:
cd backend && node src/db/initDb.js

# Dentro de Docker:
docker-compose exec backend node src/db/initDb.js
```

### Paso 3.1 — Crear el tenant real con un UUID

Conectarse a SQL Server y ejecutar el siguiente script. Reemplazar los valores entre `<>`:

```sql
DECLARE @nuevoTenantId NVARCHAR(50) = '<UUID-GENERADO-CON-UUIDV4>';
-- Generar el UUID con: node -e "const {v4}=require('uuid'); console.log(v4())"

INSERT INTO dbo.tenants (id, name, slug, plan, maxAgents, isActive, createdAt)
VALUES (
  @nuevoTenantId,
  '<NOMBRE_DE_LA_EMPRESA>',
  '<slug-unico-sin-espacios>',
  'professional',  -- o 'free' segun el plan
  10,
  1,
  SYSUTCDATETIME()
);
```

### Paso 3.2 — Migrar usuarios existentes como miembros del tenant real

```sql
DECLARE @nuevoTenantId NVARCHAR(50) = '<MISMO-UUID-DEL-PASO-3.1>';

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
```

### Paso 3.3 — Migrar datos de negocio (dentro de una transaccion)

> ADVERTENCIA: Ejecutar en ventana de mantenimiento. Hacer backup de la base de datos antes.

```sql
DECLARE @nuevoTenantId NVARCHAR(50) = '<MISMO-UUID-DEL-PASO-3.1>';

BEGIN TRANSACTION;

UPDATE dbo.conversations            SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
UPDATE dbo.messages                 SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
UPDATE dbo.contacts                 SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
UPDATE dbo.whatsapp_channels        SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
UPDATE dbo.telegram_channels        SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
UPDATE dbo.instagram_channels       SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
UPDATE dbo.tenant_assignment_config SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
UPDATE dbo.tags                     SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
UPDATE dbo.conversation_tags        SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
UPDATE dbo.ai_configs               SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
UPDATE dbo.ai_interactions          SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
UPDATE dbo.workflows                SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
UPDATE dbo.knowledge_base           SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
UPDATE dbo.pqr_tickets              SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
UPDATE dbo.agent_capacity           SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
UPDATE dbo.contact_custom_field_definitions SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
UPDATE dbo.contact_channels         SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
UPDATE dbo.pipeline_stages          SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
UPDATE dbo.conversation_statuses    SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
UPDATE dbo.quick_replies            SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
UPDATE dbo.api_tokens               SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
UPDATE dbo.roles                    SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
UPDATE dbo.tenant_invitations       SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
UPDATE dbo.notifications            SET tenantId = @nuevoTenantId WHERE tenantId = 'default';
UPDATE dbo.billing_events           SET tenantId = @nuevoTenantId WHERE tenantId = 'default';

COMMIT TRANSACTION;
```

### Paso 3.4 — Verificar que no quedan registros con tenantId='default'

```sql
DECLARE @nuevoTenantId NVARCHAR(50) = '<MISMO-UUID-DEL-PASO-3.1>';

SELECT 'conversations'           AS tabla, COUNT(*) AS registros_default FROM dbo.conversations        WHERE tenantId = 'default'
UNION ALL SELECT 'messages',              COUNT(*)                        FROM dbo.messages             WHERE tenantId = 'default'
UNION ALL SELECT 'contacts',              COUNT(*)                        FROM dbo.contacts             WHERE tenantId = 'default'
UNION ALL SELECT 'whatsapp_channels',     COUNT(*)                        FROM dbo.whatsapp_channels   WHERE tenantId = 'default'
UNION ALL SELECT 'telegram_channels',     COUNT(*)                        FROM dbo.telegram_channels   WHERE tenantId = 'default'
UNION ALL SELECT 'instagram_channels',    COUNT(*)                        FROM dbo.instagram_channels  WHERE tenantId = 'default'
UNION ALL SELECT 'ai_configs',            COUNT(*)                        FROM dbo.ai_configs          WHERE tenantId = 'default'
UNION ALL SELECT 'workflows',             COUNT(*)                        FROM dbo.workflows           WHERE tenantId = 'default'
UNION ALL SELECT 'knowledge_base',        COUNT(*)                        FROM dbo.knowledge_base      WHERE tenantId = 'default'
UNION ALL SELECT 'pqr_tickets',           COUNT(*)                        FROM dbo.pqr_tickets         WHERE tenantId = 'default'
UNION ALL SELECT 'pipeline_stages',       COUNT(*)                        FROM dbo.pipeline_stages     WHERE tenantId = 'default'
UNION ALL SELECT 'conversation_statuses', COUNT(*)                        FROM dbo.conversation_statuses WHERE tenantId = 'default';

-- Resultado esperado: todos los conteos en 0
-- Si alguna tabla tiene conteo > 0, el paso 3.3 falló — verificar y relanzar.
```

### Paso 3.5 — Actualizar DEFAULT_TENANT_ID y activar MULTI_TENANT_STRICT=true

Agregar al `.env` de producción:

```
DEFAULT_TENANT_ID=<UUID-DEL-PASO-3.1>
MULTI_TENANT_STRICT=true
```

Reiniciar el servidor y verificar con:

```bash
curl https://<tu-dominio>/api/health
# Respuesta esperada: { "status": "ok" }
```

Consultar los criterios Go/No-Go completos en `docs/MULTITENANT_ACTIVATION_CRITERIA.md` antes de activar `MULTI_TENANT_STRICT=true`.

---

## Bloque 4 — VAPID Keys para Notificaciones Push (OPCIONAL)

> Solo necesario si quieres activar notificaciones Web Push nativas del browser. Si no las usas, este bloque completo se puede saltar — el módulo corre en modo no-op sin errores.

### Generar las claves una sola vez

```bash
npx web-push generate-vapid-keys
```

Salida esperada:

```
Public Key:
BExamplePublicKeyBase64UrlEncoded...

Private Key:
ExamplePrivateKeyBase64UrlEncoded...
```

### Agregar al .env de producción

```
VAPID_PUBLIC_KEY=<Public Key del comando anterior>
VAPID_PRIVATE_KEY=<Private Key del comando anterior>
VAPID_EMAIL=mailto:ops@tu-dominio.com
```

Notas importantes:
- `VAPID_PUBLIC_KEY` y `VAPID_PRIVATE_KEY` son un par. No se pueden mezclar entre entornos o entre generaciones.
- `VAPID_PUBLIC_KEY` se expone al browser en `GET /api/push/vapid-public-key` — no es secreto.
- `VAPID_PRIVATE_KEY` nunca debe aparecer en logs ni en respuestas.
- Si rotas las claves, los dispositivos suscritos perderán las notificaciones hasta que vuelvan a suscribirse.

---

## Bloque 5 — Integraciones de Terceros Opcionales

Los features que dependen de estas variables fallan silenciosamente si las variables no están presentes. El servidor arranca y el resto del sistema funciona con normalidad.

### Stripe (pagos internacionales)

1. Crear cuenta en https://dashboard.stripe.com
2. Crear productos: Básico, Profesional, Business (precios en USD: $19, $69, $149)
3. Obtener los Price IDs de cada plan (modo live)
4. Configurar en `.env`:
   ```
   STRIPE_SECRET_KEY=sk_live_...
   STRIPE_PUBLISHABLE_KEY=pk_live_...
   STRIPE_WEBHOOK_SECRET=whsec_...
   STRIPE_PRICE_FREE=price_...
   STRIPE_PRICE_PRO=price_...
   STRIPE_PRICE_BUSINESS=price_...
   STRIPE_PRICE_ENTERPRISE=price_...
   ```
5. Registrar el webhook en Stripe Dashboard apuntando a `https://tu-dominio.com/api/billing/stripe-webhook` con eventos: `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.payment_failed`.

### Wompi (pagos en Colombia)

1. Crear cuenta en https://comercios.wompi.co con NIT real de la empresa
2. Obtener claves de producción desde Configuración → Llaves de API
3. Configurar en `.env`:
   ```
   WOMPI_PUBLIC_KEY=pub_prod_...
   WOMPI_PRIVATE_KEY=prv_prod_...
   WOMPI_EVENTS_SECRET=prod_events_...
   WOMPI_ENV=production
   ```
4. Registrar webhook en Wompi apuntando a `https://tu-dominio.com/api/billing/wompi-webhook`.

### Groq

1. Crear cuenta en https://console.groq.com/keys
2. Configurar en `.env`:
   ```
   GROQ_API_KEY=gsk_...
   ```
3. Sin esta variable los tenants con `ai_configs.provider = 'groq'` quedan sin respuestas automáticas.

### OpenAI

1. Obtener API key en https://platform.openai.com/api-keys
2. Configurar en `.env`:
   ```
   OPENAI_API_KEY=sk-...
   ```
3. Solo necesaria si un tenant tiene `ai_configs.provider = 'openai'`.

---

## Bloque 6 — Orden de Operaciones en el Primer Deploy

Ejecutar en este orden exacto:

```
[ ] 1. Configurar backend/.env con las variables OBLIGATORIAS (Bloque 1.1)
[ ] 2. cd backend && npm install (Bloque 2)
[ ] 3. Levantar contenedores: docker-compose up -d --build
[ ] 4. Esperar a que SQL Server esté healthy: docker-compose ps
[ ] 5. Inicializar base de datos: docker-compose exec backend node src/db/initDb.js
[ ] 6. Definir SEED_* passwords en .env
[ ] 7. Ejecutar seed: docker-compose exec backend node src/db/seed.js
[ ] 8. Verificar: curl http://localhost:4000/api/health → { "status": "ok" }
[ ] 9. Verificar login: POST /api/auth/login con admin@connex.io
[ ] 10. (Opcional) Ejecutar migración de tenant 'default' (Bloque 3) si se activa multi-tenant
[ ] 11. (Opcional) Configurar VAPID keys (Bloque 4) si se quiere push nativo
[ ] 12. (Opcional) Configurar Stripe / Wompi / Groq / OpenAI (Bloque 5) según features activos
```

### Comando de verificacion final

```bash
# Verificar que el servidor esta vivo
curl https://<tu-dominio>/api/health

# Verificar login del administrador
curl -X POST https://<tu-dominio>/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@connex.io","password":"<SEED_ADMIN_PASSWORD>"}'
# Respuesta esperada: { "success": true, "data": { "user": { ... } } }
```

---

## Referencia Rapida de Comandos Docker

```bash
# Iniciar todos los servicios
docker-compose up -d --build

# Ver estado de contenedores
docker-compose ps

# Ver logs del backend en tiempo real
docker-compose logs -f backend

# Inicializar base de datos
docker-compose exec backend node src/db/initDb.js

# Ejecutar seed de usuarios
docker-compose exec backend node src/db/seed.js

# Verificar que el backend está vivo
curl http://localhost:4000/api/health

# Detener todos los servicios (datos persisten)
docker-compose down

# Detener y eliminar volumenes — BORRA TODOS LOS DATOS de SQL Server
docker-compose down -v
```

---

## Referencia: Documentacion Relacionada

| Doc | Contenido |
|-----|----------|
| `docs/DEPLOYMENT.md` | Guía de deploy completa: Railway, VPS, Docker |
| `docs/SECURITY.md` | Pre-deploy security checklist completo |
| `docs/MULTITENANT_ACTIVATION_CRITERIA.md` | Criterios Go/No-Go para activar MULTI_TENANT_STRICT=true |
| `docs/DEVELOPMENT.md` | Setup del entorno local |
| `backend/.env.example` | Plantilla canónica de todas las variables |
