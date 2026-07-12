/**
 * Integration tests — COMP-01: AI Agent structured actions wired into aiPipeline.js
 * Run: node --test test/aiPipelineActions.test.js
 *
 * aiPipeline.runPipeline() is a utils/ module invoked internally by channel
 * controllers (webhookQueue → runPipeline), not an HTTP route — so these tests
 * call it directly with real service state (in-memory fallback, db.isConfigured
 * = false) instead of going through fastify.inject(). This mirrors the existing
 * unit-test pattern used for aiAgentService.test.js / aiSuggestionsService.test.js.
 *
 * The LLM decision call (aiActionDecider.decideAction) is monkey-patched to a
 * deterministic stub — the same pattern channels.test.js already uses for
 * telegramService.getBotInfo — because CI cannot depend on a real Claude call.
 *
 * Coverage:
 *   1. Tenant WITH an active agent that has assign_to_agent enabled: a frustrated
 *      customer message triggers assignmentService.autoAssignConversation and the
 *      turn stops WITHOUT generating a text AI reply (blocking action, COMP-01
 *      regla 5). Runs even with autoReplyEnabled=false (COMP-01 regla 2).
 *   2. Regression — tenant WITHOUT an active agent: aiActionDecider.decideAction
 *      is never invoked and the pipeline behaves exactly as before COMP-01
 *      (early return at the same autoReplyEnabled gate, no crash, no side effects).
 *   3. Regression — tenant WITHOUT an active agent, autoReplyEnabled=true: the
 *      normal reply path still runs untouched and uses config.systemPrompt
 *      (never overridden), proving the agent systemPrompt-replacement rule only
 *      applies when an agent is actually active.
 */

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');

// Force in-memory fallback before requiring any service (BACKEND_GUIDE.md pattern)
const db = require('../src/db/sqlServer');
db.isConfigured = false;

const aiService = require('../src/services/aiService');
const aiAgentService = require('../src/services/aiAgentService');
const chatService = require('../src/services/chatService');
const assignmentService = require('../src/services/assignmentService');
const aiActionDecider = require('../src/utils/aiActionDecider');
const { runPipeline } = require('../src/utils/aiPipeline');

