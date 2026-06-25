---
name: deploy-connex
description: >
  Guia definitiva de deploy de CONNEX a produccion. Cubre pre-deploy checklist,
  build con Docker, configuracion de variables de entorno, deploy en Railway o VPS,
  inicializacion de base de datos, seed, health check, registro de webhooks,
  rotacion de credenciales, activacion de MULTI_TENANT_STRICT y rollback.
  Usar antes de cualquier deploy o cuando se necesite diagnosticar un problema
  de produccion.
---

# CONNEX — Guia de Deploy a Produccion

> Revision: 2026-06-24. Stack: Fastify 5.x + Node.js 20 Alpine + SQL Server + Socket.IO 4.7 + JWT
> (cookies HttpOnly). Frontend: React 18 + Vite 8 + Tailwind 3.3. 353/353 tests backend + 19/19 frontend.

---

## 0. Antes de empezar — checklist obligatorio

Verificar cada item antes de continuar. Un item no marcado es un bloqueante.

### Variables de entorno

```
[ ] JWT_SECRET definido — minimo 32 caracteres, diferente al que estuvo en git
[ ] MSSQL_PASSWORD diferente a ***REMOVED*** (la antigua clave de desarrollo estuvo expuesta en commit 103d271)
[ ] CORS_ORIGIN apunta exactamente al dominio del frontend — sin trailing slash, nunca '*'
[ ] NODE_ENV=production definido
[ ] HOST=0.0.0.0 definido (obligatorio en Docker y Railway para exponer el puerto del contenedor)
[ ] PORT=4000 definido
[ ] MULTI_TENANT_STRICT=false (o true solo si se cumplen todos los criterios de la seccion 7)
```

### Codigo

```
[ ] No hay console.log de debug en el codigo fuente (solo console.error para errores reales y console.warn para fallback a memoria)
[ ] No hay credenciales hardcodeadas en el codigo
[ ] .env no esta trackeado en git (verificar con: git ls-files backend/.env)
[ ] passwordHash nunca devuelto en respuestas de usuarios
[ ] accessToken de WhatsApp nunca devuelto en GET
[ ] botToken de Telegram nunca devuelto en GET
```

### Base de datos

```
[ ] initDb.js ejecutado y sin errores (script idempotente, seguro de re-ejecutar)
[ ] MSSQL_TRUST_CERT=false o la variable ausente (el default en produccion es false)
[ ] Usuario SQL Server no es 'sa' (usar usuario de minimos privilegios)
[ ] SQL Server no accesible desde internet — solo desde el backend
```

### Red y seguridad

```
[ ] HTTPS configurado en el servidor o reverse proxy (las cookies Secure + SameSite=Strict requieren HTTPS)
[ ] Firewall: solo puertos 80/443 expuestos publicamente
[ ] Rate limiting activo en /api/auth/login, /api/auth/register y /api/auth/refresh
[ ] appSecret de WhatsApp configurado para verificacion HMAC-SHA256
[ ] secretToken de Telegram configurado para validacion de webhook
[ ] Datos legales en frontend/src/data/companyInfo.js completados (requisito Ley 1581 Colombia)
```

### Generacion de JWT_SECRET

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

---

## 1. Variables de entorno — referencia completa

Todas las variables se leen desde `backend/.env` o desde el panel de secrets del hosting.
La plantilla canonica es `backend/.env.example`.

### Obligatorias — el servidor NO arranca sin estas

| Variable | Descripcion | Ejemplo |
|----------|------------|---------|
| `NODE_ENV` | Activa cookies Secure y cabeceras estrictas | `production` |
| `PORT` | Puerto Fastify | `4000` |
| `HOST` | Debe ser `0.0.0.0` en Docker/Railway | `0.0.0.0` |
| `JWT_SECRET` | Minimo 32 chars. Generar con crypto.randomBytes(48) | `<base64url>` |
| `CORS_ORIGIN` | Dominio exacto del frontend sin trailing slash | `https://app.connex.io` |
| `MSSQL_SERVER` | Host de SQL Server. En docker-compose usar el nombre del servicio | `sqlserver` |
| `MSSQL_DATABASE` | Nombre de la base de datos | `connex_prod` |
| `MSSQL_USER` | Usuario SQL Server (no sa) | `connex_app` |
| `MSSQL_PASSWORD` | Minimo 8 chars con mayus+minus+digito+simbolo | `<contraseña-segura>` |
| `MULTI_TENANT_STRICT` | `false` en single-tenant, `true` en multi-tenant verificado | `false` |

