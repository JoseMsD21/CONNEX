/**
 * Integration tests — /api/kb/documents and /api/kb/agents (trainable KB)
 * Run: node --test test/kbRoutes.test.js
 *
 * All tests use in-memory fallback (db.isConfigured = false).
 * No SQL Server required.
 *
 * SEC-KB-01: kbRoutes.js previously registered every route (including
 * document/agent creation and deletion) with only [auth, resolveTenant] —
 * no requireRole. That meant any tenant member, including the read-only
 * 'viewer' role and the 'agent' role, could create/delete KB documents and
 * create/edit/delete AI agents with arbitrary system prompts, which is
 * IA/system configuration, not day-to-day conversation data.
 *
 * The fix restricts POST/PUT/DELETE to owner/admin (same convention as
 * /api/knowledge-base and /api/workflows — docs/ROLES_AND_PERMISSIONS.md §3.8)
 * while keeping GET open to every tenant member. These tests verify:
 *   - 'agent' role gets 403 on every write endpoint.
 *   - 'agent' role still gets 200 on every read (GET) endpoint.
 *   - 'owner' role (the default test user) can read and write normally.
 */

const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const {
  buildApp,
  TEST_USER_EMAIL,
  TEST_USER_PASSWORD,
  extractCookieValue,
} = require('./helpers/buildApp');

const AGENT_ROLE_EMAIL    = 'kb-agent-role@connex.test';
const AGENT_ROLE_PASSWORD = 'AgentPass123!';
const TEST_BCRYPT_ROUNDS  = 1;

let app;
let ownerToken;
let agentToken;
let createdDocumentId;
let createdAgentId;

/**
 * Seeds a second in-memory user with an 'agent' tenant membership on the
 * default tenant, then logs in and returns the JWT extracted from the
 * connex_access cookie. Used to exercise the requireRole(['owner','admin'])
 * 403 path without needing SQL Server or tenantMembersService.
 */
const seedAgentRoleUserAndLogin = async () => {
  const authService = require('../src/services/authService');
  const { DEFAULT_TENANT_ID } = require('../src/config/constants');
  const { v4: uuidv4 } = require('uuid');

  const alreadySeeded = authService.inMemoryUsers.some((u) => u.email === AGENT_ROLE_EMAIL);
  if (!alreadySeeded) {
    const hash = await bcrypt.hash(AGENT_ROLE_PASSWORD, TEST_BCRYPT_ROUNDS);
    const userId = 'kb-agent-role-user-001';
    authService.inMemoryUsers.push({
      id: userId, email: AGENT_ROLE_EMAIL, name: 'KB Agent Role User', password: hash, role: 'user',
    });
    authService.inMemoryMemberships.push({
      id: uuidv4(), tenantId: DEFAULT_TENANT_ID, userId, role: 'agent', isActive: true,
    });
  }

  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: AGENT_ROLE_EMAIL, password: AGENT_ROLE_PASSWORD },
  });
  return extractCookieValue(res.headers['set-cookie'], 'connex_access');
};

before(async () => {
  app = await buildApp();

  const ownerRes = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
  });
  ownerToken = extractCookieValue(ownerRes.headers['set-cookie'], 'connex_access');
  assert.ok(ownerToken, 'before(): login del owner debe setear la cookie connex_access');

  agentToken = await seedAgentRoleUserAndLogin();
  assert.ok(agentToken, 'before(): login del usuario agent debe setear la cookie connex_access');
});

after(async () => { await app.close(); });

// ─── GET /api/kb/documents ────────────────────────────────────────────────────

describe('GET /api/kb/documents', () => {
  test('→ 401 sin JWT', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/kb/documents' });
    assert.equal(res.statusCode, 401);
  });

  test('→ 200 con rol agent (lectura abierta a todos los roles)', async () => {
    const res = await app.inject({
      method:  'GET',
      url:     '/api/kb/documents',
      headers: { authorization: `Bearer ${agentToken}` },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.equal(body.success, true);
    assert.ok(Array.isArray(body.documents), 'debe retornar documents como array');
  });
});

// ─── POST /api/kb/documents ───────────────────────────────────────────────────

describe('POST /api/kb/documents', () => {
  test('→ 401 sin JWT', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/kb/documents',
      payload: { title: 'Doc', sourceType: 'text', content: 'contenido' },
    });
    assert.equal(res.statusCode, 401);
  });

  test('SEC-KB-01: → 403 con rol agent (solo owner/admin puede escribir)', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/kb/documents',
      headers: { authorization: `Bearer ${agentToken}` },
      payload: { title: 'Doc de agente', sourceType: 'text', content: 'contenido de prueba' },
    });
    assert.equal(res.statusCode, 403);
    const body = JSON.parse(res.body);
    assert.equal(body.success, false);
  });

  test('→ 400 sin campo title (owner)', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/kb/documents',
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: { sourceType: 'text', content: 'contenido sin titulo' },
    });
    assert.equal(res.statusCode, 400);
  });

  test('→ 201 crea documento con owner', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/kb/documents',
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: { title: 'Política de envíos', sourceType: 'text', content: 'Entrega en 3 a 5 días hábiles.' },
    });
    assert.equal(res.statusCode, 201);
    const body = JSON.parse(res.body);
    assert.equal(body.success, true);
    assert.ok(body.document?.id, 'debe retornar el documento creado con id');
    createdDocumentId = body.document.id;
  });
});

