-- =============================================================================
-- 003_performance_indexes.sql
-- Performance index audit — CONNEX schema (29 tables)
-- Generated: 2026-06-29
--
-- Scope: indexes NOT already declared in initDb.js.
-- All indexes that already exist in initDb.js are excluded to avoid conflict.
-- Every block is idempotent (IF NOT EXISTS guard) and safe to run on a live DB.
-- =============================================================================

-- =============================================================================
-- SECTION 1: conversations — supplementary access patterns
-- =============================================================================

-- Acelera: SELECT ... FROM conversations WHERE tenantId = @tenantId AND channel = @channel
-- Used by chatService.fetchConversationsForExport() when filtering by channel alone,
-- and by analyticsService.fetchVolumeFromDb() GROUP BY channel.
-- IX_Conversations_Tenant already covers (tenantId, status, createdAt);
-- this index covers the channel-only filter path that the existing index cannot satisfy.
IF NOT EXISTS (
    SELECT * FROM sys.indexes
    WHERE name = 'IX_Conversations_TenantId_Channel'
      AND object_id = OBJECT_ID('dbo.conversations')
)
    CREATE INDEX IX_Conversations_TenantId_Channel
        ON dbo.conversations(tenantId, channel);
GO

-- Acelera: SELECT ... FROM conversations WHERE tenantId = @tenantId AND priority = @priority
-- Used by future priority-inbox queries and the SLA breach checker pivot.
IF NOT EXISTS (
    SELECT * FROM sys.indexes
    WHERE name = 'IX_Conversations_TenantId_Priority'
      AND object_id = OBJECT_ID('dbo.conversations')
)
    CREATE INDEX IX_Conversations_TenantId_Priority
        ON dbo.conversations(tenantId, priority);
GO

-- Acelera: SELECT ... FROM conversations WHERE tenantId = @tenantId AND statusId = @statusId
-- Used by chatService.updateConversationStatusId() read-back and Kanban board grouped views.
IF NOT EXISTS (
    SELECT * FROM sys.indexes
    WHERE name = 'IX_Conversations_TenantId_StatusId'
      AND object_id = OBJECT_ID('dbo.conversations')
)
    CREATE INDEX IX_Conversations_TenantId_StatusId
        ON dbo.conversations(tenantId, statusId);
GO

-- =============================================================================
-- SECTION 2: messages — supplementary access patterns
-- =============================================================================

-- Acelera: SELECT ... FROM messages WHERE conversationId = @convId AND senderId = @senderId
-- Used by analyticsService.fetchResponseTimeFromDb() which JOINs on
-- m.conversationId = c.id AND m.senderId = c.assignedToMember.
-- The existing IX_Messages_Conversation covers (conversationId, createdAt) but does
-- not include senderId, causing a key lookup for every matched row.
IF NOT EXISTS (
    SELECT * FROM sys.indexes
    WHERE name = 'IX_Messages_ConversationId_SenderId'
      AND object_id = OBJECT_ID('dbo.messages')
)
    CREATE INDEX IX_Messages_ConversationId_SenderId
        ON dbo.messages(conversationId, senderId);
GO

-- Acelera: SELECT ... FROM messages WHERE tenantId = @tenantId AND createdAt >= @from
-- Used by analyticsService.fetchMessageMetricsFromDb() date-range aggregation.
-- Complements IX_Messages_Tenant (tenantId, conversationId, createdAt) for cases
-- where the query does NOT filter by conversationId.
IF NOT EXISTS (
    SELECT * FROM sys.indexes
    WHERE name = 'IX_Messages_TenantId_CreatedAt'
      AND object_id = OBJECT_ID('dbo.messages')
)
    CREATE INDEX IX_Messages_TenantId_CreatedAt
        ON dbo.messages(tenantId, createdAt);
GO

-- =============================================================================
-- SECTION 3: contacts — additional search columns
-- =============================================================================

-- Acelera: SELECT ... FROM contacts WHERE tenantId = @tenantId AND email LIKE @pattern
-- Used by contactsService.fetchContacts() search on email column.
-- LIKE '%pattern%' cannot use this index for the leading wildcard, but
-- LIKE 'pattern%' lookups (exact prefix search) benefit directly.
-- Also accelerates exact-match lookups (e.g. findByEmail used in auth flows).
IF NOT EXISTS (
    SELECT * FROM sys.indexes
    WHERE name = 'IX_Contacts_TenantId_Email'
      AND object_id = OBJECT_ID('dbo.contacts')
)
    CREATE INDEX IX_Contacts_TenantId_Email
        ON dbo.contacts(tenantId, email)
        WHERE email IS NOT NULL;
