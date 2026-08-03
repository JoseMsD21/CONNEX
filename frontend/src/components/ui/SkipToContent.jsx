import React from 'react';

// WCAG 2.4.1 "Bypass Blocks" — lets keyboard users jump straight past the
// sidebar/header to the main view instead of tabbing through every nav item
// on every page load. Stays visually hidden (`sr-only`) until it receives
// keyboard focus, at which point `focus:not-sr-only` reveals it at the very
// top-left of the viewport so sighted keyboard users can see where focus is.
// Targets `#main-content`, the id added to the authenticated layout's <main>
// in App.jsx (AuthenticatedLayout) — see docs/ACCESSIBILITY.md.
export default function SkipToContent() {
  return (
    <a
      href="#main-content"
      className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[9999] focus:px-4 focus:py-2 focus:bg-indigo-600 focus:text-white focus:rounded-lg focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-indigo-400"
    >
      Saltar al contenido principal
    </a>
  );
}
