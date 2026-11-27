import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import express, { type Express, type RequestHandler } from 'express';
import type { ApiClient } from '../src/api/types.js';
import { fillTemplate, serialize } from './html.js';

type EntryServer = typeof import('../src/entry-server.js');

export const HTML_CACHE = {
  ok: 'public, s-maxage=300, stale-while-revalidate=600',
  notFound: 'public, max-age=0, s-maxage=60',
  error: 'no-store',
} as const;

export interface PagesOptions {
  dev: boolean;
  /** Project root (contains index.html and dist/). */
  root: string;
  /** In-process ApiClient: SSR loaders call the services directly. */
  api: ApiClient;
  /** Absolute origin for og:url, e.g. https://pokedex.example.com */
  publicUrl: string;
  /** Dev only: disable Vite's HMR websocket and file watcher (tests). */
  hmr?: boolean;
}

/**
 * Page renderer. SSR routes are rendered with their loader data; CSR routes get
 * the bare template shell. The SSR/CSR decision comes from src/routes.ts via
 * the server entry, never from here.
 */
export async function mountPages(app: Express, opts: PagesOptions): Promise<() => Promise<void>> {
  let getTemplate: (url: string) => Promise<string>;
  let getEntry: () => Promise<EntryServer>;
  let fixStack: (err: Error) => void = () => {};
  let close = async () => {};

  if (opts.dev) {
    // Dev: Vite in middleware mode. ssrLoadModule() transforms src/ on demand
    // (and invalidates on change), so every request renders the latest source.
    const { createServer } = await import('vite');
    const vite = await createServer({
      root: opts.root,
      appType: 'custom',
      server: { middlewareMode: true, ...(opts.hmr === false ? { hmr: false, watch: null } : {}) },
      logLevel: opts.hmr === false ? 'error' : 'info',
    });
    app.use(vite.middlewares);
    const templatePath = resolve(opts.root, 'index.html');
    // Re-read per request so edits to index.html apply without a restart;
    // transformIndexHtml injects the Vite client and React refresh preamble.
    getTemplate = async (url) => vite.transformIndexHtml(url, await readFile(templatePath, 'utf-8'));
    getEntry = () => vite.ssrLoadModule('/src/entry-server.tsx') as Promise<EntryServer>;
    fixStack = (err) => vite.ssrFixStacktrace(err);
    close = () => vite.close();
  } else {
    // Prod: template and SSR bundle produced by `vite build` and `vite build --ssr`.
    const template = await readFile(resolve(opts.root, 'dist/client/index.html'), 'utf-8');
    const entry = (await import(pathToFileURL(resolve(opts.root, 'dist/server/entry-server.js')).href)) as EntryServer;
    getTemplate = async () => template;
    getEntry = async () => entry;

    // Hashed assets only. dist/client/index.html is the SSR template and is never served as-is.
    app.use(
      '/assets',
      express.static(resolve(opts.root, 'dist/client/assets'), { immutable: true, maxAge: '1y', index: false }),
      (_req, res) => {
        res.status(404).set('Cache-Control', 'no-store').type('text/plain').send('Not found');
      },
    );
  }

  const handler: RequestHandler = async (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const url = req.originalUrl;
    try {
      const [template, entry] = await Promise.all([getTemplate(url), getEntry()]);
      res.type('text/html; charset=utf-8');

      if (entry.getRenderMode(url) === 'csr') {
        // CSR: one shell for every user. No render(), no services, no data.
        const html = fillTemplate(template, {
          head: entry.renderShellHead(),
          root: '<div id="root" data-render-mode="csr"></div>',
          data: '',
        });
        res.status(200).set('Cache-Control', HTML_CACHE.ok).send(html);
        return;
      }

      const result = await entry.render(url, { api: opts.api, publicUrl: opts.publicUrl });
      const html = fillTemplate(template, {
        head: result.head,
        root: `<div id="root" data-render-mode="ssr">${result.html}</div>`,
        data: `<script>window.__INITIAL_DATA__=${serialize(result.data)}</script>`,
      });
      const cacheControl =
        result.status === 200 ? HTML_CACHE.ok : result.status === 404 ? HTML_CACHE.notFound : HTML_CACHE.error;
      res.status(result.status).set('Cache-Control', cacheControl).send(html);
    } catch (err) {
      if (err instanceof Error) fixStack(err);
      next(err);
    }
  };
  app.use(handler);

  return close;
}
