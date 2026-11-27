import { useEffect, useRef, useState } from 'react';

/**
 * - idle: server render and the first client render (unknown, so SSR and hydration markup match)
 * - loading / loaded / error: decided after mount, then kept up to date by load/error events
 */
export type ImageStatus = 'idle' | 'loading' | 'loaded' | 'error';

/**
 * Track whether an <img> has finished loading, hydration-safely. An SSR image
 * can finish *before* React hydrates (its load event is then missed), so after
 * mount we read `img.complete` instead of waiting for an event that already fired.
 */
export function useImageStatus(src: string | undefined) {
  const ref = useRef<HTMLImageElement>(null);
  const [status, setStatus] = useState<ImageStatus>('idle');

  useEffect(() => {
    const img = ref.current;
    if (!img) return;
    // complete + naturalWidth 0 = finished but broken.
    if (img.complete) setStatus(img.naturalWidth > 0 ? 'loaded' : 'error');
    else setStatus('loading');
  }, [src]);

  return {
    ref,
    status,
    onLoad: () => setStatus('loaded'),
    onError: () => setStatus('error'),
  };
}
