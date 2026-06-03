---
name: bugs-activos-connex
description: Lista de bugs conocidos y activos en CONNEX ordenados por prioridad. Consulta esta habilidad antes de empezar cualquier tarea para evitar construir sobre código roto.
---

Lee el archivo `docs/PENDING.md` del proyecto y usa su sección **"Bugs Activos"** para responder.

Este archivo es la fuente de verdad actualizada del estado de bugs. No uses información de memoria de conversaciones anteriores.

**Estado actual (a 2026-06-02):** No hay bugs CRÍTICO ni ALTO activos. Todos los bugs bloqueantes de Fase 1 y Fase 2 están RESUELTOS. Solo hay una deuda técnica de severidad BAJO abierta: `trustServerCertificate: true` hardcodeado en `sqlServer.js` (inseguro en producción — cambiar antes de deploy).

Las features nuevas pueden comenzar sin bloqueos por bugs activos.
