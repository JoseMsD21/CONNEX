---
name: test-pattern-connex
description: >
  Guía definitiva para agregar tests de integración y unitarios en CONNEX.
  Cubre el ciclo completo: buildApp → login → inject → assert, patrones por
  método HTTP, mocks de servicio, Socket.IO, y la actualización del script
  npm test y el contador oficial. Úsala siempre que vayas a escribir un
  test nuevo en backend/ o frontend/.
---

# Test Pattern — CONNEX

## 1. Stack de testing

| Capa | Herramienta |
|------|-------------|
| Backend runner | `node --test` (built-in, sin Jest ni Mocha) |
| HTTP testing | `@fastify/inject` vía `buildApp()` |
| Assertions | `node:assert/strict` |
| Socket.IO | `socket.io-client` con servidor TCP real (puerto 0) |
| Frontend | Vitest + `@testing-library/react` |

Directorio backend: `backend/test/`
Directorio frontend: `frontend/src/tests/`

---

## 2. Imports y setup base

Todo archivo de test backend empieza igual:

```js
/**
 * Integration tests — <Módulo> endpoints
 * Run: node --test test/<modulo>.test.js
 *
 * All tests use in-memory fallback (db.isConfigured = false).
 * No SQL Server required.
 */
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const {
  buildApp,
  TEST_USER_EMAIL,
  TEST_USER_PASSWORD,
  extractCookieValue,
  normalizeCookieHeaders,
} = require('./helpers/buildApp');

let app;
let authToken; // JWT extraído de la cookie connex_access, usado como Bearer fallback

before(async () => {
  app = await buildApp();
  const loginRes = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
  });
  // buildApp() siempre siembra TEST_USER_EMAIL / TEST_USER_PASSWORD en inMemoryUsers
  authToken = extractCookieValue(loginRes.headers['set-cookie'], 'connex_access');
  assert.ok(authToken, 'before(): login debe setear la cookie connex_access');
});

after(async () => { await app.close(); });
```

### Constantes del test user (exportadas por buildApp.js)

```js
TEST_USER_EMAIL    = 'testuser@connex.test'
TEST_USER_PASSWORD = 'TestPass123!'
```

El test user tiene `role: 'user'`. Si necesitas un role específico, siembra
directamente en `inMemoryUsers` del service correspondiente dentro del bloque
`before()`.

---

## 3. Patrón de autenticación — cookies vs Bearer

Los endpoints usan `connex_access` como HttpOnly cookie. En tests hay dos formas
equivalentes de autenticar:

```js
// Opción A — cookie (idéntica a la sesión real del navegador)
headers: { cookie: `connex_access=${authToken}` }

// Opción B — Bearer header (fallback que acepta el middleware auth)
headers: { authorization: `Bearer ${authToken}` }
```

Ambas funcionan. Usa cookie cuando quieras reproducir exactamente el flujo del
navegador; usa Bearer cuando sea más legible en el test.

---

## 4. Patrones por método HTTP

### GET — listado con paginación

```js
test('GET /api/contacts → 401 sin JWT', async () => {
  const res = await app.inject({ method: 'GET', url: '/api/contacts' });
  assert.equal(res.statusCode, 401);
});

test('GET /api/contacts → 200 con JWT retorna items y total', async () => {
  const res = await app.inject({
    method:  'GET',
    url:     '/api/contacts',
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.ok(Array.isArray(body.items),        'debe retornar array items');
  assert.ok(typeof body.total === 'number',   'debe retornar total numérico');
  assert.ok(typeof body.page === 'number',    'debe retornar page');
  assert.ok(typeof body.pageSize === 'number','debe retornar pageSize');
});

test('GET /api/contacts/:id → 404 con ID inexistente', async () => {
  const res = await app.inject({
    method:  'GET',
    url:     '/api/contacts/uuid-que-no-existe-xyz',
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 404);
});
```

### POST — crear recurso