GO

-- Acelera: SELECT ... FROM contacts WHERE tenantId = @tenantId AND phone LIKE @pattern
-- Used by contactsService.fetchContacts() search on phone / whatsappPhone columns.
IF NOT EXISTS (
    SELECT * FROM sys.indexes
    WHERE name = 'IX_Contacts_TenantId_Phone'
      AND object_id = OBJECT_ID('dbo.contacts')
)
    CREATE INDEX IX_Contacts_TenantId_Phone
        ON dbo.contacts(tenantId, phone)
        WHERE phone IS NOT NULL;
GO

-- Acelera: SELECT ... FROM contacts WHERE tenantId = @tenantId AND whatsappPhone = @phone
-- Used by whatsappService / chatService to resolve a WhatsApp sender to a contact.
IF NOT EXISTS (
    SELECT * FROM sys.indexes
    WHERE name = 'IX_Contacts_TenantId_WhatsappPhone'
      AND object_id = OBJECT_ID('dbo.contacts')
)
    CREATE INDEX IX_Contacts_TenantId_WhatsappPhone
        ON dbo.contacts(tenantId, whatsappPhone)
        WHERE whatsappPhone IS NOT NULL;
GO

-- Acelera: SELECT ... FROM contacts WHERE tenantId = @tenantId AND telegramId = @id
-- Used by telegramService to resolve a Telegram sender to a contact.
IF NOT EXISTS (
    SELECT * FROM sys.indexes
    WHERE name = 'IX_Contacts_TenantId_TelegramId'
      AND object_id = OBJECT_ID('dbo.contacts')
)
    CREATE INDEX IX_Contacts_TenantId_TelegramId
        ON dbo.contacts(tenantId, telegramId)
        WHERE telegramId IS NOT NULL;
GO

-- =============================================================================
-- SECTION 4: pqr_tickets — additional filter columns
-- =============================================================================

-- Acelera: SELECT ... FROM pqr_tickets WHERE tenantId = @tenantId AND contactId = @contactId
-- Used by pqrService when listing tickets linked to a specific contact (CRM 360° view).
IF NOT EXISTS (
    SELECT * FROM sys.indexes
    WHERE name = 'IX_PqrTickets_TenantId_ContactId'
      AND object_id = OBJECT_ID('dbo.pqr_tickets')
)
    CREATE INDEX IX_PqrTickets_TenantId_ContactId
        ON dbo.pqr_tickets(tenantId, contactId)
        WHERE contactId IS NOT NULL;
GO

-- Acelera: SELECT ... FROM pqr_tickets WHERE tenantId = @tenantId AND assignedTo = @memberId
-- Used by agent-scoped ticket listings (e.g. "my tickets" inbox for PQR agents).
IF NOT EXISTS (
    SELECT * FROM sys.indexes
    WHERE name = 'IX_PqrTickets_TenantId_AssignedTo'
      AND object_id = OBJECT_ID('dbo.pqr_tickets')
)
    CREATE INDEX IX_PqrTickets_TenantId_AssignedTo
        ON dbo.pqr_tickets(tenantId, assignedTo)
        WHERE assignedTo IS NOT NULL;
GO

-- Acelera: SELECT ... FROM pqr_tickets WHERE radicado = @radicado
-- Used by pqrService.getTicketByRadicado() — public endpoint, no tenant scope.
-- radicado already has a UNIQUE constraint which creates an implicit unique index,
-- so this block is informational only. No new index is created here.
-- (Covered by: UNIQUE constraint on radicado column — see CREATE TABLE in initDb.js)

-- =============================================================================
-- SECTION 5: tenant_members — role-based queries
-- =============================================================================

-- Acelera: SELECT ... FROM tenant_members WHERE tenantId = @tenantId AND role = @role AND isActive = 1
-- Used by assignmentService.getEligibleAgentsFromDb() which filters by
-- tm.role IN ('agent', 'admin', 'owner'), and by tenantMembersService.fetchMembersFromDb().
-- IX_TenantMembers_User (userId, isActive) does not cover the tenantId+role path.
IF NOT EXISTS (
    SELECT * FROM sys.indexes
    WHERE name = 'IX_TenantMembers_TenantId_Role'
      AND object_id = OBJECT_ID('dbo.tenant_members')
)
    CREATE INDEX IX_TenantMembers_TenantId_Role
        ON dbo.tenant_members(tenantId, role, isActive);
