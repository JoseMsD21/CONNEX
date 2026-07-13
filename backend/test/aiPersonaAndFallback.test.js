/**
 * Integration + unit tests — COMP-03: persona IA + fallback a conocimiento general
 * Run: node --test test/aiPersonaAndFallback.test.js
 *
 * All tests use in-memory fallback (db.isConfigured = false). No SQL Server
 * required. No ANTHROPIC_API_KEY is set in the test environment either, so
 * aiService.generateResponse() always resolves to null ("demo mode" — see
 * aiService.js getAnthropicClient). That is exactly what makes the COMP-03
 * fallback branch observable: when allowGeneralKnowledge=false and there is no
 * KB match, aiSuggestionsService.generateSuggestions() must return the fixed
 * 1-item fallback array WITHOUT ever calling generateResponse — so the result
 * is deterministic and does not depend on demo-mode returning null.
 *
 * Source of truth read before writing these assertions:
 *   - backend/src/services/aiSuggestionsService.js
 *       (NO_KNOWLEDGE_FALLBACK_MESSAGE, returnNoKnowledgeFallback, generateSuggestions)
 *   - backend/src/controllers/aiController.js (ALLOWED_CONFIG_FIELDS includes
 *       aiPersona/allowGeneralKnowledge/useQuickRepliesAsSource; omitSensitiveFields
 *       echoes them back unchanged)
 *   - backend/src/services/aiService.js (DEFAULT_AI_CONFIG: aiPersona=null,
 *       allowGeneralKnowledge=true, useQuickRepliesAsSource=false)
 */
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');

// Force in-memory fallback before requiring any service (BACKEND_GUIDE.md pattern)
const db = require('../src/db/sqlServer');
db.isConfigured = false;

// /api/ai/config is registered by buildAppPhase3 (Phase 3 route set), NOT by the
// generic buildApp() helper — confirmed by reading test/helpers/buildApp.js's
// registerRoutes(), which never requires src/routes/aiRoutes.js. ai.test.js
// (the existing reference suite for /api/ai/*) already uses buildAppPhase3 for
// this exact reason, so the HTTP describe block below follows that precedent.
const { extractCookieValue } = require('./helpers/buildApp');
const { buildAppPhase3, TEST_USER_EMAIL, TEST_USER_PASSWORD } = require('./helpers/buildAppPhase3');
const chatService = require('../src/services/chatService');
const aiService = require('../src/services/aiService');
const aiSuggestionsService = require('../src/services/aiSuggestionsService');

// Duplicated literally from aiSuggestionsService.js — NO_KNOWLEDGE_FALLBACK_MESSAGE
// is an internal, non-exported constant. If that message text changes, this
// literal must be updated too (documented coupling, not a bug).
const NO_KNOWLEDGE_FALLBACK_MESSAGE =
  'No tengo información suficiente en la base de conocimiento para responder esto con precisión. ' +
  'Te recomiendo derivar la consulta a un agente humano.';