// Unique tenant ids per test avoid cross-test pollution in the shared in-memory stores.
const buildTenantId = (label) => `comp01-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

// Creates a conversation + one inbound customer message, returns both records.
const seedConversationWithMessage = async (tenantId, content) => {
  const conversation = await chatService.createConversation(
    { channel: 'whatsapp', participantId: 'cust-comp01' },
    tenantId,
  );
  const message = await chatService.addMessage(conversation.id, { senderId: 'cust-comp01', content }, tenantId);
  return { conversation, message };
};

describe('COMP-01 — aiPipeline ejecuta acciones estructuradas del AI Agent activo', () => {
  // Preserve originals so each describe block restores global module state —
  // decideAction/autoAssignConversation/generateReply are monkey-patched per test.
  const originalDecideAction = aiActionDecider.decideAction;
  const originalAutoAssign = assignmentService.autoAssignConversation;
  const originalGenerateReply = aiService.generateReply;

  after(() => {
    aiActionDecider.decideAction = originalDecideAction;
    assignmentService.autoAssignConversation = originalAutoAssign;
    aiService.generateReply = originalGenerateReply;
  });

  test('agente activo con assign_to_agent habilitado → invoca autoAssignConversation y NO genera respuesta de texto', async () => {
    const tenantId = buildTenantId('assign');

    await aiService.saveAiConfig(tenantId, {
      isEnabled: true,
      // Deliberately false: COMP-01 regla 2 — the action stage must run even
      // when the tenant has not enabled AI auto-reply.
      autoReplyEnabled: false,
      provider: 'claude',
      systemPrompt: 'Prompt de ai_configs (no debe usarse en este turno).',
    });

    await aiAgentService.createAgent(tenantId, {
      name: 'Agente Triage',
      systemPrompt: 'Eres un agente de triage que asigna casos difíciles a un humano.',
      isActive: true,
      actions: [{
        actionType: 'assign_to_agent',
        isEnabled: true,
        instructions: 'Asignar a cualquiera del workspace cuando el cliente esté muy molesto o la IA no tenga la respuesta clara en la KB.',
      }],
    });

    const { conversation, message } = await seedConversationWithMessage(
      tenantId,
      'Esto es pésimo, llevo 3 días esperando una solución y nadie me responde, estoy muy molesto.',
    );

    // Deterministic stub for the LLM decision call — CI cannot depend on a real
    // Claude request. Mirrors exactly what a real "frustrated customer" turn
    // should decide, per the instructions configured on the agent's action above.
    let decideActionCalls = 0;
    aiActionDecider.decideAction = async () => {
      decideActionCalls += 1;
      return { action: 'assign_to_agent', reasoning: 'Cliente muy molesto, sin resolución clara en la KB.', targetName: null, confidence: 0.9 };
    };

    let autoAssignCalls = [];
    assignmentService.autoAssignConversation = async (conversationId, assignTenantId, server) => {
      autoAssignCalls.push({ conversationId, assignTenantId, server });
      return 'member-stub-001';
    };

    await runPipeline({ conversation, message, server: null, tenantId });

    assert.equal(decideActionCalls, 1, 'el decisor de acciones debe invocarse exactamente una vez');
    assert.equal(autoAssignCalls.length, 1, 'assignmentService.autoAssignConversation debe invocarse exactamente una vez');
    assert.equal(autoAssignCalls[0].conversationId, conversation.id);
    assert.equal(autoAssignCalls[0].assignTenantId, tenantId);

    // Blocking action: the turn must stop with no AI-authored text reply persisted.
    const updatedConversation = await chatService.getConversationById(conversation.id, tenantId);
    const aiMessages = updatedConversation.messages.filter((m) => m.senderId === 'ai');
    assert.equal(aiMessages.length, 0, 'no debe generarse ninguna respuesta de texto de IA en este turno (acción bloqueante)');
  });

  test('acción decidida con confidence baja (< 0.6) se descarta — comportamiento normal continúa', async () => {
    const tenantId = buildTenantId('low-confidence');

    await aiService.saveAiConfig(tenantId, { isEnabled: true, autoReplyEnabled: false, provider: 'claude' });
    await aiAgentService.createAgent(tenantId, {
      name: 'Agente Dudoso',
      systemPrompt: 'Prompt agente',
      isActive: true,
      actions: [{ actionType: 'close_conversation', isEnabled: true, instructions: 'Cierra si el cliente confirma resolución.' }],
    });

    const { conversation, message } = await seedConversationWithMessage(tenantId, 'Gracias, ya quedó resuelto.');

    // aiActionDecider itself is responsible for collapsing low-confidence decisions
    // to null (ACTION_CONFIDENCE_THRESHOLD = 0.6) — exercise the REAL module here
    // (not a stub) by making its only external dependency, generateResponse,
    // return a low-confidence JSON payload.
    aiActionDecider.decideAction = originalDecideAction;
    const originalGenerateResponse = aiService.generateResponse;
    aiService.generateResponse = async () => JSON.stringify({
      action: 'close_conversation', reasoning: 'Posible cierre', targetName: null, confidence: 0.3,
    });

    try {
      await runPipeline({ conversation, message, server: null, tenantId });
    } finally {
      aiService.generateResponse = originalGenerateResponse;
    }

    const updatedConversation = await chatService.getConversationById(conversation.id, tenantId);
    assert.notEqual(updatedConversation.status, 'closed', 'confidence < 0.6 no debe ejecutar la acción close_conversation');
  });
});

// QA-COMP01-01 (bug found in independent review, NOT fixed here — see QA report):
// aiPipeline.js runAgentActionStage() does `return applyAgentActionDecision(...)`
// WITHOUT awaiting it (src/utils/aiPipeline.js line 241). Because the promise is
// returned instead of awaited, its rejection happens OUTSIDE the local try/catch
// window and propagates out of runPipeline instead of being swallowed. Any
// downstream failure inside aiActionExecutor (e.g. a transient DB error in
// assignmentService/chatService/pipelineService/tagsService/commentsService)
// aborts the entire pipeline for that turn — no AI reply, no escalation check,
// no usage logging — contradicting this module's own documented guarantee
// ("Wrapped end-to-end in try/catch ... must never prevent the customer's
// message from being processed normally"). This test is EXPECTED TO FAIL until
// line 241 is changed to `return await applyAgentActionDecision(...)`.
describe('QA independiente COMP-01 — el decisor/ejecutor de acciones nunca tumba el pipeline', () => {
  const originalDecideAction = aiActionDecider.decideAction;
  const originalAutoAssign = assignmentService.autoAssignConversation;
  const originalGenerateReply = aiService.generateReply;

  after(() => {
    aiActionDecider.decideAction = originalDecideAction;
    assignmentService.autoAssignConversation = originalAutoAssign;
    aiService.generateReply = originalGenerateReply;
  });

  test('el ejecutor de la acción lanza una excepción → runPipeline no la propaga y el flujo normal de respuesta continúa', async () => {
    const tenantId = buildTenantId('executor-throws');

    await aiService.saveAiConfig(tenantId, {
      isEnabled: true, autoReplyEnabled: true, escalationEnabled: false, provider: 'claude',
      systemPrompt: 'Prompt de ai_configs',
    });
    await aiAgentService.createAgent(tenantId, {
      name: 'Agente Triage', systemPrompt: 'Prompt agente', isActive: true,
      actions: [{ actionType: 'assign_to_agent', isEnabled: true, instructions: 'Asignar si el cliente está molesto.' }],
    });

    const { conversation, message } = await seedConversationWithMessage(tenantId, 'Estoy muy molesto con el servicio.');

    aiActionDecider.decideAction = async () => ({ action: 'assign_to_agent', reasoning: 'Cliente molesto', targetName: null, confidence: 0.9 });
    // Simulates a downstream service failure (e.g. a DB error inside assignmentService)
    // bubbling up through aiActionExecutor — runAgentActionStage must swallow this.
    assignmentService.autoAssignConversation = async () => { throw new Error('DB simulada caída durante la asignación'); };

    let generateReplyCalls = 0;
    aiService.generateReply = async () => {
      generateReplyCalls += 1;
      return { content: 'Respuesta normal de IA', tokensUsed: 5, model: 'stub-model' };
    };

    await assert.doesNotReject(
      async () => runPipeline({ conversation, message, server: null, tenantId }),
      'una excepción en el ejecutor de acciones nunca debe propagarse fuera de runPipeline',
    );

    assert.equal(generateReplyCalls, 1, 'tras el fallo del ejecutor de acciones, el flujo normal de respuesta de IA debe seguir ejecutándose (no bloqueante)');

    const updatedConversation = await chatService.getConversationById(conversation.id, tenantId);
    const aiMessages = updatedConversation.messages.filter((m) => m.senderId === 'ai');
    assert.equal(aiMessages.length, 1, 'el mensaje del cliente debe seguir procesándose con normalidad pese al fallo interno');
  });
});

describe('COMP-01 — regresión: tenant sin agente activo se comporta exactamente igual que antes', () => {
  const originalDecideAction = aiActionDecider.decideAction;
  const originalGenerateReply = aiService.generateReply;

  after(() => {
    aiActionDecider.decideAction = originalDecideAction;
    aiService.generateReply = originalGenerateReply;
  });

  test('sin agente activo y autoReplyEnabled=false → retorna temprano sin llamar aiActionDecider', async () => {
    const tenantId = buildTenantId('no-agent-noreply');
    await aiService.saveAiConfig(tenantId, { isEnabled: true, autoReplyEnabled: false, provider: 'claude' });

    const { conversation, message } = await seedConversationWithMessage(tenantId, 'Hola, tengo una pregunta.');

    let decideActionCalls = 0;
    aiActionDecider.decideAction = async () => { decideActionCalls += 1; return null; };

    await runPipeline({ conversation, message, server: null, tenantId });

    assert.equal(decideActionCalls, 0, 'sin agente activo, aiActionDecider.decideAction nunca debe invocarse (COMP-01 regla 3: costo cero)');

    const updatedConversation = await chatService.getConversationById(conversation.id, tenantId);
    assert.equal(updatedConversation.messages.length, 1, 'no debe agregarse ningún mensaje adicional — comportamiento idéntico al pipeline pre-COMP-01');
  });

  test('sin agente activo y autoReplyEnabled=true → flujo normal de respuesta usa config.systemPrompt sin override', async () => {
    const tenantId = buildTenantId('no-agent-reply');
    const tenantSystemPrompt = 'Eres el asistente de soporte configurado en ai_configs.';
    await aiService.saveAiConfig(tenantId, {
      isEnabled: true,
      autoReplyEnabled: true,
      escalationEnabled: false,
      provider: 'claude',
      systemPrompt: tenantSystemPrompt,
    });

    const { conversation, message } = await seedConversationWithMessage(tenantId, 'Hola, ¿cuál es su horario de atención?');

    let decideActionCalls = 0;
    aiActionDecider.decideAction = async () => { decideActionCalls += 1; return null; };

    let generateReplyArgs = null;
    aiService.generateReply = async (history, systemPrompt, config, kbContext) => {
      generateReplyArgs = { systemPrompt };
      return { content: 'Nuestro horario es de 9am a 6pm.', tokensUsed: 12, model: 'stub-model' };
    };

    await runPipeline({ conversation, message, server: null, tenantId });

    assert.equal(decideActionCalls, 0, 'sin agente activo, aiActionDecider.decideAction nunca debe invocarse');
    assert.ok(generateReplyArgs, 'generateReply debe haberse invocado (flujo normal intacto)');
    assert.equal(generateReplyArgs.systemPrompt, tenantSystemPrompt, 'sin agente activo, el systemPrompt de ai_configs no debe sobrescribirse');

    const updatedConversation = await chatService.getConversationById(conversation.id, tenantId);
    const aiMessages = updatedConversation.messages.filter((m) => m.senderId === 'ai');
    assert.equal(aiMessages.length, 1, 'el flujo normal de respuesta de IA debe seguir funcionando sin agente activo');
    assert.equal(aiMessages[0].content, 'Nuestro horario es de 9am a 6pm.');
  });
});
