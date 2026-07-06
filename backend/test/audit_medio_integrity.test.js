/**
 * Unit tests — Auditoria Integral 2026-07-04, 3 hallazgos MEDIO de integridad de datos
 * Run: node --test test/audit_medio_integrity.test.js
 *
 * Hallazgo 1 (pipelineService.deleteStage): contact_pipeline.stageId has a real FK
 * to pipeline_stages.id with no ON DELETE CASCADE. Deleting a stage still referenced
 * by contact_pipeline rows must return a 409-mappable conflict, not fall through to
 * a raw SQL Server FK violation (500). Both the DB path and the in-memory fallback
 * (which owns inMemoryContactPipeline in the same file) are covered.
 *
 * Hallazgo 2 (tagsService.deleteTag): the conversation_tags DELETE and the tags
 * DELETE used to run as two independent statements. If the second failed, the
 * first stayed applied — orphaning conversation_tags rows. Now both run inside a
 * single SQL Server transaction (pool.transaction()/tx.begin()/commit()/rollback(),
 * same pattern as campaignService.addRecipients AUD-06 and stripeService
 * handleCheckoutCompleted AUDIT-CRIT-03). This test forces the second DELETE to
 * fail and confirms the mocked "committed" DB state still has both rows —
 * i.e. the transaction rolled back cleanly (all-or-nothing).
 *
 * Hallazgo 3 (knowledgeBaseDocumentService.addDocument): the document INSERT and
 * the per-chunk INSERTs used to run outside any transaction. A failure mid-chunk
 * left a document row committed with an incomplete chunk set, so RAG search would
 * silently return partial results. Now both run inside a single transaction. This
 * test forces a failure on the second chunk INSERT and confirms nothing was
 * committed to the mocked DB (all-or-nothing) — the document only reaches the
 * caller via the in-memory fallback, as with any other DB failure.
 * AUDIT-BAJO (2026-07-03) updated this mock's chunk INSERT handler: chunks
 * are now sent as a single bulk INSERT with indexed parameters
 * (id0, chunkIndex0, id1, chunkIndex1, ...) instead of one INSERT per chunk.
 *
 * AUDIT-BAJO (2026-07-03) also added coverage for
 * knowledgeBaseDocumentService.deleteDocument: the document_chunks DELETE and
 * the kb_documents DELETE used to run as two independent statements outside
 * any transaction — a failure on the second left the first committed,
 * orphaning chunk rows with no parent document. Now both run inside a single
 * transaction, same pattern as Hallazgo 2/3 above. This test forces the
 * kb_documents DELETE to fail and confirms the mocked "committed" DB state
 * still has both the document and its chunks (all-or-nothing rollback).
 */

const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');

const db = require('../src/db/sqlServer');
const originalDbIsConfigured = db.isConfigured;
const originalDbConnect      = db.connect;

after(() => {
  db.isConfigured = originalDbIsConfigured;
  db.connect      = originalDbConnect;
});

// ---------------------------------------------------------------------------
// Hallazgo 1 — pipelineService.deleteStage
// ---------------------------------------------------------------------------

describe('pipelineService.deleteStage — Hallazgo 1: HAS_CONTACTS guard', () => {
  test('memoria: elimina una etapa vacia sin regresion (happy path intacto)', async () => {
    db.isConfigured = false;
    const pipelineService = require('../src/services/pipelineService');
    const tenantId = 'tenant-audit-medio-1';

    const stage = await pipelineService.createStage(tenantId, 'Etapa vacia', '#111111', 99, false);
    const result = await pipelineService.deleteStage(stage.id, tenantId);

    assert.deepEqual(result, { id: stage.id }, 'etapa sin contactos debe eliminarse igual que antes');
  });

  test('memoria: NO elimina una etapa con contactos asignados — retorna error HAS_CONTACTS', async () => {
    db.isConfigured = false;
    const pipelineService = require('../src/services/pipelineService');
    const tenantId = 'tenant-audit-medio-2';

    const stage = await pipelineService.createStage(tenantId, 'Etapa con contactos', '#222222', 98, false);
    await pipelineService.moveContact(tenantId, 'contact-audit-medio-1', stage.id, null);

    const result = await pipelineService.deleteStage(stage.id, tenantId);
    assert.equal(result.error, 'HAS_CONTACTS', 'debe rechazar el DELETE con un conflicto, no un 500 crudo');
    assert.equal(result.count, 1);

    const stagesAfter = await pipelineService.listStagesByTenant(tenantId);
    assert.ok(stagesAfter.some(s => s.id === stage.id), 'la etapa NO debe haberse eliminado');
  });

  test('controller HTTP: DELETE etapa con contacto asignado -> 409 (no 500)', async () => {
    db.isConfigured = false;
    const { buildApp, TEST_USER_EMAIL, TEST_USER_PASSWORD, extractCookieValue } = require('./helpers/buildApp');
    const pipelineService = require('../src/services/pipelineService');

    const app = await buildApp();
    try {
      const loginRes = await app.inject({
        method: 'POST', url: '/api/auth/login',
        payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
      });
      const authToken = extractCookieValue(loginRes.headers['set-cookie'], 'connex_access');

      const createRes = await app.inject({
        method: 'POST', url: '/api/pipeline/stages',
        headers: { Authorization: `Bearer ${authToken}` },
        payload: { name: 'Etapa HTTP con contacto', color: '#333333', sortOrder: 97 },
      });
      const stageId = JSON.parse(createRes.body).stage.id;

      // DEFAULT_TENANT_ID is used by the controller when MULTI_TENANT_STRICT is off.
      const { DEFAULT_TENANT_ID } = require('../src/config/constants');
      await pipelineService.moveContact(DEFAULT_TENANT_ID, 'contact-audit-medio-http', stageId, null);

      const deleteRes = await app.inject({
        method: 'DELETE', url: `/api/pipeline/stages/${stageId}`,
        headers: { Authorization: `Bearer ${authToken}` },
      });

      assert.equal(deleteRes.statusCode, 409, 'debe responder 409, nunca 500');
      const body = JSON.parse(deleteRes.body);
      assert.match(body.error, /contacto/i);
    } finally {
      await app.close();
    }
  });
});

