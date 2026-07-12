-- =============================================================================
-- 008_ai_agent_actions.sql
-- COMP-01: "AI Agent: Acciones estructuradas configurables"
-- Generated: 2026-07-11
--
-- Background:
--   backend/src/services/aiAgentService.js manages dbo.ai_agents — named AI
--   personas per tenant, each with its own system prompt. COMP-01 extends an
--   agent with a set of structured actions it is allowed to take autonomously
--   during a conversation (close it, reassign it, change its lifecycle stage,
--   tag it, or leave an internal note). Each action is off by default and can
--   carry free-text instructions describing when the AI should trigger it.
--
-- What this migration does:
--   1. Creates dbo.ai_agent_actions — one row per (agentId, actionType) pair.
--      actionType is an application-level enum, not a DB CHECK constraint
--      (same convention as every other enum column in this project: workflows
--      .triggerType, pqr_tickets.status, etc.) — validated in the Fastify
--      request schema on the backend. Known values as of this migration:
--        close_conversation, assign_to_agent, update_lifecycle,
--        update_tags, add_internal_comment
--      FK_AiAgentActions_Agent cascades on delete: removing an ai_agents row
--      removes its action configuration with it, no orphaned rows possible.
--   2. Adds ai_agents.updatedAt (missing until now — the table only had
--      createdAt). Needed by getActiveAgent(tenantId), which will order by
--      updatedAt DESC to deterministically break ties if pre-existing dirty
--      data has more than one isActive = 1 row for the same tenant.
--
-- Fallback behaviour (mandatory project rule):
--   aiAgentService.js keeps its own in-memory array fallback for ai_agents
--   when SQL Server is not configured; the equivalent in-memory array for
--   ai_agent_actions is added at the service layer (out of scope for this
--   migration — schema only).
--
-- Safe to run multiple times:
--   Guarded by IF NOT EXISTS on the table, the index, and the column.
--   schema_migrations (migrationRunner.js) additionally prevents
--   re-execution once applied.
-- =============================================================================

IF NOT EXISTS (
  SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[ai_agent_actions]') AND type = N'U'
)
BEGIN
  CREATE TABLE [dbo].[ai_agent_actions] (
    id           NVARCHAR(36)   NOT NULL PRIMARY KEY,
    tenantId     NVARCHAR(50)   NOT NULL,
    agentId      NVARCHAR(36)   NOT NULL,
    actionType   NVARCHAR(50)   NOT NULL,
    isEnabled    BIT            NOT NULL DEFAULT 0,
    instructions NVARCHAR(MAX)  NULL,
    createdAt    DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME(),
    updatedAt    DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_AiAgentActions_Agent FOREIGN KEY (agentId) REFERENCES dbo.ai_agents(id) ON DELETE CASCADE,
    CONSTRAINT UQ_AiAgentActions_AgentType UNIQUE (agentId, actionType)
  )
END
GO

-- getEnabledActions(agentId) filters on (agentId, isEnabled) to fetch only
-- the actions the AI is currently allowed to trigger for that agent.
IF NOT EXISTS (
  SELECT * FROM sys.indexes
  WHERE object_id = OBJECT_ID('dbo.ai_agent_actions') AND name = 'IX_AiAgentActions_Agent'
)
  CREATE INDEX IX_AiAgentActions_Agent ON dbo.ai_agent_actions(agentId, isEnabled)
GO

-- ai_agents only had createdAt until now. updatedAt is required so
-- getActiveAgent(tenantId) can ORDER BY updatedAt DESC to deterministically
-- pick a winner if dirty pre-existing data has more than one isActive = 1
-- row for the same tenant.
IF NOT EXISTS (
  SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.ai_agents') AND name = 'updatedAt'
)
BEGIN
  ALTER TABLE dbo.ai_agents ADD updatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
END
GO
