import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Sparkles, X } from 'lucide-react';

// Exported so LandingNav.jsx can offset its own `top` by this exact value
// instead of duplicating the number — regla DRY del proyecto.
export const ANNOUNCEMENT_BAR_HEIGHT_PX = 40;
// Exported so Landing.jsx's lazy useState initializer reads the same key
// this component writes on close, instead of duplicating the literal string.
export const ANNOUNCEMENT_BAR_STORAGE_KEY = 'connex_bar_closed';

const ANNOUNCEMENT_BAR_TRANSITION_DURATION_S = 0.3;
const ANNOUNCEMENT_BAR_EASE = [0.22, 1, 0.36, 1];
const ANNOUNCEMENT_BAR_ICON_SIZE = 14;
const ANNOUNCEMENT_BAR_CLOSE_ICON_SIZE = 16;

// Reuses scrollToFeaturesSection (passed down from Landing.jsx as onCtaClick)
// since there's no dedicated "/novedades" changelog route yet — same honesty
// precedent as HeroCtas.jsx's "Ver demo en vivo" button before VISUAL-06.
function AnnouncementBarCta({ onCtaClick }) {
  return (
    <button
      onClick={onCtaClick}
      className="flex items-center gap-2 text-xs sm:text-sm font-medium text-white hover:underline underline-offset-2 truncate max-w-[calc(100%-2.5rem)]"
    >
      <Sparkles size={ANNOUNCEMENT_BAR_ICON_SIZE} className="shrink-0 text-white" aria-hidden="true" />
      <span className="hidden sm:inline">CONNEX v2 ya disponible — Ver novedades</span>
      <span className="sm:hidden">CONNEX v2 ya disponible</span>
    </button>
  );
}

// Writes sessionStorage optimistically (no network call) before notifying
// the parent, so a refresh mid-close never brings the bar back.
function AnnouncementBarCloseButton({ onClose }) {
  const handleClose = () => {
    sessionStorage.setItem(ANNOUNCEMENT_BAR_STORAGE_KEY, 'true');
    onClose();
  };

  return (
    <button
      onClick={handleClose}
      aria-label="Cerrar anuncio"
      className="absolute right-0 sm:right-2 p-1.5 rounded-md text-white/80 hover:text-white hover:bg-white/10 transition-colors"
    >
      <X size={ANNOUNCEMENT_BAR_CLOSE_ICON_SIZE} />
    </button>
  );
}

// Fixed top banner announcing a product update. No dark: variants — a solid
// brand-color strip like CtaBanner.jsx, not a surface that follows theme.
// Dismissal persists for the current browser session via sessionStorage
// (see docs/UX_SPEC_VISUAL_06_LANDING_ADVANCED.md §1).
export default function AnnouncementBar({ isVisible, onCtaClick, onClose }) {
  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ y: -ANNOUNCEMENT_BAR_HEIGHT_PX, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -ANNOUNCEMENT_BAR_HEIGHT_PX, opacity: 0 }}
          transition={{ duration: ANNOUNCEMENT_BAR_TRANSITION_DURATION_S, ease: ANNOUNCEMENT_BAR_EASE }}
          className="fixed top-0 inset-x-0 z-[60] h-10 bg-indigo-600 flex items-center justify-center px-4 sm:px-6"
        >
          <div className="relative w-full max-w-7xl mx-auto flex items-center justify-center">
            <AnnouncementBarCta onCtaClick={onCtaClick} />
            <AnnouncementBarCloseButton onClose={onClose} />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
