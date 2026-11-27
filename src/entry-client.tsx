import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './App';
import { createHttpApiClient } from './api/client';
import { consumeInitialData } from './data/initial-data';

const root = document.getElementById('root')!;

const app = (
  <StrictMode>
    <BrowserRouter>
      <App api={createHttpApiClient()} initialData={{ current: consumeInitialData() }} />
    </BrowserRouter>
  </StrictMode>
);

// The server decides the mode (from src/routes.ts) and writes it on #root.
if (root.dataset.renderMode === 'ssr') {
  hydrateRoot(root, app);
} else {
  createRoot(root).render(app);
}
