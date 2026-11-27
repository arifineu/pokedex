import { useEffect, useRef, useState } from 'react';
import { Route, Routes, useLocation, type Location } from 'react-router';
import { ApiContext, useApi } from './api/context';
import type { ApiClient } from './api/types';
import { Layout } from './components/Layout';
import { SsrRoute } from './components/SsrRoute';
import { InitialDataContext, routeKey, type InitialDataHolder } from './data/route-data';
import {
  createRouteLoader,
  loadForLocation,
  RouteLoaderContext,
  SKELETON_DELAY_MS,
  useRouteLoader,
} from './data/route-loader';
import { NotFoundPage } from './pages/NotFoundPage';
import { matchRoute, routes } from './routes';

export interface AppProps {
  api: ApiClient;
  initialData: InitialDataHolder;
}

/** Shared by entry-server (inside StaticRouter) and entry-client (inside BrowserRouter). */
export function App({ api, initialData }: AppProps) {
  // One loader per app instance (per browser tab; per request on the server, where it's unused).
  const [loader] = useState(createRouteLoader);
  return (
    <ApiContext.Provider value={api}>
      <InitialDataContext.Provider value={initialData}>
        <RouteLoaderContext.Provider value={loader}>
          <AppRoutes />
        </RouteLoaderContext.Provider>
      </InitialDataContext.Provider>
    </ApiContext.Provider>
  );
}

/** Scroll identity: SSR pages differ by full URL (?page=), CSR pages by path (typing ?q= mustn't scroll). */
const scrollKey = (l: Location) =>
  matchRoute(l.pathname)?.route.mode === 'ssr' ? routeKey(l.pathname, l.search) : l.pathname;

/**
 * Renders the *displayed* location, which lags the URL while an SSR route's
 * data loads. A fast load swaps old page → new page directly; only a load
 * slower than SKELETON_DELAY_MS shows the route's skeleton. The first render
 * (SSR / hydration) always shows the URL's own location, so hydration is unchanged.
 */
function AppRoutes() {
  const location = useLocation();
  const api = useApi();
  const loader = useRouteLoader();
  const [displayed, setDisplayed] = useState(location);
  const pending = displayed.key !== location.key;

  useEffect(() => {
    if (displayed.key === location.key) return;
    const job = loadForLocation(location, api, loader);
    if (!job) {
      setDisplayed(location); // CSR route, unknown path, or data already cached: show now
      return;
    }
    let active = true;
    const showSkeleton = setTimeout(() => setDisplayed(location), SKELETON_DELAY_MS);
    void job.promise.then(() => {
      if (!active) return;
      clearTimeout(showSkeleton);
      setDisplayed(location);
    });
    return () => {
      active = false;
      clearTimeout(showSkeleton);
    };
  }, [location, displayed.key, api, loader]);

  // New page on screen → start at the top. Not on click, and not on the first render.
  const shownKey = scrollKey(displayed);
  const previousKey = useRef(shownKey);
  useEffect(() => {
    if (previousKey.current === shownKey) return;
    previousKey.current = shownKey;
    window.scrollTo(0, 0);
  }, [shownKey]);

  return (
    <Layout busy={pending}>
      <Routes location={displayed}>
        {routes.map((route) => (
          <Route
            key={route.path}
            path={route.path}
            element={route.mode === 'ssr' ? <SsrRoute route={route} /> : <route.Component />}
          />
        ))}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Layout>
  );
}