### Canales (segun cuales esten conectados)

| Variable | Descripcion |
|----------|------------|
| `WHATSAPP_VERIFY_TOKEN` | Token que defines tu — Meta lo usa para verificar el webhook |
| `WHATSAPP_APP_SECRET` | Obligatorio en produccion para HMAC-SHA256 |
| `WHATSAPP_PHONE_NUMBER_ID` | ID del numero en Meta (tambien configurable desde dashboard) |
| `WHATSAPP_BUSINESS_ACCOUNT_ID` | ID de cuenta de negocio en Meta |
| `WHATSAPP_ACCESS_TOKEN` | Token permanente de Meta — nunca devuelto en GET |
| `TELEGRAM_BOT_TOKEN` | Token de @BotFather — nunca devuelto en GET |
| `TELEGRAM_WEBHOOK_SECRET` | Secret para validar que updates vienen de Telegram |
| `APP_URL` | URL publica del backend — OBLIGATORIA en produccion para registrar webhook de Telegram automaticamente al guardar botToken. Ej: `https://api.connex.io` |

### IA (si esta habilitada)

| Variable | Descripcion |
|----------|------------|
| `ANTHROPIC_API_KEY` | Clave de Anthropic — proveedor primario. Sin este valor el modulo IA corre en modo demo |
| `AI_DEFAULT_MODEL` | Modelo Claude. Default: `claude-sonnet-4-6`. Alternativa economica: `claude-haiku-4-5` |
| `AI_MAX_TOKENS_PER_REPLY` | Limite de tokens por respuesta. Default: 500 |
| `OPENAI_API_KEY` | Solo si un tenant tiene `ai_configs.provider = 'openai'` |

### Opcionales pero recomendados para produccion

| Variable | Descripcion |
|----------|------------|
| `REDIS_URL` | Si definido, BullMQ usa Redis para la cola. Sin esto la cola es in-process (ok para 1 instancia, datos se pierden al reiniciar) |
| `MSSQL_POOL_MAX` | Maximo de conexiones al pool. Default: 10 |
| `DEFAULT_TENANT_ID` | Si se migro del tenant 'default' a un UUID real, definirlo aqui para que los webhooks apunten al tenant correcto |

### Variables para el seed (OBLIGATORIAS si se ejecuta npm run seed en produccion)

```
SEED_ADMIN_PASSWORD=<contraseña-segura>
SEED_SUBADMIN_PASSWORD=<contraseña-segura>
SEED_BACKUP_ADMIN_PASSWORD=<contraseña-segura>
SEED_TESTER1_PASSWORD=<contraseña-segura>
SEED_TESTER2_PASSWORD=<contraseña-segura>
SEED_DEMO_PASSWORD=<contraseña-segura>
SEED_TEST_USER_PASSWORD=<contraseña-segura>
```

Con `NODE_ENV=production`, el script falla con error explicito si alguna variable `SEED_*` no esta definida.

---

## 2. Build y deploy con Docker (VPS)

Este procedimiento asume un VPS con Docker y Docker Compose instalados.

### Primer deploy

