import { useEffect } from 'react';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

const getFocusableElements = (container) =>
  Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR));

// A dialog can be nested inside another dialog's DOM subtree (e.g. a
// ConfirmModal rendered by WorkflowBuilder to confirm discarding changes).
// Both traps listen on `document`, so `container.contains(activeElement)`
// alone would be true for every ancestor dialog at once and all of them
// would react to the same Escape/Tab press. Resolving to the nearest
// [role="dialog"] ancestor of the focused element picks only the innermost
// (actually active) dialog, letting outer traps stay dormant while a nested
// one is open.
const isContainerTheActiveDialog = (container) =>
  document.activeElement?.closest('[role="dialog"]') === container;

// Traps Tab/Shift+Tab focus inside containerRef while isOpen is true, moves
// focus to initialFocusRef (or the first focusable element) on open, calls
// onClose on Escape, and restores focus to the previously focused element on
// close.
export function useFocusTrap(containerRef, { isOpen, onClose, initialFocusRef }) {
  useEffect(() => {
    if (!isOpen || !containerRef.current) return undefined;

    const container = containerRef.current;
    const previouslyFocused = document.activeElement;

    const elementToFocus = initialFocusRef?.current || getFocusableElements(container)[0];
    elementToFocus?.focus();

    const handleKeyDown = (event) => {
      if (!isContainerTheActiveDialog(container)) return;

      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose?.();
        return;
      }

      if (event.key !== 'Tab') return;

      const focusable = getFocusableElements(container);
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (previouslyFocused instanceof HTMLElement) {
        previouslyFocused.focus();
      }
    };
  }, [isOpen, containerRef, onClose, initialFocusRef]);
}

export default useFocusTrap;
