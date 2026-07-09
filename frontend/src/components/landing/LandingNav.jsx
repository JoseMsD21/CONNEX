import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import ConnexLogo from '../ui/ConnexLogo';
import ThemeToggle from '../ui/ThemeToggle';
import { ANNOUNCEMENT_BAR_HEIGHT_PX } from './AnnouncementBar';

const NAV_LOGO_SIZE = 26;
const NAV_HEIGHT_CLASS = 'h-16';
const SCROLL_BORDER_THRESHOLD_PX = 8;

const NAV_LINKS = [
  { label: 'Características', to: '/caracteristicas' },
  { label: 'Precios', to: '/precios' },
];

// Tracks whether the page has scrolled past the threshold, so the nav only
// shows its bottom border once content starts passing underneath it.
function useScrolledPastThreshold(thresholdPx) {
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > thresholdPx);
    handleScroll();
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, [thresholdPx]);

  return isScrolled;
}

function DesktopNavLinks() {
  return (
    <div className="hidden md:flex items-center gap-6">
      {NAV_LINKS.map((link) => (
        <Link
          key={link.to}
          to={link.to}
          className="text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
        >
          {link.label}
        </Link>
      ))}
    </div>
  );
}

function MobileNavDrawer({ onLinkClick }) {
  return (
    <div
      id="landing-mobile-menu"
      className="md:hidden border-t border-slate-200 dark:border-slate-700 bg-white/98 dark:bg-slate-900/98 backdrop-blur-md px-4 py-3 flex flex-col gap-1"
    >
      {NAV_LINKS.map((link) => (
        <Link
          key={link.to}
          to={link.to}
          onClick={onLinkClick}
          className="px-3 py-3 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors text-sm font-medium"
        >
          {link.label}
        </Link>
      ))}
    </div>
  );
}

// Groups the "Iniciar Sesión" CTA with the mobile menu toggle, kept together
// since both live in the right-hand action cluster of the nav bar.
function NavActions({ onEnter, mobileMenuOpen, onToggleMobileMenu }) {
  return (
    <>
      <button
        onClick={onEnter}
        className="px-3 py-1.5 text-xs sm:px-4 sm:py-2 sm:text-sm md:px-6 md:py-2 md:text-base bg-indigo-600 hover:bg-indigo-500 rounded-lg text-white font-semibold transition-colors whitespace-nowrap"
      >
        Iniciar Sesión
      </button>
      <button
        onClick={onToggleMobileMenu}
        className="md:hidden p-2.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
        aria-expanded={mobileMenuOpen}
        aria-controls="landing-mobile-menu"
      >
        {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
      </button>
    </>
  );
}

// Sticky top navigation. Light-default (bg-white/95), migrates to
// dark:bg-slate-900/95 — border-bottom appears only after scrolling past
// SCROLL_BORDER_THRESHOLD_PX, per docs/UX_SPEC_VISUAL_IDENTITY.md §4.3.
//
// VISUAL-06: the nav is offset downward by ANNOUNCEMENT_BAR_HEIGHT_PX while
// AnnouncementBar is visible (announcementBarVisible prop), rather than the
// bar occupying document flow space. `top` is animated inline since its
// value depends on state and can't be expressed as a static Tailwind class
// (see docs/UX_SPEC_VISUAL_06_LANDING_ADVANCED.md §1). The transition list
// is written explicitly (instead of pairing `transition-colors` with a
// second `transition-[top]` class) because two utility classes both setting
// `transition-property` would silently conflict — only one survives in the
// generated stylesheet, order depending on Tailwind's internal plugin
// order, not on className string order.
export default function LandingNav({ onEnter, announcementBarVisible }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isScrolled = useScrolledPastThreshold(SCROLL_BORDER_THRESHOLD_PX);
  const closeMobileMenu = () => setMobileMenuOpen(false);
  const navTopPx = announcementBarVisible ? ANNOUNCEMENT_BAR_HEIGHT_PX : 0;

  return (
    <nav
      style={{ top: navTopPx }}
      className={`fixed w-full z-50 top-0 transition-[top,background-color,border-color] duration-300 ease-out bg-white/95 dark:bg-slate-900/95 backdrop-blur-md ${
        isScrolled ? 'border-b border-slate-200 dark:border-slate-700' : 'border-b border-transparent'
      }`}
    >
      <div className={`max-w-7xl mx-auto px-4 sm:px-6 ${NAV_HEIGHT_CLASS} flex items-center justify-between`}>
        <ConnexLogo variant="full" size={NAV_LOGO_SIZE} />
        <div className="flex items-center gap-3 sm:gap-6">
          <DesktopNavLinks />
          <ThemeToggle />
          <NavActions
            onEnter={onEnter}
            mobileMenuOpen={mobileMenuOpen}
            onToggleMobileMenu={() => setMobileMenuOpen((open) => !open)}
          />
        </div>
      </div>
      {mobileMenuOpen && <MobileNavDrawer onLinkClick={closeMobileMenu} />}
    </nav>
  );
}