```bash
# 1. Conectarse al VPS
ssh usuario@<ip-del-vps>

# 2. Clonar el repositorio
git clone https://github.com/<tu-org>/connex.git /opt/connex
cd /opt/connex

# 3. Crear archivo de entorno a partir de la plantilla
cp backend/.env.example backend/.env

# 4. Editar con valores reales de produccion
nano backend/.env
# Establecer como minimo: NODE_ENV, HOST, PORT, JWT_SECRET, CORS_ORIGIN,
# MSSQL_SERVER=sqlserver, MSSQL_DATABASE, MSSQL_USER, MSSQL_PASSWORD, MULTI_TENANT_STRICT=false

# 5. Construir imagenes e iniciar contenedores
docker-compose up -d --build
# En el primer inicio Docker descarga la imagen de SQL Server (~1.5 GB).
# El backend espera a que SQL Server este saludable (8 reintentos, intervalo 15s).

# 6. Verificar que ambos contenedores estan en estado Up
docker-compose ps
# Salida esperada:
# connex-backend-1     Up
# connex-sqlserver-1   Up (healthy)

# 7. Ver logs del backend
docker-compose logs -f backend

# 8. Inicializar la base de datos (idempotente, seguro de re-ejecutar)
docker-compose exec backend node src/db/initDb.js

# 9. Ejecutar el seed de usuarios iniciales
docker-compose exec backend node src/db/seed.js

# 10. Verificar que el backend esta vivo
curl http://localhost:4000/api/health
# Respuesta esperada: { "status": "ok", "timestamp": "..." }
```

### Actualizacion de version (re-deploy)

```bash
cd /opt/connex
git pull origin main
docker-compose up -d --build
```

Los datos de SQL Server persisten en el volumen `sqlserver-data`.
Para destruir el volumen y borrar todos los datos (no hacer en produccion sin backup):
```bash
docker-compose down -v
```

### Referencia rapida de comandos Docker

```bash
docker-compose up -d --build          # Iniciar todos los servicios
docker-compose ps                      # Ver estado de contenedores
docker-compose logs -f backend         # Ver logs del backend en tiempo real
docker-compose logs -f sqlserver       # Ver logs de SQL Server
docker-compose exec backend node src/db/initDb.js  # Re-ejecutar migraciones
docker-compose exec backend node src/db/seed.js    # Seed de usuarios
docker-compose down                    # Detener todos los servicios
docker-compose down -v                 # Detener y borrar volumenes (CUIDADO: borra datos)
```

---

## 3. Deploy en Railway

Railway detecta automaticamente el `Dockerfile` en `backend/` y lo construye en cada push a `main`.

### Pasos

