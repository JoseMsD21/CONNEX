---
name: add-channel-connex
description: |
  Guía paso a paso para agregar un canal de mensajería nuevo a CONNEX.
  Cubre DB → service → controller → routes → index.js → frontend service →
  frontend panel → channelCatalog → channelStatusService → tests.
  Sigue este orden exacto para garantizar que cada capa dependa de la anterior.
---

# Agregar un canal nuevo a CONNEX

## Antes de empezar

Verifica que el canal no esté ya implementado en `frontend/src/data/channelCatalog.js`.
Lee `docs/AGENTS_QUICK_REF.md` para conocer el estado actual del proyecto.

Convención de nombres en toda la guía: usa `nombre` en minúsculas para el identificador del canal
(ej. `slack`, `sms`, `discord`). Los archivos y tablas siguen el patrón `nombreChannel*`.

---

## Paso 1 — Tabla en SQL Server (`backend/src/db/initDb.js`)

Agrega una función `createNombreChannelsTable` con el patrón IF NOT EXISTS obligatorio.
Incluye solo las columnas que el canal realmente necesita. Las columnas `lastMessageAt` y
`lastError` van en una migración separada si se agrega la tabla a una versión ya desplegada.

```js
async function createNombreChannelsTable(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[nombre_channels]') AND type = N'U')
    BEGIN
      CREATE TABLE [dbo].[nombre_channels] (
        id               NVARCHAR(50)  PRIMARY KEY,
        tenantId         NVARCHAR(50)  NOT NULL DEFAULT 'default',
        -- credencial sensible (nunca en GET responses):
        apiToken         NVARCHAR(500) NULL,
        -- campo público:
        channelUsername  NVARCHAR(200) NULL,
        webhookUrl       NVARCHAR(500) NULL,
        verifyToken      NVARCHAR(200) NULL,
        isConnected      BIT           DEFAULT 0,
        lastMessageAt    DATETIME2     NULL,
        lastError        NVARCHAR(500) NULL,
        createdAt        DATETIME2     DEFAULT SYSUTCDATETIME(),
        updatedAt        DATETIME2     DEFAULT SYSUTCDATETIME()
      )
    END
  `);
}
```

Luego registra la función dentro de `initDb()`:

```js
await createNombreChannelsTable(pool);
```

Agrega también el índice de tenant en `migrateTenantPhase5Indexes` (o crea una migración nueva):

```js
await pool.request().query(`
  IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_NombreChannels_Tenant'
                AND object_id = OBJECT_ID('dbo.nombre_channels'))
    CREATE INDEX IX_NombreChannels_Tenant ON dbo.nombre_channels(tenantId)
`);
```

Actualiza también la whitelist `ALLOWED_CHANNEL_TABLES` en
`backend/src/utils/channelConfigBase.js` para que `updateLastMessageAtInDb` pueda
usarse con la nueva tabla:

```js
const ALLOWED_CHANNEL_TABLES = new Set([
  'dbo.whatsapp_channels',
  'dbo.telegram_channels',
  'dbo.instagram_channels',
  'dbo.nombre_channels',   // ← agregar aquí
]);
```

---

## Paso 2 — Service (`backend/src/services/nombreService.js`)

El service tiene cuatro secciones fijas. No omitas ninguna.

### 2.1 Imports y constantes

```js
const db = require('../db/sqlServer');
const chatService = require('./chatService');
const {
  findOrCreateConversationByParticipant,
  retryWithBackoff,
  isExternalIdDuplicate,
  markExternalIdSeen,
} = require('../utils/channelBase');
const {
  fetchSafeConfig,
  getFullConfig: getFullConfigBase,
  persistConfig,
  initializeConfigFromDb,
  hasRealCredentials,
  updateLastMessageAtInDb,
  mergeChannelConfig,
} = require('../utils/channelConfigBase');
const { DEFAULT_TENANT_ID } = require('../config/constants');

