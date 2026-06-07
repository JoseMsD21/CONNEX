# Decisión Técnica: BullMQ para Pipeline IA de Alto Volumen

**Agente:** data--engineer--connex  
**Fecha:** 2026-06-07  
**Tarea:** IA-04 — Bloque 6 Mejoras IA Fase 5  
**Estado:** APROBADO — recomendación: Stay in-process (sin migración ahora)

---

## 1. Estado actual de la cola

La arquitectura actual usa una cola dual:

- **In-process** (`webhookQueue.js`): array + `setImmediate`. Sin dependencias externas. Sin persistencia entre reinicios.
- **BullMQ** (`messageQueue.js`): activo si `REDIS_URL` está definido y Redis responde. Fallback automático a in-process si Redis no está disponible.

El pipeline IA (`aiPipeline.js`) se ejecuta **síncronamente dentro del job** de la cola, después de persistir el mensaje y emitir Socket.IO. La cadena es:

```
webhook → cola → processIncomingWebhook() → emitSocketIO() → runPipeline()
                                                              └─ evaluateWorkflows (~5ms)
                                                              └─ searchKnowledgeBase (~10ms)
                                                              └─ sentimentAnalyzer → Claude API (~800–2000ms)
                                                              └─ generateReply → Claude API (~800–3000ms)
                                                              └─ persistAiReply (~10ms)
                                                              └─ logInteraction (~10ms)
```

**Latencia total por mensaje con IA habilitada:** 1.6s–5s (dominada por las dos llamadas a Claude API).

---

## 2. Análisis de latencia

| Etapa | Latencia estimada | Nota |
|-------|-------------------|------|
| processIncomingWebhook | 15–30ms | DB write + in-memory |
| emitSocketIO | <1ms | Local |
| evaluateWorkflows | 1–5ms | Cache TTL 60s activo |
| searchKnowledgeBase | 5–15ms | LIKE query o in-memory |
| sentimentAnalyzer (Claude) | 400–1500ms | 1 llamada API externa |
| generateReply (Claude) | 800–3000ms | 1 llamada API externa |
| persistAiReply + log | 20–40ms | 2 DB writes |
| **Total con IA** | **~1.2–4.6s** | Dominado por Claude API |

**Impacto de la cola serial:** Si llegan 10 mensajes en ráfaga y la IA está habilitada, el mensaje 10 espera hasta ~46s en el peor caso. Con 200 mensajes/minuto sostenidos (~3.3 msg/seg) y 3s promedio de IA, la cola crece indefinidamente: **este es el umbral de saturación**.

---

## 3. Umbral estimado para saturación

| Escenario | Msg/min | Latencia promedio IA | ¿Cola se satura? |
|-----------|---------|---------------------|-----------------|
| MVP (1–2 tenants activos) | < 30 | 2s | No — cola vacía entre mensajes |
| Crecimiento temprano | 30–120 | 2s | No — cola < 4 mensajes en cola |
| **Umbral crítico** | **> 180** | **2s** | **Sí — cola crece sin límite** |
| Alto volumen | > 500 | 2s | Requiere solución escalable |

**Nota:** El umbral documentado en la arquitectura era 500 msg/min (Fase 2). Con el pipeline IA agregado, el umbral real baja a ~180 msg/min porque cada job tarda ~2s en lugar de ~50ms sin IA.

---

## 4. Pro/contra de migrar a BullMQ ahora

### A favor de migrar

- Jobs persistentes: mensajes no se pierden si el servidor reinicia durante el procesamiento IA.
- Retry automático con backoff si Claude API falla (hoy: el error se silencia y el mensaje queda sin respuesta IA).
- Visibilidad del estado de jobs via BullMQ Dashboard.
- Permite una cola separada para IA con workers concurrentes (ej: 3 workers procesando IA en paralelo).
- Escala horizontalmente con múltiples instancias del backend.

### En contra de migrar ahora

- Redis es una dependencia obligatoria en producción (hoy es opcional).
- El fallback in-process ya existe y funciona — la migración completa no aporta valor hasta que Redis esté garantizado en el entorno de deploy.
- La arquitectura actual ya usa BullMQ cuando Redis está disponible (`messageQueue.js` líneas 148–156). La migración real es solo activar Redis en producción.
- Complejidad operacional: monitoreo de Redis, persistencia de datos de Redis, autenticación.
- 223/223 tests pasan sin Redis. Agregar Redis como dependencia obligatoria rompería el DX local.

---

## 5. Recomendación: Stay in-process con mejora puntual

**Decisión: No migrar ahora. El código ya soporta BullMQ — falta activarlo en producción.**

La arquitectura dual en `messageQueue.js` ya resuelve el problema cuando Redis está disponible. La acción requerida no es una migración de código sino una decisión de infraestructura:

**Acciones recomendadas para Fase 5:**

1. **Separar la cola IA de la cola de webhooks** — crear `backend/src/queues/aiQueue.js` con su propio worker. El pipeline IA sale del job de webhook y se encola por separado. Esto desbloquea la cola de webhooks para mensajes nuevos mientras la IA procesa.

2. **Timeout configurable para Claude API** — agregar `AI_PIPELINE_TIMEOUT_MS` (default: 8000ms) en `.env`. Si Claude no responde en ese tiempo, el job termina sin respuesta IA (no bloquea la cola).

3. **Activar Redis en staging** — con `REDIS_URL` definido, BullMQ ya está activo automáticamente. Prueba de carga en staging antes de escalar.

4. **Evaluar re-arquitectura si volumen real supera 180 msg/min sostenido** — en ese momento crear tarea IA-05 con diseño de workers concurrentes.

---

## 6. Conclusión

| Criterio | Valor |
|----------|-------|
| Umbral real de saturación con IA | ~180 msg/min |
| Umbral documentado sin IA | 500 msg/min |
| Estado actual BullMQ | Soportado — activo si REDIS_URL definido |
| Acción de código requerida ahora | Ninguna (IA-05 no se crea) |
| Acción de infra recomendada | Definir REDIS_URL en staging/producción |
| Revisión | Si volumen real supera 180 msg/min sostenido en producción |

**No se crea tarea IA-05.** El código ya está preparado para BullMQ. La siguiente acción es operacional, no de desarrollo.
