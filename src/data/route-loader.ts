import { createContext, useCallback, useContext } from 'react';
import type { Location } from 'react-router';
import { ApiContext } from '../api/context';
import type { ApiClient } from '../api/types';
import { matchRoute } from '../routes';
import { routeKey, toFailure, type LoadResult } from './route-data';

/** Below this, client navigation keeps the current page; above it, the skeleton shows. */
export const SKELETON_DELAY_MS = 300;
/** Matches the detail/list API browser cache (max-age 60–300 s). */
const TTL_MS = 5 * 60_000;
/**
 * Failures are kept only briefly: long enough for the navigation that started
 * the load to show the error page (instead of silently refetching), short
 * enough that a later visit retries. "Try again" invalidates explicitly.
 */
const ERROR_TTL_MS = 5_000;
const MAX_ENTRIES = 20;

interface Entry {
  promise: Promise<LoadResult>;
  result?: LoadResult;
  at: number;
}

/**
 * Client-side cache of SSR-route loader results, keyed by routeKey. App starts
 * the load when the URL changes (to decide whether to keep the old page on
 * screen); SsrRoute reads the same entry, so each navigation fetches once.
 * Results never reject: failures become a LoadResult and are kept only for ERROR_TTL_MS.
 */
export interface RouteLoader {
  /** A finished result for this key, if cached and fresh. */
  peek(key: string): LoadResult | undefined;
  /** Shared, in-flight-deduplicated load. */
  load(key: string, run: () => Promise<unknown>): Promise<LoadResult>;
  invalidate(key: string): void;
}

export function createRouteLoader(now: () => number = Date.now): RouteLoader {
  const entries = new Map<string, Entry>();

  const fresh = (key: string) => {
    const entry = entries.get(key);
    const ttl = entry?.result?.status === 'error' ? ERROR_TTL_MS : TTL_MS;
    if (entry && now() - entry.at > ttl) {
      entries.delete(key);
      return undefined;
    }
    return entry;
  };

  return {
    peek: (key) => fresh(key)?.result,
    load(key, run) {
      const existing = fresh(key);
      if (existing) return existing.promise;
      const entry: Entry = { at: now(), promise: Promise.resolve() as unknown as Promise<LoadResult> };
      entry.promise = run().then(
        (data): LoadResult => ({ status: 'ok', data }),
        (err: unknown) => toFailure(err),
      );
      entry.promise.then((result) => {
        entry.result = result;
        if (result.status === 'error') entry.at = now(); // short error TTL counts from the failure
      });
      entries.set(key, entry);
      while (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value!);
      return entry.promise;
    },
    invalidate: (key) => void entries.delete(key),
  };
}

/** Start (or join) the load for an SSR route at `location`. null if there's nothing to wait for. */
export function loadForLocation(
  location: Pick<Location, 'pathname' | 'search'>,
  api: ApiClient,
  loader: RouteLoader,
): { key: string; promise: Promise<LoadResult> } | null {
  const match = matchRoute(location.pathname);
  const load = match?.route.load;
  if (!match || match.route.mode !== 'ssr' || !load) return null;
  const key = routeKey(location.pathname, location.search);
  if (loader.peek(key)) return null;
  const promise = loader.load(key, () =>
    load({ params: match.params, search: new URLSearchParams(location.search), api }),
  );
  return { key, promise };
}

export const RouteLoaderContext = createContext<RouteLoader | null>(null);

export function useRouteLoader(): RouteLoader {
  const loader = useContext(RouteLoaderContext);
  if (!loader) throw new Error('RouteLoaderContext is missing');
  return loader;
}

/**
 * Warm the route loader for a link target (e.g. on hover/focus), so the click
 * renders immediately. Same shared, deduplicated load the navigation would start.
 */
export function usePrefetch(): (to: string) => void {
  // Optional nicety: outside the App providers (e.g. isolated component tests) it's a no-op.
  const api = useContext(ApiContext);
  const loader = useContext(RouteLoaderContext);
  return useCallback(
    (to: string) => {
      if (!api || !loader) return;
      const url = new URL(to, 'http://localhost');
      loadForLocation({ pathname: url.pathname, search: url.search }, api, loader);
    },
    [api, loader],
  );
}