const DEV_STORE_KEY  = 'nombre';
const CHANNEL_NAME   = 'nombre';
// SECURITY: list every field that must be stripped from GET responses.
// Never expose tokens, secrets, or API keys to the frontend.
const SENSITIVE_FIELDS = ['apiToken', 'verifyToken'];
const REQUIRED_FIELDS  = ['apiToken'];   // fields checked by hasRealCredentials
const MERGE_FIELDS     = ['apiToken', 'channelUsername', 'webhookUrl', 'verifyToken'];
const DEFAULT_CHANNEL_ID = 'default';
```

### 2.2 Config en memoria (fallback obligatorio)

```js
let channelConfigMemory = {
  apiToken: '',
  channelUsername: '',
  webhookUrl: '',
  verifyToken: '',
  isConnected: false,
  lastMessageAt: null,
  lastError: null,
};
```

### 2.3 Helpers de DB

```js
const runDbQuery = async (pool) => {
  const result = await pool.request()
    .input('id', db.mssql.NVarChar(50), DEFAULT_CHANNEL_ID)
    .query(
      'SELECT apiToken, channelUsername, webhookUrl, verifyToken, isConnected, lastMessageAt, lastError FROM dbo.nombre_channels WHERE id = @id'
    );
  return result.recordset[0] || null;
};

const upsertConfigToDb = async (pool, config) => {
  await pool.request()
    .input('apiToken',         db.mssql.NVarChar(500), config.apiToken)
    .input('channelUsername',  db.mssql.NVarChar(200), config.channelUsername)
    .input('webhookUrl',       db.mssql.NVarChar(500), config.webhookUrl)
    .input('verifyToken',      db.mssql.NVarChar(200), config.verifyToken)
    .input('isConnected',      db.mssql.Bit, config.isConnected ? 1 : 0)
    .query(`
      MERGE dbo.nombre_channels AS target
      USING (VALUES ('default')) AS source(id) ON target.id = source.id
      WHEN MATCHED THEN UPDATE SET
        apiToken = @apiToken, channelUsername = @channelUsername,
        webhookUrl = @webhookUrl, verifyToken = @verifyToken,
        isConnected = @isConnected, updatedAt = SYSUTCDATETIME()
      WHEN NOT MATCHED THEN INSERT (id, apiToken, channelUsername, webhookUrl, verifyToken, isConnected)
        VALUES ('default', @apiToken, @channelUsername, @webhookUrl, @verifyToken, @isConnected);
    `);
};

const setMemory = (config) => {
  channelConfigMemory = { ...channelConfigMemory, ...config };
};
```

### 2.4 API pública del service

```js
// Safe for HTTP responses — credentials stripped
const fetchChannelConfig = () =>
  fetchSafeConfig(runDbQuery, SENSITIVE_FIELDS, channelConfigMemory, CHANNEL_NAME);

// Full config including secrets — internal use only
const getFullConfig = () =>
  getFullConfigBase(runDbQuery, channelConfigMemory, CHANNEL_NAME);

const buildUpdatedConfig = (incoming) => {
  const merged = mergeChannelConfig(incoming, channelConfigMemory, MERGE_FIELDS);
  merged.isConnected = hasRealCredentials(merged, REQUIRED_FIELDS);
  return merged;
};

const persistChannelConfig = async (configPayload) => {
  const updated = buildUpdatedConfig(configPayload);
  return persistConfig(updated, upsertConfigToDb, setMemory, DEV_STORE_KEY, CHANNEL_NAME);
};

// Called once from index.js after initDb()
const initializeFromDb = () =>
  initializeConfigFromDb(runDbQuery, setMemory, DEV_STORE_KEY, CHANNEL_NAME);

