import { useEffect, useRef } from 'react';

/**
 * Tracks whether the calling component is still mounted, exposed as a ref.
 *
 * Fetch effects (and the manual "reload after mutation" / "retry" callbacks
 * that reuse them) are async: by the time a request resolves, the component
 * may already be unmounted. A `cancelled` flag declared *inside* the async
 * callback itself cannot protect against this — the flag can only ever be
 * flipped to `true` by a value returned from that same callback, which is
 * only reachable after the callback has already finished running (and
 * already called setState). `isMountedRef` avoids that trap: it lives for
 * the whole component lifetime and is flipped synchronously by React's own
 * effect cleanup at the moment of unmount, so checking `isMountedRef.current`
 * right before each setState is always accurate, no matter when the async
 * work resolves or how many times the callback is re-invoked.
 */
export function useIsMountedRef() {
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  return isMountedRef;
}

export default useIsMountedRef;
