---
name: project-connex-state
description: Estado actual de implementación de CONNEX — qué está hecho, qué está pendiente, bugs activos y decisiones tomadas
metadata:
  type: project
---

CONNEX es una plataforma omnichannel SaaS multi-tenant: agentes humanos responden conversaciones de WhatsApp, Telegram, Instagram, Facebook Messenger y Email desde un único dashboard. Backend Fastify + SQL Server (con fallback en memoria) + React + Socket.IO.

Para el estado actual del proyecto (fases completadas, deuda técnica activa, bugs, próximos pasos), consulta siempre `docs/AGENTS_QUICK_REF.md` y `docs/PENDING.md` — no repliques números, conteos de tests ni fechas aquí, se desactualizan rápido y ya causaron confusión antes.

Documentos de referencia para profundizar:
- `docs/AGENTS_QUICK_REF.md` — punto de entrada principal para agentes IA
- `docs/PENDING.md` — bugs activos y backlog completo
- `docs/COMPLETED.md` — historial de features implementadas y bugs resueltos
- `docs/architecture/ARCHITECTURE_MULTITENANT.md` — leer antes de cualquier tarea multi-tenant
- `docs/architecture/BUSINESS_RULES_ASSIGNMENT.md` — leer antes de implementar asignación automática
- `docs/architecture/CRM_CONTACT_MODEL.md` — leer antes de extender el módulo de contactos
