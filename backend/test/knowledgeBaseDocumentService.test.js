/**
 * Unit tests — knowledgeBaseDocumentService (Phase 6B, AUDIT-ALTO-06)
 * Run: node --test test/knowledgeBaseDocumentService.test.js
 *
 * knowledgeBaseDocumentService stores KB documents plus fixed-size overlapping
 * text chunks used for LIKE-based RAG search. Dual-mode: SQL Server when
 * db.isConfigured, in-memory Maps otherwise. These tests force
 * db.isConfigured = false so the whole suite exercises the in-memory fallback
 * — no SQL Server required.
 *
 * Chunking constants (mirrored from the service source, CHUNK_SIZE=500 /
 * CHUNK_OVERLAP=50) are used deliberately in the multi-chunk test below to
 * produce a predictable chunk count — this is a white-box test of the
 * chunking algorithm, not an arbitrary magic number.
 *
 * Coverage:
 *   1. addDocument — happy path, short content generates exactly 1 chunk
 *   2. addDocument — long content generates multiple overlapping chunks (RAG)
 *   3. getDocuments — lists only the tenant's own documents (tenant isolation)
 *   4. deleteDocument — removes document and its chunks; false when already gone
 *   5. searchRelevantChunks — case-insensitive match, empty query → []
 *   6. buildKnowledgeContext — formatted string with title, empty when no match
 */

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

// Force in-memory fallback before requiring the service (BACKEND_GUIDE.md pattern)
const db = require('../src/db/sqlServer');
db.isConfigured = false;

const kbDocumentService = require('../src/services/knowledgeBaseDocumentService');

