// Tests for useKeySequence.js (UX-APP-07).
// Covers the "G then X" leader-key navigation used for global shortcuts
// (G I, G C, G R, G S, G P), including the two failure modes called out in
// the ticket: firing while typing normal text, and firing after the
// 500ms window between the two keystrokes has elapsed.
import { describe, test, expect, vi, afterEach, beforeEach } from 'vitest';
import { renderHook, cleanup } from '@testing-library/react';
import useKeySequence from './useKeySequence';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
  vi.useRealTimers();
});

function pressKey(target, key, modifiers = {}) {
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    ctrlKey: !!modifiers.ctrl,
    metaKey: !!modifiers.meta,
    altKey: !!modifiers.alt,
  });
  target.dispatchEvent(event);
}

describe('useKeySequence', () => {
  test('"g" then "i" invokes the handler registered for "i"', () => {
    const goToInbox = vi.fn();
    renderHook(() => useKeySequence('g', { i: goToInbox }));

    pressKey(document.body, 'g');
    pressKey(document.body, 'i');

    expect(goToInbox).toHaveBeenCalledTimes(1);
  });

  test('the leader key alone does not invoke any handler', () => {
    const goToInbox = vi.fn();
    renderHook(() => useKeySequence('g', { i: goToInbox }));

    pressKey(document.body, 'g');

    expect(goToInbox).not.toHaveBeenCalled();
  });

  test('a second key with no registered handler is a no-op, not a throw', () => {
    const goToInbox = vi.fn();
    renderHook(() => useKeySequence('g', { i: goToInbox }));

    expect(() => {
      pressKey(document.body, 'g');
      pressKey(document.body, 'z');
    }).not.toThrow();
    expect(goToInbox).not.toHaveBeenCalled();
  });

  test('does not arm the sequence while focus is on an input (no interference with normal typing)', () => {
    const goToInbox = vi.fn();
    renderHook(() => useKeySequence('g', { i: goToInbox }));
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();

    // Typing "g" then "i" as normal text inside a field must never trigger
    // navigation — this is the exact scenario the ticket calls out.
    pressKey(input, 'g');
    pressKey(input, 'i');

    expect(goToInbox).not.toHaveBeenCalled();
  });

  test('expires the pending leader after the timeout window', () => {
    const goToInbox = vi.fn();
    renderHook(() => useKeySequence('g', { i: goToInbox }));

    pressKey(document.body, 'g');
    vi.advanceTimersByTime(501);
    pressKey(document.body, 'i');

    expect(goToInbox).not.toHaveBeenCalled();
  });

  test('fires when the second key arrives just under the timeout window', () => {
    const goToInbox = vi.fn();
    renderHook(() => useKeySequence('g', { i: goToInbox }));

    pressKey(document.body, 'g');
    vi.advanceTimersByTime(499);
    pressKey(document.body, 'i');

    expect(goToInbox).toHaveBeenCalledTimes(1);
  });

  test('does not arm the leader when a modifier key is held', () => {
    const goToInbox = vi.fn();
    renderHook(() => useKeySequence('g', { i: goToInbox }));

    pressKey(document.body, 'g', { ctrl: true });
    pressKey(document.body, 'i');

    expect(goToInbox).not.toHaveBeenCalled();
  });

  test('reads the latest handlers map without re-subscribing on every render', () => {
    const firstHandler = vi.fn();
    const secondHandler = vi.fn();
    const { rerender } = renderHook(
      ({ handlers }) => useKeySequence('g', handlers),
      { initialProps: { handlers: { i: firstHandler } } }
    );

    rerender({ handlers: { i: secondHandler } });
    pressKey(document.body, 'g');
    pressKey(document.body, 'i');

    expect(firstHandler).not.toHaveBeenCalled();
    expect(secondHandler).toHaveBeenCalledTimes(1);
  });

  test('removes its listener and pending timeout on unmount', () => {
    const goToInbox = vi.fn();
    const { unmount } = renderHook(() => useKeySequence('g', { i: goToInbox }));

    pressKey(document.body, 'g');
    unmount();
    vi.advanceTimersByTime(501);
    pressKey(document.body, 'i');

    expect(goToInbox).not.toHaveBeenCalled();
  });
});
