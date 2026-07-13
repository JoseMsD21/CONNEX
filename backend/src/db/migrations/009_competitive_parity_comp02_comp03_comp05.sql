-- =============================================================================
-- 009_competitive_parity_comp02_comp03_comp05.sql
-- COMP-02 / COMP-03 / COMP-05: backlog de paridad competitiva con respond.io
-- Generated: 2026-07-12
--
-- Background:
--   Tres items de backlog cerrados en la misma migración porque tocan tablas
--   distintas y no dependen entre sí. Cada sección puede leerse de forma
--   independiente.
--
-- COMP-02 — Knowledge Base: ingesta por crawler de sitio web
--   dbo.kb_website_sources es el "job padre" de un crawl: guarda la URL raíz,
--   profundidad máxima, filtros include/exclude (glob), calendario de
--   resincronización y el estado del job. Cada página crawleada se persiste
--   como una fila normal de dbo.kb_documents (sourceType = 'website', valor
--   nuevo agregado al enum de aplicación existente 'text' | 'url' | 'pdf',
--   validado en el controller — no hay CHECK constraint aquí, mismo criterio
--   que el resto de columnas enum del proyecto) enlazada de vuelta al job vía
--   kb_documents.websiteSourceId. No se declara FK real en ninguna dirección:
--   el borrado/resincronización en cascada lo maneja el service en una
--   transacción manual, igual que ya hace deleteDocumentAndChunksInDb con
--   document_chunks. jobId referencia el jobId efímero de jobQueue.js — los
--   jobs no persisten una vez terminados, por eso tampoco es una FK real.
--
-- COMP-03 — AI Suggestions: persona + fallback a conocimiento general
--   Tres columnas nuevas en dbo.ai_configs (1 fila por tenant):
--     aiPersona: texto libre de marca antepuesto al systemPrompt.
--     allowGeneralKnowledge: 1 (default) mantiene el comportamiento actual del
--       modelo (puede responder con conocimiento general); 0 restringe las
--       respuestas al contenido de knowledge_base / kb_documents únicamente.
--     useQuickRepliesAsSource: 0 (default); en 1, el contenido de
--       quick_replies también se inyecta como contexto recuperable junto a la KB.
--
-- COMP-05 — Asignación: nuevas estrategias de ruteo
--   assignmentStrategy es un concepto ORTOGONAL a assignmentMode existente:
--   assignmentMode decide SI se auto-asigna (manual/automatic); assignmentStrategy
--   decide CÓMO se elige el agente cuando assignmentMode = 'automatic'.
--   Valores: 'load_based' (default, preserva el comportamiento actual basado en
--   agent_capacity.activeConversations) | 'round_robin' | 'shift_based' |
--   'customer_type' | 'language_based'.
--     roundRobinLastMemberId: puntero al último tenant_members.id asignado por
--       'round_robin', para continuar la rotación en la siguiente asignación.
--     newCustomerTeamMemberIds / returningCustomerTeamMemberIds: arrays JSON de
--       tenant_members.id usados por 'customer_type'. "Nuevo" vs "recurrente" no
--       se deriva solo de contacts.status (valores existentes, sin cambios:
--       'lead' | 'customer' | 'churned' | 'blocked' — ver
--       docs/architecture/CRM_CONTACT_MODEL.md) — el service combina status con
--       el historial de conversations.primaryContactId para distinguir un
--       contacto de primera vez de uno repetido.
--   Además:
--     tenant_members.languages: array JSON de códigos ISO 639-1 que el agente
--       puede atender, ej. ["es","en"]. Usado por 'language_based'.
--     contacts.language: idioma detectado/declarado del contacto ('es' | 'en' |
--       'pt' | ...), comparado contra tenant_members.languages por 'language_based'.
--       No existía ninguna columna de idioma en contacts hasta esta migración.
--
-- Fallback behaviour (mandatory project rule):
--   El fallback en memoria de cada service (knowledgeBaseDocumentService.js,
--   aiConfigService.js, tenantAssignmentConfigService.js / equivalentes) debe
--   incluir estos mismos campos en sus arrays en memoria — trabajo de los
--   agentes data-engineer / ia-specialist / backend-dev, fuera del alcance de
--   esta migración (solo schema).
--
-- Safe to run multiple times:
--   Toda sentencia está protegida por IF NOT EXISTS sobre sys.objects /
--   sys.columns / sys.indexes. schema_migrations (migrationRunner.js)
--   adicionalmente evita la re-ejecución una vez aplicada.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- COMP-02: kb_website_sources
-- -----------------------------------------------------------------------------
IF NOT EXISTS (
  SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[kb_website_sources]') AND type = N'U'
)
BEGIN
  CREATE TABLE [dbo].[kb_website_sources] (
    id             NVARCHAR(36)   NOT NULL PRIMARY KEY,
    tenantId       NVARCHAR(50)   NOT NULL,
    sourceUrl      NVARCHAR(MAX)  NOT NULL,
    maxDepth       INT            NOT NULL DEFAULT 3,
    includeGlobs   NVARCHAR(MAX)  NULL,
    excludeGlobs   NVARCHAR(MAX)  NULL,
    resyncSchedule NVARCHAR(20)   NOT NULL DEFAULT 'never',
                                  -- 'never' | 'daily' | 'weekly'
    status         NVARCHAR(20)   NOT NULL DEFAULT 'pending',
                                  -- 'pending' | 'in_progress' | 'completed' | 'failed'
    jobId          NVARCHAR(50)   NULL,
    lastError      NVARCHAR(MAX)  NULL,
    lastSyncedAt   DATETIME2      NULL,
    pagesIndexed   INT            NOT NULL DEFAULT 0,
    createdAt      DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME(),
    updatedAt      DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME()
  )
