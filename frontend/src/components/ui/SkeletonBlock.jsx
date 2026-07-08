import React from 'react';

const DEFAULT_ROUNDED_CLASS = 'rounded-lg';
const DEFAULT_SIZE_CLASS = 'h-24 w-full';

// Generic pulsing placeholder block used for cards, charts and bars while
// their real data is still loading. Height/width/shape are controlled via
// `className` (Tailwind) and an optional inline `style` (e.g. a bar chart
// skeleton with per-bar percentage heights, see Reports.jsx).
export default function SkeletonBlock({
  className = DEFAULT_SIZE_CLASS,
  rounded = DEFAULT_ROUNDED_CLASS,
  style,
}) {
  return <div className={`bg-slate-700 animate-pulse ${rounded} ${className}`} style={style} />;
}
