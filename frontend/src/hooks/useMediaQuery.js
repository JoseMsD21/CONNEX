import { useState, useEffect } from 'react';

// Generic viewport-breakpoint tracker, extracted from Sidebar.jsx (VISUAL-04)
// and TestimonialsSection.jsx (VISUAL-06), which had implemented the exact
// same matchMedia-listener shape independently with only the query string
// differing (md vs lg breakpoints) — DRY, see
// .claude/rules/reglas-calidad-codigo-connex.instructions.md.
//
// The MediaQueryList is created once (lazy initializer) and reused for both
// the initial value and the change listener, instead of calling
// window.matchMedia() a second time inside the effect.
export function useMediaQuery(query) {
  const [mediaQueryList] = useState(() => (typeof window !== 'undefined' ? window.matchMedia(query) : null));
  const [matches, setMatches] = useState(() => mediaQueryList?.matches ?? false);

  useEffect(() => {
    if (!mediaQueryList) return undefined;
    const handleChange = (event) => setMatches(event.matches);
    mediaQueryList.addEventListener('change', handleChange);
    return () => mediaQueryList.removeEventListener('change', handleChange);
  }, [mediaQueryList]);

  return matches;
}
