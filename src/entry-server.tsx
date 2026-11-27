import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router';
import { App } from './App';

// Placeholder so `vite build --ssr` has an entry. Loaders, head tags, status
// codes and initial data are wired in batch 6 (SSR core).
export function render(url: string): { html: string } {
  return {
    html: renderToString(
      <StaticRouter location={url}>
        <App />
      </StaticRouter>,
    ),
  };
}