// Updates lastMessageAt + clears lastError after a message arrives
const updateLastMessageAt = async () => {
  channelConfigMemory.lastMessageAt = new Date().toISOString();
  channelConfigMemory.lastError = null;
  if (!db.isConfigured) return;
  try {
    const pool = await db.connect();
    await updateLastMessageAtInDb(pool, 'dbo.nombre_channels', 'id', DEFAULT_CHANNEL_ID);
  } catch (err) {
    console.warn('DB updateLastMessageAt (nombre) failed:', err.message);
  }
};
```

### 2.5 Procesamiento del webhook entrante

```js
const extractWebhookPayload = (body) => {
  // Adapt to the provider's payload shape
  if (!body?.senderId || !body?.text) return null;
  return {
    senderId:  String(body.senderId),
    text:      body.text,
    senderName: body.senderName || String(body.senderId),
    // Prefix with channel abbreviation to avoid collisions across channels
    externalId: body.messageId ? `nm:${body.messageId}` : null,
  };
};

const processIncomingWebhook = async (body, tenantId = DEFAULT_TENANT_ID) => {
  const payload = extractWebhookPayload(body);
  if (!payload) return null;
  const { senderId, text, senderName, externalId } = payload;

  if (await isExternalIdDuplicate(externalId)) {
    console.warn(`nombreService: duplicate webhook ignored (externalId=${externalId})`);
    return null;
  }

  const conversation = await findOrCreateConversationByParticipant(
    senderId, senderName, 'nombre', tenantId
  );
  const message = await chatService.addMessage(
    conversation.id, { senderId, content: text, externalId }, tenantId
  );
  markExternalIdSeen(externalId);
  await updateLastMessageAt();
  return { conversation, message };
};
```

### 2.6 Envío de mensajes salientes

```js
const sendNombreMessage = async (recipientId, text, apiToken) => {
  // Use retryWithBackoff for network calls to external APIs
  return retryWithBackoff(() => callProviderApi(recipientId, text, apiToken));
};
```

### 2.7 Exports

```js
module.exports = {
  fetchChannelConfig,
  getFullConfig,
  persistChannelConfig,
  initializeFromDb,
  sendNombreMessage,
  processIncomingWebhook,
};
```

---

## Paso 3 — Controller (`backend/src/controllers/nombreController.js`)

```js
'use strict';

const crypto = require('crypto');
const nombreService = require('../services/nombreService');
const chatService   = require('../services/chatService');
const { sendSuccess, sendError } = require('../utils/response');
const { emitToRoom, emitBroadcast } = require('../utils/webhookHelper');
const messageQueue  = require('../queues/messageQueue');
const { runPipeline } = require('../utils/aiPipeline');
const { DEFAULT_TENANT_ID } = require('../config/constants');

// SECURITY: verify HMAC-SHA256 signature before processing any webhook.
// Never process payloads from unverified sources.
const SIGNATURE_HEADER = 'x-nombre-signature-256';

const verifyWebhookSignature = (rawBody, verifyToken, incomingSignature) => {
  const expected = 'sha256=' + crypto
    .createHmac('sha256', verifyToken)
    .update(rawBody)
    .digest('hex');
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(incomingSignature || ''));
};

exports.receiveWebhook = async (request, reply) => {
  const config = await nombreService.getFullConfig();

  // Token validation before enqueuing — mandatory for all channels
  const incomingSignature = request.headers[SIGNATURE_HEADER];
  if (!config.verifyToken || !verifyWebhookSignature(
    JSON.stringify(request.body), config.verifyToken, incomingSignature
  )) {
    request.log.warn('Nombre webhook rejected — invalid signature');
    return reply.status(403).send({ error: 'Forbidden' });
  }

  // Reply immediately — providers retry on 5xx, not on 403
  reply.status(200).send({ status: 'ok' });

  const body        = request.body || {};
  const server      = request.server;
  const logger      = request.log;
  const webhookTenantId = config.tenantId || DEFAULT_TENANT_ID;

  const jobFn = async () => {
    try {
      const result = await nombreService.processIncomingWebhook(body, webhookTenantId);
      if (!result) return;
      const tenantId = result.conversation.tenantId || webhookTenantId;
      const room = `tenant:${tenantId}:conversation:${result.conversation.id}`;
      emitToRoom(server, room, 'message', {
        conversationId: result.conversation.id,
        message: result.message,
      });
      emitBroadcast(server, 'newNombreMessage', { conversation: result.conversation });
      await runPipeline({ conversation: result.conversation, message: result.message, server, tenantId });
    } catch (err) {
      logger.error({ err }, 'nombre receiveWebhook job error');
    }
  };

  const jobData = { channel: 'nombre', payload: body };
  messageQueue.enqueue(jobFn, jobData).catch((err) => {
    logger.error({ err }, 'nombre messageQueue.enqueue error');
  });
};