GO

-- =============================================================================
-- SECTION 6: billing_events — eventType filter
-- =============================================================================

-- Acelera: SELECT ... FROM billing_events WHERE tenantId = @tenantId AND eventType = @type
-- Used by billingService aggregation queries that group by event type
-- (e.g. 'message_sent', 'ai_token', 'plan_upgrade').
-- IX_BillingEvents_Tenant_Date covers (tenantId, createdAt) but not eventType.
IF NOT EXISTS (
    SELECT * FROM sys.indexes
    WHERE name = 'IX_BillingEvents_TenantId_EventType'
      AND object_id = OBJECT_ID('dbo.billing_events')
)
    CREATE INDEX IX_BillingEvents_TenantId_EventType
        ON dbo.billing_events(tenantId, eventType, createdAt);
GO

-- =============================================================================
-- SECTION 7: contact_custom_field_definitions — tenant read path
-- =============================================================================

-- Acelera: SELECT ... FROM contact_custom_field_definitions WHERE tenantId = @tenantId AND isActive = 1
-- Used every time the CRM contact form is loaded to resolve field schema.
-- UQ_ContactCustomField_TenantKey covers (tenantId, fieldKey) as a unique index,
-- but does not filter by isActive — this index covers the active-only read path
-- and the displayOrder sort required by the UI.
IF NOT EXISTS (
    SELECT * FROM sys.indexes
    WHERE name = 'IX_ContactCustomFieldDefs_TenantId_Active'
      AND object_id = OBJECT_ID('dbo.contact_custom_field_definitions')
)
    CREATE INDEX IX_ContactCustomFieldDefs_TenantId_Active
        ON dbo.contact_custom_field_definitions(tenantId, isActive, displayOrder);
GO

-- =============================================================================
-- SECTION 8: conversation_comments — authorId filter
-- =============================================================================

-- Acelera: SELECT ... FROM conversation_comments WHERE tenantId = @tenantId AND authorId = @userId
-- Used by commentsService when listing all comments written by a specific agent.
-- IX_ConvComments_Conversation covers (tenantId, conversationId, createdAt) — does not
-- cover the authorId-only access pattern needed for per-agent activity feeds.
IF NOT EXISTS (
    SELECT * FROM sys.indexes
    WHERE name = 'IX_ConvComments_TenantId_AuthorId'
      AND object_id = OBJECT_ID('dbo.conversation_comments')
)
    CREATE INDEX IX_ConvComments_TenantId_AuthorId
        ON dbo.conversation_comments(tenantId, authorId, createdAt);
GO

-- =============================================================================
-- SECTION 9: workflows — triggerType filter
-- =============================================================================

-- Acelera: SELECT ... FROM workflows WHERE tenantId = @tenantId AND isActive = 1 AND triggerType = @type
-- Used by workflowsService when evaluating incoming messages: only active workflows
-- with a matching triggerType are evaluated.
-- IX_Workflows_Tenant covers (tenantId, isActive) but not triggerType, forcing
-- a scan of all active workflows to find those matching the trigger.
IF NOT EXISTS (
    SELECT * FROM sys.indexes
    WHERE name = 'IX_Workflows_TenantId_TriggerType'
      AND object_id = OBJECT_ID('dbo.workflows')
)
    CREATE INDEX IX_Workflows_TenantId_TriggerType
        ON dbo.workflows(tenantId, isActive, triggerType);
GO

-- =============================================================================
-- SECTION 10: push_subscriptions — userId lookup
-- =============================================================================

-- Acelera: SELECT ... FROM push_subscriptions WHERE userId = @userId
-- Used by pushNotificationService when delivering a notification to all
-- devices registered by a specific user. IX_PushSubscriptions_User covers
-- (tenantId, userId) — this index covers userId-only lookups (e.g. cleanup jobs).
-- NOTE: IX_PushSubscriptions_User already covers the compound (tenantId, userId) path,
-- so this index only adds value when the caller does not know the tenantId upfront.
-- Add only if userId-only queries appear in profiling; skip otherwise.
-- (Omitted — IX_PushSubscriptions_User is sufficient for current access patterns.)

