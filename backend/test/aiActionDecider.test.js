/**
 * Unit tests — aiActionDecider (COMP-01: independent QA verification)
 * Run: node --test test/aiActionDecider.test.js
 *
 * aiPipelineActions.test.js already covers the pipeline WIRING (decideAction
 * stubbed to a fixed return value). It never exercises the real decision
 * engine — the prompt it builds, the JSON parsing/validation, or its
 * defensive behaviour when the LLM misbehaves. This file closes that gap:
 *
 *   1. Cost control — zero enabledActions never calls aiService.generateResponse.
 *   2. Real acceptance case — a Spanish frustrated-customer message, with a
 *      genuine "escalate when the customer is upset" instruction, decided by
 *      the REAL parseDecision logic (only the LLM call itself is stubbed).
 *   3. Markdown-fenced / prose-wrapped JSON still parses via the regex fallback.
 *   4. Malformed JSON (garbage text) resolves to null, never throws.
 *   5. aiService.generateResponse throwing (network/provider error) resolves
 *      to null, never throws — decideAction must never crash the pipeline.
 *   6. An action the LLM invents that is NOT in enabledActionTypes is discarded.
 *   7. Missing/non-numeric confidence is discarded.
 *   8. "action": "none" is always discarded regardless of confidence.
 */

const { test, describe, after } = require('node:test');
const assert = require('node:assert/strict');

const aiService = require('../src/services/aiService');
const { decideAction, ACTION_CONFIDENCE_THRESHOLD } = require('../src/utils/aiActionDecider');

const originalGenerateResponse = aiService.generateResponse;
after(() => { aiService.generateResponse = originalGenerateResponse; });

const ASSIGN_ACTION = {
  actionType: 'assign_to_agent',
  instructions: 'Asignar a un humano cuando el cliente esté muy molesto o la IA no tenga la respuesta clara en la KB.',
};

const stubGenerateResponse = (payloadOrThrower) => {
  aiService.generateResponse = async () => {
    if (typeof payloadOrThrower === 'function') return payloadOrThrower();
    return payloadOrThrower;
  };
};

describe('aiActionDecider.decideAction — cost control', () => {
  test('sin enabledActions retorna null sin invocar aiService.generateResponse', async () => {
    let called = false;
    aiService.generateResponse = async () => { called = true; return '{}'; };

    const result = await decideAction({
      tenantConfig: { provider: 'claude' },
      messageText: 'Hola',
      history: [],
      enabledActions: [],
    });

    assert.equal(result, null);
    assert.equal(called, false, 'generateResponse nunca debe invocarse cuando no hay acciones habilitadas (control de costos)');
  });
});

describe('aiActionDecider.decideAction — caso real de aceptación (cliente frustrado en español)', () => {
  test('mensaje de frustración + instrucción de escalar → decide assign_to_agent con alta confianza', async () => {
    stubGenerateResponse(JSON.stringify({
      action: 'assign_to_agent',
      reasoning: 'Cliente muy molesto, sin resolución clara en la KB.',
      targetName: null,
      confidence: 0.92,
    }));

    const result = await decideAction({
      tenantConfig: { provider: 'claude' },
      messageText: 'Esto es pésimo, llevo 3 días esperando una solución y nadie me responde, estoy muy molesto.',
      history: [{ role: 'user', content: 'Hola, tengo un problema con mi pedido.' }],
      enabledActions: [ASSIGN_ACTION],
    });

    assert.ok(result, 'debe retornar una decisión, no null');
    assert.equal(result.action, 'assign_to_agent');
    assert.equal(result.confidence, 0.92);
    assert.equal(result.targetName, null);
  });
});

describe('aiActionDecider.decideAction — parsing defensivo', () => {
  test('JSON envuelto en bloque markdown se parsea vía el fallback de extracción de {...}', async () => {
    stubGenerateResponse(
      '```json\n' + JSON.stringify({ action: 'update_tags', reasoning: 'Tema técnico', targetName: 'Soporte', confidence: 0.8 }) + '\n```',
    );

    const result = await decideAction({
      tenantConfig: { provider: 'claude' },
      messageText: 'Tengo un problema técnico',
      history: [],
      enabledActions: [{ actionType: 'update_tags', instructions: null }],
      availableTagNames: ['Soporte'],
    });

    assert.ok(result, 'debe extraer el JSON aunque venga envuelto en un bloque de código markdown');
    assert.equal(result.action, 'update_tags');
    assert.equal(result.targetName, 'Soporte');
  });

  test('respuesta no-JSON (prosa sin objeto) retorna null sin lanzar excepción', async () => {
    stubGenerateResponse('Lo siento, no puedo ayudar con eso en este momento.');

    const result = await decideAction({
      tenantConfig: { provider: 'claude' },
      messageText: 'Hola',
      history: [],
      enabledActions: [ASSIGN_ACTION],
    });

    assert.equal(result, null);
  });

  test('aiService.generateResponse lanza un error de red → retorna null, no propaga la excepción', async () => {
    stubGenerateResponse(() => { throw new Error('ECONNRESET: network error simulado'); });

    await assert.doesNotReject(async () => {
      const result = await decideAction({
        tenantConfig: { provider: 'claude' },
        messageText: 'Hola',
        history: [],
        enabledActions: [ASSIGN_ACTION],
      });
      assert.equal(result, null, 'un error del provider debe resolver a null, nunca propagar');
    });
  });

  test('acción devuelta por el LLM que no está en enabledActionTypes se descarta', async () => {
    stubGenerateResponse(JSON.stringify({
      action: 'close_conversation', reasoning: 'Alucinación del LLM', targetName: null, confidence: 0.95,
    }));

    // Only assign_to_agent is enabled — close_conversation must never execute.
    const result = await decideAction({
      tenantConfig: { provider: 'claude' },
      messageText: 'Gracias, listo',
      history: [],
      enabledActions: [ASSIGN_ACTION],
    });

    assert.equal(result, null, 'una acción fuera de la lista de habilitadas debe descartarse, aunque tenga alta confianza');
  });

  test('confidence ausente o no numérica se descarta', async () => {
    stubGenerateResponse(JSON.stringify({
      action: 'assign_to_agent', reasoning: 'Sin confidence', targetName: null,
    }));

    const result = await decideAction({
      tenantConfig: { provider: 'claude' },
      messageText: 'Hola',
      history: [],
      enabledActions: [ASSIGN_ACTION],
    });

    assert.equal(result, null);
  });

  test(`confidence por debajo del umbral (${ACTION_CONFIDENCE_THRESHOLD}) se descarta`, async () => {
    stubGenerateResponse(JSON.stringify({
      action: 'assign_to_agent', reasoning: 'Duda', targetName: null, confidence: ACTION_CONFIDENCE_THRESHOLD - 0.01,
    }));

    const result = await decideAction({
      tenantConfig: { provider: 'claude' },
      messageText: 'Hola',
      history: [],
      enabledActions: [ASSIGN_ACTION],
    });

    assert.equal(result, null);
  });

  test('"action": "none" siempre se descarta, sin importar la confianza declarada', async () => {
    stubGenerateResponse(JSON.stringify({ action: 'none', reasoning: 'Nada que hacer', targetName: null, confidence: 0.99 }));

    const result = await decideAction({
      tenantConfig: { provider: 'claude' },
      messageText: 'Hola',
      history: [],
      enabledActions: [ASSIGN_ACTION],
    });

    assert.equal(result, null);
  });
});
