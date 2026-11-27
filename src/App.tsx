import { Route, Routes } from 'react-router';
import { routes } from './routes';

/** Shared by entry-server (inside StaticRouter) and entry-client (inside BrowserRouter). */
export function App() {
  return (
    <Routes>
      {routes.map(({ path, Component }) => (
        <Route key={path} path={path} element={<Component />} />
      ))}
      <Route path="*" element={<Placeholder />} />
    </Routes>
  );
}

function Placeholder() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-16">
      <h1 className="text-3xl font-bold">Pokédex</h1>
      <p className="mt-2">Scaffold is running. Pages arrive in later batches.</p>
    </main>
  );
}
