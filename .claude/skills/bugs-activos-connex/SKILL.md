---
name: bugs-activos-connex
description: Lista de bugs conocidos y activos en CONNEX ordenados por prioridad. Consulta esta habilidad antes de empezar cualquier tarea para evitar construir sobre código roto.
---

Lee el archivo `docs/PENDING.md` del proyecto y usa su sección **"Bugs Activos"** para responder.

Este archivo es la fuente de verdad actualizada del estado de bugs. No uses información de memoria de conversaciones anteriores.

**Estado actual (a 2026-06-24):** No hay bugs CRÍTICO, ALTO, MEDIO ni BAJO activos. Todos los bugs de severidad ALTA (14), MEDIA (23) y BAJA (9) han sido resueltos. Las features nuevas pueden comenzar sin bloqueos por bugs activos.

**Deuda técnica diferida:**
- DB-BAJA-01: Consolidar `contacts.channel` con `contact_channels` — planificado para Fase 6. No es bloqueante.

**Vulnerabilidad residual:**
- `uuid@9` GHSA-w5hq-g745-h8pq (severidad moderada, no explotable). Solo afecta métodos v3/v5/v6 con buffer externo controlado por el atacante — el proyecto solo usa `uuidv4()`. No requiere acción inmediata.

**Acción manual pendiente (no urgente):**
- Rotar contraseña `***REMOVED***` en SQL Server cuando se haga el primer hardening de producción.

Las features nuevas pueden comenzar sin bloqueos por bugs activos. Ver evaluaciones completas en `docs/PENDING.md`.
