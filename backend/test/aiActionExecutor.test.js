/**
 * Unit tests — aiActionExecutor (COMP-01: independent QA verification)
 * Run: node --test test/aiActionExecutor.test.js
 *
 * Force in-memory fallback (db.isConfigured = false) before requiring any
 * service — this exercises the mandatory in-memory path (project rule: the
 * fallback is "sagrado" and must always work).
 *
 * aiPipelineActions.test.js already proves the blocking/non-blocking wiring
 * for assign_to_agent end-to-end. This file focuses on what that file does
 * NOT cover:
 *   1. Every one of the 5 handlers actually mutates the right underlying
 *      service (not just "returns executed:true").
 *   2. update_lifecycle / update_tags resolve targetName against the
 *      CORRECT tenant's list — two tenants with an identically named stage
 *      / tag must never cross-resolve (COMP-01 cross-tenant isolation).
 *   3. update_tags NEVER creates a new tag when targetName has no match —
 *      tagsService.getTags(tenantId) must be unchanged before/after.
 *   4. An unknown actionType is a safe no-op (defensive default).
 */

const { test, describe, after } = require('node:test');
const assert = require('node:assert/strict');

const db = require('../src/db/sqlServer');
db.isConfigured = false;

const chatService = require('../src/services/chatService');
const assignmentService = require('../src/services/assignmentService');
const pipelineService = require('../src/services/pipelineService');
const tagsService = require('../src/services/tagsService');
const commentsService = require('../src/services/commentsService');
const { executeAction } = require('../src/utils/aiActionExecutor');

