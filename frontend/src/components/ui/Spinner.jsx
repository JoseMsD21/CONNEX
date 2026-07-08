import React from 'react';
import { motion } from 'framer-motion';

// Pixel footprint per `size` prop — keeps the three variants visually
// consistent with each other and with the rest of the design system.
const SPINNER_SIZE_PX = { sm: 16, md: 24, lg: 36 };
const DEFAULT_SPINNER_SIZE = 'md';

// --- dots variant --------------------------------------------------------
const DOT_SIZE_RATIO = 0.28; // dot diameter relative to the overall spinner size
const DOT_BOUNCE_HEIGHT_RATIO = 0.55; // vertical travel relative to the overall size
const DOT_STAGGER_DELAY_SECONDS = 0.15;
const DOT_BOUNCE_DURATION_SECONDS = 0.6;

// --- ring variant ----------------------------------------------------------
const RING_BORDER_WIDTH_PX = { sm: 2, md: 3, lg: 4 };
const RING_SPIN_DURATION_SECONDS = 0.8;

// --- pulse variant -----------------------------------------------------
const PULSE_DOT_SIZE_RATIO = 0.5;
const PULSE_SCALE_SEQUENCE = [1, 1.5, 1];
const PULSE_DURATION_SECONDS = 1.2;
const PULSE_GLOW_SPREAD_PX = 8;
const PULSE_GLOW_COLOR = 'rgba(99, 102, 241, 0.55)'; // indigo-500 glow

// Three bouncing dots with a staggered delay between each one.
function DotsSpinner({ sizePx }) {
  const dotSize = sizePx * DOT_SIZE_RATIO;
  const travelPx = sizePx * DOT_BOUNCE_HEIGHT_RATIO;

  return (
    <div className="flex items-end gap-1" style={{ height: sizePx }}>
      {[0, 1, 2].map((dotIndex) => (
        <motion.div
          key={dotIndex}
          className="bg-indigo-500 rounded-full"
          style={{ width: dotSize, height: dotSize }}
          animate={{ y: [0, -travelPx, 0] }}
          transition={{
            duration: DOT_BOUNCE_DURATION_SECONDS,
            repeat: Infinity,
            ease: 'easeInOut',
            delay: dotIndex * DOT_STAGGER_DELAY_SECONDS,
          }}
        />
      ))}
    </div>
  );
}

// A single ring that spins continuously (transparent top border creates
// the "gap" that reads as rotation).
function RingSpinner({ sizePx, borderWidthPx }) {
  return (
    <motion.div
      className="rounded-full border-indigo-500 border-t-transparent"
      style={{ width: sizePx, height: sizePx, borderWidth: borderWidthPx, borderStyle: 'solid' }}
      animate={{ rotate: 360 }}
      transition={{ duration: RING_SPIN_DURATION_SECONDS, repeat: Infinity, ease: 'linear' }}
    />
  );
}

// A single dot that scales up and down with an expanding glow, evoking a
// heartbeat / radar pulse.
function PulseSpinner({ sizePx }) {
  const dotSize = sizePx * PULSE_DOT_SIZE_RATIO;

  return (
    <div className="flex items-center justify-center" style={{ width: sizePx, height: sizePx }}>
      <motion.div
        className="bg-indigo-500 rounded-full"
        style={{ width: dotSize, height: dotSize }}
        animate={{
          scale: PULSE_SCALE_SEQUENCE,
          boxShadow: [
            `0 0 0px 0px ${PULSE_GLOW_COLOR}`,
            `0 0 0px ${PULSE_GLOW_SPREAD_PX}px ${PULSE_GLOW_COLOR}`,
            `0 0 0px 0px ${PULSE_GLOW_COLOR}`,
          ],
        }}
        transition={{ duration: PULSE_DURATION_SECONDS, repeat: Infinity, ease: 'easeInOut' }}
      />
    </div>
  );
}

// Expressive loading indicator used across the app wherever a plain
// "Cargando..." text or a bare Loader+animate-spin icon used to live.
// variant: 'dots' (default, for text-only loading states), 'ring' (for
// inline icon-style loading, replaces Loader+animate-spin), 'pulse' (single
// glowing dot, used for full-page transitions).
export default function Spinner({ size = DEFAULT_SPINNER_SIZE, variant = 'dots', className = '' }) {
  const sizePx = SPINNER_SIZE_PX[size] ?? SPINNER_SIZE_PX[DEFAULT_SPINNER_SIZE];
  const borderWidthPx = RING_BORDER_WIDTH_PX[size] ?? RING_BORDER_WIDTH_PX[DEFAULT_SPINNER_SIZE];

  return (
    <div
      className={`inline-flex items-center justify-center ${className}`}
      role="status"
      aria-label="Cargando"
    >
      {variant === 'ring' && <RingSpinner sizePx={sizePx} borderWidthPx={borderWidthPx} />}
      {variant === 'pulse' && <PulseSpinner sizePx={sizePx} />}
      {variant !== 'ring' && variant !== 'pulse' && <DotsSpinner sizePx={sizePx} />}
    </div>
  );
}
