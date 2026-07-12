/**
 * textMatchHelper.js — Case-insensitive name matching against a closed list.
 *
 * WHY: aiActionExecutor (COMP-01) must resolve free-text `targetName` values
 * returned by the LLM decision engine against real pipeline stages and tags
 * without ever creating a new row. The match has to be case-insensitive
 * because the LLM may not reproduce the exact casing stored in the DB
 * (e.g. "ganado" vs "Ganado"). Both pipelineService (stages) and tagsService
 * (tags) needed this exact logic, so it lives here once instead of being
 * duplicated (DRY rule).
 */

/**
 * Finds the first item whose `name` field matches `targetName` case-insensitively.
 * Returns null when targetName is missing/blank, items is not an array, or no
 * item matches — callers treat null as "no-op, do not invent a new record".
 *
 * @param {Array<{name: string}>} items
 * @param {string|null|undefined} targetName
 * @returns {object|null}
 */
const findByNameCaseInsensitive = (items, targetName) => {
  if (!targetName || !Array.isArray(items)) return null;

  const normalizedTarget = targetName.trim().toLowerCase();
  if (!normalizedTarget) return null;

  return items.find((item) => item.name?.trim().toLowerCase() === normalizedTarget) || null;
};

module.exports = { findByNameCaseInsensitive };
