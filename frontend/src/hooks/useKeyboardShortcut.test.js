// Tests for useKeyboardShortcut.js (UX-APP-07).
// Covers the two behaviors that would silently break the whole feature if
// regressed: the "ignore typing" guard, and the Ctrl-or-Meta / Shift
// modifier semantics documented in the hook itself.
import React from 'react';
import { describe, test, expect, vi, afterEach } from 'vitest';
import { renderHook, cleanup } from '@testing-library/react';
import useKeyboardShortcut from './useKeyboardShortcut';

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
});

// Dispatches a bubbling keydown so it reaches the hook's document-level
// listener the same way a real key press would.
function pressKey(target, key, modifiers = {}) {
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    ctrlKey: !!modifiers.ctrl,
    metaKey: !!modifiers.meta,
    shiftKey: !!modifiers.shift,
  });
  target.dispatchEvent(event);
}

describe('useKeyboardShortcut', () => {
  test('fires the callback when the key matches with no modifiers required', () => {
    const callback = vi.fn();
    renderHook(() => useKeyboardShortcut({ key: 'j' }, callback));

    pressKey(document.body, 'j');

    expect(callback).toHaveBeenCalledTimes(1);
  });

  test('is case-insensitive on the key', () => {
    const callback = vi.fn();
    renderHook(() => useKeyboardShortcut({ key: 'j' }, callback));

    pressKey(document.body, 'J');

    expect(callback).toHaveBeenCalledTimes(1);
  });

  test('does not fire while focus is on an input by default', () => {
    const callback = vi.fn();
    renderHook(() => useKeyboardShortcut({ key: 'j' }, callback));
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();

    pressKey(input, 'j');

    expect(callback).not.toHaveBeenCalled();
  });

  test('does not fire while focus is on a textarea by default', () => {
    const callback = vi.fn();
    renderHook(() => useKeyboardShortcut({ key: 'j' }, callback));
    const textarea = document.createElement('textarea');
    document.body.appendChild(textarea);
    textarea.focus();

    pressKey(textarea, 'j');

    expect(callback).not.toHaveBeenCalled();
  });

  test('"?" does not fire while typing in an input (no interference with normal typing)', () => {
    const callback = vi.fn();
    renderHook(() => useKeyboardShortcut({ key: '?' }, callback));
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();

    // Typing "?" on a real keyboard sets shiftKey: true — assert the guard
    // still wins over allowInInputs being unset.
    pressKey(input, '?', { shift: true });

    expect(callback).not.toHaveBeenCalled();
  });

  test('"?" fires outside of inputs regardless of whether Shift produced the character', () => {
    const callback = vi.fn();
    renderHook(() => useKeyboardShortcut({ key: '?' }, callback));

    pressKey(document.body, '?', { shift: true });

    expect(callback).toHaveBeenCalledTimes(1);
  });

  test('allowInInputs lets the shortcut fire while a field has focus', () => {
    const callback = vi.fn();
    renderHook(() => useKeyboardShortcut({ key: 'Escape', allowInInputs: true }, callback));
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();

    pressKey(input, 'Escape');

    expect(callback).toHaveBeenCalledTimes(1);
  });

  test('ctrl + meta both true means "Ctrl or Cmd" (either satisfies the shortcut)', () => {
    const ctrlCallback = vi.fn();
    const metaCallback = vi.fn();
    renderHook(() => useKeyboardShortcut({ key: 'k', ctrl: true, meta: true }, ctrlCallback));

    pressKey(document.body, 'k', { ctrl: true });
    expect(ctrlCallback).toHaveBeenCalledTimes(1);

    renderHook(() => useKeyboardShortcut({ key: 'k', ctrl: true, meta: true }, metaCallback));
    pressKey(document.body, 'k', { meta: true });
    expect(metaCallback).toHaveBeenCalledTimes(1);
  });

  test('does not fire when an unrequested modifier (Ctrl) is held for a plain-key shortcut', () => {
    const callback = vi.fn();
    renderHook(() => useKeyboardShortcut({ key: 'j' }, callback));

    pressKey(document.body, 'j', { ctrl: true });

    expect(callback).not.toHaveBeenCalled();
  });

  test('always calls the latest callback closure without re-subscribing', () => {
    const firstCallback = vi.fn();
    const secondCallback = vi.fn();
    const { rerender } = renderHook(
      ({ callback }) => useKeyboardShortcut({ key: 'j' }, callback),
      { initialProps: { callback: firstCallback } }
    );

    rerender({ callback: secondCallback });
    pressKey(document.body, 'j');

    expect(firstCallback).not.toHaveBeenCalled();
    expect(secondCallback).toHaveBeenCalledTimes(1);
  });

  test('removes its listener on unmount', () => {
    const callback = vi.fn();
    const { unmount } = renderHook(() => useKeyboardShortcut({ key: 'j' }, callback));

    unmount();
    pressKey(document.body, 'j');

    expect(callback).not.toHaveBeenCalled();
  });
});
