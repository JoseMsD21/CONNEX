// useKeyboardShortcut.js — UX-APP-07: generic single-shortcut listener.
//
// Registers one `keydown` listener on `document` for the component's
// lifetime and invokes `callback` when the pressed key + modifiers match.
// Shared by every keyboard shortcut in the app (global navigation, Command
// Palette, Inbox send/deselect/navigate) so the "ignore typing" guard only
// has one implementation.
import { useEffect, useRef } from 'react';

const EDITABLE_TAG_NAMES = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

// Shortcuts must not steal keystrokes from a user typing normal text (a "?"
// or a "g" typed inside a message composer should never trigger a shortcut).
// Exported so useKeySequence.js reuses the exact same guard instead of
// re-implementing it.
export function isEventFromEditableElement(target) {
  if (!target) return false;
  if (target.isContentEditable) return true;
  return EDITABLE_TAG_NAMES.has(target.tagName);
}

// `ctrl` and `meta` both `true` means "Ctrl or Cmd" (the cross-platform
// convention for command-style shortcuts like Ctrl/Cmd+K) rather than
// requiring both keys held together — no real shortcut asks for that.
// Shift is only enforced when explicitly requested: symbol keys like "?"
// require Shift on most layouts just to produce that character, so treating
// `shift: false` (the default) as "Shift must be up" would make those
// shortcuts impossible to trigger.
function doesEventMatchModifiers(event, { ctrl, meta, shift }) {
  const wantsEitherCtrlOrMeta = ctrl && meta;
  const ctrlOrMetaMatches = wantsEitherCtrlOrMeta
    ? (event.ctrlKey || event.metaKey)
    : (event.ctrlKey === ctrl && event.metaKey === meta);
  const shiftMatches = shift ? event.shiftKey : true;
  return ctrlOrMetaMatches && shiftMatches;
}

/**
 * @param {object}   config
 * @param {string}   config.key            - value of KeyboardEvent.key to match (case-insensitive)
 * @param {boolean}  [config.ctrl=false]   - require Ctrl (or Cmd, see doc above, when combined with meta)
 * @param {boolean}  [config.meta=false]   - require Cmd (or Ctrl, see doc above, when combined with ctrl)
 * @param {boolean}  [config.shift=false]  - require Shift
 * @param {boolean}  [config.allowInInputs=false] - fire even while an input/textarea/contentEditable has focus.
 *   Only two shortcuts in this app need this: Ctrl+Enter (send message) and Escape (deselect conversation).
 * @param {Function} callback - invoked with the triggering KeyboardEvent
 */
export function useKeyboardShortcut({ key, ctrl = false, meta = false, shift = false, allowInInputs = false }, callback) {
  // Stored in a ref (reassigned every render, not just on mount) so the
  // effect below never has to re-subscribe when the caller's callback
  // closure changes, while always invoking the latest version of it.
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (!allowInInputs && isEventFromEditableElement(event.target)) return;
      if (event.key.toLowerCase() !== key.toLowerCase()) return;
      if (!doesEventMatchModifiers(event, { ctrl, meta, shift })) return;

      event.preventDefault();
      callbackRef.current(event);
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [key, ctrl, meta, shift, allowInInputs]);
}

export default useKeyboardShortcut;