END
GO

IF NOT EXISTS (
  SELECT * FROM sys.indexes
  WHERE object_id = OBJECT_ID('dbo.kb_website_sources') AND name = 'IX_KbWebsiteSources_Tenant'
)
  CREATE INDEX IX_KbWebsiteSources_Tenant ON dbo.kb_website_sources(tenantId, status)
GO

-- COMP-02: kb_documents.websiteSourceId — links a crawled page back to its
-- parent crawl job. NULL for documents ingested via 'text' | 'url' | 'pdf'.
IF NOT EXISTS (
  SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.kb_documents') AND name = 'websiteSourceId'
)
  ALTER TABLE dbo.kb_documents ADD websiteSourceId NVARCHAR(36) NULL
GO

IF NOT EXISTS (
  SELECT * FROM sys.indexes
  WHERE object_id = OBJECT_ID('dbo.kb_documents') AND name = 'IX_KbDocuments_WebsiteSource'
)
  CREATE INDEX IX_KbDocuments_WebsiteSource ON dbo.kb_documents(websiteSourceId)
GO

-- -----------------------------------------------------------------------------
-- COMP-03: ai_configs — persona + fallback a conocimiento general
-- -----------------------------------------------------------------------------
IF NOT EXISTS (
  SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.ai_configs') AND name = 'aiPersona'
)
  ALTER TABLE dbo.ai_configs ADD aiPersona NVARCHAR(2000) NULL
GO

IF NOT EXISTS (
  SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.ai_configs') AND name = 'allowGeneralKnowledge'
)
  ALTER TABLE dbo.ai_configs ADD allowGeneralKnowledge BIT NOT NULL DEFAULT 1
GO

IF NOT EXISTS (
  SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.ai_configs') AND name = 'useQuickRepliesAsSource'
)
  ALTER TABLE dbo.ai_configs ADD useQuickRepliesAsSource BIT NOT NULL DEFAULT 0
GO

-- -----------------------------------------------------------------------------
-- COMP-05: tenant_assignment_config — nuevas estrategias de ruteo
-- -----------------------------------------------------------------------------
IF NOT EXISTS (
  SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.tenant_assignment_config') AND name = 'assignmentStrategy'
)
  ALTER TABLE dbo.tenant_assignment_config ADD assignmentStrategy NVARCHAR(20) NOT NULL DEFAULT 'load_based'
  -- 'load_based' | 'round_robin' | 'shift_based' | 'customer_type' | 'language_based'
GO

IF NOT EXISTS (
  SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.tenant_assignment_config') AND name = 'roundRobinLastMemberId'
)
  ALTER TABLE dbo.tenant_assignment_config ADD roundRobinLastMemberId NVARCHAR(50) NULL
GO

IF NOT EXISTS (
  SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.tenant_assignment_config') AND name = 'newCustomerTeamMemberIds'
)
  ALTER TABLE dbo.tenant_assignment_config ADD newCustomerTeamMemberIds NVARCHAR(MAX) NULL
GO

IF NOT EXISTS (
  SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.tenant_assignment_config') AND name = 'returningCustomerTeamMemberIds'
)
  ALTER TABLE dbo.tenant_assignment_config ADD returningCustomerTeamMemberIds NVARCHAR(MAX) NULL
GO

-- COMP-05: tenant_members.languages — agent profile, consumed by 'language_based'.
IF NOT EXISTS (
  SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.tenant_members') AND name = 'languages'
)
  ALTER TABLE dbo.tenant_members ADD languages NVARCHAR(MAX) NULL
GO

-- COMP-05: contacts.language — matched against tenant_members.languages by 'language_based'.
IF NOT EXISTS (
  SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.contacts') AND name = 'language'
)
  ALTER TABLE dbo.contacts ADD language NVARCHAR(10) NULL
GO