exports.getConfig = async (request, reply) => {
  try {
    const config = await nombreService.fetchChannelConfig();
    sendSuccess(reply, { config }, 200);
  } catch (error) {
    request.log.error({ err: error }, 'nombre getConfig error');
    sendError(reply, 'Error al obtener configuración de Nombre', 500);
  }
};

exports.saveConfig = async (request, reply) => {
  try {
    const { apiToken } = request.body || {};
    if (!apiToken) return sendError(reply, 'apiToken es requerido', 400);

    const saved = await nombreService.persistChannelConfig({ apiToken: apiToken.trim() });
    // Strip sensitive fields before returning to frontend
    const { apiToken: _omit, verifyToken: _omitVT, ...safeConfig } = saved;
    sendSuccess(reply, { config: safeConfig }, 200);
  } catch (error) {
    request.log.error({ err: error }, 'nombre saveConfig error');
    sendError(reply, 'Error al guardar configuración de Nombre', 500);
  }
};

exports.sendReply = async (request, reply) => {
  try {
    const { conversationId, recipientId, content } = request.body || {};
    if (!conversationId || !recipientId || !content) {
      return sendError(reply, 'conversationId, recipientId y content son requeridos', 400);
    }
    const config = await nombreService.getFullConfig();
    if (!config.isConnected || !config.apiToken) {
      return sendError(reply, 'Canal de Nombre no configurado', 400);
    }
    await nombreService.sendNombreMessage(recipientId, content, config.apiToken);
    const replyTenantId = request.tenantId;
    const savedMessage = await chatService.addMessage(
      conversationId, { senderId: 'agent', content }, replyTenantId
    );
    emitToRoom(
      request.server,
      `tenant:${replyTenantId}:conversation:${conversationId}`,
      'message',
      { conversationId, message: savedMessage }
    );
    sendSuccess(reply, { message: savedMessage }, 201);
  } catch (error) {
    request.log.error({ err: error }, 'nombre sendReply error');
    sendError(reply, 'Error al enviar mensaje de Nombre', 500);
  }
};

/*
 * curl de prueba — guardar config:
 * curl -X PUT http://localhost:4000/api/nombre/config \
 *   -H "Authorization: Bearer TU_JWT" \
 *   -H "Content-Type: application/json" \
 *   -d '{"apiToken":"token_del_proveedor"}'
 *
 * curl de prueba — simular webhook entrante:
 * curl -X POST http://localhost:4000/api/nombre/webhook \
 *   -H "Content-Type: application/json" \
 *   -H "x-nombre-signature-256: sha256=HMAC_CALCULADO" \
 *   -d '{"senderId":"user123","text":"Hola","messageId":"msg-001"}'
 *
 * curl de prueba — enviar reply:
 * curl -X POST http://localhost:4000/api/nombre/send \
 *   -H "Authorization: Bearer TU_JWT" \
 *   -H "Content-Type: application/json" \
 *   -d '{"conversationId":"conv-xxx","recipientId":"user123","content":"Hola desde CONNEX"}'
 */
```

---

## Paso 4 — Routes (`backend/src/routes/nombreRoutes.js`)

```js
const { receiveWebhook, getConfig, saveConfig, sendReply } = require('../controllers/nombreController');
const auth             = require('../middleware/auth');
const resolveTenant    = require('../middleware/resolveTenant');
const checkUsageLimits = require('../middleware/checkUsageLimits');

