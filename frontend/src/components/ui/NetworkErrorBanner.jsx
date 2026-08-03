import React, { useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { WifiOff } from 'lucide-react';

// Must match the CustomEvent names dispatched by the axios interceptor in
// frontend/src/services/api.js — kept as string constants in both files
// since this project has no shared pub/sub module to import from.
const NETWORK_ERROR_EVENT = 'connex:network-error';
const NETWORK_RECOVERED_EVENT = 'connex:network-recovered';

const SLIDE_DISTANCE_PX = -48;
const TRANSITION_DURATION_S = 0.25;

/**
 * Sticky banner shown at the top of the viewport whenever api.js detects a
 * network-level failure (server unreachable, DNS failure, offline browser).
 * Listens to window CustomEvents instead of coupling api.js to React state —
 * this project has no global state manager, so events are the simplest link.
 */
export default function NetworkErrorBanner() {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const handleNetworkError = () => setIsVisible(true);
    const handleNetworkRecovered = () => setIsVisible(false);

    window.addEventListener(NETWORK_ERROR_EVENT, handleNetworkError);
    window.addEventListener(NETWORK_RECOVERED_EVENT, handleNetworkRecovered);
    return () => {
      window.removeEventListener(NETWORK_ERROR_EVENT, handleNetworkError);
      window.removeEventListener(NETWORK_RECOVERED_EVENT, handleNetworkRecovered);
    };
  }, []);

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ y: SLIDE_DISTANCE_PX, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: SLIDE_DISTANCE_PX, opacity: 0 }}
          transition={{ duration: TRANSITION_DURATION_S }}
          role="alert"
          className="fixed top-0 inset-x-0 z-[999] flex items-center justify-center gap-2 bg-red-600 text-white text-sm font-medium py-2 px-4"
        >
          <WifiOff size={16} aria-hidden="true" />
          Sin conexión con el servidor — reintentando...
        </motion.div>
      )}
    </AnimatePresence>
  );
}