const buildTenantId = (label) => `aiexec-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const seedConversation = async (tenantId) => chatService.createConversation(
  { channel: 'whatsapp', participantId: 'cust-aiexec' },
  tenantId,
);

const originalAutoAssign = assignmentService.autoAssignConversation;
after(() => { assignmentService.autoAssignConversation = originalAutoAssign; });

describe('aiActionExecutor.executeAction — close_conversation', () => {
  test('cierra la conversación real y retorna blocking:true', async () => {
    const tenantId = buildTenantId('close');
    const conversation = await seedConversation(tenantId);

    const result = await executeAction({
      actionType: 'close_conversation', targetName: null, reasoning: 'Resuelto',
      conversation, tenantId, server: null,
    });

    assert.deepEqual(result, { executed: true, blocking: true });
    const updated = await chatService.getConversationById(conversation.id, tenantId);
    assert.equal(updated.status, 'closed', 'la conversación debe quedar cerrada de verdad, no solo el flag de retorno');
  });
});

describe('aiActionExecutor.executeAction — assign_to_agent', () => {
  test('delega en assignmentService.autoAssignConversation y retorna blocking:true', async () => {
    const tenantId = buildTenantId('assign');
    const conversation = await seedConversation(tenantId);

    let callArgs = null;
    assignmentService.autoAssignConversation = async (conversationId, assignTenantId, server) => {
      callArgs = { conversationId, assignTenantId, server };
      return 'member-stub';
    };

    const result = await executeAction({
      actionType: 'assign_to_agent', targetName: null, reasoning: 'Cliente molesto',
      conversation, tenantId, server: null,
    });

    assert.deepEqual(result, { executed: true, blocking: true });
    assert.ok(callArgs, 'autoAssignConversation debe haberse invocado');
    assert.equal(callArgs.conversationId, conversation.id);
    assert.equal(callArgs.assignTenantId, tenantId, 'debe pasar el tenantId correcto, nunca uno hardcodeado');
  });
});

describe('aiActionExecutor.executeAction — update_lifecycle', () => {
  test('mueve la conversación a la etapa que matchea targetName (case-insensitive)', async () => {
    const tenantId = buildTenantId('lifecycle-match');
    const conversation = await seedConversation(tenantId);
    const stage = await pipelineService.createStage(tenantId, 'Etapa Personalizada', '#111111', 0, false);

    const result = await executeAction({
      actionType: 'update_lifecycle', targetName: 'etapa personalizada', reasoning: 'Avanzó',
      conversation, tenantId, server: null,
    });

    assert.deepEqual(result, { executed: true, blocking: false });
    const updated = await chatService.getConversationById(conversation.id, tenantId);
    assert.equal(updated.pipelineStageId, stage.id);
  });

  test('targetName sin match en el tenant → no-op, no lanza y no mueve la conversación', async () => {
    const tenantId = buildTenantId('lifecycle-nomatch');
    const conversation = await seedConversation(tenantId);

    const result = await executeAction({
      actionType: 'update_lifecycle', targetName: 'Etapa Que No Existe', reasoning: 'x',
      conversation, tenantId, server: null,
    });

    assert.deepEqual(result, { executed: false, blocking: false });
    const updated = await chatService.getConversationById(conversation.id, tenantId);
    assert.ok(!updated.pipelineStageId, 'sin match, pipelineStageId no debe asignarse');
  });

  test('COMP-01 aislamiento cross-tenant: dos tenants con una etapa de mismo nombre nunca se cruzan', async () => {
    const tenantA = buildTenantId('lifecycle-cross-a');
    const tenantB = buildTenantId('lifecycle-cross-b');
    const stageA = await pipelineService.createStage(tenantA, 'Ganado', '#00FF00', 0, false);
    const stageB = await pipelineService.createStage(tenantB, 'Ganado', '#FF0000', 0, false);
    assert.notEqual(stageA.id, stageB.id, 'precondición: cada tenant tiene un stage distinto con el mismo nombre');

    const conversationA = await seedConversation(tenantA);

    const result = await executeAction({
      actionType: 'update_lifecycle', targetName: 'ganado', reasoning: 'Cerrado exitoso',
      conversation: conversationA, tenantId: tenantA, server: null,
    });

    assert.equal(result.executed, true);
    const updatedA = await chatService.getConversationById(conversationA.id, tenantA);
    assert.equal(updatedA.pipelineStageId, stageA.id, 'debe resolver el stage del tenant A');
    assert.notEqual(updatedA.pipelineStageId, stageB.id, 'nunca debe resolver el stage homónimo de otro tenant');
  });
});

describe('aiActionExecutor.executeAction — update_tags', () => {
  test('agrega el tag que matchea targetName a la conversación', async () => {
    const tenantId = buildTenantId('tags-match');
    const conversation = await seedConversation(tenantId);
    const tag = await tagsService.createTag(tenantId, { name: 'Facturación' });

    const result = await executeAction({
      actionType: 'update_tags', targetName: 'facturación', reasoning: 'Tema de facturación',
      conversation, tenantId, server: null,
    });

    assert.deepEqual(result, { executed: true, blocking: false });
    const conversationTags = await tagsService.getTagsForConversation(conversation.id, tenantId);
    assert.ok(conversationTags.some((t) => t.id === tag.id), 'el tag real debe quedar asociado a la conversación');
  });

  test('COMP-01 regla 7: targetName sin match NUNCA crea un tag nuevo', async () => {
    const tenantId = buildTenantId('tags-nomatch');
    const conversation = await seedConversation(tenantId);
    const tagsBefore = await tagsService.getTags(tenantId);
    assert.equal(tagsBefore.length, 0, 'precondición: tenant sin tags');

    const result = await executeAction({
      actionType: 'update_tags', targetName: 'Etiqueta Inventada Por La IA', reasoning: 'x',
      conversation, tenantId, server: null,
    });

    assert.deepEqual(result, { executed: false, blocking: false });
    const tagsAfter = await tagsService.getTags(tenantId);
    assert.equal(tagsAfter.length, 0, 'no debe haberse creado ningún tag nuevo cuando targetName no matchea');
  });

  test('COMP-01 aislamiento cross-tenant: dos tenants con un tag de mismo nombre nunca se cruzan', async () => {
    const tenantA = buildTenantId('tags-cross-a');
    const tenantB = buildTenantId('tags-cross-b');
    const tagA = await tagsService.createTag(tenantA, { name: 'Urgente' });
    const tagB = await tagsService.createTag(tenantB, { name: 'Urgente' });
    assert.notEqual(tagA.id, tagB.id, 'precondición: cada tenant tiene un tag distinto con el mismo nombre');

    const conversationA = await seedConversation(tenantA);

    await executeAction({
      actionType: 'update_tags', targetName: 'URGENTE', reasoning: 'Cliente molesto',
      conversation: conversationA, tenantId: tenantA, server: null,
    });

    const conversationATags = await tagsService.getTagsForConversation(conversationA.id, tenantA);
    assert.ok(conversationATags.some((t) => t.id === tagA.id), 'debe resolver el tag del tenant A');
    assert.ok(!conversationATags.some((t) => t.id === tagB.id), 'nunca debe resolver el tag homónimo de otro tenant');
  });
});

describe('aiActionExecutor.executeAction — add_internal_comment', () => {
  test('agrega un comentario interno con el reasoning de la decisión', async () => {
    const tenantId = buildTenantId('comment');
    const conversation = await seedConversation(tenantId);

    const result = await executeAction({
      actionType: 'add_internal_comment', targetName: null, reasoning: 'Cliente preguntó por horarios de atención.',
      conversation, tenantId, server: null,
    });

    assert.deepEqual(result, { executed: true, blocking: false });
    const comments = await commentsService.getComments(tenantId, conversation.id);
    assert.equal(comments.length, 1);
    assert.ok(comments[0].content.includes('Cliente preguntó por horarios de atención.'));
  });
});

describe('aiActionExecutor.executeAction — actionType desconocido', () => {
  test('retorna executed:false, blocking:false sin lanzar excepción (defensivo)', async () => {
    const tenantId = buildTenantId('unknown-action');
    const conversation = await seedConversation(tenantId);

    const result = await executeAction({
      actionType: 'delete_everything', targetName: null, reasoning: 'x',
      conversation, tenantId, server: null,
    });

    assert.deepEqual(result, { executed: false, blocking: false });
  });
});