// ---------------------------------------------------------------------------
// Hallazgo 2 — tagsService.deleteTag (transaccion)
// ---------------------------------------------------------------------------

// Simulates SQL Server transactional semantics: mutations against a `pending`
// snapshot only become visible in `committed` state after commit(); rollback()
// discards them entirely. This lets the test assert "nothing partially applied"
// the same way a real FK-consistent rollback would leave the tables.
function createMockTagsTransactionalPool(initialState) {
  let committedTags = [...initialState.tags];
  let committedConversationTags = [...initialState.conversationTags];

  return {
    transaction() {
      let pendingTags = [...committedTags];
      let pendingConversationTags = [...committedConversationTags];
      return {
        async begin() {},
        request() {
          const inputs = {};
          return {
            input(name, _type, value) { inputs[name] = value; return this; },
            async query(sql) {
              if (/DELETE ct/.test(sql)) {
                pendingConversationTags = pendingConversationTags.filter(ct => ct.tagId !== inputs.tagId);
                return { rowsAffected: [1] };
              }
              if (/DELETE FROM dbo\.tags/.test(sql)) {
                if (initialState.failSecondDelete) {
                  throw new Error('Simulated failure on second DELETE (tags)');
                }
                const before = pendingTags.length;
                pendingTags = pendingTags.filter(t => t.id !== inputs.id);
                return { rowsAffected: [before - pendingTags.length] };
              }
              throw new Error(`Unexpected query in mock: ${sql}`);
            },
          };
        },
        async commit() {
          committedTags = pendingTags;
          committedConversationTags = pendingConversationTags;
        },
        async rollback() { /* pending state discarded, committed untouched */ },
      };
    },
    getCommittedState: () => ({ tags: committedTags, conversationTags: committedConversationTags }),
  };
}

describe('tagsService.deleteTag — Hallazgo 2: atomicidad de las 2 DELETE', () => {
  test('si la segunda DELETE falla, la transaccion revierte la primera (ninguna queda aplicada)', async () => {
    const tagId = 'tag-rollback-test';
    const tenantId = 'tenant-rollback-test';
    const mockPool = createMockTagsTransactionalPool({
      tags: [{ id: tagId, tenantId, name: 'Test', color: '#fff' }],
      conversationTags: [{ id: 'ct-1', conversationId: 'conv-1', tagId, tenantId }],
      failSecondDelete: true,
    });

    db.isConfigured = true;
    db.connect = async () => mockPool;

    const tagsService = require('../src/services/tagsService');
    const result = await tagsService.deleteTag(tagId, tenantId);

    // Falls back to memory since the DB transaction failed — memory never had this tag.
    assert.equal(result, false, 'debe caer al fallback en memoria, que no conoce este tag');

    const committed = mockPool.getCommittedState();
    assert.equal(committed.tags.length, 1, 'el DELETE de tags NO debe haber quedado aplicado (rollback)');
    assert.equal(committed.conversationTags.length, 1, 'el DELETE de conversation_tags NO debe haber quedado aplicado (rollback)');
  });

  test('happy path DB: ambas DELETE se aplican cuando no hay fallos', async () => {
    const tagId = 'tag-happy-path';
    const tenantId = 'tenant-happy-path';
    const mockPool = createMockTagsTransactionalPool({
      tags: [{ id: tagId, tenantId, name: 'OK', color: '#000' }],
      conversationTags: [{ id: 'ct-2', conversationId: 'conv-2', tagId, tenantId }],
      failSecondDelete: false,
    });

    db.isConfigured = true;
    db.connect = async () => mockPool;

    const tagsService = require('../src/services/tagsService');
    const result = await tagsService.deleteTag(tagId, tenantId);

    assert.equal(result, true, 'debe reportar exito cuando ambas DELETE aplican');
    const committed = mockPool.getCommittedState();
    assert.equal(committed.tags.length, 0, 'el tag debe quedar eliminado');
    assert.equal(committed.conversationTags.length, 0, 'la asociacion debe quedar eliminada');
  });
});

