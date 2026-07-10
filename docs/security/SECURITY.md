# CONNEX — Security Model

> **Version:** 2.6  
> **Last updated:** 2026-07-07 — `SEC-KB-01` (rutas de escritura de `/api/kb/*` sin `requireRole`, permitía a cualquier rol incluido `viewer` crear/editar/eliminar documentos KB y agentes IA) **RESUELTO Y VERIFICADO** durante el cierre de Conocimiento Base Entrenable — ver `docs/COMPLETED.md`. `npm audit --production` corrido en directo con red real: **0 vulnerabilidades**, cerrando la recomendación viva de `AUDIT-SEC-02` de correrlo "desde un entorno con red" (ver fila abajo). Anteriormente el mismo día: `AUDIT-SEC-02` (ALTO — nodemailer con CVEs de SSRF/CRLF injection) y `SEC-AUDIT-04` (BAJO — falta HSTS explícito) **RESUELTOS Y VERIFICADOS** en cadena por `backend--dev--connex` → `devops--connex` → `seguridad--connex`. `nodemailer` actualizado a `9.0.3`; HSTS explícito (`maxAge` 1 año + `includeSubDomains`, `preload: false` a propósito) agregado en `backend/src/middleware/securityHeaders.js` — ver nueva sección [Security Headers (Helmet)](#security-headers-helmet). **Nota de reconciliación de ID:** este hallazgo de nodemailer se documentaba en este archivo como `SEC-AUDIT-03`, pero ese ID ya estaba en uso en el código real para un hallazgo distinto (omisión de `verifyToken` en canales) — el ID vigente es `AUDIT-SEC-02` (ver `docs/COMPLETED.md` para el detalle completo de la reconciliación). Anteriormente: SEC-AUDIT-01 (CRÍTICO — Telegram `secretToken` filtrado en `saveConfig`) y SEC-AUDIT-02 (MEDIO — WhatsApp `verifyToken` no omitido en `saveConfig`) **RESUELTOS Y VERIFICADOS** (los 4 controllers de canal migraron a `omitFields(saved, SENSITIVE_FIELDS)` compartido; tests en `backend/test/channels.test.js`). También se cerró SEC-AUDIT (MEDIO) de `email_configs.smtpPass`/`imapPass` en texto plano — ahora cifrados con AES-256-CBC vía `cryptoUtils.js` (ver sección `email_configs` en `docs/reference/DATABASE.md`); el script de backfill para filas existentes está escrito y testeado pero **no ejecutado**, requiere aprobación humana antes del deploy. **Sigue abierto:** SEC-AUDIT-05 (BAJO). Ver `docs/PENDING.md` → Deuda Técnica para el detalle.  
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
- [Security Headers (Helmet)](#security-headers-helmet)
- [Input Validation](#input-validation)
- [Sensitive Fields Policy](#sensitive-fields-policy)
- [Logging Security](#logging-security)
- [SQL Injection Prevention](#sql-injection-prevention)
- [Multi-Tenant Security](#multi-tenant-security)
- [API Token Authentication](#api-token-authentication)
- [Security Debt](#security-debt)
- [Pre-Deploy Security Checklist](#pre-deploy-security-checklist)

---

## Authentication Architecture

CONNEX usa **JWT stateless con cookies HttpOnly** — no hay sesiones en base de datos. Cada request se valida localmente contra el secreto. El access token tiene vida corta (15 min); el refresh token (7 días) permite renovarlo sin requerir password.

```
┌──────────────────────────────────────────────────────────────┐
│  1. POST /api/auth/login                                      │
│     → bcrypt.compare(password, hash)                          │
│     → jwt.sign({ sub, email, role }, JWT_SECRET, '15m')      │  ← access
│     → jwt.sign({ sub }, JWT_SECRET, '7d')                    │  ← refresh
│     → Set-Cookie: connex_access (HttpOnly, SameSite=Strict)  │
│     → Set-Cookie: connex_refresh (HttpOnly, SameSite=Strict) │
│     → response body: { user } — sin token en body            │
│                                                               │
│  2. Cada request subsecuente:                                 │
│     → Navegador envía cookie connex_access automáticamente    │
│     → auth.js: lee request.cookies.connex_access primero     │
│     → fallback: Authorization: Bearer <token> (para tests)   │
│     → jwt.verify(token, JWT_SECRET)                          │
│     → inyecta request.user = { sub, email, role }            │
│     → controller accede: request.user.sub (userId)           │
│                                                               │
│  3. Si connex_access expira (401 + code: TOKEN_EXPIRED):      │
│     → api.js interceptor llama POST /api/auth/refresh        │
│     → servidor verifica connex_refresh (Redis→DB→Map)        │
│     → emite nuevo connex_access (15 min) via Set-Cookie      │
│     → api.js reintenta el request original — transparente    │
│                                                               │
│  4. POST /api/auth/logout                                     │
│     → servidor revoca token en Redis + DB + Map (las 3 capas)│
│     → Set-Cookie: connex_access="" Max-Age=0                 │
│     → Set-Cookie: connex_refresh="" Max-Age=0                │
└──────────────────────────────────────────────────────────────┘
```

### Refresh token store — jerarquía Redis → DB → Map

Los refresh tokens se persisten en tres capas, evaluadas en orden. Solo el hash SHA-256 se almacena; el token raw nunca toca disco ni logs.

| Capa | Activa cuando | TTL | Nota |
|------|--------------|-----|------|
| **Redis** | `REDIS_URL` definido en `.env` | 7 días | Sobrevive reinicios; escala multi-instancia |
| **SQL Server** | `MSSQL_*` configurado | Mientras exista en `users.refreshToken` | Sobrevive reinicios; un token por usuario |
| **Map en memoria** | Siempre (fallback final) | Proceso vivo | Se pierde al reiniciar — solo para dev sin infraestructura |

`tryInitRedis()` se invoca una sola vez al arrancar el servidor (`index.js → start()`). Si Redis no está disponible, falla silenciosamente y el sistema continúa con DB o memoria sin error visible.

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
| `ACCESS_TOKEN_EXPIRES` | `'15m'` | `authController.js` |
| `REFRESH_TOKEN_EXPIRES` | `'7d'` | `authController.js` |
| Algoritmo | HS256 (default de jsonwebtoken) | — |
| Cookie access | `connex_access` — HttpOnly, SameSite=Strict | `authController.js → setAuthCookies()` |
| Cookie refresh | `connex_refresh` — HttpOnly, SameSite=Strict | `authController.js → setAuthCookies()` |
| Flag Secure | Solo en `NODE_ENV=production` | `authController.js → setAuthCookies()` |

**JWT Payload — access token (`connex_access`):**
```json
{
  "sub": "user-uuid",
  "email": "usuario@ejemplo.com",
  "role": "admin",
  "iat": 1717200000,
  "exp": 1717200900
}
```

**JWT Payload — refresh token (`connex_refresh`):**
```json
{
  "sub": "user-uuid",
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

### Respuesta de auth.js ante token expirado:
```json
{
  "success": false,
  "error": "Token expired",
  "code": "TOKEN_EXPIRED"
}
```
El campo `code: 'TOKEN_EXPIRED'` permite al interceptor de `api.js` distinguir un token expirado (renovable) de un token inválido (requiere login).

---

## Password Security

| Parámetro | Valor | Razón |
|-----------|-------|-------|
| Algoritmo | bcryptjs | Resistant to brute-force |
| Rounds | 10 | Balance seguridad/performance |
| Min length | 8 caracteres | Constante `MIN_PASSWORD_LENGTH` |
| Reglas adicionales | 1 dígito + 1 mayúscula + 1 carácter especial (`-*?!@#$/(){}=.,;%_^+`) | Función `validatePasswordPolicy()` en `authController.js` |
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

Implementado con `@fastify/rate-limit 10.x`. Configurado con `global: true` — aplica a todas las rutas por defecto, con override por ruta.

| Endpoint | Límite | Ventana | Nota |
|----------|--------|---------|------|
| POST /api/auth/login | 5 req/IP | 15 minutos | Previene brute-force de contraseñas |
| POST /api/auth/register | 5 req/IP | 15 minutos | Previene creación masiva de cuentas |
| POST /api/auth/refresh | 15 req/IP | 15 minutos | Previene abuso de refresh |
| Todos los endpoints autenticados de API | 100 req/IP | 1 minuto | Rate limit general anti-abuse (SEC-15) |
| Webhooks de canales (WhatsApp, Telegram, Instagram, Facebook) | 1000 req/IP | 1 minuto | Servidores Meta/Telegram envían ráfagas legítimas |
| Webhooks de billing (Stripe, Wompi) | 1000 req/IP | 1 minuto | Eventos de pago pueden llegar en ráfaga |
| GET /api/health | Sin límite | — | Probes de infraestructura no deben bloquearse |

Respuesta al superar el límite (HTTP 429):
```json
{
  "statusCode": 429,
  "error": "Too Many Requests",
  "message": "Demasiadas solicitudes. Intenta de nuevo en un momento."
}
```

---

## CORS Configuration

```js
// backend/src/index.js
const LOCALHOST_PATTERN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

const ALLOWED_ORIGINS = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map(o => o.trim())
  : LOCALHOST_PATTERN;

fastify.register(require('@fastify/cors'), {
  origin: ALLOWED_ORIGINS,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
});
// PATCH requerido por PATCH /api/chat/conversations/:id/assign (asignación a tenant_member)
```

| Entorno | Configuración |
|---------|--------------|
| Desarrollo | RegExp `LOCALHOST_PATTERN` — acepta cualquier puerto localhost (5173, 5174, 5175, 3000, etc.) |
| Producción | Solo `process.env.CORS_ORIGIN` — lista CSV separada por comas, **nunca `'*'`** |

**Para producción:** Definir `CORS_ORIGIN=https://app.miempresa.com` en variables de entorno del servidor. Para múltiples dominios: `CORS_ORIGIN=https://app.miempresa.com,https://admin.miempresa.com`.

---

## Security Headers (Helmet)

> Módulo: `backend/src/middleware/securityHeaders.js` (agregado 2026-07-07 al cerrar `SEC-AUDIT-04`). Registrado desde `backend/src/index.js` y también desde `backend/test/helpers/buildApp.js`, para que la misma configuración se ejerza en producción y en los tests de integración — antes de este cambio, `buildApp.js` no registraba helmet en absoluto y era imposible testear estos headers.

```js
// backend/src/middleware/securityHeaders.js
const HSTS_MAX_AGE_SECONDS = 60 * 60 * 24 * 365; // 1 año

app.register(require('@fastify/helmet'), {
  contentSecurityPolicy: process.env.NODE_ENV === 'production',
  frameguard: { action: 'deny' },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  hsts: {
    maxAge: HSTS_MAX_AGE_SECONDS,
    includeSubDomains: true,
    preload: false,
  },
});

// Permissions-Policy inyectado vía onSend hook — @fastify/helmet v13 no reenvía
// permissionsPolicy al paquete helmet subyacente.
app.addHook('onSend', (_req, reply, _payload, done) => {
  reply.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  done();
});
```

| Header | Valor | Notas |
|--------|-------|-------|
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` | Declarado explícito (`SEC-AUDIT-04`, cerrado 2026-07-07) en vez de depender del default implícito de la librería. Registrado sin condicionar a `NODE_ENV` — es un no-op inocuo sobre HTTP plano en dev. |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` | Inyectado vía `onSend` hook, no vía la opción `permissionsPolicy` de helmet (no soportada en v13). |
| `X-Frame-Options` | `DENY` | `frameguard: { action: 'deny' }`, protección anti-clickjacking. |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Evita filtrar la URL completa a orígenes cruzados. |
| `Content-Security-Policy` | Default de helmet, solo en producción | Desactivado en `development` para no romper HMR de Vite ni exigir whitelisting de nonces. |

**`preload: false` — decisión deliberada, no pendiente técnica:** el dominio de producción de CONNEX no está fijado aún (ver `docs/PENDING.md` → "Revisión Humana Pendiente — Infraestructura de Deploy") y el registro en la preload list de HSTS es casi irreversible (la remoción tarda meses en propagarse a los navegadores). `seguridad--connex` fijó 3 condiciones simultáneas antes de activar `preload: true` — ver el detalle completo en `docs/PENDING.md` → "Revisión Humana Pendiente" y `docs/COMPLETED.md`.

**Tests:** `backend/test/security_headers.test.js` (4 tests) — `Permissions-Policy` presente, `Strict-Transport-Security` con `max-age`/`includeSubDomains`, ausencia de `preload`, `X-Frame-Options: DENY`.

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
| whatsapp_channels | verifyToken | **PUT /api/whatsapp/config (`saveConfig`)** | ⚠️ **MEDIO — NO filtrado hoy.** `whatsappController.js:174` solo omite `accessToken` y `appSecret`; `verifyToken` (SENSITIVE_FIELDS en `whatsappService.js:22`) se devuelve completo en la respuesta de guardado. Ver Security Debt. |
| telegram_channels | botToken | GET /api/telegram/config, PUT /api/telegram/config | Excluir del objeto de respuesta |
| telegram_channels | secretToken | **PUT /api/telegram/config (`saveConfig`)** | 🔴 **CRÍTICO — NO filtrado hoy.** `telegramController.js:177` solo omite `botToken`; `secretToken` (mecanismo de autenticación de webhooks entrantes de Telegram) se devuelve completo en la respuesta JSON. Cualquiera con acceso a esa respuesta puede falsificar webhooks hacia esa instancia. `disconnectBot()` en la línea 129 del mismo archivo sí omite ambos campos correctamente — ese es el patrón a replicar. Ver Security Debt. |
| instagram_channels | pageAccessToken | GET /api/instagram/config | Excluir del objeto de respuesta |
| instagram_channels | appSecret | GET /api/instagram/config | Excluir del objeto de respuesta |
| facebook_channels | pageAccessToken | GET /api/facebook/config | Excluir del objeto de respuesta |
| facebook_channels | appSecret | GET /api/facebook/config | Excluir del objeto de respuesta |
| email_configs | smtpPass | GET /api/channels/email/config | Excluir del objeto de respuesta |
| email_configs | imapPass | GET /api/channels/email/config | Excluir del objeto de respuesta |
| ai_configs | customApiKey | GET /api/ai/config | Nunca devolver (ni ciphertext). Solo devolver `hasCustomKey: boolean` |
| api_tokens | tokenHash | Cualquier GET de tokens | Excluir de SELECT. El rawToken solo se muestra una vez al crear (POST /api/tokens) |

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

---

## Multi-Tenant Security

> Implementado en Fase 5 Bloque 1 (MT-01..MT-10). Auditado 2026-06-07.

### Cross-Tenant Isolation

La regla fundamental: **un request autenticado NUNCA puede acceder a datos de un tenant al que el usuario no pertenece.**

#### Middleware `resolveTenant.js`

Ejecuta después de `auth.js`. Implementa dos modos controlados por `MULTI_TENANT_STRICT`:

```
MULTI_TENANT_STRICT=false (default durante transición MT-01..MT-04):
  - Acepta tenantId='default' sin consultar DB
  - request.tenantRole = JWT.tenantRole || 'owner' (permisivo durante transición)
  - Mantiene todos los tests existentes en verde

MULTI_TENANT_STRICT=true (activar en MT-08 con tests multi-tenant):
  - Verifica tenant_members para TODOS los tenants, incluyendo 'default'
  - Rechaza 403 si membresía no existe o isActive=false
  - request.tenantRole = membership.role (no fallback)
```

**Invariante verificada (auditoría 2026-06-07):** No hay bypass posible en `resolveTenant.js`. El único caso permisivo es `tenantId='default'` en modo no-estricto, que es intencional durante la transición.

**Observación de transición:** En modo no-estricto, `request.tenantRole` hace fallback a `'owner'` si el JWT fue emitido sin `tenantRole`. Esto es permisivo pero correcto durante MT-01..MT-04 cuando los JWTs legacy no incluyen `tenantRole`. Una vez MT-02 esté completo, todos los JWTs incluirán `tenantRole` y el fallback no se activará.

#### Flujo de verificación por request

```
1. auth.js        → jwt.verify → request.user = { sub, email, role, tenantId, tenantRole }
2. resolveTenant  → verifica membership → request.tenantId, request.tenantRole
3. requireRole?   → verifica rol mínimo → 403 si no cumple
4. controller     → usa request.tenantId (NUNCA request.user.tenantId directamente)
5. service        → WHERE tenantId = @tenantId en todas las queries
6. fallback       → .filter(item => item.tenantId === tenantId) en arrays in-memory
```

#### Socket.IO multi-tenant (MT-05 — COMPLETO)

`joinConversation` valida que la conversación existe Y verifica que `socket.tenantId === conversation.tenantId`.
- Room naming: `tenant:${tenantId}:conversation:${conversationId}` (implementado desde Fase 2 — BUG-CRITICO-RT-02)
- El middleware del socket verifica que el `requestedTenantId` coincida con `socket.tenantId`
- Un usuario de Tenant A no puede unirse a rooms de Tenant B

#### Superadmin restrictions

El rol `admin` en la tabla `users` (superadmin de plataforma) NO puede leer conversaciones, mensajes ni contactos de ningún tenant. Esta restricción se implementa en `resolveTenant.js` cuando `MULTI_TENANT_STRICT=true`: el superadmin debe tener una membresía explícita en `tenant_members` con rol apropiado para acceder a datos de un tenant.

### API Token Authentication

Los tokens de API (`api_tokens` tabla) permiten acceso sin JWT para integraciones externas.

#### Middleware `authApiToken.js`

```
1. Extrae raw token del header: Authorization: Bearer <token>
2. Carga todos los tokens activos y no expirados via apiTokensService.findAllActiveCandidates()
3. Ejecuta bcrypt.compare serial contra cada candidato (evita timing oracle)
4. En match: inyecta request.tenantId, request.tenantRole, request.apiRateLimit
5. En no match: 401 "Token inválido o expirado"
```

**Propiedades de seguridad:**
- `tokenHash` NUNCA sale de `authApiToken.js` y `apiTokensService.js`
- El raw token se muestra UNA SOLA VEZ al crear (en el response de `POST /api/tokens`)
- Iteración serial previene ataques de timing
- `updateLastUsedAt` es fire-and-forget para no agregar latencia
- Rate limit diferenciado por plan: free=100, starter=1000, pro=10000, enterprise=∞

#### Campos sensibles de api_tokens

| Campo | Regla |
|-------|-------|
| `tokenHash` | NUNCA en respuestas GET. Excluir de todos los SELECT. |
| `rawToken` (solo en creación) | Devolver UNA sola vez en POST /api/tokens response |

### Roles y permisos granulares

Implementado en Bloque 2 (R-01, R-02 completados). Middleware `requireRole.js`:

```js
// Uso:
preHandler: [auth, resolveTenant, requireRole(['admin', 'owner'])]

// Protección:
// - 403 si request.tenantRole es undefined (resolveTenant no ejecutó)
// - 403 si rol no está en allowedRoles
// - done() si el rol es permitido
```

Los 4 roles del tenant son: `owner > admin > agent > viewer`. La matriz completa de permisos está en `docs/architecture/ROLES_AND_PERMISSIONS.md`.

### Sistema de invitaciones

El flujo de invitación a un tenant opera en 3 pasos:

```
1. GENERAR (POST /api/tenants/:tenantId/members/invite)
   Auth: JWT + resolveTenant requeridos
   Body: { email, role }
   → tenantMembersService.inviteMember() crea registro en tenant_invitations
   → token = uuidv4() — UUID de un solo uso
   → expiresAt = ahora + 72 horas (INVITATION_EXPIRY_HOURS)
   → Respuesta: { invitationId, token, expiresAt }
   ⚠ El token se devuelve UNA SOLA VEZ — el llamador debe enviarlo por email al invitado.

2. ACEPTAR (POST /api/tenants/invitations/accept)
   Auth: JWT requerido (el invitado debe estar autenticado)
   Body: { token }
   → tenantMembersService.acceptInvitation(token, userId)
   → Busca en tenant_invitations WHERE token = @token AND acceptedAt IS NULL AND expiresAt > NOW()
   → Si no existe o expiró: devuelve null → HTTP 404
   → Si válido: marca acceptedAt = SYSUTCDATETIME() y crea membresía activa con el role del invite
   → Respuesta: { membership: { id, tenantId, userId, role, isActive, joinedAt } }

3. USAR (cualquier endpoint con [auth, resolveTenant])
   → El invitado llama POST /api/auth/switch-tenant con el tenantId recibido
   → JWT se reemite con tenantId + tenantRole del invite
   → resolveTenant verifica la membresía activa en cada request subsecuente
```

**Propiedades de seguridad del sistema de invitaciones:**
- El token es un UUID v4 — no predecible, no secuencial
- Expiración de 72 horas — tokens stale no tienen efecto
- Uso único — `acceptedAt` se sella al aceptar; un segundo intento con el mismo token devuelve 404
- El invitado debe estar autenticado — no es un link de "signup via invitación", es solo membresía a tenant existente
- El token nunca aparece en respuestas GET de invitaciones ni en logs

---

## API Token Authentication

> Ver sección [Multi-Tenant Security → API Token Authentication](#api-token-authentication) arriba.

---

## Security Debt

Deuda de seguridad conocida, ordenada por impacto. Solo incluye ítems abiertos.

| ID | Severidad | Descripción | Impacto | Acción requerida |
|----|-----------|-------------|---------|-----------------|
| SEC-11 | Bajo | No hay HTTPS enforced en el backend | Tráfico HTTP en texto plano posible | Configurar en reverse proxy (nginx/caddy) |
| SEC-AUDIT-05 | Bajo | `frontend/src/components/Login.jsx:110` exige contraseña de 6+ caracteres en el frontend; el backend (`authService.js:376-390`) exige 8+ con mayúscula+dígito+especial. No explotable — el backend rechaza correctamente el input débil — pero es inconsistencia de UX que confunde al usuario con un error tardío. | UX pobre, no vulnerabilidad real | Alinear el checklist visual de `Login.jsx` con la política real del backend |

**Resueltos (referencia histórica):**
| ID | Descripción | Fecha / Commit |
|----|-------------|----------------|
| ~~SEC-KB-01~~ | `backend/src/routes/kbRoutes.js` no tenía `requireRole` en ninguna ruta — cualquier rol autenticado del tenant (incluido `viewer`) podía crear/eliminar documentos KB y crear/editar/eliminar agentes IA. | **RESUELTO 2026-07-07** — `requireRole(['owner', 'admin'])` agregado como `preHandler` en las 5 rutas de escritura (`POST/DELETE /documents`, `POST/PUT/DELETE /agents`); los 2 `GET` quedan abiertos a cualquier rol, mismo criterio que `/api/knowledge-base` y `/api/workflows`. 17 tests nuevos en `backend/test/kbRoutes.test.js`. Ver `docs/COMPLETED.md` y `docs/architecture/ROLES_AND_PERMISSIONS.md` §3.8. |
| ~~AUDIT-SEC-02~~ | `nodemailer@6.10.1` con 8 advisories de `npm audit` (SSRF, SMTP command injection, CRLF injection). | **RESUELTO 2026-07-07** — actualizado a `nodemailer@9.0.3` (dependencia directa + `overrides`), 0 breaking changes aplicables a CONNEX. Sanitización CRLF en `to`/`subject` ya existía en 2 capas (`emailRoutes.js` schema + `emailController.js`). Este hallazgo se documentaba erróneamente en este archivo como `SEC-AUDIT-03` — ID ya en uso para un hallazgo distinto; reconciliado a `AUDIT-SEC-02`, ver `docs/COMPLETED.md`. **`npm audit --production` verificado en directo 2026-07-07: 0 vulnerabilidades** (cierra la recomendación viva pendiente de una corrida con red real). |
| ~~SEC-AUDIT-04~~ | Falta declarar HSTS explícito en la configuración de `@fastify/helmet` | **RESUELTO 2026-07-07** — `hsts: { maxAge: 31536000, includeSubDomains: true, preload: false }` declarado explícito en `backend/src/middleware/securityHeaders.js`, ver [Security Headers (Helmet)](#security-headers-helmet). |
| ~~SEC-15~~ | Rate limiting solo en endpoints de auth | **RESUELTO 2026-06-27** — `global: true` con 100 req/IP/min para API autenticada; webhooks en 1000/min; health exento. Auth endpoints mantienen 5 req/IP/15min. |
| ~~SEC-17-refresh~~ | `refreshTokenStore` en memoria no sobrevive reinicios ni escala horizontalmente | **RESUELTO 2026-06-17** — refresh token store migrado a jerarquía Redis → DB → Map. `tryInitRedis()` en startup. Activa con `REDIS_URL` en `.env`. |
| ~~SEC-18~~ | `devConfigStore` podía persistir tokens reales en disco en producción; riesgo de exposición si `backend/data/` no estaba en `.gitignore` | **RESUELTO 2026-06-03** — `IS_PRODUCTION` guard en `loadDevConfig`/`saveDevConfig`. `backend/data/` confirmado en `.gitignore` línea 16. |
| ~~SEC-17~~ | `joinConversation` en Socket.IO no validaba acceso a la conversación — cualquier usuario autenticado podía unirse a rooms arbitrarias | **RESUELTO 2026-06-03** — handler llama `chatService.getConversationById(id)` antes de `socket.join(room)`; emite `error` si no existe. 3 tests en `channels.test.js`. |
| ~~SEC-16~~ | BullMQ worker no emitía Socket.IO — mensajes persistidos en DB nunca llegaban al frontend en tiempo real con Redis activo | **RESUELTO 2026-06-03** — `messageQueue.js` almacena ref `fastifyServer`; `emitChannelResult()` llama `emitToRoom`/`emitBroadcast` tras `processIncomingWebhook`. |
| ~~SEC-13~~ | `trustServerCertificate: true` hardcodeado en sqlServer.js — acepta certificados no verificados en producción | **RESUELTO 2026-06-03** — ahora `process.env.NODE_ENV !== 'production'`. TLS validado en producción. |
| ~~SEC-12~~ | No había Content Security Policy (CSP) ni security headers HTTP | **RESUELTO 2026-06-02** — `@fastify/helmet` v11.1.1 instalado y registrado en `index.js`. CSP desactivado en development (HMR de Vite); habilitado en production. |
| ~~SEC-14~~ | No hay refresh token — access token dura 7 días | **RESUELTO 2026-06-01** — `POST /api/auth/refresh` implementado. Access token 15 min; refresh token 7 días en cookie HttpOnly. `refreshTokenStore` en memoria con rotación en logout. Rate-limited a 5 req/IP/15min. |
| ~~SEC-08~~ | Token JWT en localStorage — vulnerable a XSS | **RESUELTO 2026-06-01** — `authController.js` emite `connex_access` y `connex_refresh` como cookies HttpOnly SameSite=Strict. `api.js` usa `withCredentials: true`. JWT eliminado de `localStorage`. |
| ~~SEC-10~~ | Stack traces en logs de producción revelan rutas internas | CERRADO — `errorHandler.js` devuelve mensaje genérico en `NODE_ENV=production` |
| ~~SEC-09~~ | Token no se valida por expiración al leerlo de localStorage | CERRADO — `readStoredToken()` en `App.jsx` decodifica payload y compara `exp` con `Date.now()/1000` |
| ~~SEC-07~~ | Sin validación de `secretToken` en webhook Telegram | Implementado con validación de header obligatorio |
| ~~SEC-06~~ | Sin verificación HMAC-SHA256 en webhook WhatsApp | Implementado con `crypto.timingSafeEqual` |
| ~~SEC-05~~ | `accessToken` de WhatsApp no filtrado en el controller | CERRADO — `receiveWebhook` solo lee `appSecret` internamente; `accessToken` nunca llega a respuesta |
| ~~SEC-04~~ | Passwords hardcodeados en `seed.js` | `323ea60` |
| ~~SEC-03~~ | `FALLBACK_SECRET` hardcodeado en `auth.js` y `authController.js` | `a0c12bd` |
| ~~SEC-02~~ | SQL injection en `initDb.js` — query no parametrizada para nombre de DB | `333fe5d` |
| ~~SEC-01~~ | JWT_SECRET y MSSQL_PASSWORD antiguos en historial de git | Rotados — `.env` nunca commiteado |

---

## Pre-Deploy Security Checklist

Antes de hacer cualquier deploy a producción, verificar:

### Variables de entorno
- [ ] `JWT_SECRET` definido con valor aleatorio largo (mínimo 32 caracteres)
- [ ] `JWT_SECRET` diferente al que estuvo en historial de git
- [ ] `MSSQL_PASSWORD` rotada y diferente a versiones anteriores
- [ ] `CORS_ORIGIN` apunta solo al dominio del frontend (sin `*`)
- [ ] `NODE_ENV=production`
- [ ] `ENCRYPTION_KEY` definido con 32 bytes aleatorios en hex (64 chars) — requerido para BYOK (Fase 6 Enterprise). Generar con: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
- [ ] `VAPID_PUBLIC_KEY` y `VAPID_PRIVATE_KEY` definidos — requeridos para Web Push. Generar con: `npx web-push generate-vapid-keys`
- [ ] `VAPID_SUBJECT` definido (ej. `mailto:admin@tudominio.com`)
- [ ] `REDIS_URL` configurado en producción para activar cache LRU+Redis y colas BullMQ duales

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
- [ ] Headers de seguridad configurados vía `backend/src/middleware/securityHeaders.js` (helmet + HSTS explícito + Permissions-Policy) — ver [Security Headers (Helmet)](#security-headers-helmet)
- [ ] Firewall: solo puertos 80/443 expuestos públicamente
- [ ] SQL Server no accesible desde internet (solo desde el backend)

### Auth
- [ ] Rate limiting activo en todos los endpoints (global: true, 100 req/IP/min)
- [ ] Rate limiting estricto en /api/auth/login, /api/auth/register y /api/auth/refresh (5 req/IP/15min)
- [ ] Mensajes de error de auth son genéricos
- [ ] `appSecret` de WhatsApp configurado para verificación HMAC-SHA256
- [ ] `secretToken` de Telegram configurado para validación de webhook
- [ ] `NODE_ENV=production` definido — activa flag `Secure` en cookies (`connex_access`, `connex_refresh`)
- [ ] HTTPS configurado — las cookies `SameSite=Strict` + `Secure` requieren HTTPS para funcionar en producción
- [ ] `REDIS_URL` configurado en producción para activar la capa Redis del refresh token store (sin Redis, los tokens caen a SQL Server; ambos sobreviven reinicios)

---

## Hallazgos de Seguridad — Auditoría 2026-06-23

### ~~SEC-NEW-01 (ALTA) — Schemas de Fastify vacíos en rutas críticas~~

**RESUELTO COMPLETO 2026-06-29** — Schemas completos con `required`, `maxLength` y `additionalProperties: false` implementados en todos los endpoints de escritura. Incluye la segunda ronda de fixes de la auditoría 2026-06-29:
- `authRoutes.js` — /register, /login, /change-password, /switch-tenant
- `chatRoutes.js` — /conversations (POST), /conversations/:id/messages, /assign, /assign-agent, /status
- `contactsRoutes.js` — POST / y PUT /:id
- `knowledgeBaseRoutes.js` — POST / y PUT /:id y POST /search
- `quickRepliesRoutes.js` — POST /quick-replies
- `kbRoutes.js` — POST /documents, POST /agents, PUT /agents/:id
- `workflowsRoutes.js` — POST / (createWorkflow) y PUT /:id (updateWorkflow) — **agregado 2026-06-29**
- `campaignRoutes.js` — POST / (createCampaign) — **agregado 2026-06-29**
- `aiRoutes.js` — PUT /config (updateAiConfig) y POST /suggest-reply — **agregado 2026-06-29**
- `whatsappRoutes.js` — PUT /config (saveConfig) y POST /send (sendReply) — **agregado 2026-06-29**
- `telegramRoutes.js` — PUT /config (saveConfig) y POST /send (sendReply) — **agregado 2026-06-29**
- `facebookRoutes.js` — PUT /config (saveConfig) y POST /send (sendReply) — **agregado 2026-06-29**
- `instagramRoutes.js` — PUT /config (saveConfig) y POST /send (sendReply) — **agregado 2026-06-29**

### SEC-NEW-02 (MEDIA) — Swagger UI accesible en producción sin autenticación

**RESUELTO 2026-06-24** — `backend/src/index.js` envuelve el registro de Swagger en `if (process.env.NODE_ENV !== 'production')`. El endpoint `/api/docs` solo está disponible en desarrollo.

### ~~SEC-NEW-03 (MEDIA) — CORS_ORIGIN no validada en startup de producción~~

**RESUELTO 2026-06-24** — `validateStartupSecrets()` en `backend/src/index.js` verifica que `CORS_ORIGIN` esté definida y no sea `*` cuando `NODE_ENV === 'production'`. Si falta o es wildcard, llama `process.exit(1)` con mensaje descriptivo antes de instanciar Fastify.

### ~~SEC-NEW-04 (BAJA) — JWT_SECRET con valor de ejemplo no rechazado en startup~~

**RESUELTO 2026-06-24** — La misma `validateStartupSecrets()` en `backend/src/index.js` compara `JWT_SECRET` contra el valor exacto del `.env.example` (`cambia_esto_por_una_clave_segura_de_al_menos_32_caracteres`). Si coincide o está ausente, el servidor llama `process.exit(1)` en todos los entornos (dev y prod).

---

## Row Level Security (RLS)

Toda query SQL que accede a datos de usuario incluye un filtro `WHERE tenantId = @tenantId`.
El helper `assertTenantScope(tenantId, resourceTenantId)` en `backend/src/utils/tenantUtils.js`
verifica que un recurso pertenece al tenant del usuario autenticado antes de devolver datos.

Si `MULTI_TENANT_STRICT=false` (solo desarrollo), la verificación emite un warn en lugar de lanzar 403.
En producción, `MULTI_TENANT_STRICT` debe ser `true` (valor por defecto).

Auditoría 2026-06-29: todos los services filtran por tenantId. Ver hallazgos en este commit.