// Unique tenant ids per test avoid cross-test pollution in the shared
// aiConfigMemory Map / conversations array (same pattern as aiPipelineActions.test.js).
const buildTenantId = (label) => `comp03-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

// Creates a conversation with a single inbound customer message — the minimum
// aiSuggestionsService.generateSuggestions needs to find a "last client query".
const seedConversationWithMessage = async (tenantId, content) => {
  const conversation = await chatService.createConversation(
    { channel: 'web', participantId: 'cust-comp03' },
    tenantId,
  );
  await chatService.addMessage(conversation.id, { senderId: 'cust-comp03', content }, tenantId);
  return conversation;
};

let app;
let authToken;

before(async () => {
  app = await buildAppPhase3();
  const loginRes = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
  });
  authToken = extractCookieValue(loginRes.headers['set-cookie'], 'connex_access');
  assert.ok(authToken, 'before(): login debe setear la cookie connex_access');
});

after(async () => { await app.close(); });

// ─── HTTP: PUT/GET /api/ai/config persiste aiPersona + los 2 flags COMP-03 ────

describe('PUT/GET /api/ai/config — aiPersona, allowGeneralKnowledge, useQuickRepliesAsSource (COMP-03)', () => {
  test('PUT → 200 guarda persona y flags no-default', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/ai/config',
      headers: { authorization: `Bearer ${authToken}` },
      payload: {
        aiPersona: 'Somos cercanos y directos',
        allowGeneralKnowledge: false,
        useQuickRepliesAsSource: true,
      },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.equal(body.config.aiPersona, 'Somos cercanos y directos');
    assert.equal(body.config.allowGeneralKnowledge, false);
    assert.equal(body.config.useQuickRepliesAsSource, true);
  });

  test('GET → 200 devuelve los mismos valores persistidos', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/ai/config',
      headers: { authorization: `Bearer ${authToken}` },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.equal(body.config.aiPersona, 'Somos cercanos y directos');
    assert.equal(body.config.allowGeneralKnowledge, false);
    assert.equal(body.config.useQuickRepliesAsSource, true);
  });

  test('restaura la config del tenant default a sus valores originales', async () => {
    // Avoids leaking a non-default AI config on the shared 'default' tenant to
    // any test that might run later in this same process/file.
    const res = await app.inject({
      method: 'PUT',
      url: '/api/ai/config',
      headers: { authorization: `Bearer ${authToken}` },
      payload: { aiPersona: '', allowGeneralKnowledge: true, useQuickRepliesAsSource: false },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.equal(body.config.allowGeneralKnowledge, true);
    assert.equal(body.config.useQuickRepliesAsSource, false);
  });
});

// ─── Direct service: generateSuggestions — allowGeneralKnowledge=false fallback ─

describe('aiSuggestionsService.generateSuggestions — fallback fijo (COMP-03)', () => {
  test('allowGeneralKnowledge=false y sin match en KB → devuelve el fallback fijo de 1 sugerencia', async () => {
    const tenantId = buildTenantId('fallback-off');
    await aiService.saveAiConfig(tenantId, { allowGeneralKnowledge: false });

    const conversation = await seedConversationWithMessage(tenantId, 'Necesito ayuda con mi pedido, no ha llegado');
    const suggestions = await aiSuggestionsService.generateSuggestions(conversation.id, tenantId, '');

    assert.deepEqual(
      suggestions,
      [NO_KNOWLEDGE_FALLBACK_MESSAGE],
      'con allowGeneralKnowledge=false y 0 artículos de KB debe devolver exactamente el fallback fijo, sin llamar al LLM',
    );
  });

  test('allowGeneralKnowledge=true (explícito) y sin match en KB → NO usa el fallback fijo', async () => {
    const tenantId = buildTenantId('fallback-on-explicit');
    await aiService.saveAiConfig(tenantId, { allowGeneralKnowledge: true });

    const conversation = await seedConversationWithMessage(tenantId, 'Necesito ayuda con mi pedido, no ha llegado');
    const suggestions = await aiSuggestionsService.generateSuggestions(conversation.id, tenantId, '');

    assert.notDeepEqual(
      suggestions,
      [NO_KNOWLEDGE_FALLBACK_MESSAGE],
      'con allowGeneralKnowledge=true no debe entrar al camino de fallback fijo, incluso sin match en KB',
    );
    // No ANTHROPIC_API_KEY is set in the test environment, so aiService.generateResponse
    // resolves to null (demo mode — see aiService.js), and parseSuggestionsFromResponse(null)
    // returns []. This is the pre-existing, unchanged behavior already exercised by
    // aiSuggestionsService.test.js's parseSuggestionsFromResponse unit tests — asserted
    // here end-to-end through generateSuggestions to prove the normal (non-fallback) path ran.
    assert.deepEqual(suggestions, [], 'sin proveedor de IA configurado, la ruta normal resuelve en array vacío');
  });

  test('regresión — config con los 3 valores default (aiPersona null, allowGeneralKnowledge true, useQuickRepliesAsSource false) no cambia el comportamiento', async () => {
    const tenantId = buildTenantId('defaults-regression');
    await aiService.saveAiConfig(tenantId, {
      aiPersona: null,
      allowGeneralKnowledge: true,
      useQuickRepliesAsSource: false,
    });

    const conversation = await seedConversationWithMessage(tenantId, 'Quiero saber el estado de mi solicitud');
    const suggestions = await aiSuggestionsService.generateSuggestions(conversation.id, tenantId, '');

    assert.notDeepEqual(suggestions, [NO_KNOWLEDGE_FALLBACK_MESSAGE]);
    assert.deepEqual(suggestions, [], 'con los 3 defaults, el comportamiento debe ser idéntico al pre-COMP-03 (array vacío sin proveedor configurado)');
  });

  test('regresión — sin config guardada explícitamente (DEFAULT_AI_CONFIG implícito) se comporta igual que el caso default explícito', async () => {
    const tenantId = buildTenantId('defaults-implicit');
    // No aiService.saveAiConfig call — getAiConfig() falls back to DEFAULT_AI_CONFIG,
    // which already has allowGeneralKnowledge: true.
    const conversation = await seedConversationWithMessage(tenantId, 'Otro mensaje de prueba');
    const suggestions = await aiSuggestionsService.generateSuggestions(conversation.id, tenantId, '');

    assert.notDeepEqual(suggestions, [NO_KNOWLEDGE_FALLBACK_MESSAGE]);
    assert.deepEqual(suggestions, []);
  });
});
