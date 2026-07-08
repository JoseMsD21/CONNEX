import React from 'react';

// Avatar diameters (px) shared by every list-row skeleton in the app —
// matches the real avatar sizes rendered by Inbox.jsx (w-11 = 44px) and
// Contacts.jsx (w-12 = 48px).
export const SKELETON_AVATAR_SIZE_SM = 32;
export const SKELETON_AVATAR_SIZE_MD = 44;
export const SKELETON_AVATAR_SIZE_LG = 48;

const DEFAULT_LINE_WIDTHS = ['w-1/2', 'w-3/4'];

function SkeletonLine({ widthClass }) {
  return <div className={`h-3 bg-slate-700 rounded animate-pulse ${widthClass}`} />;
}

// Reusable placeholder for a "list row" shape: circular avatar on the left
// plus 2-3 text lines of varying width on the right. Used while a real list
// (conversations, contacts, etc.) is still loading — see Inbox.jsx and
// Contacts.jsx. `lineWidths` accepts any Tailwind width utility per line so
// each usage can mimic its real row's text proportions.
export default function SkeletonRow({ avatarSize = SKELETON_AVATAR_SIZE_MD, lineWidths = DEFAULT_LINE_WIDTHS }) {
  return (
    <div className="p-4 border-b border-slate-800 flex items-start gap-3">
      <div
        className="rounded-full bg-slate-700 animate-pulse shrink-0"
        style={{ width: avatarSize, height: avatarSize }}
      />
      <div className="flex-1 min-w-0 flex flex-col gap-2 pt-1">
        {lineWidths.map((widthClass, lineIndex) => (
          <SkeletonLine key={lineIndex} widthClass={widthClass} />
        ))}
      </div>
    </div>
  );
}