// ─── DELETE /api/kb/documents/:id ─────────────────────────────────────────────

describe('DELETE /api/kb/documents/:id', () => {
  test('SEC-KB-01: → 403 con rol agent', async () => {
    assert.ok(createdDocumentId, 'createdDocumentId debe estar definido del test anterior');
    const res = await app.inject({
      method:  'DELETE',
      url:     `/api/kb/documents/${createdDocumentId}`,
      headers: { authorization: `Bearer ${agentToken}` },
    });
    assert.equal(res.statusCode, 403);
  });

  test('→ 200 elimina el documento con owner', async () => {
    const res = await app.inject({
      method:  'DELETE',
      url:     `/api/kb/documents/${createdDocumentId}`,
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.equal(body.success, true);
  });
});

// ─── GET /api/kb/agents ────────────────────────────────────────────────────────

describe('GET /api/kb/agents', () => {
  test('→ 401 sin JWT', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/kb/agents' });
    assert.equal(res.statusCode, 401);
  });

  test('→ 200 con rol agent (lectura abierta a todos los roles)', async () => {
    const res = await app.inject({
      method:  'GET',
      url:     '/api/kb/agents',
      headers: { authorization: `Bearer ${agentToken}` },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.equal(body.success, true);
    assert.ok(Array.isArray(body.agents), 'debe retornar agents como array');
  });
});

// ─── POST /api/kb/agents ───────────────────────────────────────────────────────

describe('POST /api/kb/agents', () => {
  test('SEC-KB-01: → 403 con rol agent (no puede crear agentes IA con system prompt)', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/kb/agents',
      headers: { authorization: `Bearer ${agentToken}` },
      payload: { name: 'Agente de prueba', systemPrompt: 'Eres un asistente.' },
    });
    assert.equal(res.statusCode, 403);
  });

  test('→ 400 sin campo systemPrompt (owner)', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/kb/agents',
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: { name: 'Agente incompleto' },
    });
    assert.equal(res.statusCode, 400);
  });

  test('→ 201 crea agente IA con owner', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/kb/agents',
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: { name: 'Soporte Técnico', systemPrompt: 'Eres un experto en soporte técnico.' },
    });
    assert.equal(res.statusCode, 201);
    const body = JSON.parse(res.body);
    assert.equal(body.success, true);
    assert.ok(body.agent?.id, 'debe retornar el agente creado con id');
    createdAgentId = body.agent.id;
  });
});

// ─── PUT /api/kb/agents/:id ────────────────────────────────────────────────────

