// recentViews.js — localStorage-backed history of the last dashboard views
// the user visited. Powers the "Recientes" group in the Command Palette
// (UX-APP-02). Kept separate from any single component per the project's
// DRY rule, since both Dashboard.jsx (writer) and CommandPalette.jsx
// (reader) need the exact same read/parse/cap logic.
const RECENT_VIEWS_STORAGE_KEY = 'connex_recent_views';
const MAX_RECENT_VIEWS = 5;

// Reads the raw list from localStorage. Any corruption (manual edits,
// storage quota errors, private-browsing restrictions) degrades to an empty
// list instead of throwing, consistent with the rest of the frontend's
// localStorage usage (see SettingsContext.jsx's loadFromStorage).
function readStoredViews() {
  try {
    const raw = localStorage.getItem(RECENT_VIEWS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

// Returns the persisted recent views, most recently visited first.
export function getRecentViews() {
  return readStoredViews();
}

// Records a view as just visited: moves it to the front if already present
// (no duplicates) and caps the list at MAX_RECENT_VIEWS. Called by
// Dashboard.jsx every time `currentView` changes — never by the palette
// itself, so opening it never mutates the history it is about to display.
export function recordRecentView(viewId) {
  const withoutDuplicate = readStoredViews().filter((entry) => entry.id !== viewId);
  const updated = [{ id: viewId, timestamp: Date.now() }, ...withoutDuplicate].slice(0, MAX_RECENT_VIEWS);
  try {
    localStorage.setItem(RECENT_VIEWS_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Storage unavailable — recent views simply won't persist this session
  }
  return updated;
}
