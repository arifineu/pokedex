import { createContext, useContext } from 'react';
import { isApiErrorLike, isNotFoundError } from '../api/types';

export type LoadResult<T = unknown> =
  | { status: 'ok'; data: T }
  | { status: 'not-found' }
  | { status: 'error'; code: string; message: string };

/** What the server embeds as window.__INITIAL_DATA__. */
export interface InitialData {
  /** Normalised URL the data belongs to (see routeKey). */
  key: string;
  result: LoadResult;
}

/** Mutable box so the payload can be used once and then dropped. */
export interface InitialDataHolder {
  current: InitialData | null;
}

export const InitialDataContext = createContext<InitialDataHolder>({ current: null });

/** Same key on server and client: pathname + normalised query string. */
export function routeKey(pathname: string, search: string): string {
  const query = new URLSearchParams(search).toString();
  return query ? `${pathname}?${query}` : pathname;
}

export function toFailure(err: unknown): Exclude<LoadResult, { status: 'ok' }> {
  if (isNotFoundError(err)) return { status: 'not-found' };
  if (isApiErrorLike(err)) return { status: 'error', code: err.code, message: err.message };
  return { status: 'error', code: 'INTERNAL_ERROR', message: 'Something went wrong' };
}

/** The "DataProvider": holds the current SSR route's loaded data. */
export const RouteDataContext = createContext<{ data: unknown } | null>(null);

/** Data loaded by the current SSR route's `load()`, from the SSR payload or a client fetch. */
export function useRouteData<T>(): T {
  const ctx = useContext(RouteDataContext);
  if (!ctx) throw new Error('useRouteData() must be used inside an SSR route');
  return ctx.data as T;
}
