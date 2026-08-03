# CONNEX — Development Setup Guide

> **Version:** 1.6  
> **Last updated:** 2026-06-22 — ngrok integrado en `npm run dev` (raíz): lanza backend, frontend y ngrok en paralelo. `APP_URL` auto-setteada desde el túnel ngrok al arrancar si no está definida en `.env`. Webhook de Telegram auto-registrado al detectar ngrok.  
> **Tiempo estimado de setup:** 10 minutos (sin SQL Server), 20 minutos (con SQL Server)

---

## Table of Contents

- [Prerequisites](#prerequisites)
- [Quick Start (sin SQL Server)](#quick-start-sin-sql-server)
- [Full Setup (con SQL Server)](#full-setup-con-sql-server)
- [Environment Variables](#environment-variables)
- [Available Commands](#available-commands)
- [Default Credentials](#default-credentials)
- [Running Tests](#running-tests)
- [Development with SQL Server](#development-with-sql-server)
- [Troubleshooting](#troubleshooting)

---

## Prerequisites

| Herramienta | Versión mínima | Verificar |
|-------------|----------------|-----------|
| Node.js | 18.x (recomendado 22.x) | `node --version` |
| npm | 8.x | `npm --version` |
| Git | cualquiera | `git --version` |
| SQL Server | 2019+ (opcional) | Solo si quieres persistencia real |

**No son requeridos:** Docker, Redis, MongoDB, nginx.

---

## Quick Start (sin SQL Server)

El backend tiene un fallback en memoria completo. Puedes desarrollar sin ninguna base de datos.

```bash
# 1. Clonar el repositorio
git clone <url-del-repo> CONNEX
cd CONNEX

# 2. Instalar dependencias del backend
cd backend
npm install

# 3. Crear archivo de variables de entorno
copy .env.example .env
# En Windows PowerShell:
# Copy-Item .env.example .env

# 4. OBLIGATORIO: Agregar JWT_SECRET a backend/.env
# Abrir backend/.env y agregar:
# JWT_SECRET=cualquier_string_largo_y_random_aqui_minimo_32_chars

# 5. Iniciar el backend
npm run dev
# ✓ Servidor corriendo en http://localhost:4000
# ✓ Seed ejecutado — 7 usuarios disponibles en memoria

# 6. En otra terminal: instalar dependencias del frontend
cd ../frontend
npm install

# 7. Iniciar el frontend
npm run dev
# ✓ App disponible en http://localhost:5173
```

**Verificar que funciona:**
```bash
# Health check
curl http://localhost:4000/api/health

# Login con usuario de seed
# La contraseña se deriva de la variable SEED_ADMIN_PASSWORD en backend/.env
# -c cookies.txt guarda las cookies connex_access y connex_refresh para requests subsecuentes
curl -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -c cookies.txt \
  -d '{"email":"admin@connex.io","password":"TU_SEED_ADMIN_PASSWORD"}'
# El JWT viaja en cookie HttpOnly — no aparece en el body de la respuesta
```

---

## Full Setup (con SQL Server)

### Opción A: SQL Server local (Windows)

1. Instalar SQL Server 2019 Express o Developer Edition
2. Habilitar autenticación SQL (no solo Windows)
3. Crear login `sa` o un usuario dedicado
4. Configurar `backend/.env`:

```env
MSSQL_SERVER=localhost
MSSQL_DATABASE=connex_dev
MSSQL_USER=sa
MSSQL_PASSWORD=TuPassword123!
MSSQL_PORT=1433
MSSQL_TRUST_CERT=true
```

5. Crear las tablas:
```bash
cd backend
npm run db:init
```

### Opción B: SQL Server en Docker

```bash
# Iniciar SQL Server con Docker
docker run -e 'ACCEPT_EULA=Y' \
  -e 'SA_PASSWORD=TuPassword123!' \
  -p 1433:1433 \
  --name connex-sqlserver \
  -d mcr.microsoft.com/mssql/server:2019-latest

# Esperar ~30 segundos y luego:
cd backend
npm run db:init
npm run seed
```

---

## Environment Variables

### Backend (`backend/.env`)

| Variable | Tipo | Default | Obligatoria | Descripción |
|----------|------|---------|-------------|-------------|
| `JWT_SECRET` | string | — | **SÍ** | Secreto para firmar tokens JWT. Mínimo 32 chars. El servidor NO arranca sin esto. |
| `PORT` | number | `4000` | No | Puerto del servidor Fastify |
| `HOST` | string | `127.0.0.1` | No | Host de escucha. Usar `0.0.0.0` para exposición en red. |
| `NODE_ENV` | string | `development` | No | `development` o `production` |
| `CORS_ORIGIN` | string | `http://localhost:5173` | No | Origen del frontend. En producción: `https://tu-dominio.com` |
| `MSSQL_SERVER` | string | — | No | Host del SQL Server. Si no está, usa fallback en memoria. |
| `MSSQL_DATABASE` | string | `connex_dev` | No | Nombre de la base de datos |
| `MSSQL_USER` | string | — | No | Usuario SQL Server |
| `MSSQL_PASSWORD` | string | — | No | Contraseña SQL Server |
| `MSSQL_PORT` | number | `1433` | No | Puerto SQL Server |
| `MSSQL_TRUST_CERT` | boolean | `true` | No | `false` en producción |
| `ANTHROPIC_API_KEY` | string | — | No | Claude API para IA. Sin esto: modo demo (Fase 3) |
| `OPENAI_API_KEY` | string | — | No | Solo si un tenant usa provider='openai' (Fase 3) |
| `AI_DEFAULT_MODEL` | string | `claude-sonnet-4-6` | No | Modelo Claude. Opciones: claude-haiku-4-5 / claude-sonnet-4-6 |
| `APP_URL` | string | — | No | URL pública del backend (ej. `https://xxxx.ngrok.io`). Usada para registrar el webhook de Telegram. Si no se define, `index.js` la auto-detecta desde ngrok al arrancar en desarrollo. En producción debe definirse explícitamente. |
| `REDIS_URL` | string | — | No | BullMQ. Sin esto: cola in-process |
| `MULTI_TENANT_STRICT` | boolean | `false` | No | `true` en multi-tenant real (Fase 5) |
| `ENCRYPTION_KEY` | string | — | No | Clave AES-256-CBC para encriptar datos sensibles en DB (customApiKey BYOK). Requerida si un tenant usa BYOK. Generar con: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` — mínimo 32 bytes. (`cryptoUtils.js`) |
| `STRIPE_SECRET_KEY` | string | — | No | API key secreta de Stripe para billing. Formato `sk_test_...` en desarrollo, `sk_live_...` en producción. Sin este valor el módulo de billing Stripe corre en modo no-op. |
| `STRIPE_WEBHOOK_SECRET` | string | — | No | Secret para verificar la firma HMAC de webhooks de Stripe. Formato `whsec_...`. Obtener desde el dashboard de Stripe al configurar el endpoint de webhook. |
| `STRIPE_PRICE_FREE` | string | — | No | Price ID del plan Free en Stripe (formato `price_...`). Crear producto en Stripe Dashboard. |
| `STRIPE_PRICE_PRO` | string | — | No | Price ID del plan Pro en Stripe. |
| `STRIPE_PRICE_BUSINESS` | string | — | No | Price ID del plan Business en Stripe. |
| `STRIPE_PRICE_ENTERPRISE` | string | — | No | Price ID del plan Enterprise en Stripe. |
| `WOMPI_PRIVATE_KEY` | string | — | No | API key privada de Wompi para pagos en Colombia (PSE, Nequi, Daviplata). Formato `prv_test_...` en desarrollo. Sin este valor el módulo Wompi corre en modo no-op. (`wompiService.js`) |
| `WOMPI_PUBLIC_KEY` | string | — | No | API key pública de Wompi. Usada para crear links de pago. |
| `VAPID_PUBLIC_KEY` | string | — | No | Clave pública VAPID para Web Push. Generar con `npx web-push generate-vapid-keys`. Compartida con el frontend como `VITE_VAPID_PUBLIC_KEY`. (`pushService.js`) |
| `VAPID_PRIVATE_KEY` | string | — | No | Clave privada VAPID para Web Push. Nunca exponer al frontend. |
| `VAPID_EMAIL` | string | — | No | Email del servidor para identificación en notificaciones push. Formato `mailto:ops@tu-dominio.com`. Requerido junto con `VAPID_PUBLIC_KEY` y `VAPID_PRIVATE_KEY`. |
| `GROQ_API_KEY` | string | — | No | API key de Groq. Usada como proveedor IA para los planes Trial y Básico (modelo `llama-3.1-70b-versatile`). Obtener en groq.com. (`aiService.js`) |
| `GOOGLE_AI_KEY` | string | — | No | API key de Google AI Studio para Gemini. Usada como proveedor IA en el plan Profesional (modelo `gemini-1.5-flash`). Obtener en aistudio.google.com. (`aiService.js`) |
| `GLITCHTIP_DSN` | string | — | No | DSN para error tracking con GlitchTip (alternativa open-source a Sentry). Sin este valor `errorTracker.js` corre en modo no-op silencioso. Formato: `https://<key>@glitchtip.tu-dominio.com/<project-id>`. |
| `AXIOM_TOKEN` | string | — | No | Token de acceso a Axiom para agregación de logs estructurados. Sin este valor `logger.js` escribe solo a stdout. Obtener en axiom.co. |
| `MEILISEARCH_URL` | string | — | No | URL del servidor Meilisearch para búsqueda full-text (`/api/search`). Sin este valor `searchService.js` responde siempre con resultados vacíos (no-op). Ejemplo: `http://localhost:7700`. (`searchService.js`) |
| `MEILISEARCH_MASTER_KEY` | string | — | No | Clave maestra del servidor Meilisearch. Requerida si Meilisearch fue iniciado con autenticación habilitada. |

### Frontend (`frontend/.env`)

| Variable | Default | Descripción |
|----------|---------|-------------|
| `VITE_API_URL` | `http://localhost:4000` | URL base del backend |
| `VITE_WS_URL` | `http://localhost:4000` | URL para Socket.IO (generalmente igual al API) |

---

## Available Commands

### Raíz del proyecto (recomendado para desarrollo)

```bash
# Desde el directorio raíz /CONNEX

npm run dev
# Lanza en paralelo (via concurrently):
#   backend  → nodemon en http://localhost:4000
#   frontend → Vite en http://localhost:5173
#   ngrok    → túnel HTTPS en puerto 4000
#
# Al arrancar, index.js detecta el túnel ngrok activo y:
#   1. Settea process.env.APP_URL con la URL HTTPS del túnel
#   2. Registra el webhook de Telegram automáticamente si el bot ya está configurado
#
# Prerrequisito: ngrok debe estar instalado y autenticado (ngrok authtoken <tu_token>)
```

### Backend

```bash
# Desde el directorio /backend

npm run dev          # Desarrollo con nodemon (hot-reload) — solo backend, sin ngrok
npm start            # Producción
npm run db:init      # Crear/actualizar tablas en SQL Server
npm run seed         # Poblar usuarios de prueba
npm test             # Correr suite de tests
```

### Frontend

```bash
# Desde el directorio /frontend

npm run dev          # Servidor de desarrollo Vite (puerto 5173)
npm run build        # Build de producción → dist/
npm run preview      # Preview del build de producción
```

---

## Default Credentials

Usuarios disponibles en el fallback en memoria (creados por `seed.js`):

| Email | Variable de entorno de la contraseña | Rol |
|-------|--------------------------------------|-----|
| `admin@connex.io` | `SEED_ADMIN_PASSWORD` | admin |
| `subadmin@connex.io` | `SEED_SUBADMIN_PASSWORD` | subadmin |
| `backup.admin@connex.io` | `SEED_BACKUP_ADMIN_PASSWORD` | admin |
| `tester1@connex.io` | `SEED_TESTER1_PASSWORD` | tester |
| `tester2@connex.io` | `SEED_TESTER2_PASSWORD` | tester |
| `demo@connex.io` | `SEED_DEMO_PASSWORD` | user |
| `test.user@connex.io` | `SEED_TEST_USER_PASSWORD` | user |

> **Nota de seguridad (SEC-04):** Las contraseñas NO son hardcodeadas. Se leen de las variables de entorno listadas. Estas deben definirse en `backend/.env`. Ver `backend/src/db/seed.js` para el valor exacto de cada variable. Nunca uses contraseñas predecibles en producción.

---

## Running Tests

Los tests corren en modo fallback in-memory — no requieren SQL Server.

```bash
cd backend
npm test

# Corre todas las suites (421 casos en total — 45+ archivos de test en backend/test/)
```

**Helper compartido:** `test/helpers/buildApp.js` — inicializa la app Fastify sin el servidor HTTP para tests.

---

## Development with SQL Server

### Inicializar base de datos (idempotente)

```bash
npm run db:init
# Crea todas las tablas con IF NOT EXISTS
# Seguro de correr múltiples veces
# Crea tenant 'default' automáticamente
```

### Verificar conexión

```bash
node src/db/testConnection.js
```

### Poblar datos iniciales

```bash
npm run seed
# Inserta 7 usuarios en dbo.users (si no existen)
```

### Comportamiento del fallback

Si `MSSQL_SERVER` no está definido en `.env`, el servidor arranca normalmente pero usa arrays en memoria para todo. Se registra un `console.warn` por cada operación que cae al fallback:

```
WARN: DB fetchConversations failed, falling back to memory: connect ECONNREFUSED 127.0.0.1:1433
```

Esto es **comportamiento esperado** en modo sin SQL Server.

---

## Troubleshooting

### Error: "JWT_SECRET environment variable is not defined"

**Causa:** El archivo `backend/.env` no existe o no tiene `JWT_SECRET`.

**Solución:**
```bash
# Verificar que .env existe
ls backend/.env

# Crear desde el ejemplo si no existe
copy backend\.env.example backend\.env

# Agregar JWT_SECRET al archivo .env:
# JWT_SECRET=mi_secreto_super_seguro_de_al_menos_32_caracteres
```

---

### Error: CORS al conectar frontend con backend

**Causa:** El frontend corre en un puerto diferente al configurado en CORS.

**Solución:**
```env
# backend/.env
CORS_ORIGIN=http://localhost:5173
# O si Vite usa otro puerto:
CORS_ORIGIN=http://localhost:5174
```

---

### Error: "connect ECONNREFUSED 127.0.0.1:1433"

**Causa:** SQL Server no está corriendo o `MSSQL_SERVER` está definido pero el servidor no responde.

**Solución A:** Remover las variables `MSSQL_*` del `.env` para usar el fallback en memoria.  
**Solución B:** Verificar que SQL Server está corriendo y las credenciales son correctas.

---

### Frontend muestra pantalla en blanco / no carga

**Causa:** `VITE_API_URL` apunta a un backend que no responde.

**Solución:**
1. Verificar que el backend está corriendo: `curl http://localhost:4000/api/health`
2. Verificar `frontend/.env`: `VITE_API_URL=http://localhost:4000`
3. Revisar la consola del navegador para ver el error específico

---

### Seed no crea usuarios / Login falla con "Credenciales inválidas"

**Causa:** El seed crea usuarios en `inMemoryUsers` que se pierde si el proceso del backend se reinicia entre el seed y el login.

**Solución:** El seed se ejecuta automáticamente al arrancar el servidor (`npm run dev`). No es necesario correrlo manualmente. Si el server se restarteó, los usuarios están en memoria nuevamente.

---

### Puerto 4000 o 5173 ya está en uso

```bash
# Encontrar el proceso
netstat -ano | findstr :4000

# En PowerShell:
Get-Process -Id (Get-NetTCPConnection -LocalPort 4000).OwningProcess

# Terminar el proceso o cambiar el puerto en .env:
# PORT=4001
```

**Ojo: el PID que ocupa el puerto puede no ser un proceso de CONNEX.** Si `tasklist /FI "PID eq <pid>"` (o `Get-Process -Id <pid>` en PowerShell) devuelve algo como `com.docker.backend.exe` o `wslrelay.exe`, el puerto lo tiene un **contenedor Docker de otro proyecto local** (`docker ps` muestra el nombre del contenedor y su mapeo `host:container`), no un backend de CONNEX colgado. Caso real (2026-07-14): el contenedor `scraper-computrabajo` de un proyecto no relacionado tenía mapeado `0.0.0.0:4000->4000/tcp`, así que el backend de CONNEX nunca lograba bindear el puerto y el frontend mostraba "Sin conexión con el servidor" indefinidamente aunque no hubiera ningún proceso de CONNEX corriendo. Dos salidas:
1. `docker stop <nombre-contenedor>` si ese contenedor no se necesita en este momento.
2. Cambiar el puerto de CONNEX: `PORT=4001` en `backend/.env` **y** `VITE_API_URL=http://localhost:4001/api` en `frontend/.env` (ambos archivos están en `.gitignore`, el cambio es solo local). No hace falta tocar `CORS_ORIGIN` — en desarrollo usa un patrón regex que acepta cualquier puerto de `localhost`.

---

### Tests fallan con "Cannot find module"

```bash
cd backend
npm install
npm test
```

---

### ngrok no detectado — "APP_URL not set and ngrok not detected"

**Causa A:** ngrok no está instalado o no está autenticado.

**Solución:**
```bash
# Instalar ngrok (Windows, requiere cuenta gratuita en ngrok.com)
choco install ngrok   # o descargar desde https://ngrok.com/download

# Autenticar con tu token (una sola vez)
ngrok authtoken <TU_TOKEN>

# Luego correr desde la raíz:
npm run dev
```

**Causa B:** ngrok tarda más de 6 segundos en arrancar y el backend ya terminó su startup antes de que el túnel estuviera listo.

**Solución:** Definir `APP_URL` manualmente en `backend/.env` con la URL de un túnel ngrok permanente (plan pagado) o correr ngrok por separado primero y luego arrancar el backend.

```env
# backend/.env
APP_URL=https://tu-subdominio.ngrok.io
```

**Nota:** Si `APP_URL` está definida en `.env`, la auto-detección de ngrok se omite completamente — el backend usa el valor definido.

---

## Verify Everything Works

Checklist rápido de verificación:

```bash
# 1. Backend responde
curl http://localhost:4000/api/health
# Esperado: {"status":"OK","service":"CONNEX Backend",...}

# 2. Login funciona (usar el valor de SEED_ADMIN_PASSWORD en backend/.env)
# -c cookies.txt guarda las cookies HttpOnly connex_access y connex_refresh
curl -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -c cookies.txt \
  -d '{"email":"admin@connex.io","password":"TU_SEED_ADMIN_PASSWORD"}'
# Esperado: {"success":true,"data":{"user":{"id":"...","email":"admin@connex.io","role":"admin"}}}
# NOTA: El body ya NO incluye el token. El JWT viaja en la cookie HttpOnly connex_access.

# 3. Llamada autenticada con la cookie guardada
curl http://localhost:4000/api/chat/conversations \
  -b cookies.txt
# Esperado: {"success":true,"data":{"total":...,"items":[...]}}

# 4. Frontend carga
# Abrir http://localhost:5173 en el navegador
# Debe mostrar la Landing page de CONNEX

# 5. Login desde el frontend
# Ir a /login, ingresar credenciales, debe redirigir al Dashboard
```

---

## Deploy a producción

Para el proceso completo de deploy, ver `docs/deployment/DEPLOYMENT.md`.