-- =============================================================================
-- SECTION 11: campaign_recipients — contactId lookup
-- =============================================================================

-- Acelera: SELECT ... FROM campaign_recipients WHERE contactId = @contactId
-- Used to check if a contact is already included in a campaign before inserting.
-- IX_CampaignRecipients_Campaign covers (campaignId, status); does not cover
-- contactId-based deduplication checks.
IF NOT EXISTS (
    SELECT * FROM sys.indexes
    WHERE name = 'IX_CampaignRecipients_ContactId'
      AND object_id = OBJECT_ID('dbo.campaign_recipients')
)
    CREATE INDEX IX_CampaignRecipients_ContactId
        ON dbo.campaign_recipients(contactId);
GO

-- =============================================================================
-- SECTION 12: ai_interactions — conversationId + tenantId compound
-- =============================================================================

-- Acelera: SELECT ... FROM ai_interactions WHERE tenantId = @tenantId AND conversationId = @convId
-- IX_AiInteractions_Conversation covers (conversationId) alone; combined with
-- tenantId this compound index avoids the extra filter on tenantId after the seek.
IF NOT EXISTS (
    SELECT * FROM sys.indexes
    WHERE name = 'IX_AiInteractions_TenantId_ConversationId'
      AND object_id = OBJECT_ID('dbo.ai_interactions')
)
    CREATE INDEX IX_AiInteractions_TenantId_ConversationId
        ON dbo.ai_interactions(tenantId, conversationId, createdAt);
GO

-- =============================================================================
-- SECTION 13: knowledge_base — category filter
-- =============================================================================

-- Acelera: SELECT ... FROM knowledge_base WHERE tenantId = @tenantId AND category = @cat AND isActive = 1
-- Used by knowledgeBaseService when the agent filters articles by category.
-- IX_KnowledgeBase_Tenant covers (tenantId, isActive) but not the category column.
IF NOT EXISTS (
    SELECT * FROM sys.indexes
    WHERE name = 'IX_KnowledgeBase_TenantId_Category'
      AND object_id = OBJECT_ID('dbo.knowledge_base')
)
    CREATE INDEX IX_KnowledgeBase_TenantId_Category
        ON dbo.knowledge_base(tenantId, category, isActive)
        WHERE category IS NOT NULL;
GO

-- =============================================================================
-- SECTION 14: email_configs — isActive filter
-- =============================================================================

-- Acelera: SELECT ... FROM email_configs WHERE tenantId = @tenantId AND isActive = 1
-- Used by emailService on every outbound send to retrieve SMTP credentials.
-- IX_EmailConfigs_Tenant is already a UNIQUE index on tenantId, which covers the
-- lookup fully. No additional index needed.
-- (Covered by: UNIQUE INDEX IX_EmailConfigs_Tenant on tenantId — see initDb.js)

-- =============================================================================
-- SECTION 15: contact_pipeline — contactId lookup
-- =============================================================================

-- Acelera: SELECT ... FROM contact_pipeline WHERE tenantId = @tenantId AND contactId = @contactId
-- Used by pipelineService to get the current stage of a contact.
-- UQ_ContactPipeline_Contact already defines UNIQUE (tenantId, contactId) which
-- creates the implicit unique index covering this access pattern.
-- No additional index needed.
-- (Covered by: CONSTRAINT UQ_ContactPipeline_Contact UNIQUE (tenantId, contactId))

-- =============================================================================
-- NOTA DE PRODUCCION
-- =============================================================================
-- NOTA: En SQL Server Standard Edition, CREATE INDEX puede bloquear tabla.
-- Ejecutar en ventana de mantenimiento o usar ONLINE = ON si es Enterprise Edition.
-- Ejemplo para Enterprise: CREATE INDEX ... ON dbo.tabla(...) WITH (ONLINE = ON);
--
-- Antes de ejecutar en produccion verificar:
-- 1. Hacer backup completo de la base de datos.
-- 2. Ejecutar en horario de bajo trafico (madrugada).
-- 3. Monitorear fragmentacion con sys.dm_db_index_physical_stats despues de crear.
-- 4. Si un CREATE INDEX falla (e.g. por datos duplicados en un UNIQUE index),
--    el bloque GO aisla el error y los indices siguientes continuan ejecutandose.
