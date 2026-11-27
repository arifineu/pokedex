import type { ComponentType } from 'react';

export type RenderMode = 'ssr' | 'csr';

/**
 * Single source of truth for paths and render modes, read by the server
 * (which mode, which loader) and the client (<Routes>).
 * `load` and `head` get their real signatures with the SSR core (batch 6).
 */
export interface RouteDef {
  path: string;
  mode: RenderMode;
  Component: ComponentType;
  load?: (...args: never[]) => Promise<unknown>;
  head?: (data: never) => unknown;
}

// Empty for now: pages are added in batches 8–10.
export const routes: RouteDef[] = [];