// ---------------------------------------------------------------------------
// Hallazgo 3 — knowledgeBaseDocumentService.addDocument (transaccion)
// ---------------------------------------------------------------------------

function createMockKbTransactionalPool({ failOnChunkIndex } = {}) {
  let committedDocs = [];
  let committedChunks = [];

  return {
    transaction() {
      let pendingDocs = [...committedDocs];
      let pendingChunks = [...committedChunks];
      return {
        async begin() {},
        request() {
          const inputs = {};
          return {
            input(name, _type, value) { inputs[name] = value; return this; },
            async query(sql) {
              if (/INSERT INTO dbo\.kb_documents/.test(sql)) {
                pendingDocs.push({ id: inputs.id, title: inputs.title });
                return {};
              }
              if (/INSERT INTO dbo\.document_chunks/.test(sql)) {
                // Bulk insert: one query carries every row of the batch as
                // indexed params (chunkIndex0, chunkIndex1, ...). Reconstruct
                // the row list from those indices instead of a single input set.
                const rowSuffixes = Object.keys(inputs)
                  .filter((key) => key.startsWith('chunkIndex'))
                  .map((key) => key.slice('chunkIndex'.length));

                const shouldFailBatch = failOnChunkIndex !== undefined &&
                  rowSuffixes.some((suffix) => inputs[`chunkIndex${suffix}`] === failOnChunkIndex);
                if (shouldFailBatch) {
                  throw new Error('Simulated failure inserting chunk batch');
                }

                rowSuffixes.forEach((suffix) => {
                  pendingChunks.push({ id: inputs[`id${suffix}`], chunkIndex: inputs[`chunkIndex${suffix}`] });
                });
                return {};
              }
              throw new Error(`Unexpected query in mock: ${sql}`);
            },
          };
        },
        async commit() {
          committedDocs = pendingDocs;
          committedChunks = pendingChunks;
        },
        async rollback() { /* pending state discarded, committed untouched */ },
      };
    },
    getCommittedState: () => ({ docs: committedDocs, chunks: committedChunks }),
  };
}

// ---------------------------------------------------------------------------
// AUDIT-BAJO (2026-07-03) — knowledgeBaseDocumentService.deleteDocument (transaccion)
// ---------------------------------------------------------------------------
// The document_chunks DELETE and the kb_documents DELETE used to run as two
// independent statements. If the second failed, the first stayed applied —
// orphaning chunk rows with no parent document. Now both run inside a single
// transaction (same pattern as tagsService.deleteTag above).

function createMockKbDeleteTransactionalPool(initialState) {
  let committedDocs   = [...initialState.docs];
  let committedChunks = [...initialState.chunks];

  return {
    transaction() {
      let pendingDocs   = [...committedDocs];
      let pendingChunks = [...committedChunks];
      return {
        async begin() {},
        request() {
          const inputs = {};
          return {
            input(name, _type, value) { inputs[name] = value; return this; },
            async query(sql) {
              if (/DELETE FROM dbo\.document_chunks/.test(sql)) {
                const before = pendingChunks.length;
                pendingChunks = pendingChunks.filter((c) => c.documentId !== inputs.documentId);
                return { rowsAffected: [before - pendingChunks.length] };
              }
              if (/DELETE FROM dbo\.kb_documents/.test(sql)) {
                if (initialState.failDocumentDelete) {
                  throw new Error('Simulated failure on kb_documents DELETE');
                }
                const before = pendingDocs.length;
                pendingDocs = pendingDocs.filter((d) => d.id !== inputs.id);
                return { rowsAffected: [before - pendingDocs.length] };
              }
              throw new Error(`Unexpected query in mock: ${sql}`);
            },
          };
        },
        async commit() {
          committedDocs   = pendingDocs;
          committedChunks = pendingChunks;
        },
        async rollback() { /* pending state discarded, committed untouched */ },
      };
    },
    getCommittedState: () => ({ docs: committedDocs, chunks: committedChunks }),
  };
}

