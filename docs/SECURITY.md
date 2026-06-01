# CONNEX — Security Model

> **Version:** 1.1  
> **Last updated:** 2026-06-01 — Deuda de seguridad actualizada: SEC-02 (SQL injection en initDb.js), SEC-03 (FALLBACK_SECRET), SEC-04 (passwords hardcodeados en seed.js), SEC-06 (HMAC WhatsApp), SEC-07 (secretToken Telegram) todos RESUELTOS.  
> **Owner:** seguridad--connex  
> **Ante cualquier duda entre conveniencia y seguridad: elige seguridad.**

---

## Table of Contents

- [Authentication Architecture](#authentication-architecture)
- [JWT Configuration](#jwt-configuration)
- [Password Security](#password-security)
- [Protected vs Public Endpoints](#protected-vs-public-endpoints)
- [Rate Limiting](#rate-limiting)
- [CORS Configuration](#cors-configuration)
- [Input Validation](#input-validation)
- [Sensitive Fields Policy](#sensitive-fields-policy)
- [Logging Security](#logging-security)
- [SQL Injection Prevention](#sql-injection-prevention)
- [Security Debt](#security-debt)
- [Pre-Deploy Security Checklist](#pre-deploy-security-checklist)

---

## Authentication Architecture

CONNEX usa **JWT stateless** — no hay sesiones en base de datos. Cada request se valida localmente contra el secreto.

```
┌────────────────────────────────────────────────────────────┐
│  1. POST /api/auth/login                                    │
│     → bcrypt.compare(password, hash)                        │
│     → jwt.sign({ sub, email, role }, JWT_SECRET, 7d)       │
│     → response: { token, user }                            │
│                                                            │
│  2. Frontend: localStorage.setItem('connex_token', token)  │
│                                                            │
│  3. Cada request subsecuente:                              │
│     → Axios interceptor: Authorization: Bearer TOKEN       │
│     → auth.js middleware: jwt.verify(token, JWT_SECRET)    │
│     → inyecta request.user = { sub, email, role }          │
│     → controller accede: request.user.sub (userId)         │
└────────────────────────────────────────────────────────────┘
```

### Startup validation

`authController.js` verifica `JWT_SECRET` al cargar el módulo (no en cada request). Si no está definido, lanza un `Error` antes de que el servidor arranque:

```js
// authController.js — línea 13-18
if (!JWT_SECRET) {
  throw new Error(
    'JWT_SECRET environment variable is not defined. ' +
    'Add it to your backend/.env file (see .env.example).'
  );
}
```

Esto garantiza **fail-fast**: el servidor nunca corre sin JWT_SECRET.

---

## JWT Configuration

| Constante | Valor | Definido en |
|-----------|-------|-------------|
| `JWT_SECRET` | `process.env.JWT_SECRET` | Obligatorio en `.env` |
| `TOKEN_EXPIRES` | `'7d'` | `authController.js` |
| Algoritmo | HS256 (default de jsonwebtoken) | — |

**JWT Payload:**
```json
{
  "sub": "user-uuid",
  "email": "usuario@ejemplo.com",
  "role": "admin",
  "iat": 1717200000,
  "exp": 1717804800
}
```

### Acceso al usuario en controllers:
```js
const userId = request.user.sub;
const userRole = request.user.role;
const userEmail = request.user.email;
```

### Deuda conocida:
- No hay refresh token. El access token dura 7 días. Si es robado, es válido por 7 días.
- Futura implementación: access token 15 min + refresh token 30 días en cookie httpOnly.

---

## Password Security

| Parámetro | Valor | Razón |
|-----------|-------|-------|
| Algoritmo | bcryptjs | Resistant to brute-force |
| Rounds | 10 | Balance seguridad/performance |
| Min length | 6 caracteres | Constante `MIN_PASSWORD_LENGTH` |
| Storage | `passwordHash` en `dbo.users` | Solo el hash, nunca plaintext |

```js
// Hashear:
const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);

// Verificar:
const matches = await bcrypt.compare(inputPassword, storedHash);
```

**Nunca usar:** MD5, SHA1, SHA256 sin salt para contraseñas.

---

## Protected vs Public Endpoints

### Endpoints públicos (sin JWT)

| Método | Ruta | Razón |
|--------|------|-------|
| GET | /api/health | Health check de infraestructura |
| POST | /api/auth/login | Proceso de autenticación |
| POST | /api/auth/register | Registro de usuario nuevo |
| GET | /api/whatsapp/webhook | Meta verifica el webhook |
| POST | /api/whatsapp/webhook | Meta envía mensajes entrantes |
| POST | /api/telegram/webhook | Telegram envía updates |

> **Nota:** Los webhooks de WhatsApp y Telegram son públicos por necesidad técnica (terceros los llaman). WhatsApp se protege con `verifyToken`. Telegram se protege con el header `x-telegram-bot-api-secret-token`.

### Todos los demás endpoints requieren JWT

Si falta el token o es inválido:
```json
{ "success": false, "message": "Unauthorized" }
```
HTTP status: 401

### Aplicar auth en una ruta nueva:
```js
// routes/nuevoModuloRoutes.js
const auth = require('../middleware/auth');

fastify.get('/resource', { preHandler: auth }, controller.getResource);
```

---

## Rate Limiting

Implementado con `@fastify/rate-limit 9.x`. Configurado globalmente con `global: false` — solo aplica donde se declara explícitamente.

| Endpoint | Límite | Ventana | Nota |
|----------|--------|---------|------|
| POST /api/auth/login | 5 req/IP | 15 minutos | Previene brute-force de contraseñas |
| POST /api/auth/register | 5 req/IP | 15 minutos | Previene creación masiva de cuentas |

Respuesta al superar el límite (HTTP 429):
```json
{
  "statusCode": 429,
  "error": "Too Many Requests",
  "message": "Rate limit exceeded, retry in N seconds"
}
```

**Pendiente:** Aplicar rate limiting a todos los endpoints o al menos a los más sensibles.

---

## CORS Configuration

```js
// backend/src/index.js
const ALLOWED_ORIGINS = process.env.CORS_ORIGIN
  ? [process.env.CORS_ORIGIN]
  : ['http://localhost:5173', 'http://127.0.0.1:5173'];

fastify.register(require('@fastify/cors'), {
  origin: ALLOWED_ORIGINS,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
});
```

| Entorno | Configuración |
|---------|--------------|
| Desarrollo | `http://localhost:5173` y `http://127.0.0.1:5173` |
| Producción | Solo `process.env.CORS_ORIGIN` — **nunca `'*'`** |

**Para producción:** Definir `CORS_ORIGIN=https://app.miempresa.com` en variables de entorno del servidor.

---

## Input Validation

### Reglas obligatorias

1. **Siempre desestructurar con fallback:**
   ```js
   const { email, password } = request.body || {};
   ```

2. **Validar antes de usar:**
   ```js
   if (!email || !password) return sendError(reply, 'email y password requeridos', 400);
   ```

3. **El frontend puede ser manipulado** — toda validación relevante también va en el backend.

4. **Nombre de base de datos** — validado contra regex antes de usar en query:
   ```js
   const DB_NAME_PATTERN = /^[a-zA-Z0-9_]+$/;
   if (!DB_NAME_PATTERN.test(dbName)) throw new Error('...');
   ```

---

## Sensitive Fields Policy

Campos que **nunca** se exponen en respuestas de la API:

| Tabla | Campo | Endpoint afectado | Acción |
|-------|-------|-------------------|--------|
| users | passwordHash | Cualquier GET de usuario | Excluir de SELECT |
| whatsapp_channels | accessToken | GET /api/whatsapp/config | Excluir del objeto de respuesta |
| whatsapp_channels | appSecret | GET /api/whatsapp/config | Excluir del objeto de respuesta |
| telegram_channels | botToken | GET /api/telegram/config | Excluir del objeto de respuesta |

### Mensajes de error de autenticación:

Siempre genéricos. **Nunca** especificar si el email no existe o si la contraseña es incorrecta:

```js
const GENERIC_AUTH_ERROR = 'Credenciales inválidas';
// Aplica tanto a "email no existe" como a "contraseña incorrecta"
// Previene enumeración de usuarios
```

---

## Logging Security

Reglas para logs:

| Permitido | No permitido |
|-----------|-------------|
| `console.error('Register error:', err.message)` | `console.error('Password was:', password)` |
| `console.warn('DB failed, falling back')` | Loguear tokens JWT |
| Loguear IDs de recursos | Loguear contraseñas en texto plano |
| Loguear timestamps y métodos HTTP | Loguear datos personales sensibles (DNI, dirección) |

**Para producción:** Eliminar todos los `console.log` de debug. Solo mantener `console.error` para errores reales y `console.warn` para fallbacks esperados.

---

## SQL Injection Prevention

Todos los queries usan **parámetros nombrados** con el método `.input()` de mssql:

```js
// CORRECTO — parámetros nombrados
const result = await pool.request()
  .input('email', db.mssql.NVarChar(100), email)
  .query('SELECT id FROM dbo.users WHERE email = @email');

// INCORRECTO — concatenación directa (PROHIBIDO)
const result = await pool.request()
  .query(`SELECT id FROM dbo.users WHERE email = '${email}'`); // ← NUNCA
```

El único lugar donde se usa interpolación directa en el código es en `CREATE DATABASE [${dbName}]` después de validar el nombre contra el regex `DB_NAME_PATTERN`.

---

## Security Debt

Deuda de seguridad conocida, ordenada por impacto. Solo incluye ítems abiertos.

| ID | Severidad | Descripción | Impacto | Acción requerida |
|----|-----------|-------------|---------|-----------------|
| SEC-01 | 🔴 Alto | JWT_SECRET y MSSQL_PASSWORD antiguos en historial de git | Cualquier persona con acceso al repo puede forjar tokens o conectarse a SQL Server | Rotar credenciales manualmente en `.env` local + git filter-branch o BFG |
| SEC-05 | 🟠 Bajo-Medio | `accessToken` de WhatsApp no filtrado en el controller (solo en service) | Exposición parcial si el flujo de error salta el filtro del service | Agregar filtro explícito en `whatsappController.js` antes de devolver la config |
| SEC-08 | 🟠 Bajo | Token JWT en localStorage (no en httpOnly cookie) | Vulnerable a XSS si se inyecta script malicioso | Migrar a cookie httpOnly con SameSite=Strict en versión futura (junto con refresh token) |
| SEC-09 | 🟠 Bajo | Token no se valida por expiración al leerlo de localStorage | Usuario parece autenticado pero recibe 401 | Decodificar el JWT en el cliente y verificar `exp` al inicializar App.jsx |
| SEC-10 | 🟠 Bajo | Stack traces en logs de producción revelan rutas internas | Info disclosure para atacantes | Configurar Fastify para no devolver stack traces en prod (`NODE_ENV=production`) |
| SEC-11 | 🟠 Bajo | No hay HTTPS enforced en el backend | Tráfico HTTP en texto plano posible | Configurar en reverse proxy (nginx/caddy) |
| SEC-12 | 🟠 Bajo | No hay Content Security Policy (CSP) headers | Posible XSS si se agrega contenido externo | Agregar @fastify/helmet |
| SEC-13 | 🟠 Bajo | `trustServerCertificate: true` hardcodeado en sqlServer.js | En producción acepta certificados no verificados | Leer de env var: `MSSQL_TRUST_CERT=false` en producción |
| SEC-14 | 🟠 Bajo | No hay refresh token — access token dura 7 días | Token robado válido 7 días completos | Implementar access token 15min + refresh token en httpOnly cookie |
| SEC-15 | 🟠 Bajo | Rate limiting solo en auth endpoints | Otros endpoints sin protección anti-abuse | Agregar rate limiting global moderado |

**Resueltos (referencia histórica):**
| ID | Descripción | Commit |
|----|-------------|--------|
| ~~SEC-02~~ | SQL injection en `initDb.js` — query no parametrizada para nombre de DB | `333fe5d` |
| ~~SEC-03~~ | `FALLBACK_SECRET` hardcodeado en `auth.js` y `authController.js` | `a0c12bd` |
| ~~SEC-04~~ | Passwords hardcodeados en `seed.js` | `323ea60` |
| ~~SEC-06~~ | Sin verificación HMAC-SHA256 en webhook WhatsApp | Implementado con `crypto.timingSafeEqual` |
| ~~SEC-07~~ | Sin validación de `secretToken` en webhook Telegram | Implementado con validación de header obligatorio |

---

## Pre-Deploy Security Checklist

Antes de hacer cualquier deploy a producción, verificar:

### Variables de entorno
- [ ] `JWT_SECRET` definido con valor aleatorio largo (mínimo 32 caracteres)
- [ ] `JWT_SECRET` diferente al que estuvo en historial de git
- [ ] `MSSQL_PASSWORD` rotada y diferente a versiones anteriores
- [ ] `CORS_ORIGIN` apunta solo al dominio del frontend (sin `*`)
- [ ] `NODE_ENV=production`

### Base de datos
- [ ] `MSSQL_TRUST_CERT=false` (o eliminar la opción para usar el default seguro)
- [ ] Conexión a SQL Server usa TLS
- [ ] Usuario de SQL Server solo tiene permisos necesarios (no `sa`)

### Código
- [ ] No hay `console.log` de debug en el código
- [ ] No hay hardcoded credentials en el código fuente
- [ ] `passwordHash` nunca devuelto en responses de usuarios
- [ ] `accessToken` de WhatsApp nunca devuelto en GET
- [ ] `botToken` de Telegram nunca devuelto en GET

### Red
- [ ] HTTPS configurado en el servidor o reverse proxy
- [ ] Headers de seguridad configurados (@fastify/helmet o manualmente)
- [ ] Firewall: solo puertos 80/443 expuestos públicamente
- [ ] SQL Server no accesible desde internet (solo desde el backend)

### Auth
- [ ] Rate limiting activo en /api/auth/login y /api/auth/register
- [ ] Mensajes de error de auth son genéricos
- [ ] `appSecret` de WhatsApp configurado para verificación HMAC-SHA256
- [ ] `secretToken` de Telegram configurado para validación de webhook
