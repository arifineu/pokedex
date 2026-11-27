import type { ApiClient, ApiErrorLike, ErrorBody, RequestOptions } from './types';

export class ApiRequestError extends Error implements ApiErrorLike {
  readonly status: number;
  readonly code: ApiErrorLike['code'];

  constructor(status: number, code: ApiErrorLike['code'], message: string) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
  }
}

/** Browser ApiClient: same-origin fetch to the BFF. */
export function createHttpApiClient(baseUrl = ''): ApiClient {
  async function get<T>(path: string, options?: RequestOptions): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`${baseUrl}${path}`, { signal: options?.signal, headers: { Accept: 'application/json' } });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      throw new ApiRequestError(0, 'NETWORK_ERROR', 'Network error. Check your connection.');
    }
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as ErrorBody | null;
      throw new ApiRequestError(
        res.status,
        body?.error?.code ?? 'INTERNAL_ERROR',
        body?.error?.message ?? `Request failed with ${res.status}`,
      );
    }
    return (await res.json()) as T;
  }

  return {
    list: ({ limit, offset }, options) => get(`/api/pokemon?limit=${limit}&offset=${offset}`, options),
    detail: (idOrName, options) => get(`/api/pokemon/${encodeURIComponent(idOrName)}`, options),
    batch: (ids, options) => get(`/api/pokemon/batch?ids=${ids.join(',')}`, options),
    search: (query, limit = 10, options) => get(`/api/search?q=${encodeURIComponent(query)}&limit=${limit}`, options),
  };
}
