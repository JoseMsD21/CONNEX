import React from 'react';

const SOCIAL_LABELS = ['LinkedIn', 'Twitter/X', 'Instagram'];

// Extracted from landing/LandingFooter.jsx (UX-APP-03) so ContactoPage can
// reuse the exact same "honest disabled link" pattern instead of duplicating
// the SOCIAL_LABELS array and the click-swallowing behavior in a second file.
// No real social URLs exist yet (see docs/PENDING.md) — rendering a fictional
// href would be worse than an honestly disabled one.
export function DisabledLink({ label }) {
  return (
    <a href="#" aria-disabled="true" onClick={(e) => e.preventDefault()} className="opacity-50 cursor-not-allowed pointer-events-none">
      {label}
    </a>
  );
}

export default function SocialLinks() {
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