module.exports = async (fastify) => {
  // Public — provider calls this endpoint to deliver messages
  fastify.post('/webhook', receiveWebhook);

  // Protected — only authenticated agents can read/write config and send replies
  fastify.get('/config',  { preHandler: auth }, getConfig);
  fastify.put('/config',  { preHandler: auth }, saveConfig);
  fastify.post('/send', {
    preHandler: [auth, resolveTenant, checkUsageLimits('message')],
    schema: { body: { type: 'object' } },
  }, sendReply);
};
```

---

## Paso 5 — Registrar en `index.js` (tres puntos)

### 5.1 Import de routes (al inicio del archivo, junto a los otros canales)

```js
const nombreRoutes = require('./routes/nombreRoutes');
```

### 5.2 Registro del prefix (junto a los otros `fastify.register`)

```js
fastify.register(nombreRoutes, { prefix: '/api/nombre' });
```

### 5.3 Inicialización de config desde DB al arranque

Dentro del bloque `try` que llama a `Promise.all` con `initializeFromDb`:

```js
const nombreService = require('./services/nombreService');
await Promise.all([
  telegramService.initializeFromDb(),
  whatsappService.initializeFromDb(),
  instagramService.initializeFromDb(),
  nombreService.initializeFromDb(),   // ← agregar aquí
]);
```

---

## Paso 6 — `channelStatusService.js`

Importa el nuevo service y agrégalo al array `channels` en `getChannelsStatus`:

```js
const nombreService = require('./nombreService');

// En getChannelsStatus():
const [waConfig, tgConfig, nmConfig, queueDepth] = await Promise.all([
  whatsappService.getFullConfig(),
  telegramService.getFullConfig(),
  nombreService.getFullConfig(),
  messageQueue.getQueueDepth(),
]);

return {
  channels: [
    buildChannelEntry('whatsapp', waConfig, queueDepth),
    buildChannelEntry('telegram', tgConfig, queueDepth),
    buildChannelEntry('nombre',   nmConfig, queueDepth),
  ],
};
```

---

## Paso 7 — Frontend service (`frontend/src/services/nombreService.js`)

```js
import apiClient from './api';

const getConfig = async () => {
  const response = await apiClient.get('/nombre/config');
  return response.config;
};

const saveConfig = async ({ apiToken }) => {
  const response = await apiClient.put('/nombre/config', { apiToken });
  return response;
};

const sendReply = async (conversationId, recipientId, content) => {
  const response = await apiClient.post('/nombre/send', { conversationId, recipientId, content });
  return response.message;
};

export const nombreService = { getConfig, saveConfig, sendReply };
export default nombreService;
```

---

## Paso 8 — Frontend panel (`frontend/src/components/channels/NombrePanel.jsx`)

Sigue el patrón de `TelegramPanel.jsx` o `WhatsAppPanel.jsx`:

- `useEffect` con variable `cancelled` para cargar config al montar.
- Estados: `config`, `isLoading`, `isSaving`, `error`, `successMessage`.
- Formulario que valida antes de llamar a la API.
- Mensajes de error visibles en pantalla (nunca solo `console.error`).
- Credenciales sensibles no se muestran en el input — solo un placeholder `••••••••` cuando ya están guardadas.
- Botón de desconectar que llama `saveConfig({ apiToken: '' })`.

Esqueleto mínimo:

```jsx
import { useState, useEffect } from 'react';
import nombreService from '../../services/nombreService';