describe('knowledgeBaseDocumentService.deleteDocument — AUDIT-BAJO: atomicidad chunks+documento', () => {
  test('si falla el DELETE de kb_documents, el DELETE de document_chunks tambien revierte', async () => {
    const documentId = 'doc-delete-rollback-test';
    const tenantId   = 'tenant-delete-rollback-test';
    const mockPool = createMockKbDeleteTransactionalPool({
      docs: [{ id: documentId, tenantId }],
      chunks: [{ id: 'chunk-1', documentId }, { id: 'chunk-2', documentId }],
      failDocumentDelete: true,
    });

    db.isConfigured = true;
    db.connect = async () => mockPool;

    const kbDocumentService = require('../src/services/knowledgeBaseDocumentService');
    const result = await kbDocumentService.deleteDocument(tenantId, documentId);

    // Falls back to memory since the DB transaction failed — memory never had this document.
    assert.equal(result, false, 'debe caer al fallback en memoria, que no conoce este documento');

    const committed = mockPool.getCommittedState();
    assert.equal(committed.docs.length, 1, 'el DELETE de kb_documents NO debe haber quedado aplicado (rollback)');
    assert.equal(committed.chunks.length, 2, 'el DELETE de document_chunks NO debe haber quedado aplicado (rollback)');
  });

  test('happy path DB: documento y chunks se eliminan juntos', async () => {
    const documentId = 'doc-delete-happy-test';
    const tenantId   = 'tenant-delete-happy-test';
    const mockPool = createMockKbDeleteTransactionalPool({
      docs: [{ id: documentId, tenantId }],
      chunks: [{ id: 'chunk-1', documentId }, { id: 'chunk-2', documentId }],
      failDocumentDelete: false,
    });

    db.isConfigured = true;
    db.connect = async () => mockPool;

    const kbDocumentService = require('../src/services/knowledgeBaseDocumentService');
    const result = await kbDocumentService.deleteDocument(tenantId, documentId);

    assert.equal(result, true, 'debe reportar exito cuando ambas DELETE aplican');
    const committed = mockPool.getCommittedState();
    assert.equal(committed.docs.length, 0, 'el documento debe quedar eliminado');
    assert.equal(committed.chunks.length, 0, 'los chunks deben quedar eliminados');
  });
});

describe('knowledgeBaseDocumentService.addDocument — Hallazgo 3: atomicidad documento+chunks', () => {
  test('si falla el INSERT de un chunk intermedio, el documento tampoco queda insertado (rollback)', async () => {
    const mockPool = createMockKbTransactionalPool({ failOnChunkIndex: 1 });
    db.isConfigured = true;
    db.connect = async () => mockPool;

    const kbDocumentService = require('../src/services/knowledgeBaseDocumentService');
    const tenantId = `tenant-kb-rollback-${Date.now()}`;

    // 600 chars with CHUNK_SIZE=500/CHUNK_OVERLAP=50 produces exactly 2 chunks
    // (indices 0 and 1) — chunk index 1 is forced to fail below.
    const doc = await kbDocumentService.addDocument(tenantId, {
      title: 'Doc con fallo a mitad de chunks',
      sourceType: 'text',
      content: 'x'.repeat(600),
    });

    // Falls back to memory — the document IS returned to the caller (existing
    // fallback behavior), but the mocked DB must show nothing committed at all.
    assert.equal(doc.chunkCount, 2, 'el fallback en memoria sigue generando los 2 chunks esperados');

    const committed = mockPool.getCommittedState();
    assert.equal(committed.docs.length, 0, 'el documento NO debe haber quedado insertado en la DB (rollback)');
    assert.equal(committed.chunks.length, 0, 'ningun chunk debe haber quedado insertado en la DB (rollback)');
  });

  test('happy path DB: documento y todos los chunks se comitean juntos', async () => {
    const mockPool = createMockKbTransactionalPool({});
    db.isConfigured = true;
    db.connect = async () => mockPool;

    const kbDocumentService = require('../src/services/knowledgeBaseDocumentService');
    const tenantId = `tenant-kb-happy-${Date.now()}`;

    const doc = await kbDocumentService.addDocument(tenantId, {
      title: 'Doc sin fallos',
      sourceType: 'text',
      content: 'x'.repeat(600),
    });

    assert.equal(doc.chunkCount, 2);
    const committed = mockPool.getCommittedState();
    assert.equal(committed.docs.length, 1, 'el documento debe quedar insertado');
    assert.equal(committed.chunks.length, 2, 'ambos chunks deben quedar insertados');
  });
});
