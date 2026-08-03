import React from 'react';

// Diameter of the decorative pulsing glow placed behind the icon.
// Sized larger than the icon (52px) so the glow reads as a soft halo, not a hard edge.
const GLOW_SIZE_PX = 72;

/**
 * Reusable empty-state panel with optional primary and secondary CTAs.
 *
 * Props:
 *   icon         — Lucide component to render above the title
 *   title        — Main heading (required)
 *   subtitle     — Supporting text
 *   ctaLabel     — Primary button label
 *   onCTA        — Primary button handler
 *   secondaryLabel — Secondary button label
 *   onSecondary  — Secondary button handler
 */
export default function EmptyStateWithCTA({
  icon: Icon,
  title,
  subtitle,
  ctaLabel,
  onCTA,
  secondaryLabel,
  onSecondary,
}) {
  return (
    <div className="flex flex-col items-center justify-center h-full text-center px-8 py-16 gap-3">
      {Icon && (
        <div className="relative flex items-center justify-center mb-1">
          {/* Subtle pulsing halo behind the icon — purely decorative (aria-hidden),
              never intercepts clicks so it can't interfere with the CTA below. */}
          <span
            aria-hidden="true"
            className="absolute rounded-full bg-indigo-500/10 animate-pulse pointer-events-none"
            style={{ width: GLOW_SIZE_PX, height: GLOW_SIZE_PX }}
          />
          <Icon size={52} className="relative text-slate-600" strokeWidth={1.5} />
        </div>
      )}
      <h3 className="text-lg font-semibold text-white">{title}</h3>
      {subtitle && (
        <p className="text-sm text-slate-400 max-w-xs leading-relaxed">{subtitle}</p>
      )}
      <div className="flex flex-col gap-2 mt-2">
        {ctaLabel && onCTA && (
          <button
            onClick={onCTA}
            className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold rounded-lg transition"
          >
            {ctaLabel}
          </button>
        )}
        {secondaryLabel && onSecondary && (
          <button
            onClick={onSecondary}
            className="px-5 py-2 bg-slate-700 hover:bg-slate-600 text-slate-300 text-sm font-medium rounded-lg transition"
          >
            {secondaryLabel}
          </button>
        )}
      </div>
    </div>
  );
}
