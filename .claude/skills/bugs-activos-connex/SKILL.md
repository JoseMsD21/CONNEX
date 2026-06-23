---
name: bugs-activos-connex
description: Lista de bugs conocidos y activos en CONNEX ordenados por prioridad. Consulta esta habilidad antes de empezar cualquier tarea para evitar construir sobre código roto.
---

Lee el archivo `docs/PENDING.md` del proyecto y usa su sección **"Bugs Activos"** para responder.

Este archivo es la fuente de verdad actualizada del estado de bugs. No uses información de memoria de conversaciones anteriores.

**Estado actual (a 2026-06-22):** No hay bugs CRÍTICO, ALTO ni MEDIO activos. Fixes de sesión 2026-06-22 resueltos: FIX-TG-01 (Telegram estado falso + timeout — commits 575f9d9), FIX-INBOX-01 (mensajes Telegram/WhatsApp no aparecen en bandeja — chatService.addMessage + fetchConversations + Inbox.jsx). Única vulnerabilidad residual: uuid@9 GHSA-w5hq-g745-h8pq (moderada, no explotable — solo afecta v3/v5/v6 con buf externo). Deuda técnica diferida: DB-BAJA-01 (consolidar contacts.channel con contact_channels — Fase 6), DT-MT-07 (tenantName en JWT — optimización no bloqueante). Ver evaluaciones completas en `docs/PENDING.md`.

Las features nuevas pueden comenzar sin bloqueos por bugs activos.
