import { useContext, useEffect, useState } from 'react';
import { useLocation, useParams } from 'react-router';
import { useApi } from '../api/context';
import { isAbortError } from '../api/types';
import { InitialDataContext, RouteDataContext, routeKey, toFailure, type LoadResult } from '../data/route-data';
import { notFoundHead, pageTitle } from '../lib/head';
import { ErrorPage } from '../pages/ErrorPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import type { RouteDef } from '../routes';

interface Loaded {
  key: string;
  result: LoadResult;
}

/**
 * Wraps an SSR route's page (the useRouteData() provider).
 *  - Full page load / hydration: uses the server payload for this URL, so the
 *    first render matches the server HTML and nothing is refetched.
 *  - Client-side navigation: runs the route's load() via the browser ApiClient.
 */
export function SsrRoute({ route }: { route: RouteDef }) {
  const api = useApi();
  const params = useParams();
  const location = useLocation();
  const holder = useContext(InitialDataContext);
  const key = routeKey(location.pathname, location.search);

  // Peek during render (safe under StrictMode's double render); drop it after mount.
  const [loaded, setLoaded] = useState<Loaded | null>(() => (holder.current?.key === key ? holder.current : null));
  useEffect(() => {
    holder.current = null;
  }, [holder]);

  const result = loaded?.key === key ? loaded.result : null;
  const hasResult = result !== null;

  useEffect(() => {
    if (hasResult || !route.load) return; // already have data for this URL: no (double) fetch
    const controller = new AbortController();
    route.load({ params, search: new URLSearchParams(location.search), api, signal: controller.signal }).then(
      (data) => setLoaded({ key, result: { status: 'ok', data } }),
      (err: unknown) => {
        if (!isAbortError(err)) setLoaded({ key, result: toFailure(err) });
      },
    );
    return () => controller.abort();
    // `params` and `location.search` are fully described by `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, hasResult, route, api]);

  // Keep <title> in sync on client-side navigation (SSR wrote it for the first load).
  useEffect(() => {
    if (result?.status === 'ok' && route.head) {
      document.title = route.head(result.data, {
        publicUrl: window.location.origin,
        pathname: location.pathname,
        search: new URLSearchParams(location.search),
      }).title;
    } else if (result?.status === 'not-found') {
      document.title = notFoundHead().title;
    } else if (result?.status === 'error') {
      document.title = pageTitle('Error');
    }
  }, [result, route, location.pathname, location.search]);

  // Only reachable on client-side navigation: a full page load always has data.
  if (!result) {
    const Skeleton = route.Skeleton;
    return Skeleton ? (
      <Skeleton />
    ) : (
      <div aria-busy="true">
        <span className="sr-only">Loading…</span>
      </div>
    );
  }
  if (result.status === 'not-found') return <NotFoundPage />;
  if (result.status === 'error') return <ErrorPage message={result.message} onRetry={() => setLoaded(null)} />;

  const Page = route.Component;
  return (
    <RouteDataContext.Provider value={{ data: result.data }}>
      <Page />
    </RouteDataContext.Provider>
  );
}