```js
let createdId; // reutilizado en tests de PATCH/DELETE del mismo describe

test('POST /api/contacts → 201 crea contacto con datos completos', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/contacts',
    headers: { authorization: `Bearer ${authToken}` },
    payload: {
      name:    'Carlos Ramírez',
      email:   'carlos@empresa.co',
      phone:   '+57 310 555 6677',
      company: 'Empresa Test',
    },
  });
  assert.equal(res.statusCode, 201);
  const body = JSON.parse(res.body);
  assert.ok(body.id,    'debe retornar el id generado');
  assert.ok(body.name,  'debe retornar el name');
  createdId = body.id;
});

test('POST /api/contacts → 400 si faltan campos requeridos', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/contacts',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { email: 'solo@email.com' }, // falta name
  });
  assert.equal(res.statusCode, 400);
});

test('POST /api/contacts → 401 sin JWT', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/contacts',
    payload: { name: 'Sin auth', email: 'sinauth@x.com' },
  });
  assert.equal(res.statusCode, 401);
});
```

### PUT / PATCH — actualizar recurso

```js
test('PATCH /api/contacts/:id → 200 actualiza campos parcialmente', async () => {
  const res = await app.inject({
    method:  'PATCH',
    url:     `/api/contacts/${createdId}`,
    headers: { authorization: `Bearer ${authToken}` },
    payload: { company: 'Nueva Empresa SA' },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.company, 'Nueva Empresa SA');
});

test('PATCH /api/contacts/:id → 404 con ID inexistente', async () => {
  const res = await app.inject({
    method:  'PATCH',
    url:     '/api/contacts/id-que-no-existe',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { company: 'X' },
  });
  assert.equal(res.statusCode, 404);
});
```

### DELETE — eliminar recurso

```js
test('DELETE /api/contacts/:id → 200 elimina el contacto', async () => {
  const res = await app.inject({
    method:  'DELETE',
    url:     `/api/contacts/${createdId}`,
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 200);
});

test('DELETE /api/contacts/:id → 404 si ya fue eliminado', async () => {
  const res = await app.inject({
    method:  'DELETE',
    url:     `/api/contacts/${createdId}`,
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 404);
});
```

---

## 5. Mock del pool de SQL Server — tests unitarios de service

`buildApp()` ya fuerza `db.isConfigured = false` antes de requerir cualquier
módulo. Para tests unitarios que cargan el service directamente, hazlo explícito:

```js
// Siempre antes de require() del service bajo prueba
const db = require('../src/db/sqlServer');
db.isConfigured = false;

const contactsService = require('../src/services/contactsService');

test('contactsService.getContacts() — fallback en memoria retorna array', async () => {
  const result = await contactsService.getContacts({ page: 1, pageSize: 10 });
  assert.ok(Array.isArray(result.items), 'debe retornar items como array');
  assert.ok(typeof result.total === 'number');
});

test('contactsService.createContact() — genera UUID v4 válido', async () => {
  const contact = await contactsService.createContact({
    name:  'Test Service',
    email: 'service@test.com',
  });
  assert.ok(contact.id, 'debe generar un id');
  // UUID v4 tiene formato 8-4-4-4-12 hexadecimal
  assert.match(contact.id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
});
```

**Importante:** Node.js cachea módulos. Si `buildApp()` ya corrió en el mismo
proceso, el `require()` del service devuelve la instancia cacheada que ya tiene
`db.isConfigured = false`. No necesitas setearlo de nuevo en tests de integración.

---

## 6. Patrón para tests de Socket.IO

Socket.IO requiere un servidor TCP real porque `fastify.inject()` no soporta
WebSocket upgrades. Usa `buildAppWithSocket()` con puerto 0 (OS asigna puerto libre):

```js
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const jwt    = require('jsonwebtoken');
const { Server: SocketServer } = require('socket.io');
const { io: SocketClient }     = require('socket.io-client');
const {
  buildApp,
  TEST_USER_EMAIL,
  TEST_USER_PASSWORD,
  extractCookieValue,
} = require('./helpers/buildApp');

const SOCKET_TIMEOUT_MS = 4000;

// Espera un evento o rechaza si pasa timeout — evita tests colgados
function waitForEvent(socket, eventName, timeoutMs = SOCKET_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Timeout (${timeoutMs}ms) esperando: ${eventName}`)),
      timeoutMs
    );
    socket.once(eventName, (data) => { clearTimeout(timer); resolve(data); });
  });
}

// Espera connect o rechaza con connect_error
function waitForConnect(socket) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timeout connect')), 3000);
    socket.once('connect',       () => { clearTimeout(timer); resolve(); });
    socket.once('connect_error', (err) => { clearTimeout(timer); reject(err); });
  });
}

