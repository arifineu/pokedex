import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import express, { type Express, type RequestHandler } from 'express';

export interface PagesOptions {
  dev: boolean;
  /** Project root (contains index.html and dist/). */
  root: string;
  /** Dev only: disable Vite's HMR websocket and file watcher (tests). */
  hmr?: boolean;
}

/**
 * Scaffold page handler: serves the template as a CSR shell for every path.
 * Batch 6 replaces this with SSR (ssrLoadModule in dev, dist/server in prod).
 */
export async function mountPages(app: Express, opts: PagesOptions): Promise<() => Promise<void>> {
  let getTemplate: (url: string) => Promise<string>;
  let close = async () => {};

  if (opts.dev) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      root: opts.root,
      appType: 'custom',
      server: { middlewareMode: true, ...(opts.hmr === false ? { hmr: false, watch: null } : {}) },
      logLevel: opts.hmr === false ? 'error' : 'info',
    });
    app.use(vite.middlewares);
    const templatePath = resolve(opts.root, 'index.html');
    getTemplate = async (url) => vite.transformIndexHtml(url, await readFile(templatePath, 'utf-8'));
    close = () => vite.close();
  } else {
    const template = await readFile(resolve(opts.root, 'dist/client/index.html'), 'utf-8');
    getTemplate = async () => template;
    // Hashed assets only. dist/client/index.html is the template and is never served as-is.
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
    try {
      const html = (await getTemplate(req.originalUrl))
        .replace('<!--app-head-->', () => '<title>Pokédex</title>')
        .replace('<!--app-root-->', () => '<div id="root" data-render-mode="csr"></div>')
        .replace('<!--app-data-->', () => '');
      res.status(200).type('text/html; charset=utf-8').send(html);
    } catch (err) {
      next(err);
    }
  };
  app.use(handler);

  return close;
}
