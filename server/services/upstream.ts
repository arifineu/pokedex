import { ApiError } from '../api/errors.js';

export interface UpstreamOptions {
  /** PokéAPI base, e.g. https://pokeapi.co/api/v2 */
  baseUrl: string;
  /** Per-request timeout (default 5000 ms). Injectable so tests don't wait 5 s. */
  timeoutMs?: number;
}

export interface Upstream {
  /** GET JSON from a PokéAPI path ("/pokemon/25") or an absolute URL. */
  fetchJson<T>(pathOrUrl: string): Promise<T>;
  /** GET raw bytes from an absolute URL (artwork PNGs). */
  fetchBuffer(url: string): Promise<Buffer>;
}

/**
 * The only place that touches raw `Response` objects. Every failure becomes an
 * ApiError with the BFF's contract:
 *   404 → POKEMON_NOT_FOUND · other non-2xx or network error → UPSTREAM_ERROR (502)
 *   no response within the timeout → UPSTREAM_TIMEOUT (504)
 */
export function createUpstream({ baseUrl, timeoutMs = 5000 }: UpstreamOptions): Upstream {
  const base = baseUrl.replace(/\/+$/, '');

  async function request<T>(url: string, read: (res: Response) => Promise<T>): Promise<T> {
    // One signal covers headers *and* body, so a stalled body also times out.
    const signal = AbortSignal.timeout(timeoutMs);
    try {
      const res = await fetch(url, { signal });
      if (res.status === 404) {
        await res.body?.cancel();
        throw new ApiError(404, 'POKEMON_NOT_FOUND', 'Resource not found upstream');
      }
      if (!res.ok) {
        await res.body?.cancel();
        throw new ApiError(502, 'UPSTREAM_ERROR', `Upstream responded with ${res.status}`);
      }
      return await read(res);
    } catch (err) {
      if (err instanceof ApiError) throw err;
      if (signal.aborted) {
        throw new ApiError(504, 'UPSTREAM_TIMEOUT', `Upstream did not respond within ${timeoutMs} ms`);
      }
      // Network failure or an unparseable body.
      throw new ApiError(502, 'UPSTREAM_ERROR', 'Upstream request failed');
    }
  }

  return {
    fetchJson<T>(pathOrUrl: string) {
      const url = /^https?:\/\//.test(pathOrUrl) ? pathOrUrl : `${base}${pathOrUrl}`;
      return request(url, (res) => res.json() as Promise<T>);
    },
    fetchBuffer(url: string) {
      return request(url, async (res) => Buffer.from(await res.arrayBuffer()));
    },
  };
}
