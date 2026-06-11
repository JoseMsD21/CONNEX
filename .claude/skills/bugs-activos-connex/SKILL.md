---
name: bugs-activos-connex
description: Lista de bugs conocidos y activos en CONNEX ordenados por prioridad. Consulta esta habilidad antes de empezar cualquier tarea para evitar construir sobre código roto.
---

Lee el archivo `docs/PENDING.md` del proyecto y usa su sección **"Bugs Activos"** para responder.

Este archivo es la fuente de verdad actualizada del estado de bugs. No uses información de memoria de conversaciones anteriores.

**Estado actual (a 2026-06-11):** No hay bugs CRÍTICO, ALTO ni MEDIO activos. BUG-CRÍTICO-05, BUG-ALTO-06 y BUG-MEDIO-07 resueltos en sesión 2026-06-11 (`aiPipeline.js` + `aiService.js`). BUG-CRITICO-RT-02 completamente resuelto (rooms tenant-scoped verificados en todos los archivos). Solo quedan deudas técnicas diferidas: ALTO-04 (mssql CVE — no explotable remotamente), ALTO-05 (fastify@4 CVEs — bajo riesgo real), ALTO-06 (vite dev server CVE — solo afecta desarrollo), DT-SEC-17 (refreshTokenStore en memoria). Ver evaluaciones completas en `docs/PENDING.md`.

Las features nuevas pueden comenzar sin bloqueos por bugs activos.
