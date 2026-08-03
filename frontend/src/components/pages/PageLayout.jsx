import React, { useEffect } from 'react';
import { motion } from 'framer-motion';
import PageLayoutNav from './PageLayoutNav';
import LandingFooter from '../landing/LandingFooter';

const PAGE_ENTRY_TRANSITION = { duration: 0.3, ease: [0.22, 1, 0.36, 1] };
const WIDE_CONTENT_MAX_WIDTH_CLASS = 'max-w-6xl';
const DEFAULT_CONTENT_MAX_WIDTH_CLASS = 'max-w-4xl';

// Shared shell for the 6 public destination pages (and, as a side effect,
// PrivacidadPage/TerminosPage). UX-APP-03 rewrite: shares nav/footer/theme/
// entry animation with Landing.jsx instead of the old dark-only standalone
// header — see docs/ux-specs/UX_SPEC_PUBLIC_PAGES.md §A.
//
// `title` is still accepted (every page still passes it) but no longer
// rendered inside the nav — PageLayoutNav's active link already communicates
// the current page, so a second "you are here" label would be redundant.
//
// `onBack` is still accepted because App.jsx supplies it to every public
// route today. It no longer drives the logo (now a real <Link to="/">,
// keyboard/middle-click/right-click accessible) — it's reserved for an
// eventual contextual back button inside a page's own content.
export default function PageLayout({ title, onBack, wide = false, children }) {
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const contentMaxWidthClass = wide ? WIDE_CONTENT_MAX_WIDTH_CLASS : DEFAULT_CONTENT_MAX_WIDTH_CLASS;

  return (
    <div className="min-h-screen bg-white dark:bg-slate-900">
      <PageLayoutNav />
      <motion.main
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={PAGE_ENTRY_TRANSITION}
        className={`pt-24 sm:pt-28 pb-12 sm:pb-16 md:pb-20 px-4 sm:px-6 ${contentMaxWidthClass} mx-auto`}
      >
        {children}
      </motion.main>
      <LandingFooter />
    </div>
  );
}
