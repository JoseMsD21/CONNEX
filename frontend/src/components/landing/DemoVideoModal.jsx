import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';

// Placeholder — reemplazar por el video real de demo (Loom o YouTube) antes
// de producción. Ver docs/PENDING.md § Cambios Temporales.
// EXAMPLE_VIDEO_ID never resolves to real content on purpose: an iframe
// pointing at a real third-party video (even a joke one) should never reach
// production by accident — a visibly broken embed is the intended signal
// that real content still needs to be wired in.
const DEMO_VIDEO_URL = 'https://www.youtube.com/embed/EXAMPLE_VIDEO_ID';

const MODAL_BACKDROP_DURATION_S = 0.2;
const MODAL_PANEL_DURATION_S = 0.25;
const MODAL_PANEL_EASE = [0.22, 1, 0.36, 1];
const MODAL_CLOSE_ICON_SIZE = 28;
const MODAL_PANEL_ENTRY_Y_PX = 8;
const MODAL_PANEL_ENTRY_SCALE = 0.95;

// Closes the modal on Escape while it's open. The embedded iframe can trap
// Tab-based focus, so a keyboard-only escape route is required — no other
// modal in the project has this yet; introduced here as an a11y precedent.
function useCloseOnEscape(isOpen, onClose) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);
}

function DemoVideoCloseButton({ onClose }) {
  return (
    <button
      onClick={onClose}
      aria-label="Cerrar video"
      className="absolute -top-10 right-0 md:-top-12 md:right-0 text-white/80 hover:text-white transition-colors"
    >
      <X size={MODAL_CLOSE_ICON_SIZE} />
    </button>
  );
}

// tabIndex={-1} keeps Tab from ever moving focus into the iframe. Keyboard
// events inside a cross-origin iframe (youtube.com) never bubble to this
// document, so Escape silently stops working once focus lands there — QA
// caught this in the VISUAL-06 pass. Blocking Tab-focus keeps keyboard users
// on the modal's own controls (close button), where Escape still works.
function DemoVideoIframe() {
  return (
    <div className="aspect-video w-full">
      <iframe
        className="w-full h-full"
        src={DEMO_VIDEO_URL}
        title="Demo de CONNEX"
        frameBorder="0"
        tabIndex={-1}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
      />
    </div>
  );
}

// Panel: fixed dark chrome regardless of theme, same exception CtaBanner.jsx
// already uses — a video player reads better in dark chrome universally.
// stopPropagation keeps clicks inside the panel from bubbling to the
// backdrop's onClose handler.
function DemoVideoPanel({ onClose }) {
  return (
    <div className="relative w-full max-w-3xl" onClick={(event) => event.stopPropagation()}>
      <DemoVideoCloseButton onClose={onClose} />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="Demo de CONNEX"
        initial={{ opacity: 0, scale: MODAL_PANEL_ENTRY_SCALE, y: MODAL_PANEL_ENTRY_Y_PX }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: MODAL_PANEL_ENTRY_SCALE, y: MODAL_PANEL_ENTRY_Y_PX }}
        transition={{ duration: MODAL_PANEL_DURATION_S, ease: MODAL_PANEL_EASE }}
        className="bg-slate-900 rounded-xl overflow-hidden shadow-2xl"
      >
        <DemoVideoIframe />
      </motion.div>
    </div>
  );
}

// Recorded-demo modal opened by HeroCtas.jsx's "Ver demo en vivo" button.
// Closes via backdrop click, the X button, or Escape — all three call the
// same onClose prop (Landing.jsx's setIsDemoVideoOpen(false)).
export default function DemoVideoModal({ isOpen, onClose }) {
  useCloseOnEscape(isOpen, onClose);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: MODAL_BACKDROP_DURATION_S }}
          onClick={onClose}
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm"
        >
          <DemoVideoPanel onClose={onClose} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