1. Crear cuenta en [railway.app](https://railway.app) si no existe.

2. Crear nuevo proyecto:
   - New Project → Deploy from GitHub repo → seleccionar repositorio CONNEX.

3. Configurar Root Directory del servicio:
   - En configuracion del servicio, establecer **Root Directory** a `backend`.

4. Configurar variables en Railway (Settings → Variables). Minimo obligatorio:

   ```
   NODE_ENV=production
   HOST=0.0.0.0
   PORT=4000
   JWT_SECRET=<generado con crypto.randomBytes(48).toString('base64url')>
   CORS_ORIGIN=https://<tu-dominio-frontend>
   MSSQL_SERVER=<host-de-sql-server-externo>
   MSSQL_DATABASE=connex_prod
   MSSQL_USER=<usuario-no-sa>
   MSSQL_PASSWORD=<contraseña-segura>
   MULTI_TENANT_STRICT=false
   ```

   Railway no provee SQL Server. Usar base de datos externa: Azure SQL, Azure SQL Managed Instance,
   o un VPS con SQL Server. El backend arranca sin DB en modo in-memory, pero los datos no persisten.

5. Start Command: Railway lo hereda del Dockerfile automaticamente (`node src/index.js`).

6. Cada push a `main` dispara el pipeline `.github/workflows/deploy-staging.yml`.

7. Verificar el deploy:
   ```bash
   curl https://<tu-dominio-railway>/api/health
   # Respuesta esperada: { "status": "ok" }
   ```

8. Inicializar la DB y ejecutar el seed (ver seccion 5).

---

## 4. Dockerfile — referencia

El build es multi-stage para producir una imagen lean:

- **Stage 1 (builder):** `node:20-alpine` — instala todas las dependencias con `npm ci`, copia `src/`.
- **Stage 2 (production):** `node:20-alpine` — solo dependencias de produccion (`npm ci --omit=dev`). Corre como usuario `node` (non-root). Expone puerto 4000. CMD: `node src/index.js`.

El `.dockerignore` excluye `test/`, `scripts/` y `.env`. Las variables de entorno se inyectan en runtime, nunca bakeadas en la imagen.

---

## 5. Inicializacion de base de datos y seed

### Orden de operaciones obligatorio en el primer deploy

```
1. Levantar contenedores: docker-compose up -d --build
2. Esperar a que SQL Server este saludable: docker-compose ps -> estado "healthy"
3. Ejecutar migraciones: docker-compose exec backend node src/db/initDb.js
4. Ejecutar seed: docker-compose exec backend node src/db/seed.js
5. Verificar: curl http://localhost:4000/api/health
```

`initDb.js` usa sentencias `IF NOT EXISTS` — es idempotente. Se puede re-ejecutar en actualizaciones sin riesgo.

`seed.js` tambien es idempotente: si los usuarios ya existen, actualiza sus contraseñas.

### Verificar login post-seed

```bash
curl -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@connex.io","password":"<SEED_ADMIN_PASSWORD>"}'
# Respuesta esperada: { "success": true, "data": { "user": { ... } } }
```

### Usuarios creados por el seed

| Email | Rol global | Rol en tenant default |
|-------|-----------|----------------------|
| `admin@connex.io` | `admin` | `owner` |
| `subadmin@connex.io` | `subadmin` | `admin` |
| `backup.admin@connex.io` | `admin` | `owner` |
| `tester1@connex.io` | `tester` | `agent` |
| `tester2@connex.io` | `tester` | `agent` |
| `demo@connex.io` | `user` | `agent` |
| `test.user@connex.io` | `user` | `agent` |

---

## 6. Health check y verificacion post-deploy

El endpoint `GET /api/health` es publico (sin auth) y debe devolver 200 antes de redirigir trafico.

```bash
# Verificacion basica
curl https://<dominio>/api/health
# Esperado: HTTP 200 { "status": "ok", "timestamp": "..." }

# Verificacion de login
curl -X POST https://<dominio>/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@connex.io","password":"<SEED_ADMIN_PASSWORD>"}'
# Esperado: { "success": true, "data": { "user": { ... } } }

# Verificacion de estado de canales (requiere cookie de sesion)
curl https://<dominio>/api/channels/status \
  -H "Cookie: connex_access=<token>"
# Esperado: lista de canales con su estado de conexion
```

---

## 7. Registro de webhooks post-deploy

### Telegram

El webhook de Telegram se registra automaticamente cuando se guarda el botToken en el dashboard
(Settings → Integraciones → Telegram → Guardar), siempre que `APP_URL` este definida en `.env`.

Para registrar manualmente si el auto-registro fallo:

```bash
curl -X POST "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://<dominio-backend>/api/telegram/webhook",
    "secret_token": "<TELEGRAM_WEBHOOK_SECRET>"
  }'
# Respuesta esperada: { "ok": true, "description": "Webhook was set" }
```

Verificar que el webhook quedo registrado:

```bash
curl "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/getWebhookInfo"
```

### WhatsApp

El webhook de WhatsApp se configura manualmente en Meta for Developers:
- URL del webhook: `https://<dominio-backend>/api/whatsapp/webhook`
- Verify Token: el valor de `WHATSAPP_VERIFY_TOKEN` que definiste en `.env`
- Suscribirse a: `messages`, `message_deliveries`, `message_reads`

Meta llamara a `GET /api/whatsapp/webhook?hub.challenge=...` para verificar. El backend responde
automaticamente si `WHATSAPP_VERIFY_TOKEN` coincide.

### Instagram

Instagram requiere aprobacion de Meta App Review antes de recibir webhooks en produccion.
Ver `docs/PENDING.md` → seccion "Instagram — Features Pendientes Antes de Produccion" para el orden
de activacion recomendado.

---

## 8. Rotacion de credenciales

### Contraseña SQL Server (ACCION PENDIENTE URGENTE)

La contraseña `***REMOVED***` estuvo expuesta en el commit `103d271` desde 2026-02-22.
Si el repositorio es o fue publico, rotar inmediatamente antes de cualquier deploy.

```sql
-- En SQL Server Management Studio:
ALTER LOGIN connex_user WITH PASSWORD = '<nueva-contraseña-segura>';
```

Luego actualizar `MSSQL_PASSWORD` en el `.env` de produccion y reiniciar el backend.

### JWT_SECRET

Para rotar el JWT_SECRET sin lockout instantaneo de usuarios:

1. Generar nuevo secret:
   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
   ```
2. Actualizar `JWT_SECRET` en `.env` de produccion.
3. Reiniciar el backend.
4. Efecto: todos los tokens existentes quedan invalidos de inmediato. Los usuarios deben hacer login nuevamente.

Si se necesita una rotacion sin logout masivo, implementar soporte de multiple JWT_SECRET (fuera del
scope actual — planificar como tarea de Fase 6).

---

## 9. Activar MULTI_TENANT_STRICT=true

### Que hace

Con `MULTI_TENANT_STRICT=true`, el middleware `resolveTenant` verifica en cada request autenticado
que el usuario tiene una fila activa en `dbo.tenant_members` para el `tenantId` del JWT.
Sin fila activa → `403 Forbidden`.

Con `false` (default), acepta `tenantId='default'` sin verificar membresía. Util para single-tenant.

### Criterios Go — todos deben ser verdaderos antes de activar

```
[ ] G-01: multitenant.test.js pasa 100% con MULTI_TENANT_STRICT=true
     Verificar: MULTI_TENANT_STRICT=true node --test test/multitenant.test.js
[ ] G-02: npm test completo verde — multitenant.test.js incluido en el script
[ ] G-03: Existe al menos un tenant real con UUID en dbo.tenants distinto de 'default'
     SELECT * FROM dbo.tenants WHERE id != 'default'
[ ] G-04: Todos los usuarios activos tienen fila activa en dbo.tenant_members
     SELECT * FROM dbo.tenant_members WHERE tenantId = '<tenant-uuid>' AND isActive = 1
[ ] G-05: POST /api/auth/switch-tenant funciona para cada rol (owner, admin, agent)
[ ] G-06: Migracion de datos del tenant 'default' ejecutada — todas las tablas en 0 registros 'default'
[ ] G-07: GET /api/channels/status con JWT del tenant real devuelve estado correcto
[ ] G-08: Suite completa pasa con MULTI_TENANT_STRICT=true en STAGING
[ ] G-09: Decision documentada sobre Bearer token en produccion (auth.js:19-20)
[ ] G-10: assignmentController usa request.tenantId del middleware, no request.params.tenantId
[ ] DEFAULT_TENANT_ID actualizado en constants.js o en .env de produccion
[ ] Backup de la base de datos realizado antes de ejecutar la migracion
[ ] Ventana de mantenimiento coordinada
```

### Criterios No-Go — si alguno es verdadero, NO activar

```
[ ] NG-01: multitenant.test.js no existe o tiene tests fallando
[ ] NG-02: Hay usuarios activos sin fila en tenant_members (quedarian con 403 al activar strict)
[ ] NG-03: Canales WhatsApp/Telegram/Instagram tienen config con tenantId='default' sin migrar
[ ] NG-04: El tenant 'default' tiene conversaciones o contactos activos sin migrar
[ ] NG-05: Staging no disponible para probar el cambio antes de produccion
```

### Plan de migracion del tenant 'default' (resumen)

Ver el plan completo con queries SQL en `docs/MULTITENANT_ACTIVATION_CRITERIA.md` → seccion 3.

Resumen de pasos:
1. Crear el tenant real con UUID (`INSERT INTO dbo.tenants`)
2. Migrar usuarios como miembros del nuevo tenant (`INSERT INTO dbo.tenant_members`)
3. Migrar todos los datos de negocio en una transaccion (25+ tablas — ver doc completo)
4. Verificar que todas las tablas tienen 0 registros con `tenantId='default'`
5. Actualizar `DEFAULT_TENANT_ID` en `backend/src/config/constants.js` o en `.env`
6. Probar en staging con `MULTI_TENANT_STRICT=true`
7. Activar en produccion

---

## 10. Rollback

### Rollback de MULTI_TENANT_STRICT (menos de 5 minutos)

```bash
# 1. Cambiar la variable en .env de produccion
sed -i 's/MULTI_TENANT_STRICT=true/MULTI_TENANT_STRICT=false/' backend/.env

# 2. Reiniciar el backend (Docker)
docker-compose restart backend

# 3. Verificar que el servidor responde
curl http://localhost:4000/api/health

# 4. Verificar login y acceso a Inbox
```

No hay rollback de datos necesario — la variable solo afecta el comportamiento del middleware,
no modifica datos en la DB.

### Rollback de version de codigo (VPS con Docker)

```bash
# 1. Ver el commit anterior
git log --oneline -5

# 2. Hacer checkout al commit estable anterior
git checkout <hash-del-commit-estable>

# 3. Re-construir y reiniciar
docker-compose up -d --build

# 4. Verificar health check
curl http://localhost:4000/api/health
```

### Rollback en Railway

En el panel de Railway: Deployments → seleccionar el deploy anterior → Redeploy.

---

## 11. Troubleshooting — problemas comunes

### JWT_SECRET no definido — servidor no arranca

**Sintoma:** El proceso termina inmediatamente con un error al arrancar.
**Causa:** `JWT_SECRET` no esta definida en las variables de entorno. El servidor lanza error y no inicia por diseno (regla de seguridad).
**Fix:**
```bash
# 1. Generar un valor seguro
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"

# 2. Agregarlo a .env o al panel de secrets del hosting
JWT_SECRET=<valor-generado>

# 3. Reiniciar el servidor
docker-compose restart backend
```

### SQL Server — el backend no se conecta

**Sintoma:** Logs del backend muestran error de conexion MSSQL al arrancar. El sistema cae a modo in-memory.
**Causas comunes:**
- `MSSQL_SERVER` apunta al hostname incorrecto. En docker-compose usar el nombre del servicio: `sqlserver`.
- SQL Server no termino de iniciar. El healthcheck tiene 8 reintentos con intervalo de 15s — esperar.
- La contraseña en `MSSQL_PASSWORD` tiene caracteres especiales que rompen el parseo del `.env`. Ponerla entre comillas dobles si contiene `$`, `#` u otros caracteres especiales.
- `trustServerCertificate` esta en `true` en produccion cuando deberia ser `false`. Verificar que `NODE_ENV=production` esta definido.
- Puerto bloqueado por firewall. SQL Server usa 1433 por defecto; verificar que el backend puede alcanzar ese puerto.

```bash
# Ver logs del backend para el error exacto
docker-compose logs backend | grep -i "mssql\|sql\|error"

# Verificar que SQL Server esta saludable
docker-compose ps
# Si sqlserver no esta en estado "healthy", esperar o revisar su log:
docker-compose logs sqlserver
```

### CORS bloqueado — el frontend no puede llamar al backend

**Sintoma:** El navegador muestra errores `CORS policy: No 'Access-Control-Allow-Origin' header`.
**Causa:** `CORS_ORIGIN` no coincide exactamente con el origen del frontend.
**Fix:** Verificar que `CORS_ORIGIN` en el backend es identico al origen que usa el frontend:
- Sin trailing slash: `https://app.connex.io` (no `https://app.connex.io/`)
- Con el puerto si aplica: `https://app.connex.io:3000`
- El protocolo debe coincidir: `https://` en produccion

```bash
# Verificar el valor actual en produccion
docker-compose exec backend sh -c 'echo $CORS_ORIGIN'

# Probar una preflight request
curl -X OPTIONS https://<dominio-backend>/api/auth/login \
  -H "Origin: https://<dominio-frontend>" \
  -H "Access-Control-Request-Method: POST" \
  -v 2>&1 | grep "access-control"
```

### Telegram webhook invalido — mensajes no llegan al backend

**Sintoma:** Los mensajes enviados al bot de Telegram no aparecen en CONNEX.
**Causas comunes:**
- `APP_URL` no definida en produccion — el webhook no se registro automaticamente.
- La URL registrada en Telegram apunta al dominio de desarrollo (ngrok) en vez de produccion.
- `TELEGRAM_WEBHOOK_SECRET` no coincide entre el `.env` del backend y la config del webhook.

```bash
# Ver el webhook actualmente registrado en Telegram
curl "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/getWebhookInfo"

# Re-registrar el webhook manualmente
curl -X POST "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://<dominio-backend>/api/telegram/webhook",
    "secret_token": "<TELEGRAM_WEBHOOK_SECRET>"
  }'
```

### Servidor devuelve 403 en todos los endpoints tras activar MULTI_TENANT_STRICT

**Sintoma:** Todos los requests autenticados devuelven `403 Forbidden` con `"Access denied: no active membership in this tenant"`.
**Causa:** `MULTI_TENANT_STRICT=true` se activo antes de que los usuarios tuvieran filas activas en `dbo.tenant_members`.
**Fix inmediato (menos de 5 minutos):**
```bash
# 1. Cambiar a false en .env
# 2. Reiniciar el backend
docker-compose restart backend
# 3. Ejecutar el seed para crear las membresias
docker-compose exec backend node src/db/seed.js
# 4. Volver a activar MULTI_TENANT_STRICT=true solo si el criterio G-04 esta satisfecho
```

### Cookies de sesion no persistidas — usuarios no pueden hacer login

**Sintoma:** El login retorna 200 pero el usuario queda como no autenticado en el frontend.
**Causa:** Las cookies `connex_access` y `connex_refresh` tienen flag `Secure` activo (porque `NODE_ENV=production`), pero la conexion no es HTTPS.
**Fix:** Configurar HTTPS en el servidor o reverse proxy antes del backend. Las cookies `SameSite=Strict` + `Secure` requieren HTTPS para funcionar en produccion.

### Bearer token en produccion — decision pendiente

El archivo `backend/src/middleware/auth.js:19-20` acepta Bearer tokens ademas de cookies HttpOnly.
En produccion estricta, el acceso por Bearer deberia estar bloqueado (solo cookies).
Ver criterio G-09 de la seccion 9. Documentar la decision antes de activar `MULTI_TENANT_STRICT=true`.

---

## 12. Estado actual del proyecto al hacer deploy

- Fases 1 a 5 completadas — 353/353 tests backend, 19/19 tests frontend.
- Sin bugs activos de severidad ALTA, MEDIA o BAJA.
- Deuda tecnica diferida documentada en `docs/PENDING.md`.
- Accion manual pendiente urgente: rotar contraseña `***REMOVED***` (ver seccion 8).
- instagram.test.js, pipeline.test.js y agent_notifications.test.js (28 tests) excluidos del script `npm test` — CI no los cubre (BUG-ALTA-01 en PENDING.md).
- Datos legales en `frontend/src/data/companyInfo.js` con valores TODO — completar antes del primer deploy publico (requisito Ley 1581).

---

## 13. Documentacion relacionada

| Documento | Ubicacion | Cuando usar |
|-----------|----------|------------|
| Variables de entorno completas | `docs/DEPLOYMENT.md` | Referencia de todas las variables |
| Setup local de desarrollo | `docs/DEVELOPMENT.md` | Configurar el entorno local |
| Criterios Go/No-Go multi-tenant + queries de migracion SQL | `docs/MULTITENANT_ACTIVATION_CRITERIA.md` | Antes de activar MULTI_TENANT_STRICT=true |
| Modelo de seguridad completo | `docs/SECURITY.md` | Revision de seguridad pre-deploy |
| Arquitectura del sistema | `docs/ARCHITECTURE.md` | Entender decisiones de diseno |
| Estado del proyecto y bugs activos | `docs/PENDING.md` | Ver deuda tecnica antes de iniciar tareas |
| Historial de features implementadas | `docs/COMPLETED.md` | Ver que esta completo |
| Quick Reference para agentes | `docs/AGENTS_QUICK_REF.md` | Resumen ejecutivo del stack y estructura |
