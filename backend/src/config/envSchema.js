// JSON Schema for @fastify/env — documents every environment variable read by
// backend/src at runtime (confirmed via `grep -rn "process.env." backend/src`).
//
// IMPORTANT: nothing here is in `required`. JWT_SECRET and ENCRYPTION_KEY already
// have their own fail-fast validation (validateStartupSecrets() in index.js and
// the lazy check in utils/cryptoUtils.js respectively) — duplicating that here
// would either contradict those checks or force every optional integration
// (WhatsApp, Stripe, Redis, etc.) to be required just to boot the dev server,
// which breaks the in-memory fallback pattern this project relies on.
//
// This schema is purely documentation + type coercion (e.g. PORT becomes a
// number instead of a string) — it does not gate startup.
const envSchema = {
  type: 'object',
  required: [],
  properties: {
    // ─── Server ──────────────────────────────────────────────────────────
    NODE_ENV: { type: 'string', default: 'development' },
    PORT: { type: 'number', default: 4000 },
    HOST: { type: 'string', default: '127.0.0.1' },

    // ─── CORS ────────────────────────────────────────────────────────────
    CORS_ORIGIN: { type: 'string' },

    // ─── Auth (documentative only — see validateStartupSecrets() in index.js) ──
    JWT_SECRET: { type: 'string' },

    // ─── BYOK encryption (documentative only — see utils/cryptoUtils.js) ───
    ENCRYPTION_KEY: { type: 'string' },

    // ─── SQL Server ──────────────────────────────────────────────────────
    MSSQL_SERVER: { type: 'string' },
    MSSQL_DATABASE: { type: 'string' },
    MSSQL_USER: { type: 'string' },
    MSSQL_PASSWORD: { type: 'string' },
    MSSQL_INSTANCE: { type: 'string' },
    MSSQL_PORT: { type: 'string' },
    MSSQL_POOL_MAX: { type: 'string' },
    MSSQL_TRUSTED_CONNECTION: { type: 'string' },

    // ─── WhatsApp Business Cloud API (Meta) ─────────────────────────────
    WHATSAPP_PHONE_NUMBER_ID: { type: 'string' },
    WHATSAPP_BUSINESS_ACCOUNT_ID: { type: 'string' },
    WHATSAPP_ACCESS_TOKEN: { type: 'string' },
    WHATSAPP_VERIFY_TOKEN: { type: 'string' },

    // ─── Facebook Messenger (Meta Graph API) ────────────────────────────
    FACEBOOK_PAGE_ID: { type: 'string' },
    FACEBOOK_ACCESS_TOKEN: { type: 'string' },
    FACEBOOK_VERIFY_TOKEN: { type: 'string' },
    FACEBOOK_APP_SECRET: { type: 'string' },

    // ─── Instagram DM (Meta Graph API vía Facebook Page vinculada) ──────
    INSTAGRAM_PAGE_ID: { type: 'string' },
    INSTAGRAM_ACCESS_TOKEN: { type: 'string' },
    INSTAGRAM_VERIFY_TOKEN: { type: 'string' },
    INSTAGRAM_APP_SECRET: { type: 'string' },

    // ─── Telegram Bot API ────────────────────────────────────────────────
    TELEGRAM_BOT_TOKEN: { type: 'string' },
    TELEGRAM_WEBHOOK_SECRET: { type: 'string' },

    // URL pública del backend (auto-registro de webhooks / links de Wompi)
    APP_URL: { type: 'string' },
    FRONTEND_URL: { type: 'string', default: 'http://localhost:3000' },

    // ─── Seed passwords (dev/staging only) ──────────────────────────────
    SEED_ADMIN_PASSWORD: { type: 'string' },
    SEED_SUBADMIN_PASSWORD: { type: 'string' },
    SEED_BACKUP_ADMIN_PASSWORD: { type: 'string' },
    SEED_TESTER1_PASSWORD: { type: 'string' },
    SEED_TESTER2_PASSWORD: { type: 'string' },
    SEED_DEMO_PASSWORD: { type: 'string' },
    SEED_TEST_USER_PASSWORD: { type: 'string' },

    // ─── Fase 3: IA y Automatización ─────────────────────────────────────
    ANTHROPIC_API_KEY: { type: 'string' },
    AI_DEFAULT_MODEL: { type: 'string', default: 'claude-sonnet-4-6' },
    AI_MAX_TOKENS_PER_REPLY: { type: 'string', default: '500' },
    REDIS_URL: { type: 'string' },

    // ─── Fase 5: Multi-tenant ────────────────────────────────────────────
    MULTI_TENANT_STRICT: { type: 'string', default: 'false' },

    // ─── Fase 5/6: Proveedores de IA adicionales ────────────────────────
    OPENAI_API_KEY: { type: 'string' },
    GROQ_API_KEY: { type: 'string' },
    CLOUDFLARE_ACCOUNT_ID: { type: 'string' },
    CLOUDFLARE_AI_TOKEN: { type: 'string' },
    GOOGLE_AI_KEY: { type: 'string' },

    // ─── Fase 6: Web Push Notifications (INFRA-NOTIF-01) ────────────────
    VAPID_PUBLIC_KEY: { type: 'string' },
    VAPID_PRIVATE_KEY: { type: 'string' },
    VAPID_EMAIL: { type: 'string', default: 'mailto:admin@example.com' },

    // ─── Fase 6: Alertas internas — Slack Webhooks (INFRA-NOTIF-02) ─────
    SLACK_WEBHOOK_URL: { type: 'string' },

    // ─── Fase 6: Error Tracking — GlitchTip (INFRA-MON-01) ──────────────
    GLITCHTIP_DSN: { type: 'string' },

    // ─── Fase 6: Logs Centralizados — Axiom (INFRA-MON-02) ──────────────
    AXIOM_TOKEN: { type: 'string' },
    AXIOM_DATASET: { type: 'string', default: 'connex-logs' },

    // ─── INFRA-SEARCH-01: Meilisearch — búsqueda full-text ──────────────
    MEILISEARCH_URL: { type: 'string' },
    MEILISEARCH_MASTER_KEY: { type: 'string' },
    GLOBAL_SEARCH_ENABLED: { type: 'string', default: 'false' },

    // ─── Phase 6D: Email channel (SMTP + IMAP) ──────────────────────────
    EMAIL_SMTP_HOST: { type: 'string' },
    EMAIL_SMTP_PORT: { type: 'string', default: '587' },
    EMAIL_SMTP_USER: { type: 'string' },
    EMAIL_SMTP_PASS: { type: 'string' },
    EMAIL_FROM_NAME: { type: 'string', default: 'CONNEX' },
    EMAIL_FROM_EMAIL: { type: 'string' },
    EMAIL_IMAP_HOST: { type: 'string' },
    EMAIL_IMAP_PORT: { type: 'string', default: '993' },

    // ─── Fase 6: Billing — Stripe (BILLING-PAGOS-01) ────────────────────
    STRIPE_SECRET_KEY: { type: 'string' },
    STRIPE_PUBLISHABLE_KEY: { type: 'string' },
    STRIPE_WEBHOOK_SECRET: { type: 'string' },
    STRIPE_PRICE_FREE: { type: 'string' },
    STRIPE_PRICE_PRO: { type: 'string' },
    STRIPE_PRICE_BUSINESS: { type: 'string' },
    STRIPE_PRICE_ENTERPRISE: { type: 'string' },

    // ─── Fase 6: Billing — Wompi (BILLING-PAGOS-02, pasarela colombiana) ──
    WOMPI_PUBLIC_KEY: { type: 'string' },
    WOMPI_PRIVATE_KEY: { type: 'string' },
    WOMPI_EVENTS_SECRET: { type: 'string' },
    WOMPI_ENV: { type: 'string' },

    // ─── Misc ────────────────────────────────────────────────────────────
    EXPORT_ROW_LIMIT: { type: 'string', default: '50000' },
  },
};

module.exports = { envSchema };
