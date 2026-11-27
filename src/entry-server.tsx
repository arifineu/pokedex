import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router';
import { App } from './App';
import type { ApiClient } from './api/types';
import { routeKey, toFailure, type InitialData, type LoadResult } from './data/route-data';
import { errorHead, headToHtml, notFoundHead, shellHead, type HeadTags } from './lib/head';
import { matchRoute, type RenderMode } from './routes';

export interface RenderContext {
  /** In-process ApiClient (calls the services directly, no HTTP to self). */
  api: ApiClient;
  /** Absolute origin for og:url. */
  publicUrl: string;
}

export interface RenderResult {
  status: number;
  html: string;
  /** Escaped <title> + <meta> tags for <!--app-head-->. */
  head: string;
  /** Embedded as window.__INITIAL_DATA__. */
  data: InitialData;
  mode: 'ssr';
}

const parseUrl = (url: string) => new URL(url, 'http://localhost');

/** From the route table. Unknown paths render the SSR 404 page. */
export function getRenderMode(url: string): RenderMode {
  return matchRoute(parseUrl(url).pathname)?.route.mode ?? 'ssr';
}

/** Generic head for the CSR shell. */
export function renderShellHead(): string {
  return headToHtml(shellHead());
}

/** 502/504 pass through; anything else unexpected is a 500. */
function failureStatus(err: unknown): number {
  const status = typeof err === 'object' && err !== null ? (err as { status?: unknown }).status : undefined;
  return typeof status === 'number' && status >= 500 ? status : 500;
}

export async function render(url: string, { api, publicUrl }: RenderContext): Promise<RenderResult> {
  const { pathname, search } = parseUrl(url);
  const match = matchRoute(pathname);

  let status = 200;
  let result: LoadResult;
  let head: HeadTags;

  if (!match?.route.load) {
    // No matching route (or a CSR route, which the server shouldn't render): SSR 404.
    status = 404;
    result = { status: 'not-found' };
    head = notFoundHead();
  } else {
    const load = match.route.load;
    try {
      const data = await load({ params: match.params, search: new URLSearchParams(search), api });
      result = { status: 'ok', data };
      head = match.route.head?.(data, { publicUrl, pathname, search: new URLSearchParams(search) }) ?? shellHead();
    } catch (err) {
      result = toFailure(err);
      if (result.status === 'not-found') {
        status = 404;
        head = notFoundHead();
      } else {
        status = failureStatus(err);
        head = errorHead();
      }
    }
  }

  // The same object is rendered here and embedded for hydration, so both sides agree.
  const data: InitialData = { key: routeKey(pathname, search), result };
  const html = renderToString(
    <StaticRouter location={url}>
      <App api={api} initialData={{ current: data }} />
    </StaticRouter>,
  );

  return { status, html, head: headToHtml(head), data, mode: 'ssr' };
}
