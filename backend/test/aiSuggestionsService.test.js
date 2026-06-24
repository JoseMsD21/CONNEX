/**
 * Unit tests — aiSuggestionsService.parseSuggestionsFromResponse
 * Run: node --test test/aiSuggestionsService.test.js
 *
 * parseSuggestionsFromResponse is a pure parsing function that converts a raw
 * AI JSON string into an array of suggestion strings. It must never throw —
 * all invalid inputs must produce an empty array gracefully.
 *
 * These tests verify:
 *   1. Malformed JSON → [] (no throw)
 *   2. Valid JSON missing the `suggestions` field → []
 *   3. Valid JSON with `suggestions: []` (empty array) → []
 *   4. Happy path: valid JSON with 3 suggestions → array of 3 strings
 *   5. More than 3 suggestions → truncated to 3
 *   6. null / undefined / empty string → []
 */

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

// Force db.isConfigured = false so the aiService imports don't attempt SQL connections
const db = require('../src/db/sqlServer');
db.isConfigured = false;

const { parseSuggestionsFromResponse } = require('../src/services/aiSuggestionsService');

describe('parseSuggestionsFromResponse — error handling (QA-04)', () => {
  // ─── Null / falsy inputs ──────────────────────────────────────────────────

  test('null input → retorna [] sin lanzar error', () => {
    const result = parseSuggestionsFromResponse(null);
    assert.deepEqual(result, [], 'null debe producir array vacío');
  });

  test('undefined input → retorna [] sin lanzar error', () => {
    const result = parseSuggestionsFromResponse(undefined);
    assert.deepEqual(result, [], 'undefined debe producir array vacío');
  });

  test('string vacío → retorna [] sin lanzar error', () => {
    const result = parseSuggestionsFromResponse('');
    assert.deepEqual(result, [], 'string vacío debe producir array vacío');
  });

  // ─── Malformed JSON ───────────────────────────────────────────────────────

  test('JSON malformado → retorna [] sin lanzar error', () => {
    const result = parseSuggestionsFromResponse('{ this is not valid json }');
    assert.deepEqual(result, [], 'JSON malformado debe producir array vacío sin throw');
  });

  test('JSON truncado → retorna [] sin lanzar error', () => {
    const result = parseSuggestionsFromResponse('{"suggestions": ["a",');
    assert.deepEqual(result, [], 'JSON truncado debe producir array vacío sin throw');
  });

  test('texto plano (respuesta narrativa de IA) → retorna [] sin lanzar error', () => {
    const narrativeResponse = 'Aquí están mis sugerencias: 1. Hola 2. Buenos días 3. En qué puedo ayudarte';
    const result = parseSuggestionsFromResponse(narrativeResponse);
    assert.deepEqual(result, [], 'respuesta narrativa sin JSON debe producir array vacío');
  });

  // ─── Valid JSON pero sin campo suggestions ────────────────────────────────

  test('JSON válido sin campo suggestions → retorna []', () => {
    const result = parseSuggestionsFromResponse('{"answer": ["Hola", "Buenos días"]}');
    assert.deepEqual(result, [], 'JSON sin campo suggestions debe producir array vacío');
  });

  test('JSON válido con suggestions que no es array → retorna []', () => {
    const result = parseSuggestionsFromResponse('{"suggestions": "solo un string"}');
    assert.deepEqual(result, [], 'suggestions no-array debe producir array vacío');
  });

  // ─── Array vacío ──────────────────────────────────────────────────────────

  test('JSON válido con suggestions: [] → retorna []', () => {
    const result = parseSuggestionsFromResponse('{"suggestions": []}');
    assert.deepEqual(result, [], 'array de sugerencias vacío debe producir array vacío');
  });

  // ─── Happy path ───────────────────────────────────────────────────────────

  test('JSON válido con 3 sugerencias → retorna array de 3 strings', () => {
    const input = JSON.stringify({
      suggestions: ['Hola, ¿en qué puedo ayudarte?', 'Buenos días, estoy aquí para asistirte.', 'Por favor, cuéntame tu consulta.'],
    });
    const result = parseSuggestionsFromResponse(input);
    assert.equal(result.length, 3, 'debe retornar exactamente 3 sugerencias');
    assert.equal(result[0], 'Hola, ¿en qué puedo ayudarte?');
    assert.equal(result[1], 'Buenos días, estoy aquí para asistirte.');
    assert.equal(result[2], 'Por favor, cuéntame tu consulta.');
  });

  test('JSON con 1 sugerencia → retorna array de 1 string', () => {
    const input = JSON.stringify({ suggestions: ['Solo una respuesta.'] });
    const result = parseSuggestionsFromResponse(input);
    assert.equal(result.length, 1, 'debe retornar 1 sugerencia cuando el array tiene solo 1');
    assert.equal(result[0], 'Solo una respuesta.');
  });

  // ─── Truncación a 3 ──────────────────────────────────────────────────────

  test('JSON con más de 3 sugerencias → trunca a las primeras 3', () => {
    const input = JSON.stringify({
      suggestions: ['Uno', 'Dos', 'Tres', 'Cuatro', 'Cinco'],
    });
    const result = parseSuggestionsFromResponse(input);
    assert.equal(result.length, 3, 'debe truncar a máximo 3 sugerencias');
    assert.equal(result[0], 'Uno');
    assert.equal(result[1], 'Dos');
    assert.equal(result[2], 'Tres');
  });

  // ─── Whitespace handling ─────────────────────────────────────────────────

  test('JSON válido con espacios al inicio/final → parsea correctamente', () => {
    const input = '  {"suggestions": ["respuesta 1", "respuesta 2", "respuesta 3"]}  ';
    const result = parseSuggestionsFromResponse(input);
    assert.equal(result.length, 3, 'debe parsear correctamente con whitespace al inicio/final');
  });
});
