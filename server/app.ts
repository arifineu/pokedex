import compression from 'compression';
import express, { type ErrorRequestHandler, type Express } from 'express';
import { apiErrorHandler, apiNotFound } from './api/errors.js';
import { createApiRouter } from './api/router.js';
import { mountPages } from './render.js';
import { createImageService } from './services/images.js';
import { createPokemonService } from './services/pokemon.js';
import { createUpstream } from './services/upstream.js';
import { createInProcessApi } from './ssr-api.js';

export interface AppOptions {
  /** Vite middleware mode (true) or prebuilt dist/ (false). */
  dev?: boolean;
  /** Mount the page renderer. `false` gives an API-only app (BFF tests). */
  ssr?: boolean;
  root?: string;
  /** Absolute origin for og:url (env PUBLIC_URL). */
  publicUrl?: string;
  /** PokéAPI base URL (env POKEAPI_BASE). */
  pokeApiBase?: string;
  /** Upstream timeout; injectable so tests can exercise the 504 path quickly. */
  upstreamTimeoutMs?: number;
  hmr?: boolean;
}

export interface App {
  app: Express;
  close: () => Promise<void>;
}

export async function createApp(options: AppOptions = {}): Promise<App> {
  const {
    dev = process.env.NODE_ENV !== 'production',
    ssr = true,
    root = process.cwd(),
    publicUrl = process.env.PUBLIC_URL ?? 'http://localhost:3000',
    pokeApiBase = process.env.POKEAPI_BASE ?? 'https://pokeapi.co/api/v2',
    upstreamTimeoutMs = 5000,
    hmr,
  } = options;

  // Fresh services (and caches) per app instance, so tests are isolated.
  const upstream = createUpstream({ baseUrl: pokeApiBase, timeoutMs: upstreamTimeoutMs });
  const pokemon = createPokemonService(upstream);
  const images = createImageService(upstream);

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

  // BFF. Anything unmatched under /api gets the shared JSON error (never the HTML page).
  app.use('/api', createApiRouter({ pokemon, images }), apiNotFound, apiErrorHandler);

  let close = async () => {};
  if (ssr) {
    close = await mountPages(app, {
      dev,
      root,
      api: createInProcessApi(pokemon),
      publicUrl: publicUrl.replace(/\/+$/, ''),
      ...(hmr !== undefined ? { hmr } : {}),
    });
  }

  const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
    console.error(err);
    res.status(500).set('Cache-Control', 'no-store').type('text/plain').send('Internal Server Error');
  };
  app.use(errorHandler);

  return { app, close };
}
