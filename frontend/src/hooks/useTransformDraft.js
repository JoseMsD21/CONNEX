import { useCallback, useRef, useState } from 'react';
import aiSuggestionsService from '../services/aiSuggestionsService';

// Client-side throttle window (ms) — mirrors the backend's own throttle for
// POST /api/ai/transform-draft, preventing rapid click-spam on the toolbar
// buttons before the request even reaches the network.
const TRANSFORM_CLIENT_THROTTLE_MS = 1500;

const TRANSFORM_ERROR_MESSAGE = 'No se pudo generar la transformación, intenta de nuevo.';

// Manages calling the draft-transform endpoint (COMP-04): change tone,
// translate, fix grammar, simplify. Exposes loading/error state plus a
// throttled `applyTransform` that resolves to the transformed text, or
// `null` when nothing should be applied (empty result, throttled, or error).
export default function useTransformDraft() {
  const [transforming, setTransforming] = useState(false);
  const [transformError, setTransformError] = useState(null);
  const lastCallAtRef = useRef(0);

  const applyTransform = useCallback(async (text, transformType) => {
    const now = Date.now();
    const withinThrottleWindow = now - lastCallAtRef.current < TRANSFORM_CLIENT_THROTTLE_MS;
    if (transforming || withinThrottleWindow) return null;

    lastCallAtRef.current = now;
    setTransforming(true);
    setTransformError(null);
    try {
      const { transformedText, throttled } = await aiSuggestionsService.transformDraft(text, transformType);
      if (throttled) return null;
      if (!transformedText) {
        setTransformError(TRANSFORM_ERROR_MESSAGE);
        return null;
      }
      return transformedText;
    } catch {
      setTransformError(TRANSFORM_ERROR_MESSAGE);
      return null;
    } finally {
      setTransforming(false);
    }
  }, [transforming]);

  return { transforming, transformError, applyTransform };
}
