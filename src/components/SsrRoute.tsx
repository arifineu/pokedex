import { useContext, useEffect, useState } from 'react';
import { useLocation, useParams } from 'react-router';
import { useApi } from '../api/context';
import { InitialDataContext, RouteDataContext, routeKey, type LoadResult } from '../data/route-data';
import { useRouteLoader } from '../data/route-loader';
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
 *  - Client-side navigation: App usually only switches to this URL once its
 *    data is in the route loader, so it renders immediately. If loading is
 *    slow, App switches early and the skeleton shows until the shared load finishes.
 */
export function SsrRoute({ route }: { route: RouteDef }) {
  const api = useApi();
  const loader = useRouteLoader();
  const params = useParams();
  const location = useLocation(); // the *displayed* location (see App)
  const holder = useContext(InitialDataContext);
  const key = routeKey(location.pathname, location.search);

  // Peek during render (safe under StrictMode's double render); drop it after mount.
  const [loaded, setLoaded] = useState<Loaded | null>(() => (holder.current?.key === key ? holder.current : null));
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    holder.current = null;
  }, [holder]);

  // Same instance across e.g. /pokemon/pichu → /pokemon/pikachu: a result the
  // loader already has is used in this very render (no effect, no skeleton).
  const result = (loaded?.key === key ? loaded.result : null) ?? loader.peek(key) ?? null;
  const hasResult = result !== null;

  useEffect(() => {
    if (hasResult || !route.load) return; // already have data for this URL: no (double) fetch
    const load = route.load;
    let active = true;
    // Joins the load App may already have started for this URL.
    void loader
      .load(key, () => load({ params, search: new URLSearchParams(location.search), api }))
      .then((r) => {
        if (active) setLoaded({ key, result: r });
      });
    return () => {
      active = false;
    };
    // `params` and `location.search` are fully described by `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, hasResult, route, api, loader, attempt]);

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
  if (result.status === 'error') {
    const retry = () => {
      loader.invalidate(key);
      setLoaded(null);
      setAttempt((a) => a + 1);
    };
    return <ErrorPage message={result.message} onRetry={retry} />;
  }

  const Page = route.Component;
  return (
    <RouteDataContext.Provider value={{ data: result.data }}>
      <Page />
    </RouteDataContext.Provider>
  );
}
