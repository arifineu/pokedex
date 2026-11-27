import { Route, Routes } from 'react-router';
import { ApiContext } from './api/context';
import type { ApiClient } from './api/types';
import { Layout } from './components/Layout';
import { SsrRoute } from './components/SsrRoute';
import { InitialDataContext, type InitialDataHolder } from './data/route-data';
import { NotFoundPage } from './pages/NotFoundPage';
import { routes } from './routes';

export interface AppProps {
  api: ApiClient;
  initialData: InitialDataHolder;
}

/** Shared by entry-server (inside StaticRouter) and entry-client (inside BrowserRouter). */
export function App({ api, initialData }: AppProps) {
  return (
    <ApiContext.Provider value={api}>
      <InitialDataContext.Provider value={initialData}>
        <Layout>
          <Routes>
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
      </InitialDataContext.Provider>
    </ApiContext.Provider>
  );
}
