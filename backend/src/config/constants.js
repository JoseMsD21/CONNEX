/**
 * constants.js — Project-wide shared constants for CONNEX backend.
 *
 * All values that appear in multiple files are defined here once.
 * Import from this module instead of declaring local copies.
 *
 * WHY: DEFAULT_TENANT_ID was duplicated in ~20 files. A single definition
 * means a rename or value change in Fase 5 only requires touching one file.
 */

// Sentinel tenant used in single-tenant mode (Fases 1–4) and as the in-memory
// fallback when SQL Server is unavailable. Replaced by a real UUID once
// MULTI_TENANT_STRICT=true is activated in Fase 5 (MT-03).
const DEFAULT_TENANT_ID = 'default';

// AUDIT-MEDIO-12: RANGE_TO_DAYS and DEFAULT_RANGE_DAYS were duplicated in
// reportsService.js and analyticsService.js. Single definition here ensures
// any future range extension (e.g. 'quarter') only needs one change.
const RANGE_TO_DAYS = { day: 1, week: 7, month: 30, year: 365 };
const DEFAULT_RANGE_DAYS = 7;

module.exports = {
  DEFAULT_TENANT_ID,
  RANGE_TO_DAYS,
  DEFAULT_RANGE_DAYS,
};
