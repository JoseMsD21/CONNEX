# CONNEX — Deployment Guide

This document covers production deployment only.
For local development setup, see `docs/DEVELOPMENT.md`.

---

## 1. Variables de entorno

Todas las variables se leen desde `backend/.env` (o desde el panel de secrets del hosting).
La plantilla canonica es `backend/.env.example`.

| Variable | Requerida en prod | Valor de ejemplo | Descripcion |
|---|---|---|---|
| `NODE_ENV` | OBLIGATORIA | `production` | Activa flag `Secure` en cookies y cabeceras de seguridad estrictas. |
| `PORT` | OBLIGATORIA | `4000` | Puerto en el que escucha el servidor Fastify. |
| `HOST` | OBLIGATORIA | `0.0.0.0` | En Docker y VPS debe ser `0.0.0.0` para exponer el puerto del contenedor. |
| `CORS_ORIGIN` | OBLIGATORIA | `https://app.connex.io` | Dominio exacto del frontend. Sin trailing slash. Nunca `*` en produccion. |
| `JWT_SECRET` | OBLIGATORIA | *(cadena aleatoria ≥ 32 chars)* | El servidor no arranca si esta variable no esta definida. Generar con: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` |
| `MSSQL_SERVER` | OBLIGATORIA | `sqlserver` (Docker) / `db.host` (VPS) | Hostname del servidor SQL Server. En docker-compose, usar el nombre del servicio (`sqlserver`). |
| `MSSQL_DATABASE` | OBLIGATORIA | `connex_prod` | Nombre de la base de datos. |
| `MSSQL_USER` | OBLIGATORIA | `connex_app` | Usuario de SQL Server. No usar `sa` en produccion. |
| `MSSQL_PASSWORD` | OBLIGATORIA | *(contraseña segura)* | Minimo 8 caracteres, mayuscula, minuscula, digito y simbolo (politica SQL Server). |
| `MSSQL_INSTANCE` | Opcional | — | Alternativa a incluir `\INSTANCIA` en `MSSQL_SERVER`. |
| `MSSQL_PORT` | Opcional | `1433` | Solo para instancias por defecto sin nombre. No usar junto con nombre de instancia. |
| `MSSQL_TRUSTED_CONNECTION` | Opcional | `false` | `true` para autenticacion Windows (Kerberos/NTLM) en SQL Server local. En produccion (Railway/cloud) dejar en `false` o ausente — la autenticacion SQL es la unica soportada en contenedores Linux. |
| `MSSQL_POOL_MAX` | Opcional | `10` | Maximo de conexiones simultaneas al pool. Default: 10. |
| `MULTI_TENANT_STRICT` | OBLIGATORIA | `false` / `true` | `false` en single-tenant (acepta `tenantId=default`). `true` en multi-tenant real. Ver seccion 4. |
| `ANTHROPIC_API_KEY` | Opcional | `sk-ant-...` | Requerida para respuestas automaticas con IA. Sin este valor el modulo de IA corre en modo demo. Obtener en https://console.anthropic.com |
| `AI_DEFAULT_MODEL` | Opcional | `claude-sonnet-4-6` | Modelo Claude a usar. Opciones: `claude-haiku-4-5` (mas economico), `claude-sonnet-4-6` (recomendado). Default: `claude-sonnet-4-6`. |
| `AI_MAX_TOKENS_PER_REPLY` | Opcional | `500` | Limite de tokens por respuesta generada. Default: 500. Reducir para controlar costos. |
| `REDIS_URL` | Opcional | `redis://localhost:6379` | URL de Redis para BullMQ. Si no esta definida, la cola de mensajes corre in-process. |
| `OPENAI_API_KEY` | Opcional | `sk-...` | Requerida solo si un tenant tiene `ai_configs.provider = 'openai'`. Sin este valor, solo el proveedor Claude esta disponible. |
| `STRIPE_SECRET_KEY` | Opcional | `sk_live_...` | API key secreta de Stripe para billing (Fase 6E). Sin este valor el módulo de billing Stripe corre en modo no-op. En producción usar `sk_live_...`, nunca `sk_test_...`. |
| `STRIPE_WEBHOOK_SECRET` | Opcional | `whsec_...` | Secret HMAC para verificar webhooks de Stripe. Obtener desde el dashboard de Stripe al crear el endpoint. |
| `STRIPE_PRICE_FREE` | Opcional | `price_...` | Price ID del plan Free en Stripe Dashboard. |
| `STRIPE_PRICE_PRO` | Opcional | `price_...` | Price ID del plan Pro en Stripe Dashboard. |
| `STRIPE_PRICE_BUSINESS` | Opcional | `price_...` | Price ID del plan Business en Stripe Dashboard. |
| `STRIPE_PRICE_ENTERPRISE` | Opcional | `price_...` | Price ID del plan Enterprise en Stripe Dashboard. |
| `WOMPI_PRIVATE_KEY` | Opcional | `prv_prod_...` | API key privada de Wompi para pagos en Colombia. En producción usar `prv_prod_...`, nunca `prv_test_...`. |
| `WOMPI_PUBLIC_KEY` | Opcional | `pub_prod_...` | API key pública de Wompi. |
| `ENCRYPTION_KEY` | Opcional* | *(hex de 64 chars)* | Clave AES-256-CBC para encriptar API keys de tenants BYOK en DB. *Obligatoria si algún tenant Enterprise usa clave propia (BYOK).* Generar con: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `VAPID_PUBLIC_KEY` | Opcional | — | Clave pública VAPID para notificaciones Web Push. Generar con `npx web-push generate-vapid-keys`. |
| `VAPID_PRIVATE_KEY` | Opcional | — | Clave privada VAPID para notificaciones Web Push. Nunca exponer al frontend. |
| `VAPID_EMAIL` | Opcional | `mailto:ops@tu-dominio.com` | Email identificador del servidor para notificaciones push. Formato `mailto:...`. |
| `GROQ_API_KEY` | Opcional | `gsk_...` | API key de Groq para proveedor IA de planes Trial y Básico. |
| `GOOGLE_AI_KEY` | Opcional | `AI...` | API key de Google AI Studio (Gemini) para el plan Profesional. |
| `GLITCHTIP_DSN` | Opcional | `https://key@glitchtip.host/id` | DSN para error tracking con GlitchTip. Sin este valor `errorTracker.js` corre en modo no-op silencioso. |
| `AXIOM_TOKEN` | Opcional | — | Token de Axiom para agregación de logs estructurados. Sin este valor los logs van solo a stdout. |
| `MEILISEARCH_URL` | Opcional | `http://meilisearch:7700` | URL del servidor Meilisearch. Sin este valor `/api/search` responde con resultados vacíos (no-op). |
| `MEILISEARCH_MASTER_KEY` | Opcional | — | Clave maestra del servidor Meilisearch. Requerida si Meilisearch usa autenticación. |
| `WHATSAPP_PHONE_NUMBER_ID` | Opcional | `1234567890` | ID del numero de telefono en Meta. Tambien configurable desde el dashboard (Settings → Integraciones). |
| `WHATSAPP_BUSINESS_ACCOUNT_ID` | Opcional | `0987654321` | ID de la cuenta de negocio en Meta. |
| `WHATSAPP_ACCESS_TOKEN` | Opcional | `EAAa...` | Token de acceso permanente de Meta. Nunca se devuelve en respuestas GET. |
| `WHATSAPP_VERIFY_TOKEN` | Opcional | *(string que tu defines)* | Token de verificacion del webhook de WhatsApp. Lo define el operador; Meta lo usa para verificar el endpoint. |
| `TELEGRAM_BOT_TOKEN` | Opcional | `123456:ABC-DEF...` | Token del bot obtenido desde @BotFather. Nunca se devuelve en respuestas GET. |
| `TELEGRAM_WEBHOOK_SECRET` | Opcional | *(string que tu defines)* | Token secreto para validar que los updates provienen de Telegram. |
| `SEED_ADMIN_PASSWORD` | Opcional* | *(contraseña segura)* | Contrasena del usuario `admin@connex.io` al correr `npm run seed`. *En produccion es OBLIGATORIA si se ejecuta el seed — el script lanza error si no esta definida con `NODE_ENV=production`.* |
| `SEED_SUBADMIN_PASSWORD` | Opcional* | *(contraseña segura)* | Contrasena del usuario `subadmin@connex.io`. Misma politica que `SEED_ADMIN_PASSWORD`. |
| `SEED_BACKUP_ADMIN_PASSWORD` | Opcional* | *(contraseña segura)* | Contrasena del usuario `backup.admin@connex.io`. |
| `SEED_TESTER1_PASSWORD` | Opcional* | *(contraseña segura)* | Contrasena del usuario `tester1@connex.io`. |
| `SEED_TESTER2_PASSWORD` | Opcional* | *(contraseña segura)* | Contrasena del usuario `tester2@connex.io`. |
| `SEED_DEMO_PASSWORD` | Opcional* | *(contraseña segura)* | Contrasena del usuario `demo@connex.io`. |
| `SEED_TEST_USER_PASSWORD` | Opcional* | *(contraseña segura)* | Contrasena del usuario `test.user@connex.io`. |

