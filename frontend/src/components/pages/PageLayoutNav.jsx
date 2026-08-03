import React, { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import ConnexLogo from '../ui/ConnexLogo';
import ThemeToggle from '../ui/ThemeToggle';

const NAV_LOGO_SIZE = 26;

// Deliberately NOT reusing LandingNav.jsx — see docs/ux-specs/UX_SPEC_PUBLIC_PAGES.md
// §0: the Landing needs only 2 scroll-anchor links, public pages need all 6
// real route destinations. Same visual language, distinct navigation semantics.
const NAV_LINKS = [
  { label: 'Características', to: '/caracteristicas' },
  { label: 'Precios', to: '/precios' },
  { label: 'Blog', to: '/blog' },
  { label: 'Seguridad', to: '/seguridad' },
  { label: 'Acerca de', to: '/acerca' },
  { label: 'Contacto', to: '/contacto' },
];

// NavLink already sets aria-current="page" automatically when isActive is true.
function navLinkClassName({ isActive }) {
  return isActive
    ? 'text-sm text-indigo-600 dark:text-indigo-400 font-semibold'
    : 'text-sm text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors';
}

function mobileNavLinkClassName({ isActive }) {
  const base = 'px-3 py-3 rounded-lg text-sm font-medium transition-colors';
  return isActive
    ? `${base} bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400`
    : `${base} text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white`;
}

function DesktopNavLinks() {
  return (
    <div className="hidden lg:flex items-center gap-6">
      {NAV_LINKS.map((link) => (
        <NavLink key={link.to} to={link.to} className={navLinkClassName}>
          {link.label}
        </NavLink>
      ))}
    </div>
  );
}

function MobileNavDrawer({ onLinkClick }) {
  return (
    <div
      id="page-mobile-menu"
      className="lg:hidden border-t border-slate-200 dark:border-slate-700 bg-white/98 dark:bg-slate-900/98 backdrop-blur-md px-4 py-3 flex flex-col gap-1"
    >
      {NAV_LINKS.map((link) => (
        <NavLink key={link.to} to={link.to} onClick={onLinkClick} className={mobileNavLinkClassName}>
          {link.label}
        </NavLink>
      ))}
    </div>
  );
}

// Groups the "Iniciar Sesión" link with the mobile menu toggle, kept together
// since both live in the right-hand action cluster of the nav bar.
function NavActions({ mobileMenuOpen, onToggleMobileMenu }) {
  return (
    <>
      <Link
        to="/login"
        className="px-3 py-1.5 text-xs sm:px-4 sm:py-2 sm:text-sm lg:px-6 lg:py-2 lg:text-base bg-indigo-600 hover:bg-indigo-500 rounded-lg text-white font-semibold transition-colors whitespace-nowrap"
      >
        Iniciar Sesión
      </Link>
      <button
        onClick={onToggleMobileMenu}
        className="lg:hidden p-2.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
        aria-expanded={mobileMenuOpen}
        aria-controls="page-mobile-menu"
      >
        {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
      </button>
    </>
  );
}

// Sticky top navigation shared by the 6 public destination pages (and, as a
// side effect, PrivacidadPage/TerminosPage since they use the same PageLayout).
// Unlike LandingNav, the bottom border is permanent (not scroll-conditional):
// these pages have no full-bleed hero below the nav, so content needs the
// separation from the very first pixel — see UX_SPEC_PUBLIC_PAGES.md §A.
export default function PageLayoutNav() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const closeMobileMenu = () => setMobileMenuOpen(false);

  return (
    <nav className="fixed w-full z-50 top-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-700">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        <Link to="/" aria-label="CONNEX — Ir al inicio">
          <ConnexLogo variant="full" size={NAV_LOGO_SIZE} />
        </Link>
        <div className="flex items-center gap-3 sm:gap-6">
          <DesktopNavLinks />
          <ThemeToggle />
          <NavActions
            mobileMenuOpen={mobileMenuOpen}
            onToggleMobileMenu={() => setMobileMenuOpen((open) => !open)}
          />
        </div>
      </div>
      {mobileMenuOpen && <MobileNavDrawer onLinkClick={closeMobileMenu} />}
    </nav>
  );
}