export default function NombrePanel() {
  const [config, setConfig]         = useState(null);
  const [apiToken, setApiToken]     = useState('');
  const [isLoading, setIsLoading]   = useState(true);
  const [isSaving, setIsSaving]     = useState(false);
  const [error, setError]           = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const cfg = await nombreService.getConfig();
        if (!cancelled) { setConfig(cfg); setIsLoading(false); }
      } catch (_err) {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!apiToken.trim()) { setError('El token es requerido'); return; }
    setIsSaving(true); setError(null); setSuccessMsg(null);
    try {
      const result = await nombreService.saveConfig({ apiToken: apiToken.trim() });
      setConfig(result.config);
      setSuccessMsg('Configuración guardada correctamente');
      setApiToken('');
    } catch (err) {
      setError(err.response?.data?.message || 'Error al guardar configuración');
    } finally {
      setIsSaving(false);
    }
  };

  // Render form, status indicator, and error/success messages...
}
```

---

## Paso 9 — `channelCatalog.js` y `ChannelCatalogPage.jsx`

### 9.1 `frontend/src/data/channelCatalog.js`

Agrega una entrada en `CHANNEL_CATALOG`. Usa `SiNombre` de `react-icons/si` para el icono
(Simple Icons para logos de marcas). Si el proveedor no tiene icono en Simple Icons, usa uno
genérico de `lucide-react`.

```js
{
  id: 'nombre',
  name: 'Nombre Canal',
  description: 'Descripción breve del canal y qué permite hacer desde CONNEX.',
  category: 'messaging',
  categoryLabel: 'Mensajería Empresarial',
  iconName: 'SiNombre',      // Simple Icons slug
  iconColor: '#HEX_COLOR',
  badge: null,
  badgeColor: null,
  isAvailable: true,
  wizardType: 'form',        // 'form' para panel simple | 'wizard' para flujo multi-paso
},
```

Si el canal requiere una categoría nueva, agrégala también a `CHANNEL_CATEGORIES`.

### 9.2 `frontend/src/components/channels/ChannelCatalogPage.jsx`

Agrega el import del panel y el bloque de render dentro del modal:

```jsx
import NombrePanel from './NombrePanel';

// Dentro del modal (junto a los otros {openPanel === ...}):
{openPanel === 'nombre' && <NombrePanel />}
```

Si el canal usa `wizardType: 'wizard'`, importa también el wizard y agrega:

```jsx
import NombreConnectWizard from './NombreConnectWizard';

// Junto a TelegramConnectWizard:
<NombreConnectWizard
  isOpen={openWizard === 'nombre'}
  onClose={() => setOpenWizard(null)}
  onSuccess={handleWizardSuccess}
/>
```

---

## Paso 10 — Tests (`backend/test/`)

Crea `backend/test/nombre.test.js` siguiendo el patrón de `backend/test/channels.test.js`:

```js
/**
 * Integration tests — Canal Nombre
 * Run: node --test test/nombre.test.js
 * All tests use in-memory fallback (db.isConfigured = false). No SQL Server required.
 */
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const { buildApp, TEST_USER_EMAIL, TEST_USER_PASSWORD, extractCookieValue } = require('./helpers/buildApp');

let app;
let authToken;

before(async () => {
  app = await buildApp();
  const res = await app.inject({
    method: 'POST', url: '/api/auth/login',
    payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
  });
  authToken = extractCookieValue(res.headers['set-cookie'], 'connex_access');
  assert.ok(authToken, 'before(): login debe setear la cookie connex_access');
});

after(async () => { await app.close(); });

