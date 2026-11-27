import type {
  BatchResponse,
  ErrorCode,
  PokemonDetail,
  PokemonListResponse,
  SearchResponse,
} from '../../shared/types';

export type * from '../../shared/types';

export interface RequestOptions {
  signal?: AbortSignal;
}

/**
 * One interface, two implementations:
 *  - browser: createHttpApiClient() → fetch('/api/...')
 *  - server (SSR): createInProcessApi() in server/ssr-api.ts, which calls the
 *    BFF services directly, so SSR never makes an HTTP call to itself.
 * Both return the same DTOs as the HTTP endpoints.
 */
export interface ApiClient {
  list(params: { limit: number; offset: number }, options?: RequestOptions): Promise<PokemonListResponse>;
  detail(idOrName: string, options?: RequestOptions): Promise<PokemonDetail>;
  batch(ids: number[], options?: RequestOptions): Promise<BatchResponse>;
  search(query: string, limit?: number, options?: RequestOptions): Promise<SearchResponse>;
}

/** What both implementations throw (the server's ApiError has the same fields). */
export interface ApiErrorLike {
  status: number;
  code: ErrorCode | 'NETWORK_ERROR';
  message: string;
}

export function isApiErrorLike(err: unknown): err is ApiErrorLike {
  return (
    typeof err === 'object' &&
    err !== null &&
    typeof (err as ApiErrorLike).status === 'number' &&
    typeof (err as ApiErrorLike).code === 'string'
  );
}

/** A lookup that should render the 404 page (unknown or malformed name). */
export function isNotFoundError(err: unknown): boolean {
  return isApiErrorLike(err) && (err.code === 'POKEMON_NOT_FOUND' || err.code === 'INVALID_PARAMETER');
}

export function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError';
}