describe('PUT /api/kb/agents/:id', () => {
  test('SEC-KB-01: → 403 con rol agent', async () => {
    assert.ok(createdAgentId, 'createdAgentId debe estar definido del test anterior');
    const res = await app.inject({
      method:  'PUT',
      url:     `/api/kb/agents/${createdAgentId}`,
      headers: { authorization: `Bearer ${agentToken}` },
      payload: { isActive: false },
    });
    assert.equal(res.statusCode, 403);
  });

  test('→ 200 actualiza el agente con owner', async () => {
    const res = await app.inject({
      method:  'PUT',
      url:     `/api/kb/agents/${createdAgentId}`,
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: { name: 'Soporte Técnico Actualizado' },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.equal(body.success, true);
    assert.equal(body.agent.name, 'Soporte Técnico Actualizado');
  });
});

// ─── COMP-01: actions[] en POST/PUT /api/kb/agents ────────────────────────────

describe('COMP-01 — POST /api/kb/agents con actions', () => {
  test('→ 400 actionType fuera de ACTION_TYPES', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/kb/agents',
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: {
        name: 'Agente inválido',
        systemPrompt: 'P',
        actions: [{ actionType: 'delete_everything', isEnabled: true }],
      },
    });
    assert.equal(res.statusCode, 400);
  });

  test('→ 400 instructions supera MAX_ACTION_INSTRUCTIONS_LENGTH', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/kb/agents',
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: {
        name: 'Agente inválido',
        systemPrompt: 'P',
        actions: [{ actionType: 'close_conversation', isEnabled: true, instructions: 'x'.repeat(2001) }],
      },
    });
    assert.equal(res.statusCode, 400);
  });

  test('→ 201 crea agente con isActive=false por defecto y actions[] con 5 entradas', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/kb/agents',
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: { name: 'Agente COMP-01', systemPrompt: 'Eres un asistente.' },
    });
    assert.equal(res.statusCode, 201);
    const body = JSON.parse(res.body);
    assert.equal(body.agent.isActive, false, 'COMP-01: debe nacer inactivo por defecto');
    assert.equal(body.agent.actions.length, 5, 'debe traer siempre las 5 acciones materializadas');
    assert.ok(body.agent.actions.every((a) => a.isEnabled === false && a.instructions === null));
  });

  test('QA independiente COMP-01 — PUT /api/kb/agents/:id con actionType inválido → 400 sin tocar DB', async () => {
    assert.ok(createdAgentId, 'createdAgentId debe estar definido de un test anterior');
    const res = await app.inject({
      method:  'PUT',
      url:     `/api/kb/agents/${createdAgentId}`,
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: { actions: [{ actionType: 'delete_everything', isEnabled: true }] },
    });
    assert.equal(res.statusCode, 400);

    // Confirms the invalid payload never reached aiAgentService.updateAgent —
    // the agent's name (set by the previous test) must remain unchanged.
    const getRes = await app.inject({
      method:  'GET',
      url:     '/api/kb/agents',
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    const agents = JSON.parse(getRes.body).agents;
    const untouched = agents.find((a) => a.id === createdAgentId);
    assert.equal(untouched.name, 'Soporte Técnico Actualizado', 'el agente no debe haberse modificado por un PUT rechazado');
  });

  test('QA independiente COMP-01 — PUT /api/kb/agents/:id con instructions > 2000 caracteres → 400', async () => {
    assert.ok(createdAgentId, 'createdAgentId debe estar definido de un test anterior');
    const res = await app.inject({
      method:  'PUT',
      url:     `/api/kb/agents/${createdAgentId}`,
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: { actions: [{ actionType: 'close_conversation', isEnabled: true, instructions: 'y'.repeat(2001) }] },
    });
    assert.equal(res.statusCode, 400);
  });

  test('→ 201 crea agente activo con acciones parciales; PUT con otra acción conserva la primera', async () => {
    const createRes = await app.inject({
      method:  'POST',
      url:     '/api/kb/agents',
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: {
        name: 'Agente con acciones',
        systemPrompt: 'P',
        isActive: true,
        actions: [{ actionType: 'close_conversation', isEnabled: true, instructions: 'Cierra si resuelve el caso.' }],
      },
    });
    assert.equal(createRes.statusCode, 201);
    const createdBody = JSON.parse(createRes.body);
    assert.equal(createdBody.agent.isActive, true);
    const agentId = createdBody.agent.id;

    const updateRes = await app.inject({
      method:  'PUT',
      url:     `/api/kb/agents/${agentId}`,
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: {
        actions: [{ actionType: 'update_tags', isEnabled: true, instructions: 'Etiqueta el tema.' }],
      },
    });
    assert.equal(updateRes.statusCode, 200);
    const updatedBody = JSON.parse(updateRes.body);

    const closeAction = updatedBody.agent.actions.find((a) => a.actionType === 'close_conversation');
    const tagsAction  = updatedBody.agent.actions.find((a) => a.actionType === 'update_tags');
    assert.equal(closeAction.isEnabled, true, 'close_conversation no se envió en el PUT, no debe resetearse');
    assert.equal(tagsAction.isEnabled, true, 'update_tags sí se envió y debe reflejar el nuevo valor');
  });
});

// ─── DELETE /api/kb/agents/:id ─────────────────────────────────────────────────

describe('DELETE /api/kb/agents/:id', () => {
  test('SEC-KB-01: → 403 con rol agent', async () => {
    assert.ok(createdAgentId, 'createdAgentId debe estar definido del test anterior');
    const res = await app.inject({
      method:  'DELETE',
      url:     `/api/kb/agents/${createdAgentId}`,
      headers: { authorization: `Bearer ${agentToken}` },
    });
    assert.equal(res.statusCode, 403);
  });

  test('→ 200 elimina el agente con owner', async () => {
    const res = await app.inject({
      method:  'DELETE',
      url:     `/api/kb/agents/${createdAgentId}`,
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.equal(body.success, true);
  });
});