> Las variables `SEED_*` solo son necesarias cuando se ejecuta `npm run seed`. En produccion con `NODE_ENV=production`, el script falla si alguna no esta definida.

---

## 2. Primer deploy en Railway

Railway detecta automaticamente el `Dockerfile` del directorio `backend/` y lo construye en cada push a `main`.

### Pasos

1. Crear una cuenta en [railway.app](https://railway.app) si no existe.

2. Crear un nuevo proyecto:
   - Click en **New Project** → **Deploy from GitHub repo**.
   - Seleccionar el repositorio `CONNEX`.
   - Railway detectara el `Dockerfile` en `backend/`.

3. Configurar el **Root Directory** del servicio:
   - En la configuracion del servicio, establecer **Root Directory** a `backend`.
   - Esto asegura que Railway use `backend/Dockerfile` como punto de entrada.

4. Configurar las variables de entorno en Railway (Settings → Variables):

   Establecer como minimo estas variables OBLIGATORIAS:

   ```
   NODE_ENV=production
   HOST=0.0.0.0
   PORT=4000
   JWT_SECRET=<valor generado con crypto.randomBytes(48).toString('base64url')>
   CORS_ORIGIN=https://<tu-dominio-frontend>
   MSSQL_SERVER=<host de tu SQL Server>
   MSSQL_DATABASE=connex_prod
   MSSQL_USER=<usuario no-sa>
   MSSQL_PASSWORD=<contraseña segura>
   MULTI_TENANT_STRICT=false
   ```

   Si Railway no provee SQL Server, usar una base de datos externa (Azure SQL, PlanetScale MSSQL, o un VPS con SQL Server). El backend arranca sin base de datos en modo in-memory, pero los datos no persisten entre reinicios.

5. Configurar el **Start Command** (si Railway no lo detecta del Dockerfile):
   ```
   node src/index.js
   ```
   El `CMD` del `Dockerfile` ya define este comando. Railway lo hereda automaticamente.

6. Hacer deploy:
   - Cada push a `main` dispara un nuevo build a traves del pipeline en `.github/workflows/deploy-staging.yml`.
   - Railway tambien puede disparar el build directamente desde su panel.

7. Verificar que el deploy fue exitoso:
   ```bash
   curl https://<tu-dominio-railway>/api/health
   ```
   Respuesta esperada:
   ```json
   { "status": "ok" }
   ```
   Un 200 confirma que el servidor Fastify esta corriendo y aceptando requests.

8. Ejecutar el seed de usuarios iniciales (ver seccion 6).

---

## 3. Primer deploy en VPS con Docker

Este procedimiento asume un VPS con Docker y Docker Compose instalados, y acceso SSH.

### Pasos

1. Conectarse al VPS por SSH:
   ```bash
   ssh usuario@<ip-del-vps>
   ```

2. Clonar el repositorio:
   ```bash
   git clone https://github.com/<tu-org>/connex.git /opt/connex
   cd /opt/connex
   ```

3. Crear el archivo de variables de entorno de produccion a partir de la plantilla:
   ```bash
   cp backend/.env.example backend/.env
   ```

4. Editar `backend/.env` con los valores reales de produccion:
   ```bash
   nano backend/.env
   ```
   Establecer como minimo:
   ```
   NODE_ENV=production
   HOST=0.0.0.0
   PORT=4000
   JWT_SECRET=<valor generado>
   CORS_ORIGIN=https://<tu-dominio-frontend>
   MSSQL_SERVER=sqlserver
   MSSQL_PORT=1433
   MSSQL_DATABASE=connex_prod
   MSSQL_USER=sa
   MSSQL_PASSWORD=<contraseña segura, min 8 chars con mayus+minus+digito+simbolo>
   MULTI_TENANT_STRICT=false
   ```

   > `MSSQL_SERVER=sqlserver` apunta al servicio SQL Server definido en `docker-compose.yml`. El `docker-compose.yml` inyecta `HOST=0.0.0.0` y `MSSQL_SERVER=sqlserver` automaticamente via el bloque `environment`, sobreescribiendo los valores del `.env`.

5. Construir imagenes e iniciar los contenedores en segundo plano:
   ```bash
   docker-compose up -d --build
   ```
   En el primer inicio, Docker descarga la imagen de SQL Server (~1.5 GB). El backend espera a que SQL Server este listo antes de arrancar (healthcheck configurado con 8 reintentos, intervalo de 15s).

6. Verificar que los contenedores estan corriendo:
   ```bash
   docker-compose ps
   ```
   Salida esperada — ambos servicios en estado `Up`:
   ```
   NAME                    STATUS
   connex-backend-1        Up
   connex-sqlserver-1      Up (healthy)
   ```

7. Ver logs del backend en tiempo real:
   ```bash
   docker-compose logs -f backend
   ```
   Ver logs de SQL Server:
   ```bash
   docker-compose logs -f sqlserver
   ```

8. Verificar el endpoint de salud:
   ```bash
   curl http://localhost:4000/api/health
   ```
   Respuesta esperada: `{ "status": "ok" }`.
   Si el VPS tiene un reverse proxy (nginx, Caddy), verificar tambien a traves del dominio publico con HTTPS.

9. Ejecutar el seed de usuarios iniciales (ver seccion 6).

### Actualizacion de version (re-deploy)

```bash
git pull origin main
docker-compose up -d --build
```

Los datos de SQL Server persisten en el volumen `sqlserver-data`. Para eliminar el volumen (borra todos los datos):
```bash
docker-compose down -v
```

---

## 4. Activar MULTI_TENANT_STRICT

### Que hace

`MULTI_TENANT_STRICT=true` hace que el middleware de autenticacion verifique, en cada request autenticado, que el usuario tiene una fila activa en la tabla `tenant_members` para el `tenantId` que esta usando. Si no la tiene, el request devuelve `403 Forbidden`.

`MULTI_TENANT_STRICT=false` (valor por defecto) acepta el `tenantId='default'` sin verificar la tabla `tenant_members`. Util para single-tenant y para desarrollo.

### Cuando activarlo

Activar `MULTI_TENANT_STRICT=true` cuando:
- Hay mas de un tenant real registrado en la tabla `tenants`.
- Todos los usuarios de produccion ya tienen filas en `tenant_members`.
- El seed se ejecuto exitosamente y creo las membresías del tenant `default`.

No activar antes de que los usuarios esten registrados en `tenant_members`. Ver advertencia abajo.

### Advertencia importante

Si `MULTI_TENANT_STRICT=true` se activa antes de que los usuarios tengan membresía en `tenant_members`, **todos los requests autenticados devolveran 403** — incluyendo los del administrador. El sistema queda inaccesible.

Para recuperarse: establecer `MULTI_TENANT_STRICT=false`, reiniciar el backend, ejecutar el seed (que crea las membresías), y volver a activar `MULTI_TENANT_STRICT=true`.

### Como verificar que esta funcionando

Con `MULTI_TENANT_STRICT=true` activo, un request con un usuario que no tiene membresía debe devolver:

```bash
curl -X GET http://localhost:4000/api/chat/conversations \
  -H "Cookie: connex_access=<token-de-usuario-sin-membresia>"
```

Respuesta esperada:
```json
{ "success": false, "message": "Access denied: no active membership in this tenant" }
```
HTTP status: `403`.

Un usuario con membresía activa debe recibir `200` con sus conversaciones.

---

## 5. Checklist pre-deploy

Antes de hacer cualquier deploy a produccion, verificar cada item. Esta lista combina el checklist de `docs/SECURITY.md` con los puntos adicionales de Fase 5.

### Variables de entorno

- [ ] `JWT_SECRET` definido con valor aleatorio largo (minimo 32 caracteres)
- [ ] `JWT_SECRET` diferente al que estuvo en historial de git
- [ ] `MSSQL_PASSWORD` rotada y diferente a versiones anteriores
- [ ] `CORS_ORIGIN` apunta solo al dominio del frontend (sin `*`)
- [ ] `NODE_ENV=production`

### Base de datos

- [ ] `MSSQL_TRUST_CERT=false` (o eliminar la opcion para usar el default seguro)
- [ ] Conexion a SQL Server usa TLS
- [ ] Usuario de SQL Server solo tiene permisos necesarios (no `sa`)

### Codigo

- [ ] No hay `console.log` de debug en el codigo
- [ ] No hay hardcoded credentials en el codigo fuente
- [ ] `passwordHash` nunca devuelto en responses de usuarios
- [ ] `accessToken` de WhatsApp nunca devuelto en GET
- [ ] `botToken` de Telegram nunca devuelto en GET

### Red

- [ ] HTTPS configurado en el servidor o reverse proxy
- [ ] Headers de seguridad configurados (@fastify/helmet o manualmente)
- [ ] Firewall: solo puertos 80/443 expuestos publicamente
- [ ] SQL Server no accesible desde internet (solo desde el backend)

### Auth

- [ ] Rate limiting activo en `/api/auth/login`, `/api/auth/register` y `/api/auth/refresh`
- [ ] Mensajes de error de auth son genericos
- [ ] `appSecret` de WhatsApp configurado para verificacion HMAC-SHA256
- [ ] `secretToken` de Telegram configurado para validacion de webhook
- [ ] `NODE_ENV=production` definido — activa flag `Secure` en cookies (`connex_access`, `connex_refresh`)
- [ ] HTTPS configurado — las cookies `SameSite=Strict` + `Secure` requieren HTTPS para funcionar en produccion
- [ ] `refreshTokenStore` — evaluar migracion a Redis o tabla DB antes de escalar horizontalmente (el Map en memoria se pierde al reiniciar)

### Fase 5 — Multi-tenant

- [ ] `MULTI_TENANT_STRICT` configurado segun el estado del tenant (`false` en single-tenant, `true` en multi-tenant con membresías verificadas)
- [ ] `initDb.js` ejecutado exitosamente — las migraciones son idempotentes y se pueden re-ejecutar sin riesgo
- [ ] Invitaciones de tenant configuradas si se van a usar multiples tenants (tabla `tenant_members` populada)
- [ ] `GET /api/health` devuelve 200 antes de redirigir trafico al nuevo deploy

### Fase 6 — Billing, Push, Búsqueda y Observabilidad

- [ ] `ENCRYPTION_KEY` generado con `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` y configurado. Obligatoria si algún tenant Enterprise usará BYOK (clave IA propia). Sin esta variable `cryptoUtils.encryptApiKey` lanza error al intentar encriptar.
- [ ] Claves VAPID generadas con `npx web-push generate-vapid-keys` y configuradas en `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` y `VAPID_EMAIL`. Sin estas variables el endpoint `/api/push` no puede suscribir dispositivos.
- [ ] Si se usa Meilisearch en producción: `MEILISEARCH_URL` apunta al servidor real y `MEILISEARCH_MASTER_KEY` coincide con la clave con la que se inició el servidor Meilisearch (`./meilisearch --master-key <MEILISEARCH_MASTER_KEY>`).
- [ ] `MEILISEARCH_MASTER_KEY` definido en `backend/.env` con un valor aleatorio seguro — la variable no tiene fallback en `docker-compose.yml` (OPS-01). Sin este valor Meilisearch no arranca con autenticación. Generar con: `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`.
- [ ] Si Redis está en producción, `REDIS_URL` incluye la contraseña: `redis://:password@redis:6379`. Usar `docker-compose.override.yml` con `--requirepass` (ver sección "Redis con autenticación en producción" más abajo). Redis sin autenticación no debe exponerse a internet (OPS-02).
- [ ] Si se usa GlitchTip: `GLITCHTIP_DSN` configurado y `GLITCHTIP_SECRET_KEY` configurado en el servidor GlitchTip (no es variable de CONNEX, es configuración del servidor GlitchTip propio).
- [ ] `STRIPE_SECRET_KEY` usa clave de producción (`sk_live_...`), no de test (`sk_test_...`). Verificar que los `STRIPE_PRICE_*` también sean IDs del modo live, no test.
- [ ] `WOMPI_PRIVATE_KEY` usa clave de producción (`prv_prod_...`), no de sandbox (`prv_test_...`).
- [ ] Webhook de Stripe configurado en el dashboard de Stripe apuntando a `https://tu-dominio.com/api/billing/stripe-webhook` con los eventos: `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.payment_failed`.
- [ ] Webhook de Wompi configurado apuntando a `https://tu-dominio.com/api/billing/wompi-webhook`.

### Redis con autenticación en producción (OPS-02)

El servicio Redis del `docker-compose.yml` usa `expose` (no `ports`), por lo que no es accesible desde el host ni desde internet. Sin embargo, para producción se recomienda activar autenticación con contraseña usando `requirepass`.

**Crear `docker-compose.override.yml` en el VPS de producción:**

```yaml
# docker-compose.override.yml — solo en producción, NO commitear al repositorio
services:
  redis:
    command:
      - redis-server
      - --save
      - '60'
      - '1'
      - --loglevel
      - warning
      - --requirepass
      - "${REDIS_PASSWORD}"
```

Y actualizar `REDIS_URL` en `backend/.env` para incluir la contraseña:

```
REDIS_PASSWORD=<contraseña-aleatoria-segura>
REDIS_URL=redis://:${REDIS_PASSWORD}@redis:6379
```

> `docker-compose.override.yml` se aplica automáticamente cuando existe en el mismo directorio. No hace falta pasarlo con `-f`. Si no existe, Docker usa solo `docker-compose.yml`.

**Generar la contraseña de Redis:**
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

---

## 6. Primer inicio y seed

El seed crea los usuarios iniciales en la base de datos y sus membresías en el tenant `default`. Es idempotente: si los usuarios ya existen, actualiza sus contraseñas.

### Con SQL Server disponible (produccion normal)

1. Definir las variables de contraseña en `backend/.env` antes de correr el seed. En produccion con `NODE_ENV=production`, el script falla con error explicito si alguna variable `SEED_*` no esta definida:

   ```
   SEED_ADMIN_PASSWORD=<contraseña-segura>
   SEED_SUBADMIN_PASSWORD=<contraseña-segura>
   SEED_BACKUP_ADMIN_PASSWORD=<contraseña-segura>
   SEED_TESTER1_PASSWORD=<contraseña-segura>
   SEED_TESTER2_PASSWORD=<contraseña-segura>
   SEED_DEMO_PASSWORD=<contraseña-segura>
   SEED_TEST_USER_PASSWORD=<contraseña-segura>
   ```

2. En VPS (fuera de Docker), ejecutar desde el directorio `backend/`:
   ```bash
   NODE_ENV=production npm run seed
   ```

3. En VPS con Docker, ejecutar dentro del contenedor del backend:
   ```bash
   docker-compose exec backend node src/db/seed.js
   ```

4. Verificar la salida. En produccion el script no imprime emails ni roles en los logs (politica de seguridad), pero si imprime el conteo:
   ```
   CONNEX — Database Seed
   ======================

   --- Seeding SQL Server ---

   --- Seeding tenant memberships ---

   Seed complete — 7 created, 0 updated
   ```

5. Verificar el login con el usuario administrador:
   ```bash
   curl -X POST http://localhost:4000/api/auth/login \
     -H "Content-Type: application/json" \
     -d '{"email":"admin@connex.io","password":"<SEED_ADMIN_PASSWORD>"}'
   ```
   Respuesta esperada: `{ "success": true, "data": { "user": { ... } } }` con HTTP 200.

### Usuarios creados por el seed

| Email | Rol global | Rol en tenant `default` |
|---|---|---|
| `admin@connex.io` | `admin` | `owner` |
| `subadmin@connex.io` | `subadmin` | `admin` |
| `backup.admin@connex.io` | `admin` | `owner` |
| `tester1@connex.io` | `tester` | `agent` |
| `tester2@connex.io` | `tester` | `agent` |
| `demo@connex.io` | `user` | `agent` |
| `test.user@connex.io` | `user` | `agent` |

### Sin SQL Server (modo in-memory)

Si SQL Server no esta disponible, el seed corre en modo in-memory. Los datos no persisten entre reinicios del servidor. Este modo es util para pruebas rapidas pero no es valido para produccion.

---

## Referencia rapida de comandos

```bash
# Iniciar todos los servicios (Docker)
docker-compose up -d --build

# Ver estado de contenedores
docker-compose ps

# Ver logs del backend en tiempo real
docker-compose logs -f backend

# Ejecutar seed dentro del contenedor
docker-compose exec backend node src/db/seed.js

# Verificar que el backend esta vivo
curl http://localhost:4000/api/health

# Detener todos los servicios
docker-compose down

# Detener y eliminar volumenes (borra todos los datos de SQL Server)
docker-compose down -v

# Inicializar o re-ejecutar migraciones de base de datos
docker-compose exec backend node src/db/initDb.js
```

---

## 7. Inicializacion de base de datos

`initDb.js` NO se invoca automaticamente al arrancar el servidor. Debe ejecutarse manualmente una vez antes del primer arranque (y nuevamente cada vez que se agreguen tablas nuevas en una actualizacion).

Las sentencias usan `IF NOT EXISTS` — el script es **idempotente**: puede re-ejecutarse sin riesgo en una base de datos ya inicializada.

**Fuera de Docker (desarrollo o VPS directo):**

```bash
cd backend && node src/db/initDb.js
```

**Dentro de Docker:**

```bash
docker-compose exec backend node src/db/initDb.js
```

**Orden de operaciones al hacer un primer deploy:**

1. Levantar los contenedores: `docker-compose up -d --build`
2. Esperar a que SQL Server este saludable: `docker-compose ps` — estado `healthy`
3. Ejecutar `initDb.js` para crear tablas
4. Ejecutar `seed.js` para insertar usuarios iniciales
5. Verificar con `GET /api/health`

