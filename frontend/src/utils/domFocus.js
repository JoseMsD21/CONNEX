// domFocus.js — UX-APP-07: shared DOM-focus helpers for keyboard shortcuts.
//
// Global/document-level shortcut listeners (useKeyboardShortcut, useKeySequence)
// stay mounted for as long as their owning component is, so they would
// otherwise still fire underneath a modal dialog (ConfirmModal,
// ShortcutsHelpModal, CommandPalette, etc.) that has trapped focus on top of
// them. Both callers that register shortcuts alongside a dialog-bearing
// ancestor (App.jsx, Inbox.jsx) need the exact same check, so it lives here
// instead of being duplicated.

// Mirrors the [role="dialog"] convention every modal in this app follows
// (see useFocusTrap.js's isContainerTheActiveDialog).
export function isFocusInsideDialog() {
  return !!document.activeElement?.closest('[role="dialog"]');
}

export default isFocusInsideDialog;
