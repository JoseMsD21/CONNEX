-- Migration 001: Initial schema
-- Covers all tables created during Fase 1 and Fase 2.
-- This file is for documentation purposes only — the tables were originally
-- created by initDb.js using IF NOT EXISTS guards (idempotent DDL).
-- The migration runner records this migration as applied on first run so
-- future migrations can build on top of a known baseline.

-- Tables created in this migration (verified to exist via initDb.js):
--   tenants, users, agents, tenant_members,
--   conversations, messages,
--   whatsapp_channels (+ appSecret, lastMessageAt, lastError, tenantId columns),
--   telegram_channels (+ lastMessageAt, lastError, tenantId columns),
--   contacts (+ CRM columns + channel identity columns),
--   notification_prefs,
--   conversation_audit,
--   roles,
--   tenant_invitations,
--   api_tokens

-- No DDL to execute here — baseline is established by initDb.js.
-- The runner treats a migration file with only comments as a no-op.
SELECT 1 AS migration_baseline;
