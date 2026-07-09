// Test environment setup — imports jest-dom matchers for Vitest
import '@testing-library/jest-dom';

// framer-motion's whileInView uses IntersectionObserver internally
// (useInView), which jsdom does not implement. Landing.test.jsx mounts the
// full Landing tree (Stats/Features/Integrations included), so without this
// stub any whileInView usage throws "ReferenceError: IntersectionObserver is
// not defined". This is a no-op stub: elements just stay in their initial
// (pre-animation) state in tests, which is fine since we don't assert on the
// visual animation here, only that the DOM renders without crashing.
class IntersectionObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

global.IntersectionObserver = IntersectionObserverStub;
window.IntersectionObserver = IntersectionObserverStub;

// VISUAL-04 — Sidebar.jsx reads window.matchMedia to detect the desktop (md+)
// breakpoint so its framer-motion drawer animation doesn't fight the
// always-visible desktop rail. jsdom does not implement matchMedia, so without
// this stub any component using it throws "window.matchMedia is not a
// function". `matches: false` defaults tests to the mobile viewport, which is
// harmless here since no test asserts on the drawer's transform value.
if (!window.matchMedia) {
  window.matchMedia = (query) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  });
}
