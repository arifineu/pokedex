import type { ComponentType } from 'react';
import { matchPath, type Params } from 'react-router';
import type { ApiClient } from './api/types';
import { CardGridSkeleton, DetailSkeleton } from './components/Skeletons';
import type { HeadTags } from './lib/head';
import { DetailPage, detailHead, loadDetail } from './pages/DetailPage';
import { HomePage, homeHead, loadHome } from './pages/HomePage';
import { SearchPage } from './pages/SearchPage';
import { TeamPage } from './pages/TeamPage';

export type RenderMode = 'ssr' | 'csr';

export interface LoaderArgs {
  params: Params;
  search: URLSearchParams;
  api: ApiClient;
  signal?: AbortSignal;
}

export interface HeadArgs {
  /** Absolute origin, e.g. http://localhost:3000 (PUBLIC_URL). */
  publicUrl: string;
  pathname: string;
  search: URLSearchParams;
}

export interface RouteDef {
  path: string;
  mode: RenderMode;
  Component: ComponentType;
  /** SSR routes only: the data needed to render. Runs on the server for full page loads. */
  load?: (args: LoaderArgs) => Promise<unknown>;
  /** SSR routes only: <title> + meta (Open Graph) built from the loaded data. */
  head?: (data: unknown, args: HeadArgs) => HeadTags;
  /** SSR routes only: shown during client-side navigation (never on a full page load). */
  Skeleton?: ComponentType;
}

function ssr<T>(def: {
  path: string;
  Component: ComponentType;
  Skeleton: ComponentType;
  load: (args: LoaderArgs) => Promise<T>;
  head: (data: T, args: HeadArgs) => HeadTags;
}): RouteDef {
  return { ...def, mode: 'ssr', head: (data, args) => def.head(data as T, args) };
}

const csr = (path: string, Component: ComponentType): RouteDef => ({ path, mode: 'csr', Component });

/**
 * Single source of truth for paths and render modes. The server reads it
 * (entry-server: which mode, which loader); the client reads it (App: <Routes>).
 */
export const routes: RouteDef[] = [
  ssr({ path: '/', Component: HomePage, Skeleton: CardGridSkeleton, load: loadHome, head: homeHead }),
  ssr({ path: '/pokemon/:name', Component: DetailPage, Skeleton: DetailSkeleton, load: loadDetail, head: detailHead }),
  csr('/search', SearchPage),
  csr('/team', TeamPage),
];

export function matchRoute(pathname: string): { route: RouteDef; params: Params } | null {
  for (const route of routes) {
    const match = matchPath({ path: route.path, end: true }, pathname);
    if (match) return { route, params: match.params };
  }
  return null;
}
