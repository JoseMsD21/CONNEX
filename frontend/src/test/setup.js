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
