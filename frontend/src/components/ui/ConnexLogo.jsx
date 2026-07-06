import React from 'react';
import { motion } from 'framer-motion';

// Brand palette — exact hex values from docs/UX_SPEC_VISUAL_IDENTITY.md.
const HUB_COLOR = '#6366f1'; // indigo-500 — central hub node
const SECONDARY_COLOR = '#818cf8'; // indigo-400 — secondary nodes
const TERTIARY_COLOR = '#a5b4fc'; // indigo-300 — small tertiary node
const LINE_COLOR = '#4f46e5'; // indigo-600 — connection lines

const HOVER_SCALE = 1.15;
const HOVER_OPACITY = 0.85;
const SPRING_STIFFNESS = 300;
const WORDMARK_FONT_RATIO = 0.85; // wordmark font-size relative to symbol size

const NODE_HOVER_PROPS = {
  whileHover: { scale: HOVER_SCALE, opacity: HOVER_OPACITY },
  transition: { type: 'spring', stiffness: SPRING_STIFFNESS },
};

// Renders a single node circle. When `animated` is true it becomes a
// Framer Motion circle that pulses gently on hover; otherwise it stays a
// plain static SVG circle (no CSS @keyframes + attr(), unsupported widely).
function LogoNode({ cx, cy, r, fill, animated }) {
  if (!animated) {
    return <circle cx={cx} cy={cy} r={r} fill={fill} />;
  }
  return (
    <motion.circle
      cx={cx}
      cy={cy}
      r={r}
      fill={fill}
      style={{ transformOrigin: `${cx}px ${cy}px` }}
      {...NODE_HOVER_PROPS}
    />
  );
}

// Connected-nodes symbol: one central hub, two secondary nodes and one
// small tertiary node, joined by connection lines.
function NodesSymbol({ size, animated }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <line x1="20" y1="20" x2="9" y2="12" stroke={LINE_COLOR} strokeWidth="2" />
      <line x1="20" y1="20" x2="31" y2="12" stroke={LINE_COLOR} strokeWidth="2" />
      <line x1="20" y1="20" x2="20" y2="33" stroke={LINE_COLOR} strokeWidth="2" />
      <LogoNode cx={20} cy={20} r={7} fill={HUB_COLOR} animated={animated} />
      <LogoNode cx={9} cy={12} r={5} fill={SECONDARY_COLOR} animated={animated} />
      <LogoNode cx={31} cy={12} r={5} fill={SECONDARY_COLOR} animated={animated} />
      <LogoNode cx={20} cy={33} r={3.5} fill={TERTIARY_COLOR} animated={animated} />
    </svg>
  );
}

// "CONNEX" wordmark rendered as text with an indigo gradient fill.
function Wordmark({ fontSize }) {
  return (
    <span
      className="font-bold bg-gradient-to-r from-indigo-300 to-indigo-500 bg-clip-text text-transparent tracking-tight"
      style={{ fontSize }}
    >
      CONNEX
    </span>
  );
}

// Simplified 3-node mark inside a rounded indigo square — used for compact
// contexts such as the favicon reference or tiny UI slots.
function FaviconMark({ size, animated }) {
  const cornerRadius = size * 0.35; // scales proportionally, matches rounded-[14px] at 40px
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <rect width="40" height="40" rx={cornerRadius} fill={HUB_COLOR} />
      <line x1="20" y1="24" x2="13" y2="15" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="2" />
      <line x1="20" y1="24" x2="27" y2="15" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="2" />
      <LogoNode cx={20} cy={24} r={5} fill="#ffffff" animated={animated} />
      <LogoNode cx={13} cy={15} r={3.5} fill={TERTIARY_COLOR} animated={animated} />
      <LogoNode cx={27} cy={15} r={3.5} fill={TERTIARY_COLOR} animated={animated} />
    </svg>
  );
}

// CONNEX brand mark — connected-nodes symbol in the indigo palette.
// variant: 'full' (symbol + wordmark), 'symbol' (icon only), 'favicon'
// (simplified 3-node square, mirrors public/favicon.svg for in-app use).
export default function ConnexLogo({ variant = 'full', size = 32, animated = false, className = '' }) {
  if (variant === 'favicon') {
    return (
      <div className={className}>
        <FaviconMark size={size} animated={animated} />
      </div>
    );
  }

  if (variant === 'symbol') {
    return (
      <div className={className}>
        <NodesSymbol size={size} animated={animated} />
      </div>
    );
  }

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <NodesSymbol size={size} animated={animated} />
      <Wordmark fontSize={size * WORDMARK_FONT_RATIO} />
    </div>
  );
}
