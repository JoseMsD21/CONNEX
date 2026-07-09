import React from 'react';
import { Link } from 'react-router-dom';
import { Star } from 'lucide-react';
import ConnexLogo from '../ui/ConnexLogo';

const FOOTER_LOGO_SIZE = 26;
const RATING_BADGE_ICON_SIZE = 14;

// AUDIT-MEDIO-03(b) carried over from the legacy footer — real company
// social URLs are not defined yet (see docs/PENDING.md § Cambios
// Temporales). Same for "Documentación", "Carreras" and "GDPR": no public
// page exists for them yet. All of these render disabled instead of a
// fictional href, using the same aria-disabled pattern the old footer used.
const PRODUCT_LINKS = [
  { label: 'Características', to: '/caracteristicas' },
  { label: 'Precios', to: '/precios' },
  { label: 'Seguridad', to: '/seguridad' },
  { label: 'Documentación', disabled: true },
];

const COMPANY_LINKS = [
  { label: 'Acerca de', to: '/acerca' },
  { label: 'Blog', to: '/blog' },
  { label: 'Contacto', to: '/contacto' },
  { label: 'Carreras', disabled: true },
];

const LEGAL_LINKS = [
  { label: 'Términos', to: '/terminos' },
  { label: 'Privacidad', to: '/privacidad' },
  { label: 'Seguridad', to: '/seguridad' },
  { label: 'GDPR', disabled: true },
];

const SOCIAL_LABELS = ['LinkedIn', 'Twitter/X', 'Instagram'];

// A single disabled link — no real destination exists yet, so clicks are
// swallowed instead of pointing at a fictional href.
function DisabledLink({ label }) {
  return (
    <a href="#" aria-disabled="true" onClick={(e) => e.preventDefault()} className="opacity-50 cursor-not-allowed pointer-events-none">
      {label}
    </a>
  );
}

function FooterLink({ label, to, disabled }) {
  if (disabled) return <DisabledLink label={label} />;
  return (
    <Link to={to} className="hover:text-slate-900 dark:hover:text-white transition-colors">
      {label}
    </Link>
  );
}

function FooterColumn({ title, links }) {
  return (
    <div>
      <h4 className="font-semibold text-slate-900 dark:text-white mb-4">{title}</h4>
      <ul className="space-y-2 text-sm text-slate-500 dark:text-slate-400">
        {links.map((link) => (
          <li key={link.label}>
            <FooterLink {...link} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function FooterBrandColumn() {
  return (
    <div>
      <ConnexLogo variant="full" size={FOOTER_LOGO_SIZE} />
      <p className="mt-4 text-sm text-slate-500 dark:text-slate-400 max-w-xs">
        Plataforma omnichannel con IA para equipos de atención al cliente.
      </p>
    </div>
  );
}

// Placeholder — reemplazar cuando haya reviews reales agregadas, ver
// docs/PENDING.md. No numeric rating shown: fabricating a number (e.g.
// "4.8/5") without real reviews behind it would violate the same honesty
// pattern already applied to ClientLogosBar.jsx and the disabled links
// above. A grayed-out star row would also read as "bad rating" or "broken
// widget" at a glance — worse for trust than showing nothing at all, hence
// this discrete text-only badge instead (see UX_SPEC_VISUAL_06 §5).
function RatingBadge() {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-slate-400 dark:text-slate-500">
      <Star size={RATING_BADGE_ICON_SIZE} className="opacity-40" aria-hidden="true" />
      Calificación de clientes — Próximamente
    </span>
  );
}

function SocialLinks() {
  return (
    <ul className="flex items-center gap-4 text-sm text-slate-500 dark:text-slate-400">
      {SOCIAL_LABELS.map((label) => (
        <li key={label}>
          <DisabledLink label={label} />
        </li>
      ))}
    </ul>
  );
}

export default function LandingFooter() {
  return (
    <footer className="border-t border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 py-12 px-4 sm:px-6">
      <div className="max-w-6xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-8">
        <FooterBrandColumn />
        <FooterColumn title="Producto" links={PRODUCT_LINKS} />
        <FooterColumn title="Empresa" links={COMPANY_LINKS} />
        <FooterColumn title="Legal" links={LEGAL_LINKS} />
      </div>
      <div className="max-w-6xl mx-auto mt-10 pt-8 border-t border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-4">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          © {new Date().getFullYear()} CONNEX · Hecho en Colombia 🇨🇴
        </p>
        <RatingBadge />
        <SocialLinks />
      </div>
    </footer>
  );
}