const UUID_V4_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Unique tenant ids per describe block avoid cross-test pollution in the
// shared in-memory Maps (module cache persists across test files in the run).
const buildTenantId = (label) => `kbdoc-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

describe('knowledgeBaseDocumentService.addDocument — happy path', () => {
  test('documento corto (<500 chars) genera exactamente 1 chunk', async () => {
    const tenantId = buildTenantId('short');
    const doc = await kbDocumentService.addDocument(tenantId, {
      title: 'Política de devoluciones',
      sourceType: 'text',
      content: 'Los clientes tienen 30 días para devolver productos en perfecto estado.',
    });

    assert.match(doc.id, UUID_V4_REGEX, 'debe generar un UUID v4 válido');
    assert.equal(doc.tenantId, tenantId);
    assert.equal(doc.title, 'Política de devoluciones');
    assert.equal(doc.sourceType, 'text');
    assert.equal(doc.chunkCount, 1, 'contenido menor a CHUNK_SIZE debe producir 1 solo chunk');
    assert.ok(typeof doc.createdAt === 'string', 'createdAt debe ser ISO string');
  });

  test('sourceUrl es opcional — null cuando no se envía', async () => {
    const tenantId = buildTenantId('no-url');
    const doc = await kbDocumentService.addDocument(tenantId, {
      title: 'FAQ interna',
      sourceType: 'text',
      content: 'Contenido breve de FAQ.',
    });
    assert.equal(doc.sourceUrl, null);
  });
});

describe('knowledgeBaseDocumentService.addDocument — chunking multiple (RAG)', () => {
  test('contenido de 600 caracteres genera exactamente 2 chunks solapados', async () => {
    const tenantId = buildTenantId('two-chunks');
    // CHUNK_SIZE=500, CHUNK_OVERLAP=50 → chunk1 = [0,500), chunk2 = [450,600)
    const longContent = 'x'.repeat(600);

    const doc = await kbDocumentService.addDocument(tenantId, {
      title: 'Manual largo',
      sourceType: 'text',
      content: longContent,
    });

    assert.equal(doc.chunkCount, 2, '600 chars con CHUNK_SIZE=500/OVERLAP=50 debe producir 2 chunks');
  });

  test('contenido de 1000 caracteres genera exactamente 3 chunks solapados', async () => {
    const tenantId = buildTenantId('three-chunks');
    // CHUNK_SIZE=500, CHUNK_OVERLAP=50 → starts en 0, 450, 900 → 3 chunks
    const longContent = 'y'.repeat(1000);

    const doc = await kbDocumentService.addDocument(tenantId, {
      title: 'Manual muy largo',
      sourceType: 'text',
      content: longContent,
    });

    assert.equal(doc.chunkCount, 3, '1000 chars con CHUNK_SIZE=500/OVERLAP=50 debe producir 3 chunks');
  });
});

describe('knowledgeBaseDocumentService.getDocuments — aislamiento por tenant', () => {
  test('un tenant no ve los documentos de otro tenant', async () => {
    const tenantA = buildTenantId('tenant-a');
    const tenantB = buildTenantId('tenant-b');

    await kbDocumentService.addDocument(tenantA, { title: 'Doc A1', sourceType: 'text', content: 'contenido a1' });
    await kbDocumentService.addDocument(tenantA, { title: 'Doc A2', sourceType: 'text', content: 'contenido a2' });
    await kbDocumentService.addDocument(tenantB, { title: 'Doc B1', sourceType: 'text', content: 'contenido b1' });

    const docsA = await kbDocumentService.getDocuments(tenantA);
    const docsB = await kbDocumentService.getDocuments(tenantB);

    assert.equal(docsA.length, 2, 'tenantA debe ver exactamente sus 2 documentos');
    assert.equal(docsB.length, 1, 'tenantB debe ver exactamente su 1 documento');
  });
});

describe('knowledgeBaseDocumentService.deleteDocument', () => {
  test('elimina el documento y sus chunks — deja de aparecer en getDocuments y en la búsqueda', async () => {
    const tenantId = buildTenantId('delete');
    const doc = await kbDocumentService.addDocument(tenantId, {
      title: 'Doc a eliminar',
      sourceType: 'text',
      content: 'termino-unico-borrable-9182',
    });

    const deleted = await kbDocumentService.deleteDocument(tenantId, doc.id);
    assert.equal(deleted, true);

    const remaining = await kbDocumentService.getDocuments(tenantId);
    assert.ok(!remaining.some((d) => d.id === doc.id), 'el documento eliminado no debe listarse');

    const chunksAfterDelete = await kbDocumentService.searchRelevantChunks(tenantId, 'termino-unico-borrable-9182');
    assert.equal(chunksAfterDelete.length, 0, 'los chunks del documento eliminado no deben ser buscables');
  });

  test('retorna false si el documento ya fue eliminado', async () => {
    const tenantId = buildTenantId('delete-twice');
    const doc = await kbDocumentService.addDocument(tenantId, {
      title: 'Doble borrado',
      sourceType: 'text',
      content: 'contenido cualquiera',
    });

    await kbDocumentService.deleteDocument(tenantId, doc.id);
    const secondDelete = await kbDocumentService.deleteDocument(tenantId, doc.id);
    assert.equal(secondDelete, false);
  });
});

describe('knowledgeBaseDocumentService.searchRelevantChunks', () => {
  test('encuentra chunks por coincidencia case-insensitive', async () => {
    const tenantId = buildTenantId('search');
    await kbDocumentService.addDocument(tenantId, {
      title: 'Política de envíos',
      sourceType: 'text',
      content: 'El ENVÍO GRATIS aplica para compras mayores a 100.000 pesos.',
    });

    const results = await kbDocumentService.searchRelevantChunks(tenantId, 'envío gratis');
    assert.ok(results.length > 0, 'debe encontrar coincidencias sin importar mayúsculas/minúsculas');
  });

  test('query vacío retorna array vacío sin lanzar error', async () => {
    const tenantId = buildTenantId('empty-query');
    const results = await kbDocumentService.searchRelevantChunks(tenantId, '');
    assert.deepEqual(results, []);
  });
});

describe('knowledgeBaseDocumentService.buildKnowledgeContext', () => {
  test('retorna string formateado con el contenido del chunk cuando hay coincidencias', async () => {
    const tenantId = buildTenantId('context-hit');
    await kbDocumentService.addDocument(tenantId, {
      title: 'Horario de atención',
      sourceType: 'text',
      content: 'Atendemos de lunes a viernes de 8am a 6pm horario-atencion-unico-771.',
    });

    const context = await kbDocumentService.buildKnowledgeContext(tenantId, 'horario-atencion-unico-771');
    // In-memory fallback chunks don't carry a documentTitle (that JOIN only
    // happens in the SQL path), so the source label falls back to [chunk-N].
    assert.ok(context.includes('[chunk-1]'), 'debe usar el fallback [chunk-N] como fuente cuando no hay documentTitle');
    assert.ok(context.includes('horario-atencion-unico-771'), 'debe incluir el contenido del chunk');
  });

  test('retorna string vacío cuando no hay chunks coincidentes', async () => {
    const tenantId = buildTenantId('context-miss');
    const context = await kbDocumentService.buildKnowledgeContext(tenantId, 'zzz-termino-inexistente-zzz');
    assert.equal(context, '');
  });
});
