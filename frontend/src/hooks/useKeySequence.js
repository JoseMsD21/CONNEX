// useKeySequence.js — UX-APP-07: two-key "leader" shortcut sequences.
//
// Modeled after Gmail/Linear's "g then x" navigation: pressing `leaderKey`
// arms a SEQUENCE_TIMEOUT_MS window during which the next keystroke is
// looked up in `handlers`. A single document listener serves every
// registered follow-up key, so five separate "G I" / "G C" / "G R" / "G S" /
// "G P" shortcuts cost one listener instead of five.
import { useEffect, useRef } from 'react';
import { isEventFromEditableElement } from './useKeyboardShortcut';

const SEQUENCE_TIMEOUT_MS = 500;

// Sequences never fire while the user is typing normal text, and never when
// a modifier is held — this avoids hijacking browser/OS shortcuts (e.g.
// Ctrl+G "find next") that happen to share the leader key.
function isSequenceKeyEvent(event) {
  if (isEventFromEditableElement(event.target)) return false;
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  return true;
}

/**
 * @param {string} leaderKey - the first key of the sequence, e.g. "g"
 * @param {Record<string, Function>} handlers - map of second-key (lowercase) to callback
 */
export function useKeySequence(leaderKey, handlers) {
  // Read via ref so the effect only re-subscribes when leaderKey changes,
  // never when the caller passes a fresh handlers object on every render.
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  const isLeaderPendingRef = useRef(false);
  const timeoutIdRef = useRef(null);

  useEffect(() => {
    const clearPendingLeader = () => {
      isLeaderPendingRef.current = false;
      if (timeoutIdRef.current) {
        clearTimeout(timeoutIdRef.current);
        timeoutIdRef.current = null;
      }
    };

    const handleFollowUpKey = (event, pressedKey) => {
      clearPendingLeader();
      const handler = handlersRef.current[pressedKey];
      if (!handler) return;
      event.preventDefault();
      handler(event);
    };

    const handleKeyDown = (event) => {
      if (!isSequenceKeyEvent(event)) return;
      const pressedKey = event.key.toLowerCase();

      if (isLeaderPendingRef.current) {
        handleFollowUpKey(event, pressedKey);
        return;
      }

      if (pressedKey === leaderKey) {
        isLeaderPendingRef.current = true;
        timeoutIdRef.current = setTimeout(clearPendingLeader, SEQUENCE_TIMEOUT_MS);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      clearPendingLeader();
    };
  }, [leaderKey]);
}

export default useKeySequence;