describe('GET /api/nombre/config', () => {
  test('retorna 401 sin JWT', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/nombre/config' });
    assert.equal(res.statusCode, 401);
  });

  test('retorna 200 con JWT y no expone apiToken', async () => {
    const res = await app.inject({
      method: 'GET', url: '/api/nombre/config',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.equal(body.success, true);
    assert.ok(!body.config?.apiToken, 'apiToken no debe estar en la respuesta GET');
  });
});

describe('POST /api/nombre/webhook', () => {
  test('retorna 403 sin firma válida', async () => {
    const res = await app.inject({
      method: 'POST', url: '/api/nombre/webhook',
      payload: { senderId: '123', text: 'Hola' },
    });
    assert.equal(res.statusCode, 403);
  });
});

describe('PUT /api/nombre/config', () => {
  test('retorna 400 si falta apiToken', async () => {
    const res = await app.inject({
      method: 'PUT', url: '/api/nombre/config',
      headers: { Authorization: `Bearer ${authToken}`, 'Content-Type': 'application/json' },
      payload: {},
    });
    assert.equal(res.statusCode, 400);
  });

  test('guarda config correctamente y no expone apiToken', async () => {
    const res = await app.inject({
      method: 'PUT', url: '/api/nombre/config',
      headers: { Authorization: `Bearer ${authToken}`, 'Content-Type': 'application/json' },
      payload: { apiToken: 'test-token-12345' },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.equal(body.success, true);
    assert.ok(!body.config?.apiToken, 'apiToken no debe estar en la respuesta PUT');
  });
});
```

Agrega el canal al test de `channels.test.js` si corresponde actualizar el conteo de canales
en `channelStatusService`.

---

## Checklist de seguridad — no completar la tarea sin verificar esto

- [ ] `SENSITIVE_FIELDS` incluye todas las credenciales del canal (tokens, secrets, API keys).
- [ ] `fetchChannelConfig()` usa `fetchSafeConfig()` — nunca devuelve las credentials en GET.
- [ ] `saveConfig` en el controller hace destructuring para excluir campos sensibles del body de respuesta.
- [ ] El webhook verifica HMAC-SHA256 (o el mecanismo del proveedor) antes de procesar el payload.
- [ ] La verificación de firma usa `crypto.timingSafeEqual` para evitar timing attacks.
- [ ] `isConnected = true` solo cuando `hasRealCredentials(merged, REQUIRED_FIELDS)` retorna true.
- [ ] El endpoint `/webhook` es el único público. `/config` y `/send` llevan `{ preHandler: auth }`.
- [ ] `/send` lleva además `resolveTenant` y `checkUsageLimits('message')`.
- [ ] `request.tenantId` (de `resolveTenant`) se usa en `sendReply` — nunca `request.user?.tenantId`.
- [ ] Ningún `console.log` de debug en producción. Solo `console.warn` en fallbacks esperados y `console.error` en errores reales.
- [ ] `isExternalIdDuplicate` + `markExternalIdSeen` se usan para prevenir duplicados al-menos-una-vez.
- [ ] IDs generados con `uuidv4()`. Nunca incrementales.
- [ ] La tabla en `initDb.js` usa `IF NOT EXISTS` y parámetros `.input()`. Nunca concatenación de strings en queries.
- [ ] `channelConfigBase.ALLOWED_CHANNEL_TABLES` actualizado con el nuevo `dbo.nombre_channels`.
- [ ] `channelStatusService.getChannelsStatus()` incluye el nuevo canal.
- [ ] `index.js` llama `nombreService.initializeFromDb()` en el `Promise.all` de startup.

---

## Resumen del orden de archivos a crear/modificar

| Archivo | Acción |
|---|---|
| `backend/src/db/initDb.js` | Agregar `createNombreChannelsTable` + llamada en `initDb()` + índice en migración |
| `backend/src/utils/channelConfigBase.js` | Agregar `'dbo.nombre_channels'` a `ALLOWED_CHANNEL_TABLES` |
| `backend/src/services/nombreService.js` | Crear (nuevo) |
| `backend/src/controllers/nombreController.js` | Crear (nuevo) |
| `backend/src/routes/nombreRoutes.js` | Crear (nuevo) |
| `backend/src/index.js` | Import + `fastify.register` + `initializeFromDb` en `Promise.all` |
| `backend/src/services/channelStatusService.js` | Import + entrada en `getChannelsStatus` |
| `frontend/src/services/nombreService.js` | Crear (nuevo) |
| `frontend/src/components/channels/NombrePanel.jsx` | Crear (nuevo) |
| `frontend/src/data/channelCatalog.js` | Agregar entrada en `CHANNEL_CATALOG` |
| `frontend/src/components/channels/ChannelCatalogPage.jsx` | Import + render del panel en el modal |
| `backend/test/nombre.test.js` | Crear (nuevo) |
| `backend/test/channels.test.js` | Actualizar conteo de canales si aplica |