// Construye la app con Socket.IO sobre TCP (puerto 0 = libre)
async function buildAppWithSocket() {
  const app = await buildApp();

  // Adjuntar Socket.IO al servidor HTTP de Fastify ANTES de listen()
  const io = new SocketServer(app.server, {
    cors: { origin: '*', methods: ['GET', 'POST'] },
    reconnection: false,
  });

  // Aquí va tu middleware de autenticación + handlers de eventos
  // (replica la lógica de setupSocketIO en index.js, no lo importes directamente)

  await app.listen({ port: 0, host: '127.0.0.1' });
  const { port } = app.server.address();

  return { app, serverUrl: `http://127.0.0.1:${port}`, io };
}

// Crea un cliente Socket.IO con cookie de autenticación
function createSocketClient(serverUrl, cookieValue) {
  return SocketClient(serverUrl, {
    transports:   ['websocket'],
    autoConnect:  false,    // conectar manualmente para poder adjuntar listeners
    reconnection: false,
    extraHeaders: { cookie: cookieValue ? `connex_access=${cookieValue}` : '' },
    timeout:      3000,
  });
}

describe('Socket.IO — mi módulo', () => {
  let app, serverUrl, validToken;

  before(async () => {
    ({ app, serverUrl } = await buildAppWithSocket());
    const loginRes = await app.inject({
      method:  'POST',
      url:     '/api/auth/login',
      payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
    });
    validToken = extractCookieValue(loginRes.headers['set-cookie'], 'connex_access');
    assert.ok(validToken, 'login debe setear connex_access');
  });

  after(async () => { await app.close(); });

  test('conexión con JWT válido — aceptada', async () => {
    const client = createSocketClient(serverUrl, validToken);
    try {
      client.connect();
      await waitForConnect(client);
      assert.ok(client.connected);
    } finally {
      client.disconnect();
    }
  });

  test('conexión sin token — rechazada', async () => {
    const client = createSocketClient(serverUrl, '');
    try {
      client.connect();
      await new Promise((resolve, reject) => {
        client.once('connect_error', resolve);
        client.once('connect', () => reject(new Error('No debería conectar')));
      });
    } finally {
      client.disconnect();
    }
  });
});
```

**Nota crítica:** Nunca importes `index.js` en tests de Socket.IO. Es un módulo
auto-ejecutable que llama `listen()` al ser requerido. En su lugar, replica solo
el subset de `setupSocketIO()` que necesites probar, como se ve en
`backend/test/socketio.test.js` (referencia completa).

---

## 7. Casos que SIEMPRE deben cubrirse

Para cada endpoint o módulo nuevo, escribe tests para todos estos casos:

| # | Caso | HTTP esperado |
|---|------|---------------|
| 1 | Happy path con payload correcto | 200 o 201 |
| 2 | Falta campo requerido en body | 400 |
| 3 | Sin autenticación en endpoint privado | 401 |
| 4 | Recurso no encontrado (ID inexistente) | 404 |
| 5 | Fallback en memoria funciona (DB no disponible) | mismo que happy path |
| 6 | Validación de formato (UUID inválido, email mal formado, etc.) | 400 |

El caso 5 está cubierto automáticamente porque `buildApp()` fuerza
`db.isConfigured = false`. Si tu servicio usa SQL, verifica que el bloque
`if (!db.isConfigured)` exista y devuelva datos coherentes.

---

## 8. Agregar el archivo al script npm test

El script vive en `backend/package.json` clave `"test"`:

```json
"test": "node --test test/auth.test.js test/chat.test.js ... test/mi-nuevo.test.js"
```

Pasos:
1. Abre `backend/package.json`
2. Añade `test/mi-nuevo.test.js` al final de la lista del comando `node --test`
3. Verifica que el archivo esté incluido corriendo `npm test` desde `backend/`

**Archivos excluidos del script oficial** (no los incluyas sin resolver el bug):
- `test/instagram.test.js` — pendiente BUG-ALTA-01
- `test/pipeline.test.js` — pendiente BUG-ALTA-01
- `test/agent_notifications.test.js` — pendiente BUG-ALTA-01

Puedes correr estos archivos individualmente para desarrollo:
```bash
node --test test/instagram.test.js
```

Pero no los agregues al script `npm test` hasta que BUG-ALTA-01 esté resuelto.
El script oficial debe pasar al 100% en CI.

---

## 9. Actualizar el contador de tests en docs/

Cuando agregues tests al script oficial, actualiza `docs/AGENTS_QUICK_REF.md`:

**Línea a buscar y actualizar:**
```
**353/353 tests backend**
```

Cámbiala por el nuevo total. Cuenta los tests ejecutados con:
```bash
node --test test/*.test.js 2>&1 | grep -E "pass|fail"
```

También actualiza la sección "Última actualización" en el mismo archivo con la
fecha en formato ISO (YYYY-MM-DD).

---

## 10. Convención de nombres de archivos

```
backend/test/<módulo>.test.js
```

Ejemplos:
- `backend/test/contacts.test.js`
- `backend/test/analytics.test.js`
- `backend/test/quick_replies.test.js`
- `backend/test/conversation_statuses.test.js`

Usa snake_case para módulos con múltiples palabras, igual que los existentes.

---

## 11. describe() para agrupar subtests relacionados

Cuando un archivo cubre múltiples funcionalidades, usa `describe()`:

```js
const { test, before, after, describe } = require('node:test');

describe('channelStatusService', () => {
  test('getChannelsStatus() retorna array con estructura correcta', async () => { ... });
  test('GET /api/channels/status → 401 sin JWT', async () => { ... });
  test('GET /api/channels/status → 200 con JWT', async () => { ... });
});

describe('webhookQueue', () => {
  test('encola funciones y las ejecuta en orden', async () => { ... });
  test('maneja errores sin detener la cola', async () => { ... });
});
```

---

## 12. Estructura del body de respuesta

Los controllers usan `sendSuccess()` y `sendError()` de `utils/response.js`.
`sendSuccess()` hace spread del payload — **los campos están en el nivel raíz**,
no anidados bajo `data`:

```js
// CORRECTO
assert.ok(body.user?.email);     // no body.data.user
assert.ok(body.channels);        // no body.data.channels
assert.ok(body.success === true);

// INCORRECTO — sendSuccess no anida bajo data
assert.ok(body.data.user?.email); // falla
```

`sendError()` siempre devuelve `{ error: "mensaje" }`:

```js
assert.equal(JSON.parse(res.body).error, 'Credenciales inválidas');
```

---

## 13. Helpers disponibles en buildApp.js

```js
const {
  buildApp,               // factory: crea app Fastify con in-memory, lista para inject()
  TEST_USER_EMAIL,        // 'testuser@connex.test'
  TEST_USER_PASSWORD,     // 'TestPass123!'
  extractCookieValue,     // (setCookieHeaders, cookieName) → string | null
  normalizeCookieHeaders, // (setCookieHeaders) → string[]
} = require('./helpers/buildApp');
```

`extractCookieValue` maneja tanto el caso en que Fastify devuelve un string como
cuando devuelve un array de Set-Cookie (depende de cuántas cookies se setean):

```js
// Extraer connex_access para usar como Bearer token
const token = extractCookieValue(res.headers['set-cookie'], 'connex_access');

// Verificar que connex_access fue limpiada en logout (Max-Age=0)
const cookies = normalizeCookieHeaders(res.headers['set-cookie']);
const accessCleared = cookies.some(c =>
  c.startsWith('connex_access=') && c.includes('Max-Age=0')
);
assert.ok(accessCleared);
```

---

## 14. Frontend — Vitest

Los tests de frontend usan Vitest y están en `frontend/src/tests/`:

```js
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

describe('MiComponente', () => {
  it('renderiza sin errores', async () => {
    render(<MiComponente />);
    expect(screen.getByText('Título esperado')).toBeInTheDocument();
  });
});
```

Script: `npm test` en `frontend/`. El contador de tests frontend se lleva
separado en `docs/AGENTS_QUICK_REF.md` como `**19/19 tests frontend**`.

---

## 15. Checklist antes de marcar el test como completo

- [ ] El test pasa con `node --test test/mi-modulo.test.js`
- [ ] Cubre happy path (200/201)
- [ ] Cubre input inválido (400)
- [ ] Cubre sin autenticación (401) en endpoints privados
- [ ] Cubre recurso no encontrado (404)
- [ ] Funciona en modo in-memory (sin SQL Server)
- [ ] El archivo está en el script `npm test` de `backend/package.json`
- [ ] El contador en `docs/AGENTS_QUICK_REF.md` fue actualizado
- [ ] `npm test` desde `backend/` pasa al 100%
