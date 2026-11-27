import compression from 'compression';
import express, { type ErrorRequestHandler, type Express } from 'express';
import { apiErrorHandler, apiNotFound } from './api/errors.js';
import { mountPages } from './render.js';

export interface AppOptions {
  /** Vite middleware mode (true) or prebuilt dist/ (false). */
  dev?: boolean;
  /** Mount the page renderer. `false` gives an API-only app (BFF tests). */
  ssr?: boolean;
  root?: string;
  hmr?: boolean;
}

export interface App {
  app: Express;
  close: () => Promise<void>;
}

export async function createApp(options: AppOptions = {}): Promise<App> {
  const { dev = process.env.NODE_ENV !== 'production', ssr = true, root = process.cwd(), hmr } = options;

  const app = express();
  app.disable('x-powered-by');

  // Text only: images are already compressed.
  app.use(
    compression({
      filter: (req, res) => {
        if (String(res.getHeader('Content-Type') ?? '').startsWith('image/')) return false;
        return compression.filter(req, res);
      },
    }),
  );

  // BFF. Endpoint routers are added in batches 3–5; anything unmatched under
  // /api gets the shared JSON error (never the HTML page).
  app.use('/api', apiNotFound, apiErrorHandler);

  let close = async () => {};
  if (ssr) close = await mountPages(app, { dev, root, ...(hmr !== undefined ? { hmr } : {}) });

  const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
    console.error(err);
    res.status(500).set('Cache-Control', 'no-store').type('text/plain').send('Internal Server Error');
  };
  app.use(errorHandler);

  return { app, close };
}
