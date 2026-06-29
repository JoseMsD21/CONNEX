/**
 * Unit tests — cacheManager.js (LRU two-tier cache)
 * Run: node --test test/cacheManager.test.js
 *
 * These are pure-function tests — no HTTP server, no DB, no app instance needed.
 * Redis is not available in test mode, so all operations hit the LRU tier only.
 *
 * Tests:
 *   1. get() on unknown key → returns null (miss)
 *   2. set(key, value, ttl) followed by get(key) → returns same value
 *   3. invalidate(key) removes the key (subsequent get returns null)
 *   4. invalidatePattern(prefix) removes all keys that start with prefix
 */

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

// Load cacheManager once for all tests — it is a module singleton.
const cache = require('../src/utils/cacheManager');

const TEST_KEY        = 'test:unit:key1';
const TEST_KEY_2      = 'test:unit:key2';
const TEST_PREFIX     = 'kb:tenant1';
const PREFIXED_KEY_A  = 'kb:tenant1:docs';
const PREFIXED_KEY_B  = 'kb:tenant1:embeddings';
const UNRELATED_KEY   = 'kb:tenant2:docs';
const TEST_TTL        = 60;

describe('cacheManager — LRU tier (no Redis in test env)', () => {
  test('get() de key inexistente retorna null', async () => {
    const result = await cache.get('cachemanager:no-existe-xyz');
    // The public API returns null on miss (not undefined).
    // LRU returns undefined internally; cacheManager maps it to null via safeRedis path.
    // When LRU misses and Redis is absent, safeRedis returns null → final result is null.
    assert.equal(result, null, 'miss debe retornar null');
  });

  test('set() seguido de get() retorna el mismo valor', async () => {
    const payload = { message: 'hola mundo', score: 42 };
    await cache.set(TEST_KEY, payload, TEST_TTL);
    const result = await cache.get(TEST_KEY);
    assert.deepEqual(result, payload, 'el valor recuperado debe coincidir con el guardado');
  });

  test('invalidate(key) borra la key — get posterior retorna null', async () => {
    await cache.set(TEST_KEY_2, { temp: true }, TEST_TTL);

    // Confirm it was stored
    const before = await cache.get(TEST_KEY_2);
    assert.deepEqual(before, { temp: true }, 'valor debe existir antes de invalidar');

    await cache.invalidate(TEST_KEY_2);

    const after = await cache.get(TEST_KEY_2);
    assert.equal(after, null, 'valor debe ser null después de invalidar');
  });

  test('invalidatePattern(prefix) borra solo keys que empiezan con el prefijo', async () => {
    // Store two keys under the target prefix and one unrelated key
    await cache.set(PREFIXED_KEY_A, { a: 1 }, TEST_TTL);
    await cache.set(PREFIXED_KEY_B, { b: 2 }, TEST_TTL);
    await cache.set(UNRELATED_KEY,  { c: 3 }, TEST_TTL);

    // Confirm all three are stored
    assert.deepEqual(await cache.get(PREFIXED_KEY_A), { a: 1 }, 'PREFIXED_KEY_A debe existir');
    assert.deepEqual(await cache.get(PREFIXED_KEY_B), { b: 2 }, 'PREFIXED_KEY_B debe existir');
    assert.deepEqual(await cache.get(UNRELATED_KEY),  { c: 3 }, 'UNRELATED_KEY debe existir');

    // Invalidate only the prefix
    await cache.invalidatePattern(TEST_PREFIX);

    assert.equal(await cache.get(PREFIXED_KEY_A), null, 'PREFIXED_KEY_A debe haberse borrado');
    assert.equal(await cache.get(PREFIXED_KEY_B), null, 'PREFIXED_KEY_B debe haberse borrado');

    // Unrelated key must survive
    assert.deepEqual(
      await cache.get(UNRELATED_KEY),
      { c: 3 },
      'UNRELATED_KEY no debe verse afectada por el patrón',
    );

    // Cleanup
    await cache.invalidate(UNRELATED_KEY);
  });
});
