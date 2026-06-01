---
name: esquema-db-connex
description: Esquema completo de la base de datos de CONNEX. Úsala cuando necesites crear queries, agregar tablas, o entender las relaciones entre entidades.
---

Lee el archivo `docs/DATABASE.md` del proyecto y usa su contenido para responder.

Este archivo es la fuente de verdad actualizada del schema. Incluye:
- Las 9 tablas activas con todas sus columnas, tipos SQL, constraints y defaults
- Diagrama ER en ASCII
- Índices existentes
- Convención de tipos SQL del proyecto
- Estrategia de migraciones (patrón IF NOT EXISTS)
- Política de campos sensibles (qué nunca exponer)
- Tablas planeadas para fases futuras

No uses el schema de conversaciones anteriores — el proyecto tiene 9 tablas activas incluyendo tenants, tenant_members, contacts, whatsapp_channels y telegram_channels que no estaban en versiones anteriores de este skill.
