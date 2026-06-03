---
name: esquema-db-connex
description: Esquema completo de la base de datos de CONNEX. Úsala cuando necesites crear queries, agregar tablas, o entender las relaciones entre entidades.
---

Lee el archivo `docs/DATABASE.md` del proyecto y usa su contenido para responder.

Este archivo es la fuente de verdad actualizada del schema. Incluye:
- Las 14 tablas activas con todas sus columnas, tipos SQL, constraints y defaults
- Diagrama ER en ASCII
- Índices existentes
- Convención de tipos SQL del proyecto
- Estrategia de migraciones (patrón IF NOT EXISTS)
- Política de campos sensibles (qué nunca exponer)
- Tablas planeadas para fases futuras

El proyecto tiene 14 tablas activas: tenants, users, agents, tenant_members, conversations, messages, whatsapp_channels, telegram_channels, contacts, notification_prefs, conversation_audit, roles, tenant_invitations, api_tokens.

No uses el schema de conversaciones anteriores — la información puede estar desactualizada.
