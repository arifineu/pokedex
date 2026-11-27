import type { InitialData } from './route-data';

declare global {
  interface Window {
    __INITIAL_DATA__?: InitialData;
  }
}

/**
 * Read the SSR payload once, then delete the global. The App keeps it in an
 * InitialDataHolder: the first SSR route whose URL matches uses it while
 * hydrating and then clears it, so later navigations fetch via ApiClient.
 */
export function consumeInitialData(): InitialData | null {
  if (typeof window === 'undefined') return null;
  const data = window.__INITIAL_DATA__ ?? null;
  delete window.__INITIAL_DATA__;
  return data;
}
